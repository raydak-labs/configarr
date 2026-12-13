import type { SeerrArrConnection, SeerrArrTestResult, SeerrRadarrSettings, SeerrSonarrSettings } from "../clients/seerr-client";
import { toEnumOrThrow } from "../util";
import type { SeerrRadarrServerConfig, SeerrSonarrServerConfig } from "./arrServers.types";

export type MapResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** A server as configured: every key Seerr should hold, passthrough included. Keys left out stay as the server has them. */
export type DesiredRadarrServer = Omit<SeerrRadarrSettings, "id" | "minimumAvailability"> & {
  minimumAvailability?: string;
} & Record<string, unknown>;
export type DesiredSonarrServer = Omit<SeerrSonarrSettings, "id" | "enableSeasonFolders"> & {
  enableSeasonFolders?: boolean;
} & Record<string, unknown>;

// Radarr's own values; the Seerr spec types the field as a plain string.
const MinimumAvailability = { Announced: "announced", InCinemas: "inCinemas", Released: "released" } as const;

const DEFAULT_PORTS: Record<string, number> = { "http:": 80, "https:": 443 };

/** Seerr stores an arr URL as hostname/port/useSsl/baseUrl. */
export const splitUrl = (url: string): Required<Omit<SeerrArrConnection, "apiKey">> => {
  const parsed = new URL(url);
  return {
    hostname: parsed.hostname,
    port: parsed.port === "" ? (DEFAULT_PORTS[parsed.protocol] ?? 80) : Number(parsed.port),
    useSsl: parsed.protocol === "https:",
    baseUrl: parsed.pathname.replace(/\/+$/, ""),
  };
};

export const toConnection = (config: { url: string; api_key: string }): SeerrArrConnection => ({
  ...splitUrl(config.url),
  apiKey: config.api_key,
});

/** Collects unknown names so one message lists them all. */
const resolver = (choices: SeerrArrTestResult) => {
  const errors: string[] = [];
  const missing = (what: string, value: string, available: (string | undefined)[]) => {
    errors.push(`${what} '${value}' not found (available: ${available.filter((name) => name !== undefined).join(", ")})`);
  };

  const profiles = choices.profiles ?? [];
  const folders = (choices.rootFolders ?? []).map((folder) => folder.path);
  const tags = choices.tags ?? [];

  return {
    errors,
    profile(what: string, name: string): { id: number; name: string } {
      const profile = profiles.find((candidate) => candidate.name === name);
      if (profile?.id === undefined)
        missing(
          what,
          name,
          profiles.map((candidate) => candidate.name),
        );
      return { id: profile?.id ?? -1, name };
    },
    directory(what: string, path: string): string {
      if (!folders.includes(path)) missing(what, path, folders);
      return path;
    },
    tags(labels: string[]): number[] {
      return labels.map((label) => {
        const tag = tags.find((candidate) => candidate.label === label);
        if (tag?.id === undefined)
          missing(
            "tag",
            label,
            tags.map((candidate) => candidate.label),
          );
        return tag?.id ?? -1;
      });
    },
  };
};

const sharedFields = (config: SeerrRadarrServerConfig, resolve: ReturnType<typeof resolver>) => {
  const profile = resolve.profile("active_profile", config.active_profile);
  return {
    name: config.name,
    ...toConnection(config),
    ...(config.external_url !== undefined && { externalUrl: config.external_url }),
    activeProfileId: profile.id,
    activeProfileName: profile.name,
    activeDirectory: resolve.directory("active_directory", config.active_directory),
    ...(config.tags !== undefined && { tags: resolve.tags(config.tags) }),
    is4k: config.is_4k,
    isDefault: config.default,
  };
};

const finish = <T>(errors: string[], value: T): MapResult<T> =>
  errors.length > 0 ? { ok: false, error: errors.join("; ") } : { ok: true, value };

const minimumAvailability = (value: unknown): string | undefined => {
  if (value === undefined) return undefined;
  return toEnumOrThrow(MinimumAvailability, String(value), "minimumAvailability");
};

/** Map a configured Radarr server onto Seerr's shape, with names resolved against what `/test` reported. */
export const toSeerrRadarrServer = (config: SeerrRadarrServerConfig, choices: SeerrArrTestResult): MapResult<DesiredRadarrServer> => {
  const resolve = resolver(choices);
  let availability: string | undefined;
  try {
    availability = minimumAvailability(config.passthrough.minimumAvailability);
  } catch (error: unknown) {
    resolve.errors.push(error instanceof Error ? error.message : String(error));
  }

  const value = {
    ...config.passthrough,
    ...sharedFields(config, resolve),
    ...(availability !== undefined && { minimumAvailability: availability }),
  };
  return finish(resolve.errors, value);
};

/** Map a configured Sonarr server onto Seerr's shape, with names resolved against what `/test` reported. */
export const toSeerrSonarrServer = (config: SeerrSonarrServerConfig, choices: SeerrArrTestResult): MapResult<DesiredSonarrServer> => {
  const resolve = resolver(choices);
  const animeProfile = config.anime_profile === undefined ? undefined : resolve.profile("anime_profile", config.anime_profile);

  const value = {
    ...config.passthrough,
    ...sharedFields(config, resolve),
    ...(animeProfile !== undefined && { activeAnimeProfileId: animeProfile.id, activeAnimeProfileName: animeProfile.name }),
    ...(config.anime_directory !== undefined && { activeAnimeDirectory: resolve.directory("anime_directory", config.anime_directory) }),
    ...(config.anime_tags !== undefined && { animeTags: resolve.tags(config.anime_tags) }),
  };
  return finish(resolve.errors, value);
};
