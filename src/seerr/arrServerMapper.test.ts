import { describe, expect, it } from "vitest";
import { splitUrl, toSeerrRadarrServer, toSeerrSonarrServer } from "./arrServerMapper";
import { SeerrRadarrServerSchema, SeerrSonarrServerSchema } from "./arrServers.types";

const choices = {
  profiles: [
    { id: 1, name: "Any" },
    { id: 4, name: "HD-1080p" },
  ],
  rootFolders: [
    { id: 1, path: "/movies" },
    { id: 2, path: "/anime" },
  ],
  tags: [
    { id: 3, label: "seerr" },
    { id: 7, label: "anime" },
  ],
};

const radarr = (extra: Record<string, unknown> = {}) =>
  SeerrRadarrServerSchema.parse({
    name: "Radarr",
    url: "https://radarr.example.com/radarr/",
    api_key: "key",
    active_profile: "HD-1080p",
    active_directory: "/movies",
    ...extra,
  });

describe("splitUrl", () => {
  it.each([
    ["http://radarr:7878", { hostname: "radarr", port: 7878, useSsl: false, baseUrl: "" }],
    ["https://radarr.example.com", { hostname: "radarr.example.com", port: 443, useSsl: true, baseUrl: "" }],
    ["http://radarr", { hostname: "radarr", port: 80, useSsl: false, baseUrl: "" }],
    ["https://host:8443/radarr/", { hostname: "host", port: 8443, useSsl: true, baseUrl: "/radarr" }],
    ["http://10.0.0.2:7878/a/b", { hostname: "10.0.0.2", port: 7878, useSsl: false, baseUrl: "/a/b" }],
  ])("%s", (url, expected) => {
    expect(splitUrl(url)).toEqual(expected);
  });
});

describe("toSeerrRadarrServer", () => {
  it("maps curated keys and resolves names to the IDs /test reported", () => {
    const result = toSeerrRadarrServer(
      radarr({ tags: ["seerr"], external_url: "https://r.example.com", default: true, minimum_availability: "inCinemas" }),
      choices,
    );

    expect(result).toEqual({
      ok: true,
      value: {
        name: "Radarr",
        hostname: "radarr.example.com",
        port: 443,
        useSsl: true,
        baseUrl: "/radarr",
        apiKey: "key",
        externalUrl: "https://r.example.com",
        activeProfileId: 4,
        activeProfileName: "HD-1080p",
        activeDirectory: "/movies",
        tags: [3],
        is4k: false,
        isDefault: true,
        minimumAvailability: "inCinemas",
      },
    });
  });

  it("leaves optional curated keys out so the server keeps them", () => {
    const result = toSeerrRadarrServer(radarr(), choices);

    expect(result.ok && Object.keys(result.value)).not.toContain("tags");
    expect(result.ok && Object.keys(result.value)).not.toContain("externalUrl");
  });

  it("reports every unknown name as one error", () => {
    const result = toSeerrRadarrServer(radarr({ active_profile: "Ultra", active_directory: "/nope", tags: ["seerr", "missing"] }), choices);

    expect(result).toEqual({
      ok: false,
      error:
        "active_profile 'Ultra' not found (available: Any, HD-1080p); active_directory '/nope' not found (available: /movies, /anime); tag 'missing' not found (available: seerr, anime)",
    });
  });

  it("rejects an unknown minimumAvailability", () => {
    const result = toSeerrRadarrServer(radarr({ minimumAvailability: "soon" }), choices);

    expect(result).toEqual({ ok: false, error: expect.stringContaining("Unknown minimumAvailability value 'soon'") });
  });
});

describe("toSeerrSonarrServer", () => {
  it("resolves the anime profile, directory and tags", () => {
    const config = SeerrSonarrServerSchema.parse({
      name: "Sonarr",
      url: "http://sonarr:8989",
      api_key: "key",
      active_profile: "Any",
      active_directory: "/movies",
      anime_profile: "HD-1080p",
      anime_directory: "/anime",
      anime_tags: ["anime"],
      enable_season_folders: true,
    });

    expect(toSeerrSonarrServer(config, choices)).toMatchObject({
      ok: true,
      value: {
        activeProfileId: 1,
        activeAnimeProfileId: 4,
        activeAnimeProfileName: "HD-1080p",
        activeAnimeDirectory: "/anime",
        animeTags: [7],
        enableSeasonFolders: true,
      },
    });
  });
});
