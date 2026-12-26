import { createHash } from "node:crypto";
import type { JellyfinLibrary } from "../__generated__/seerr/data-contracts";
import { errorMessage, httpStatus } from "../clients/connection";
import type { SeerrJellyfinSettings } from "../clients/seerr-client";
import type { DiffEntry } from "../diffReport/diffReport.types";
import { logger } from "../logger";
import type { MediaServerConfig } from "./mediaServer.types";
import { NOOP_PENDING_REFRESH_STORE, type PendingRefreshStore } from "./pendingRefreshState";
import { diffListed, type SeerrFeatureResult } from "./seerrDiff";
import { splitUrl } from "./url";

export type MediaServerClient = {
  getJellyfinSettings(): Promise<SeerrJellyfinSettings>;
  updateJellyfinSettings(data: Record<string, unknown>): Promise<unknown>;
  getJellyfinLibraries(): Promise<JellyfinLibrary[]>;
  syncJellyfinLibraries(): Promise<JellyfinLibrary[]>;
  updateJellyfinLibrary(id: string, enabled: boolean): Promise<unknown>;
};

// Seerr's MediaServerType enum (server/constants/server.ts).
const MEDIA_SERVER_TYPES: Record<number, string> = { 1: "plex", 2: "jellyfin", 3: "emby", 4: "not configured" };

/** A change to these can point Seerr at another server or library set, so the stored library list may be stale. */
const CONNECTION_FIELDS = ["ip", "port", "useSsl", "urlBase", "apiKey"] as const;
const CONNECTION_FIELD_SET = new Set<string>(CONNECTION_FIELDS);

const connectionFingerprint = (current: SeerrJellyfinSettings, desired: Record<string, unknown>): string => {
  const effective: Record<string, unknown> = {};
  for (const field of CONNECTION_FIELDS) {
    effective[field] = field in desired ? desired[field] : current[field];
  }
  return createHash("sha256").update(JSON.stringify(effective)).digest("hex");
};

const skipped = (error: string): SeerrFeatureResult => ({ entries: [], errors: [error] });

/** The writable Jellyfin/Emby settings `config` sets; an omitted `api_key`/`external_url` keeps the current value. */
const desiredSettings = (config: MediaServerConfig): Record<string, unknown> => {
  const { hostname, port, useSsl, baseUrl } = splitUrl(config.url);
  return {
    ip: hostname,
    port,
    useSsl,
    urlBase: baseUrl,
    ...(config.external_url !== undefined && { externalHostname: config.external_url }),
    ...(config.api_key !== undefined && { apiKey: config.api_key }),
    ...config.passthrough,
  };
};

/**
 * Seerr re-tests the media server on every POST /settings/jellyfin, so the POST is sent only when
 * a field differs; an up-to-date run never touches the media server. Emby shares the Jellyfin block.
 * `type` only asserts Seerr's media server type: switching it needs a Seerr restart, so configarr never writes it.
 */
export async function syncMediaServer(
  client: MediaServerClient,
  main: { mediaServerType?: number },
  config: MediaServerConfig,
  dryRun: boolean,
  refreshState: PendingRefreshStore = NOOP_PENDING_REFRESH_STORE,
): Promise<SeerrFeatureResult> {
  const actual = MEDIA_SERVER_TYPES[main.mediaServerType ?? 4] ?? `type ${main.mediaServerType}`;
  if (actual !== config.type) {
    return skipped(`media_server: type is '${config.type}' but Seerr's media server is ${actual}; media_server skipped.`);
  }

  const desired = desiredSettings(config);
  const currentSettings = await client.getJellyfinSettings();
  const fieldChanges = diffListed(currentSettings, desired);
  const settingsEntries: DiffEntry[] =
    fieldChanges.length > 0 ? [{ resourceType: "SeerrMediaServer", name: config.type, action: "update", fieldChanges }] : [];

  const connectionChanged = fieldChanges.some((change) => CONNECTION_FIELD_SET.has(change.field));
  const connectionHash = connectionFingerprint(currentSettings, desired);
  const previousPending = config.libraries !== undefined ? refreshState.getPending() : undefined;

  if (fieldChanges.length > 0 && !dryRun) {
    if (connectionChanged && config.libraries !== undefined) {
      refreshState.markPending(connectionHash);
    }
    try {
      await client.updateJellyfinSettings(desired);
    } catch (error: unknown) {
      if (connectionChanged && config.libraries !== undefined) {
        if (previousPending !== undefined) refreshState.markPending(previousPending);
        else refreshState.clearPending(connectionHash);
      }
      // Seerr passes the media server's status through, so a 401 here is Jellyfin's, not Seerr's (the GET above passed).
      return skipped(liveTestFailure(config, error));
    }
  }

  if (config.libraries === undefined) return { entries: settingsEntries, errors: [] };

  const libraries = await syncLibraries(
    client,
    config,
    config.libraries,
    connectionChanged,
    connectionHash,
    previousPending,
    dryRun,
    refreshState,
  );
  return { entries: [...settingsEntries, ...libraries.entries], errors: libraries.errors };
}

