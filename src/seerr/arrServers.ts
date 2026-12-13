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
import type { SeerrRadarrServerConfig, SeerrSonarrServerConfig } from "./arrServers.types";

export type ArrServersResult = { entries: DiffEntry[]; errors: string[] };

type ServerConfig = { name: string; url: string; api_key: string };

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

const diffServer = (current: Record<string, unknown>, desired: Record<string, unknown>): FieldChange[] =>
  Object.entries(desired).flatMap(([field, to]) => (isDeepStrictEqual(current[field], to) ? [] : [{ field, from: current[field], to }]));

/**
 * Create or update each configured server, matched to Seerr's servers by name. A server that cannot
 * be tested, resolved or matched unambiguously is reported and left alone; the rest still sync.
 */
async function syncArrServers<
  Config extends ServerConfig,
  Desired extends Record<string, unknown>,
  Server extends { id?: number; name: string },
>(
  api: SeerrArrServerApi<Server>,
  app: ArrServerApp<Config, Desired, Server>,
  configs: Config[],
  dryRun: boolean,
): Promise<ArrServersResult> {
  const existing = await api.list();
  const result: ArrServersResult = { entries: [], errors: [] };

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
        continue;
      }

      const fieldChanges = diffServer(match, mapped.value);
      if (fieldChanges.length === 0 || match.id === undefined) continue;
      result.entries.push({ resourceType: app.resourceType, name: config.name, action: "update", fieldChanges });
      if (!dryRun) await api.update(match.id, app.forUpdate(match, mapped.value));
    } catch (error: unknown) {
      fail(`Seerr rejected the ${match === undefined ? "create" : "update"} (${message(error)})`);
    }
  }

  return result;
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

export const syncRadarrServers = (api: SeerrArrServerApi<SeerrRadarrSettings>, configs: SeerrRadarrServerConfig[], dryRun: boolean) =>
  syncArrServers(api, RADARR, configs, dryRun);

export const syncSonarrServers = (api: SeerrArrServerApi<SeerrSonarrSettings>, configs: SeerrSonarrServerConfig[], dryRun: boolean) =>
  syncArrServers(api, SONARR, configs, dryRun);
