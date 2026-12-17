import { describe, expect, it } from "vitest";
import { SeerrRadarrServersSchema, SeerrSonarrServersSchema } from "./arrServers.types";

const radarr = (extra: Record<string, unknown> = {}) => ({
  name: "Radarr",
  url: "http://radarr:7878",
  api_key: "key",
  active_profile: "HD-1080p",
  active_directory: "/movies",
  ...extra,
});

describe("SeerrRadarrServersSchema", () => {
  it("keeps curated keys and moves every other key to camelCase passthrough", () => {
    const parsed = SeerrRadarrServersSchema.parse({ data: [radarr({ minimum_availability: "released", syncEnabled: true })] });

    expect(parsed.data?.[0]).toEqual({
      name: "Radarr",
      url: "http://radarr:7878",
      api_key: "key",
      active_profile: "HD-1080p",
      active_directory: "/movies",
      is_4k: false,
      default: false,
      passthrough: { minimumAvailability: "released", syncEnabled: true },
    });
  });

  it("rejects an API key a curated key owns, naming the curated key", () => {
    const result = SeerrRadarrServersSchema.safeParse({ data: [radarr({ hostname: "radarr", is_default: true })] });

    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "'hostname' is managed by configarr; set 'url' instead.",
      "'isDefault' is managed by configarr; set 'default' instead.",
    ]);
  });

  it("rejects non-HTTP(S) URLs", () => {
    const result = SeerrRadarrServersSchema.safeParse({ data: [radarr({ url: "ftp://radarr:7878" })] });

    expect(result.success).toBe(false);
  });

  it("rejects a name listed twice", () => {
    const result = SeerrRadarrServersSchema.safeParse({ data: [radarr(), radarr()] });

    expect(result.error?.issues).toMatchObject([{ path: ["data", 1, "name"], message: "Server 'Radarr' is listed more than once." }]);
  });

  it("allows one default per is_4k and rejects a second", () => {
    const ok = SeerrRadarrServersSchema.safeParse({
      data: [radarr({ default: true }), radarr({ name: "Radarr 4K", default: true, is_4k: true })],
    });
    expect(ok.success).toBe(true);

    const result = SeerrRadarrServersSchema.safeParse({
      data: [radarr({ default: true }), radarr({ name: "Radarr 2", default: true })],
    });
    expect(result.error?.issues).toMatchObject([
      { path: ["data", 1, "default"], message: "Only one non-4K server can be the default; 'Radarr' already is." },
    ]);
  });
});

describe("SeerrSonarrServersSchema", () => {
  it("keeps the anime keys curated and rejects their API names", () => {
    const sonarr = { ...radarr({ name: "Sonarr" }), anime_profile: "Anime", anime_directory: "/anime", anime_tags: ["anime"] };
    expect(SeerrSonarrServersSchema.parse({ data: [sonarr] }).data?.[0]).toMatchObject({
      anime_profile: "Anime",
      anime_directory: "/anime",
      anime_tags: ["anime"],
      passthrough: {},
    });

    const result = SeerrSonarrServersSchema.safeParse({ data: [{ ...sonarr, animeTags: [1] }] });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(["'animeTags' is managed by configarr; set 'anime_tags' instead."]);
  });
});
