import { isDeepStrictEqual } from "node:util";
import type { SeerrArrServerApi, SeerrArrTestResult, SeerrRadarrSettings, SeerrSonarrSettings } from "../clients/seerr-client";
import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import {
  type DesiredRadarrServer,
  type DesiredSonarrServer,
  type MapResult,
  toConnection,
  toSeerrRadarrServer,
  toSeerrSonarrServer,
} from "./arrServerMapper";
import type { SeerrRadarrServerConfig, SeerrRadarrServers, SeerrSonarrServerConfig, SeerrSonarrServers } from "./arrServers.types";

export type ArrServersResult = { entries: DiffEntry[]; errors: string[]; warnings: string[] };

type ServerConfig = { name: string; url: string; api_key: string };
type ServerList<Config> = { data?: Config[]; delete_unmanaged?: { enabled: boolean; ignore?: string[] } };

/** What differs between Radarr and Sonarr servers; the sync itself is shared. */
type ArrServerApp<Config, Desired, Server> = {
  label: "Radarr" | "Sonarr";
  resourceType: "SeerrRadarrServer" | "SeerrSonarrServer";
  toServer(config: Config, choices: SeerrArrTestResult): MapResult<Desired>;
  /** Fills the keys Seerr requires on create that the config may leave out. */
  forCreate(desired: Desired): Server;
  /** PUT replaces the server, so unlisted keys go back as Seerr has them. `id` travels in the path only. */
  forUpdate(current: Server, desired: Desired): Server;
};

const overlay = <Server extends { id?: number }, Desired>({ id: _id, ...current }: Server, desired: Desired) => ({
  ...current,
  ...desired,
});

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

type DefaultFlags = { is4k?: unknown; isDefault?: unknown };

/** Seerr sends requests for each is4k to that pool's default server. */
const lostDefaults = (label: string, before: DefaultFlags[], after: DefaultFlags[]) =>
  [false, true].flatMap((is4k) => {
    const hasDefault = (servers: DefaultFlags[]) => servers.some((server) => server.isDefault === true && (server.is4k === true) === is4k);
    if (!hasDefault(before) || hasDefault(after)) return [];
    return [`No default ${is4k ? "4K" : "non-4K"} ${label} server; requests will not be sent.`];
  });

const diffServer = (current: Record<string, unknown>, desired: Record<string, unknown>): FieldChange[] =>
  Object.entries(desired).flatMap(([field, to]) => (isDeepStrictEqual(current[field], to) ? [] : [{ field, from: current[field], to }]));

/**
 * Create or update each configured server, matched to Seerr's servers by name. A server that cannot
 * be tested, resolved or matched unambiguously is reported and left alone; the rest still sync.
 */
async function syncArrServers<
  Config extends ServerConfig,
  Desired extends Record<string, unknown>,
  Server extends { id?: number; name: string } & DefaultFlags,
>(
  api: SeerrArrServerApi<Server>,
  app: ArrServerApp<Config, Desired, Server>,
  list: ServerList<Config>,
  dryRun: boolean,
): Promise<ArrServersResult> {
  const existing = await api.list();
  const configs = list.data ?? [];
  const result: ArrServersResult = { entries: [], errors: [], warnings: [] };
  // What Seerr holds once the writes land, keyed by the server they replace.
  const after = new Map<object, DefaultFlags>(existing.map((server) => [server, server]));

  for (const config of configs) {
    const fail = (reason: string) => result.errors.push(`${app.label} server '${config.name}': ${reason}`);

    const matches = existing.filter((server) => server.name === config.name);
    if (matches.length > 1) {
      fail(`${matches.length} Seerr servers have this name; rename or remove the extras in Seerr.`);
      continue;
    }

    let choices: SeerrArrTestResult;
    try {
      choices = await api.test(toConnection(config));
    } catch (error: unknown) {
      fail(`Seerr could not connect (${message(error)})`);
      continue;
    }

    const mapped = app.toServer(config, choices);
    if (!mapped.ok) {
      fail(mapped.error);
      continue;
    }

    const match = matches[0];
    try {
      if (match === undefined) {
        result.entries.push({ resourceType: app.resourceType, name: config.name, action: "create" });
        if (!dryRun) await api.create(app.forCreate(mapped.value));
        after.set(mapped.value, mapped.value);
        continue;
      }

      const fieldChanges = diffServer(match, mapped.value);
      if (fieldChanges.length === 0 || match.id === undefined) continue;
      result.entries.push({ resourceType: app.resourceType, name: config.name, action: "update", fieldChanges });
      if (!dryRun) await api.update(match.id, app.forUpdate(match, mapped.value));
      after.set(match, { ...match, ...mapped.value });
    } catch (error: unknown) {
      fail(`Seerr rejected the ${match === undefined ? "create" : "update"} (${message(error)})`);
    }
  }

  if (list.delete_unmanaged?.enabled) {
    const keep = [...configs.map((config) => config.name), ...(list.delete_unmanaged.ignore ?? [])];
    for (const deleted of await deleteUnmanaged(api, app, existing, keep, dryRun, result)) after.delete(deleted);
  }

  result.warnings.push(...lostDefaults(app.label, existing, [...after.values()]));

  return result;
}

/**
 * Delete every server whose name is not kept. Configured names are always kept, so servers that
 * failed to test, resolve or match unambiguously survive. Ids are positional, so the highest goes first.
 * Returns the servers deleted (or, on a dry run, that would be).
 */
async function deleteUnmanaged<Config, Desired, Server extends { id?: number; name: string }>(
  api: SeerrArrServerApi<Server>,
  app: ArrServerApp<Config, Desired, Server>,
  existing: Server[],
  keep: string[],
  dryRun: boolean,
  result: ArrServersResult,
): Promise<Server[]> {
  const kept = new Set(keep);
  const unmanaged = existing
    .filter((server): server is Server & { id: number } => !kept.has(server.name) && server.id !== undefined)
    .sort((a, b) => b.id - a.id);

  const deleted: Server[] = [];
  for (const server of unmanaged) {
    result.entries.push({ resourceType: app.resourceType, name: server.name, action: "delete" });
    try {
      if (!dryRun) await api.delete(server.id);
      deleted.push(server);
    } catch (error: unknown) {
      result.errors.push(`${app.label} server '${server.name}': Seerr rejected the delete (${message(error)})`);
    }
  }
  return deleted;
}

const RADARR: ArrServerApp<SeerrRadarrServerConfig, DesiredRadarrServer, SeerrRadarrSettings> = {
  label: "Radarr",
  resourceType: "SeerrRadarrServer",
  toServer: toSeerrRadarrServer,
  forCreate: (desired) => ({ ...desired, minimumAvailability: desired.minimumAvailability ?? "released" }),
  forUpdate: overlay,
};

const SONARR: ArrServerApp<SeerrSonarrServerConfig, DesiredSonarrServer, SeerrSonarrSettings> = {
  label: "Sonarr",
  resourceType: "SeerrSonarrServer",
  toServer: toSeerrSonarrServer,
  forCreate: (desired) => ({ ...desired, enableSeasonFolders: desired.enableSeasonFolders ?? false }),
  forUpdate: overlay,
};

export const syncRadarrServers = (api: SeerrArrServerApi<SeerrRadarrSettings>, list: SeerrRadarrServers, dryRun: boolean) =>
  syncArrServers(api, RADARR, list, dryRun);

export const syncSonarrServers = (api: SeerrArrServerApi<SeerrSonarrSettings>, list: SeerrSonarrServers, dryRun: boolean) =>
  syncArrServers(api, SONARR, list, dryRun);