const libraryEntry = (library: JellyfinLibrary, enabled: boolean): DiffEntry => ({
  resourceType: "SeerrLibrary",
  name: library.name,
  action: "update",
  fieldChanges: [{ field: "enabled", from: library.enabled, to: enabled }],
});

const libraryEntries = (libraries: JellyfinLibrary[], wanted: string[]): DiffEntry[] =>
  libraries
    .filter((library) => library.enabled !== wanted.includes(library.name))
    .map((library) => libraryEntry(library, !library.enabled));

const missingNames = (libraries: JellyfinLibrary[], wanted: string[]): string[] =>
  wanted.filter((name) => !libraries.some((library) => library.name === name));

/**
 * `PUT /library/{id}` works without the media server, `POST /library/sync` does not, so the sync
 * runs only when the stored list may be stale: a listed name is missing, the connection changed,
 * or an earlier connection-change sync failed and is still pending.
 */
async function syncLibraries(
  client: MediaServerClient,
  config: MediaServerConfig,
  wanted: string[],
  connectionChanged: boolean,
  connectionHash: string,
  previousPending: string | undefined,
  dryRun: boolean,
  refreshState: PendingRefreshStore,
): Promise<SeerrFeatureResult> {
  if (dryRun) {
    const libraries = await client.getJellyfinLibraries();
    const missing = missingNames(libraries, wanted);
    if (missing.length > 0) {
      logger.info(`media_server.libraries: ${missing.join(", ")} not known yet; a real run syncs libraries first.`);
    } else if (connectionChanged || previousPending !== undefined) {
      logger.info("media_server.libraries: library sync is pending; a real run syncs libraries first.");
    }
    return { entries: libraryEntries(libraries, wanted), errors: [] };
  }

  let libraries: JellyfinLibrary[];
  if (connectionChanged || previousPending !== undefined) {
    try {
      libraries = await client.syncJellyfinLibraries();
    } catch (error: unknown) {
      refreshState.markPending(connectionHash);
      return skipped(librarySyncFailure(config, error));
    }
    refreshState.clearPending(connectionHash, previousPending);
  } else {
    libraries = await client.getJellyfinLibraries();
    if (missingNames(libraries, wanted).length > 0) {
      try {
        libraries = await client.syncJellyfinLibraries();
      } catch (error: unknown) {
        return skipped(librarySyncFailure(config, error));
      }
    }
  }

  const missing = missingNames(libraries, wanted);
  if (missing.length > 0) {
    const known = libraries.map((library) => library.name).join(", ");
    const names = missing.map((name) => `'${name}'`).join(", ");
    return skipped(`media_server.libraries: ${config.type} has no library named ${names} (known: ${known}); libraries skipped.`);
  }

  const entries: DiffEntry[] = [];
  const errors: string[] = [];
  for (const library of libraries) {
    const enabled = wanted.includes(library.name);
    if (library.enabled === enabled) continue;
    try {
      await client.updateJellyfinLibrary(library.id, enabled);
      entries.push(libraryEntry(library, enabled));
    } catch (error: unknown) {
      errors.push(libraryUpdateFailure(library.name, enabled, error));
    }
  }
  return { entries, errors };
}

const serverLabel = (config: MediaServerConfig): string => (config.type === "emby" ? "Emby" : "Jellyfin");

const liveTestFailure = (config: MediaServerConfig, error: unknown): string => {
  const prefix = `media_server: Seerr's test of ${config.type} at ${config.url} failed`;
  const status = httpStatus(error);
  if (status === undefined) return `${prefix}: ${errorMessage(error)}`;
  const hint: Record<number, string> = { 401: `: ${serverLabel(config)} rejected api_key`, 502: ": Seerr could not reach it" };
  return `${prefix} (HTTP ${status})${hint[status] ?? ""}.`;
};

const librarySyncFailure = (config: MediaServerConfig, error: unknown): string => {
  const prefix = "media_server.libraries: Seerr's library sync failed";
  const status = httpStatus(error);
  if (status === undefined) return `${prefix}: ${errorMessage(error)}; libraries skipped.`;
  // Seerr v3.5.2 answers a server with zero libraries with 500 UNKNOWN instead of its documented 404.
  const hint = status === 500 ? `; Seerr answers 500 when ${config.type} has no libraries` : "";
  return `${prefix} (HTTP ${status}${hint}); libraries skipped.`;
};

const libraryUpdateFailure = (name: string, enabled: boolean, error: unknown): string => {
  const status = httpStatus(error);
  const detail = status === undefined ? errorMessage(error) : `HTTP ${status}`;
  return `media_server.libraries: Seerr rejected ${enabled ? "enabling" : "disabling"} '${name}' (${detail}).`;
};
