import type { SeerrArrConnection, SeerrArrTestResult, SeerrRadarrSettings, SeerrSonarrSettings } from "../clients/seerr-client";
import type { SeerrRadarrServerConfig, SeerrSonarrServerConfig } from "./arrServers.types";
import { splitUrl } from "./url";

export type MapResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** A server as configured: every key Seerr should hold, passthrough included. Keys left out stay as the server has them. */
export type DesiredRadarrServer = Omit<SeerrRadarrSettings, "id" | "minimumAvailability"> & {
  minimumAvailability?: string;
} & Record<string, unknown>;
export type DesiredSonarrServer = Omit<SeerrSonarrSettings, "id" | "enableSeasonFolders"> & {
  enableSeasonFolders?: boolean;
} & Record<string, unknown>;

// Radarr's own values; the Seerr spec types the field as a plain string, so there is no generated enum.
const MINIMUM_AVAILABILITY = ["announced", "inCinemas", "released"] as const;

export const toConnection = (config: { url: string; api_key: string }): SeerrArrConnection => ({
  ...splitUrl(config.url),
  apiKey: config.api_key,
});

const ok = <T>(value: T): MapResult<T> => ({ ok: true, value });

const missing = (what: string, value: string, available: (string | undefined)[]): string =>
  `${what} '${value}' not found (available: ${available.filter((name) => name !== undefined).join(", ")})`;

const notFound = (what: string, value: string, available: (string | undefined)[]): MapResult<never> => ({
  ok: false,
  error: missing(what, value, available),
});

/** Every error among `results`, joined so one message lists them all. */
const failed = (...results: MapResult<unknown>[]): MapResult<never> => ({
  ok: false,
  error: results.flatMap((result) => (result.ok ? [] : [result.error])).join("; "),
});

const findProfile = (choices: SeerrArrTestResult, what: string, name: string): MapResult<{ id: number; name: string }> => {
  const profiles = choices.profiles ?? [];
  const id = profiles.find((candidate) => candidate.name === name)?.id;
  if (id === undefined) {
    return notFound(
      what,
      name,
      profiles.map((candidate) => candidate.name),
    );
  }
  return ok({ id, name });
};

const findDirectory = (choices: SeerrArrTestResult, what: string, path: string): MapResult<string> => {
  const folders = (choices.rootFolders ?? []).map((folder) => folder.path);
  return folders.includes(path) ? ok(path) : notFound(what, path, folders);
};

const findTags = (choices: SeerrArrTestResult, what: string, labels: string[] | undefined): MapResult<number[] | undefined> => {
  if (labels === undefined) return ok(undefined);
  const tags = choices.tags ?? [];
  const available = tags.map((candidate) => candidate.label);
  const ids: number[] = [];
  const errors: string[] = [];
  for (const label of labels) {
    const id = tags.find((candidate) => candidate.label === label)?.id;
    if (id === undefined) errors.push(missing(what, label, available));
    else ids.push(id);
  }
  return errors.length > 0 ? { ok: false, error: errors.join("; ") } : ok(ids);
};

const checkMinimumAvailability = (value: unknown): MapResult<string | undefined> => {
  if (value === undefined) return ok(undefined);
  const match = MINIMUM_AVAILABILITY.find((member) => member === value);
  if (match === undefined) {
    return { ok: false, error: `Unknown minimumAvailability value '${String(value)}'. Expected: ${MINIMUM_AVAILABILITY.join(", ")}` };
  }
  return ok(match);
};

const sharedFields = (config: SeerrRadarrServerConfig, choices: SeerrArrTestResult) => {
  const profile = findProfile(choices, "active_profile", config.active_profile);
  const directory = findDirectory(choices, "active_directory", config.active_directory);
  const tags = findTags(choices, "tag", config.tags);
  if (!profile.ok || !directory.ok || !tags.ok) return failed(profile, directory, tags);

  return ok({
    name: config.name,
    ...toConnection(config),
    ...(config.external_url !== undefined && { externalUrl: config.external_url }),
    activeProfileId: profile.value.id,
    activeProfileName: profile.value.name,
    activeDirectory: directory.value,
    ...(tags.value !== undefined && { tags: tags.value }),
    is4k: config.is_4k,
    isDefault: config.default,
  });
};

/** Map a configured Radarr server onto Seerr's shape, with names resolved against what `/test` reported. */
export const toSeerrRadarrServer = (config: SeerrRadarrServerConfig, choices: SeerrArrTestResult): MapResult<DesiredRadarrServer> => {
  const availability = checkMinimumAvailability(config.passthrough.minimumAvailability);
  const shared = sharedFields(config, choices);
  if (!availability.ok || !shared.ok) return failed(availability, shared);

  return ok({
    ...config.passthrough,
    ...shared.value,
    ...(availability.value !== undefined && { minimumAvailability: availability.value }),
  });
};

const findOptional = <T>(value: string | undefined, find: (value: string) => MapResult<T>): MapResult<T | undefined> =>
  value === undefined ? ok(undefined) : find(value);

/** Map a configured Sonarr server onto Seerr's shape, with names resolved against what `/test` reported. */
export const toSeerrSonarrServer = (config: SeerrSonarrServerConfig, choices: SeerrArrTestResult): MapResult<DesiredSonarrServer> => {
  const animeProfile = findOptional(config.anime_profile, (name) => findProfile(choices, "anime_profile", name));
  const shared = sharedFields(config, choices);
  const animeDirectory = findOptional(config.anime_directory, (path) => findDirectory(choices, "anime_directory", path));
  const animeTags = findTags(choices, "tag", config.anime_tags);
  if (!animeProfile.ok || !shared.ok || !animeDirectory.ok || !animeTags.ok) return failed(animeProfile, shared, animeDirectory, animeTags);

  return ok({
    ...config.passthrough,
    ...shared.value,
    ...(animeProfile.value !== undefined && {
      activeAnimeProfileId: animeProfile.value.id,
      activeAnimeProfileName: animeProfile.value.name,
    }),
    ...(animeDirectory.value !== undefined && { activeAnimeDirectory: animeDirectory.value }),
    ...(animeTags.value !== undefined && { animeTags: animeTags.value }),
  });
};
