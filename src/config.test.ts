import path from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import yaml from "yaml";
import { getSecrets, parseSeerrInstances, resetSecretsCache, transformConfig, validateConfig as validateMergedConfig } from "./config";
import { mergeConfigsAndTemplates } from "./configMerge";
import { isTrashQualityDefinition, warnOnBooleanDeleteUnmanaged } from "./configTemplates";
import * as env from "./env";
import * as localImporter from "./local-importer";
import { logger } from "./logger";
import { MediaManagementSync } from "./mediaManagement/mediaManagement";
import { ChaptarrMediaManagementSync } from "./mediaManagement/mediaManagementChaptarr";
import { RadarrMediaManagementSync } from "./mediaManagement/mediaManagementRadarr";
import * as reclarrImporter from "./recyclarr-importer";
import * as trashGuide from "./trash-guide";
import type { MappedTemplates } from "./types/common.types";
import {
  type ConfigQualityProfile,
  type ConfigQualityProfileItem,
  HostConfigSchema,
  type InputConfigArrInstance,
  InputConfigArrInstanceSchema,
  type InputConfigCustomFormat,
  InputConfigCustomFormatGroupSchema,
  InputConfigIncludeItemSchema,
  InputConfigMetadataProfileSchema,
  InputConfigRootFolderSchema,
  type InputConfigSchema,
  InputConfigSchemaSchema,
} from "./types/config.types";
import type { TrashQP, TrashQualityDefinition } from "./types/trashguide.types";
import * as urlImporter from "./url-template-importer";
import { cloneWithJSON } from "./util";
import { ConfigValidationError, validateConfig } from "./validation";

const mockKyGet = vi.hoisted(() => vi.fn());
vi.mock("ky", () => {
  const mockKy = vi.fn() as any;
  mockKy.get = mockKyGet;
  return {
    default: mockKy,
  };
});

const mockFastGlobSync = vi.hoisted(() => vi.fn());
vi.mock("fast-glob", () => {
  return {
    default: {
      sync: mockFastGlobSync,
    },
  };
});

// Mock fs for secrets tests - must be hoisted before imports
const mockExistsSync = vi.hoisted(() => vi.fn());
const mockReadFileSync = vi.hoisted(() => vi.fn());
vi.mock("node:fs", async () => {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  return {
    ...actual,
    existsSync: mockExistsSync,
    readFileSync: mockReadFileSync,
  };
});

describe("transformConfig", () => {
  const config: InputConfigSchema = yaml.parse(`
sonarr:
  instance1:
    base_url: http://sonarr:8989
    api_key: test

    quality_profiles:
      - name: Remux-2160p - Anime
        quality_sort: top
        score_set: anime-sonarr
        upgrade:
          allowed: true
          until_quality: SINGLE_STAGE
          until_score: 5000000
        qualities:
          - name: SINGLE_STAGE
            enabled: true
            qualities:
              - Bluray-2160p
              - SDTV
          - name: Unknown
            enabled: false
    custom_formats:
      - trash_ids:
          - custom-german-dl
          - custom-german-dl-2
        assign_scores_to:
          - name: Remux-2160p - Anime
radarr: {}
`);

  test("should transform without error", async () => {
    const transformed = transformConfig(config);
    expect(transformed).not.toBeNull();
  });

  test("should transform without error - quality_profiles instead of assign_scores_to", async () => {
    const cloned = cloneWithJSON(config);
    const instance = cloned.sonarr!["instance1"]!;
    const cF = instance.custom_formats![0];

    instance.custom_formats![0] = { ...cF, quality_profiles: cF?.assign_scores_to, assign_scores_to: undefined };

    const transformed = transformConfig(config);
    expect(transformed).not.toBeNull();
  });
});

describe("prowlarr config", () => {
  test("parses a prowlarr instance with applications and download_clients", () => {
    const parsed = InputConfigSchemaSchema.parse(
      yaml.parse(`
prowlarrEnabled: true
prowlarr:
  main:
    base_url: http://prowlarr:9696
    api_key: test
    applications:
      data:
        - name: Sonarr
          type: Sonarr
          sync_level: fullSync
          fields:
            baseUrl: http://sonarr:8989
            apiKey: abc
      delete_unmanaged:
        enabled: false
      sync_indexers: true
    download_clients:
      data:
        - name: qbittorrent
          type: QBittorrent
`),
    );

    const instance = parsed.prowlarr!.main!;
    expect(instance.base_url).toBe("http://prowlarr:9696");
    expect(instance.applications?.data?.[0]).toMatchObject({ name: "Sonarr", type: "Sonarr", sync_level: "fullSync" });
    expect(instance.applications?.sync_indexers).toBe(true);
    expect(instance.download_clients?.data?.[0]).toMatchObject({ name: "qbittorrent", type: "QBittorrent" });
  });

  test("parses tags, indexers and indexer_proxies", () => {
    const parsed = InputConfigSchemaSchema.parse(
      yaml.parse(`
prowlarr:
  main:
    base_url: http://prowlarr:9696
    api_key: test
    tags:
      - managed
    delete_unmanaged_tags:
      enabled: true
    sync_profiles:
      data:
        - name: Seeded
          enable_rss: true
          enable_automatic_search: false
          minimum_seeders: 5
      delete_unmanaged:
        enabled: true
        ignore:
          - Standard
    indexers:
      data:
        - name: 1337x
          definition: 1337x
          enable: true
          sync_profile: Seeded
          priority: 30
    indexer_proxies:
      data:
        - name: flaresolverr
          type: FlareSolverr
          fields:
            host: http://flaresolverr:8191/
`),
    );

    const instance = parsed.prowlarr!.main!;
    expect(instance.tags).toEqual(["managed"]);
    expect(instance.delete_unmanaged_tags?.enabled).toBe(true);
    expect(instance.indexers?.data?.[0]).toMatchObject({ name: "1337x", definition: "1337x", sync_profile: "Seeded", priority: 30 });
    expect(instance.sync_profiles?.data?.[0]).toEqual({
      name: "Seeded",
      enable_rss: true,
      enable_automatic_search: false,
      minimum_seeders: 5,
    });
    expect(instance.sync_profiles?.delete_unmanaged).toEqual({ enabled: true, ignore: ["Standard"] });
    expect(instance.indexer_proxies?.data?.[0]).toMatchObject({ name: "flaresolverr", type: "FlareSolverr" });
  });

  test("rejects a fractional minimum_seeders", () => {
    expect(() =>
      InputConfigSchemaSchema.parse(
        yaml.parse(`
prowlarr:
  main:
    base_url: http://prowlarr:9696
    api_key: test
    sync_profiles:
      data:
        - name: Seeded
          minimum_seeders: 1.5
`),
      ),
    ).toThrow();
  });

  test("rejects an invalid application sync_level", () => {
    expect(() =>
      InputConfigSchemaSchema.parse(
        yaml.parse(`
prowlarr:
  main:
    base_url: http://prowlarr:9696
    api_key: test
    applications:
      data:
        - name: Sonarr
          type: Sonarr
          sync_level: nope
`),
      ),
    ).toThrow();
  });

  test("transformConfig passes prowlarr through untouched", () => {
    const cfg = InputConfigSchemaSchema.parse(
      yaml.parse(`
prowlarr:
  main:
    base_url: http://prowlarr:9696
    api_key: test
`),
    );
    const transformed = transformConfig(cfg);
    expect(transformed.prowlarr).toEqual(cfg.prowlarr);
  });
});

describe("seerr config", () => {
  test("parses a seerr instance and its enabled flag", () => {
    const parsed = InputConfigSchemaSchema.parse(
      yaml.parse(`
seerrEnabled: false
seerr:
  main:
    base_url: http://seerr:5055
    api_key: test
`),
    );

    expect(parsed.seerrEnabled).toBe(false);
    expect(parsed.seerr?.main).toEqual({ base_url: "http://seerr:5055", api_key: "test" });
  });

  test("rejects a seerr instance without an api_key", () => {
    expect(() => InputConfigSchemaSchema.parse(yaml.parse("seerr:\n  main:\n    base_url: http://seerr:5055\n"))).toThrow();
  });

  test("main_settings passes through in camelCase", () => {
    const parsed = InputConfigSchemaSchema.parse(
      yaml.parse(
        "seerr:\n  main:\n    base_url: http://seerr:5055\n    api_key: test\n    main_settings:\n      default_permissions: 32\n",
      ),
    );

    expect(parsed.seerr?.main?.main_settings).toEqual({ defaultPermissions: 32 });
  });

  test.each([
    ["api_key", "'apiKey' is managed by configarr; set 'api_key' instead."],
    ["mediaServerType", "'mediaServerType' is managed by configarr; set 'media_server.type' instead."],
  ])("main_settings rejects %s", (key, message) => {
    const result = InputConfigSchemaSchema.safeParse(
      yaml.parse(`seerr:\n  main:\n    base_url: http://seerr:5055\n    api_key: test\n    main_settings:\n      ${key}: 1\n`),
    );

    expect(result.error?.issues.map((issue) => issue.message)).toEqual([message]);
  });

  test("parseSeerrInstances normalizes valid raw instances and skips invalid ones with an error", () => {
    const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => undefined);
    const raw = yaml.parse(`
good:
  base_url: http://seerr:5055
  api_key: test
  main_settings:
    default_permissions: 32
bad:
  base_url: http://seerr:5055
`);

    expect(parseSeerrInstances(raw)).toEqual({
      good: { base_url: "http://seerr:5055", api_key: "test", main_settings: { defaultPermissions: 32 } },
    });
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("Seerr instance 'bad' has an invalid configuration and is skipped"));
    expect(parseSeerrInstances(undefined)).toBeUndefined();
    errorSpy.mockRestore();
  });

  test("parseSeerrInstances keeps an instance named __proto__ as an own property", () => {
    const instances = parseSeerrInstances(yaml.parse("__proto__:\n  base_url: http://seerr:5055\n  api_key: test\n"));

    expect(Object.getPrototypeOf(instances)).toBe(Object.prototype);
    expect(Object.entries(instances ?? {})).toEqual([["__proto__", { base_url: "http://seerr:5055", api_key: "test" }]]);
  });

  test("transformConfig passes seerr through untouched", () => {
    const cfg = InputConfigSchemaSchema.parse(yaml.parse("seerr:\n  main:\n    base_url: http://seerr:5055\n    api_key: test\n"));

    expect(transformConfig(cfg).seerr).toEqual(cfg.seerr);
  });
});

describe("media instance tags", () => {
  test("parses the media `tags` and `delete_unmanaged_tags` block", () => {
    const parsed = InputConfigSchemaSchema.parse(
      yaml.parse(`
sonarr:
  main:
    base_url: http://sonarr:8989
    api_key: test
    tags:
      - managed
    delete_unmanaged_tags:
      enabled: true
      ignore:
        - Standard
`),
    );

    const instance = parsed.sonarr!.main!;
    expect(instance.tags).toEqual(["managed"]);
    expect(instance.delete_unmanaged_tags).toEqual({ enabled: true, ignore: ["Standard"] });
  });

  test("rejects a non-string media `tags` entry", () => {
    expect(() =>
      InputConfigSchemaSchema.parse(
        yaml.parse(`
sonarr:
  main:
    base_url: http://sonarr:8989
    api_key: test
    tags:
      - 1
`),
      ),
    ).toThrow();
  });

  test("rejects a media `delete_unmanaged_tags` without `enabled`", () => {
    expect(() =>
      InputConfigSchemaSchema.parse(
        yaml.parse(`
sonarr:
  main:
    base_url: http://sonarr:8989
    api_key: test
    delete_unmanaged_tags:
      ignore:
        - Standard
`),
      ),
    ).toThrow();
  });
});

describe("mergeConfigsAndTemplates", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  test("should merge valid configurations and templates", async () => {
    const fromConfig: ConfigQualityProfileItem[] = [{ name: "HDTV-1080p", enabled: false }];

    const profile: ConfigQualityProfile = {
      name: "profile1",
      min_format_score: 2,
      qualities: fromConfig,
      quality_sort: "sort",
      upgrade: { allowed: true, until_quality: "HDTV-1080p", until_score: 1000 },
      score_set: "default",
    };

    const profile2 = cloneWithJSON(profile);
    profile2.name = "profile2";

    const profile4 = cloneWithJSON(profile);
    profile4.name = "profile4";

    const trashProfile: TrashQP = {
      trash_id: "profile3",
      name: "profile3",
      trash_score_set: "default",
      upgradeAllowed: true,
      cutoff: "Merged QPs",
      minFormatScore: 0,
      cutoffFormatScore: 25000,
      language: "Any",
      items: [
        { name: "Unknown", allowed: false },
        { name: "WORKPRINT", allowed: false },
        { name: "CAM", allowed: false },
        { name: "TELESYNC", allowed: false },
        { name: "TELECINE", allowed: false },
        { name: "REGIONAL", allowed: false },
        { name: "DVDSCR", allowed: false },
        { name: "SDTV", allowed: false },
        { name: "DVD", allowed: false },
        { name: "DVD-R", allowed: false },
        {
          name: "WEB 480p",
          allowed: false,
          items: ["WEBDL-480p", "WEBRip-480p"],
        },
        { name: "Bluray-480p", allowed: false },
        { name: "Bluray-576p", allowed: false },
        { name: "HDTV-720p", allowed: false },
        { name: "HDTV-1080p", allowed: false },
        { name: "Remux-1080p", allowed: false },
        { name: "HDTV-2160p", allowed: false },
        {
          name: "WEB 2160p",
          allowed: false,
          items: ["WEBDL-2160p", "WEBRip-2160p"],
        },
        { name: "Bluray-2160p", allowed: false },
        { name: "Remux-2160p", allowed: false },
        { name: "BR-DISK", allowed: false },
        { name: "Raw-HD", allowed: false },
        {
          name: "Merged QPs",
          allowed: true,
          items: ["WEBRip-720p", "WEBDL-720p", "Bluray-720p", "WEBDL-1080p", "WEBRip-1080p", "Bluray-1080p"],
        },
      ],
      formatItems: {
        Test: "cf1",
      },
    };

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map<string, MappedTemplates>([
      ["template1", { custom_formats: [{ trash_ids: ["cf1"] }], quality_profiles: [profile] }],
    ]);
    const localTemplates: Map<string, MappedTemplates> = new Map<string, MappedTemplates>([
      ["template2", { custom_formats: [{ trash_ids: ["cf2"] }], quality_profiles: [profile2] }],
    ]);
    const trashTemplates: Map<string, TrashQP> = new Map<string, TrashQP>([["template3", trashProfile]]);

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(localTemplates);
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(trashTemplates));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [
        { template: "template1", source: "RECYCLARR" },
        { template: "template3", source: "TRASH" },
      ],
      custom_formats: [{ trash_ids: ["cf4"] }],
      quality_profiles: [profile4],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(result.config.custom_formats.length).toBe(2); // was 3, now 2 after deduplication
    expect(result.config.quality_profiles.length).toBe(3);
  });

  test("uses the injected media naming mapper", async () => {
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockResolvedValue(new Map());
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockResolvedValue(new Map());
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockResolvedValue(new Map());
    const mapper = new RadarrMediaManagementSync({} as never);
    const map = vi.spyOn(mapper, "mapNaming").mockResolvedValue({ standardMovieFormat: "mapped" });
    const inputConfig: InputConfigArrInstance = {
      base_url: "http://radarr:7878",
      api_key: "test",
      media_naming: { folder: "default" },
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "RADARR", { mediaManagement: mapper });

    expect(map).toHaveBeenCalledWith({ folder: "default" });
    expect(result.config.media_naming_api).toEqual({ standardMovieFormat: "mapped" });
  });

  test("warns when media naming has no app mapper", async () => {
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    const warn = vi.spyOn(logger, "warn");
    const inputConfig: InputConfigArrInstance = {
      base_url: "http://lidarr:8686",
      api_key: "test",
      media_naming: { folder: "default" },
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "LIDARR", { mediaManagement: new MediaManagementSync({} as never) });

    expect(warn).toHaveBeenCalledWith("MediaNaming not supported for LIDARR");
    expect(result.config.media_naming_api).toBeUndefined();
  });

  test("applies referenced TRaSH quality sizes only to Sonarr v5 profiles", async () => {
    const trashId = "bef99584217af744e404ed44a33af589";
    const trashProfile: TrashQP = {
      trash_id: "profile-id",
      name: "Series",
      trash_quality_definition: { readable_label: trashId.toUpperCase() },
      upgradeAllowed: true,
      cutoff: "HDTV-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 1000,
      items: [{ name: "HDTV-1080p", allowed: true }],
      formatItems: {},
    };
    const definition: TrashQualityDefinition = {
      trash_id: trashId,
      type: "different-from-label",
      qualities: [{ quality: "HDTV-1080p", min: 10, preferred: 50, max: 90 }],
    };

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map([["profile-id", trashProfile]])));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map([[trashId, definition]])));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "profile-id", source: "TRASH" }],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };
    const sonarrV5 = await mergeConfigsAndTemplates({}, inputConfig, "SONARR", { supportsProfileQualitySizes: true });
    const sonarrV4 = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    const radarr = await mergeConfigsAndTemplates({}, inputConfig, "RADARR", { supportsProfileQualitySizes: true });

    expect(sonarrV5.config.quality_profiles[0]?.quality_sizes).toEqual([{ quality: "HDTV-1080p", min: 10, preferred: 50, max: 90 }]);
    expect(sonarrV4.config.quality_profiles[0]?.quality_sizes).toBeUndefined();
    expect(radarr.config.quality_profiles[0]?.quality_sizes).toBeUndefined();
  });

  test("explicit profile quality sizes override referenced TRaSH sizes and unknown IDs fail on Sonarr v5", async () => {
    const trashId = "bef99584217af744e404ed44a33af589";
    const trashProfile: TrashQP = {
      trash_id: "profile-id",
      name: "Series",
      trash_quality_definition: { series: trashId },
      upgradeAllowed: true,
      cutoff: "HDTV-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 1000,
      items: [{ name: "HDTV-1080p", allowed: true }],
      formatItems: {},
    };
    const definition: TrashQualityDefinition = {
      trash_id: trashId,
      type: "series",
      qualities: [{ quality: "HDTV-1080p", min: 10, preferred: 50, max: 90 }],
    };

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map([["profile-id", trashProfile]])));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map([[trashId, definition]])));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "profile-id", source: "TRASH" }],
      quality_profiles: [
        {
          name: "Series",
          quality_sizes: [{ quality: "HDTV-1080p", preferred: 75 }],
        },
      ],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };
    const merged = await mergeConfigsAndTemplates({}, inputConfig, "SONARR", { supportsProfileQualitySizes: true });
    expect(merged.config.quality_profiles[0]?.quality_sizes).toEqual([{ quality: "HDTV-1080p", min: 10, preferred: 75, max: 90 }]);

    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map()));
    await expect(mergeConfigsAndTemplates({}, inputConfig, "SONARR", { supportsProfileQualitySizes: true })).rejects.toThrow(
      "TRaSH quality profile 'Series' references unknown quality definition",
    );
  });

  test("resolves per-profile quality_definition by type and trash_id with preferred_ratio and overrides on Sonarr v5", async () => {
    const seriesId = "bef99584217af744e404ed44a33af589";
    const animeId = "387e6278d8e06083d813358762e0ac63";
    const seriesQd: TrashQualityDefinition = {
      trash_id: seriesId,
      type: "series",
      qualities: [{ quality: "WEBDL-1080p", min: 5, preferred: 50, max: 200 }],
    };
    const animeQd: TrashQualityDefinition = {
      trash_id: animeId,
      type: "anime",
      qualities: [
        { quality: "WEBDL-1080p", min: 5, preferred: 995, max: 1000 },
        { quality: "Bluray-1080p", min: 10, preferred: 900, max: 1000 },
      ],
    };

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(
      Promise.resolve(
        new Map([
          [seriesId, seriesQd],
          [animeId, animeQd],
        ]),
      ),
    );
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const baseProfile = {
      upgrade: { allowed: false },
      qualities: [{ name: "WEBDL-1080p" }],
    };
    const inputConfig: InputConfigArrInstance = {
      api_key: "test",
      base_url: "http://sonarr:8989",
      quality_profiles: [
        {
          ...baseProfile,
          name: "AnimeByType",
          quality_definition: {
            type: "anime",
            preferred_ratio: 0.25,
            qualities: [{ quality: "WEBDL-1080p", max: 500 }],
          },
          quality_sizes: [{ quality: "WEBDL-1080p", min: 12 }],
        },
        {
          ...baseProfile,
          name: "AnimeByTrashId",
          quality_definition: {
            trash_id: animeId.toUpperCase(),
          },
        },
      ],
    };

    const merged = await mergeConfigsAndTemplates({}, inputConfig, "SONARR", { supportsProfileQualitySizes: true });

    const byType = merged.config.quality_profiles.find((p) => p.name === "AnimeByType");
    expect(byType?.quality_definition).toBeUndefined();
    expect(byType?.quality_sizes).toEqual([
      { quality: "WEBDL-1080p", min: 12, preferred: 500, max: 500 },
      { quality: "Bluray-1080p", min: 10, preferred: 455, max: 1000 },
    ]);

    const byId = merged.config.quality_profiles.find((p) => p.name === "AnimeByTrashId");
    expect(byId?.quality_definition).toBeUndefined();
    expect(byId?.quality_sizes).toEqual([
      { quality: "WEBDL-1080p", min: 5, preferred: 995, max: 1000 },
      { quality: "Bluray-1080p", min: 10, preferred: 900, max: 1000 },
    ]);

    // Sonarr v4 and Radarr keep quality_definition unresolved so validateQualitySizeConfig fails fast.
    const sonarrV4 = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    expect(sonarrV4.config.quality_profiles[0]?.quality_definition).toEqual(inputConfig.quality_profiles?.[0]?.quality_definition);
    const radarr = await mergeConfigsAndTemplates({}, inputConfig, "RADARR", { supportsProfileQualitySizes: true });
    expect(radarr.config.quality_profiles[0]?.quality_definition).toEqual(inputConfig.quality_profiles?.[0]?.quality_definition);
  });

  test("per-profile quality_definition overrides TRaSH trash_quality_definition and fails on unknown type or trash_id", async () => {
    const seriesId = "bef99584217af744e404ed44a33af589";
    const animeId = "387e6278d8e06083d813358762e0ac63";
    const trashProfile: TrashQP = {
      trash_id: "profile-id",
      name: "Series",
      trash_quality_definition: { series: seriesId },
      upgradeAllowed: true,
      cutoff: "HDTV-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 1000,
      items: [{ name: "HDTV-1080p", allowed: true }],
      formatItems: {},
    };
    const seriesQd: TrashQualityDefinition = {
      trash_id: seriesId,
      type: "series",
      qualities: [{ quality: "HDTV-1080p", min: 10, preferred: 50, max: 90 }],
    };
    const animeQd: TrashQualityDefinition = {
      trash_id: animeId,
      type: "anime",
      qualities: [{ quality: "HDTV-1080p", min: 20, preferred: 800, max: 1000 }],
    };

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map([["profile-id", trashProfile]])));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(
      Promise.resolve(
        new Map([
          [seriesId, seriesQd],
          [animeId, animeQd],
        ]),
      ),
    );
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    // Replacing preset type switches from series to anime.
    const replaced = await mergeConfigsAndTemplates(
      {},
      {
        include: [{ template: "profile-id", source: "TRASH" }],
        quality_profiles: [{ name: "Series", quality_definition: { type: "anime" } }],
        api_key: "test",
        base_url: "http://sonarr:8989",
      },
      "SONARR",
      { supportsProfileQualitySizes: true },
    );
    expect(replaced.config.quality_profiles[0]?.quality_sizes).toEqual([{ quality: "HDTV-1080p", min: 20, preferred: 800, max: 1000 }]);

    // Setting only preferred_ratio adjusts the inherited TRaSH preset.
    const adjusted = await mergeConfigsAndTemplates(
      {},
      {
        include: [{ template: "profile-id", source: "TRASH" }],
        quality_profiles: [{ name: "Series", quality_definition: { preferred_ratio: 0.25 } }],
        api_key: "test",
        base_url: "http://sonarr:8989",
      },
      "SONARR",
      { supportsProfileQualitySizes: true },
    );
    expect(adjusted.config.quality_profiles[0]?.quality_sizes).toEqual([{ quality: "HDTV-1080p", min: 10, preferred: 30, max: 90 }]);

    // Unknown type fails fast.
    await expect(
      mergeConfigsAndTemplates(
        {},
        {
          quality_profiles: [
            {
              name: "BadType",
              upgrade: { allowed: false },
              qualities: [{ name: "HDTV-1080p" }],
              quality_definition: { type: "nonexistent" },
            },
          ],
          api_key: "test",
          base_url: "http://sonarr:8989",
        },
        "SONARR",
        { supportsProfileQualitySizes: true },
      ),
    ).rejects.toThrow("QualityProfile 'BadType': unknown quality_definition type 'nonexistent'.");

    // Unknown trash_id fails fast.
    await expect(
      mergeConfigsAndTemplates(
        {},
        {
          quality_profiles: [
            {
              name: "BadId",
              upgrade: { allowed: false },
              qualities: [{ name: "HDTV-1080p" }],
              quality_definition: { trash_id: "00000000000000000000000000000000" },
            },
          ],
          api_key: "test",
          base_url: "http://sonarr:8989",
        },
        "SONARR",
        { supportsProfileQualitySizes: true },
      ),
    ).rejects.toThrow("QualityProfile 'BadId': unknown quality_definition trash_id '00000000000000000000000000000000'.");
  });

  test("merges display-title overrides onto preset qualities by resolved quality identity while rejecting intra-list duplicates", async () => {
    const animeId = "387e6278d8e06083d813358762e0ac63";
    const animeQd: TrashQualityDefinition = {
      trash_id: animeId,
      type: "anime",
      qualities: [{ quality: "WEBDL-1080p", title: "WEB-DL 1080p", min: 5, preferred: 995, max: 1000 }],
    };
    const serverDefinitions = [{ title: "WEB 1080p", quality: { name: "WEBDL-1080p" } }];

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map([[animeId, animeQd]])));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const baseProfile = {
      name: "Anime",
      upgrade: { allowed: false },
      qualities: [{ name: "WEBDL-1080p" }],
    };

    // Server display title ("WEB 1080p") merges onto preset ("WEBDL-1080p") without creating a duplicate.
    const mergedWithServerDefs = await mergeConfigsAndTemplates(
      {},
      {
        api_key: "test",
        base_url: "http://sonarr:8989",
        quality_profiles: [
          {
            ...baseProfile,
            quality_definition: {
              type: "anime",
              qualities: [{ quality: "WEB 1080p", max: 500 }],
            },
            quality_sizes: [{ quality: "WEB 1080p", min: 10 }],
          },
        ],
      },
      "SONARR",
      { supportsProfileQualitySizes: true, qualityDefinitions: serverDefinitions },
    );
    expect(mergedWithServerDefs.config.quality_profiles[0]?.quality_sizes).toEqual([
      { quality: "WEBDL-1080p", min: 10, preferred: 995, max: 500 },
    ]);

    // Without server definitions, falls back to TRaSH preset title ("WEB-DL 1080p").
    const mergedWithTrashTitle = await mergeConfigsAndTemplates(
      {},
      {
        api_key: "test",
        base_url: "http://sonarr:8989",
        quality_profiles: [
          {
            ...baseProfile,
            quality_definition: {
              type: "anime",
              qualities: [{ quality: "WEB-DL 1080p", max: 450 }],
            },
          },
        ],
      },
      "SONARR",
      { supportsProfileQualitySizes: true },
    );
    expect(mergedWithTrashTitle.config.quality_profiles[0]?.quality_sizes).toEqual([
      { quality: "WEBDL-1080p", min: 5, preferred: 995, max: 450 },
    ]);

    // Duplicate selectors resolving to the same quality within one input list are still rejected.
    await expect(
      mergeConfigsAndTemplates(
        {},
        {
          api_key: "test",
          base_url: "http://sonarr:8989",
          quality_profiles: [
            {
              ...baseProfile,
              quality_definition: {
                type: "anime",
                qualities: [
                  { quality: "WEBDL-1080p", min: 0 },
                  { quality: "WEB 1080p", max: 500 },
                ],
              },
            },
          ],
        },
        "SONARR",
        { supportsProfileQualitySizes: true, qualityDefinitions: serverDefinitions },
      ),
    ).rejects.toThrow("QualityProfile 'Anime': quality 'WEBDL-1080p' is listed more than once in quality_definition.qualities.");
  });

  test("carries instance tags and delete_unmanaged_tags through the merge", async () => {
    // Regression: the merge copies instance keys one by one, and these two were missing, so the
    // block silently did nothing for any config file or template. The e2e caught it; a unit test
    // that builds the config by hand would not, because it bypasses this merge.
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      api_key: "test",
      base_url: "http://sonarr:8989",
      tags: ["listed"],
      delete_unmanaged_tags: { enabled: true, ignore: ["keep-me"] },
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(result.config.tags).toEqual(["listed"]);
    expect(result.config.delete_unmanaged_tags).toEqual({ enabled: true, ignore: ["keep-me"] });
  });

  test("warns that a boolean delete_unmanaged_* does not enable cleanup", async () => {
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
    const warn = vi.spyOn(logger, "warn");

    const result = await mergeConfigsAndTemplates(
      {},
      { api_key: "test", base_url: "http://lidarr:8686", delete_unmanaged_metadata_profiles: true } as unknown as InputConfigArrInstance,
      "LIDARR",
    );

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("'delete_unmanaged_metadata_profiles: true' in the instance is not supported"),
    );
    expect(result.config.delete_unmanaged_metadata_profiles?.enabled).toBeFalsy();
  });

  test("points instance-only delete_unmanaged_* booleans in a template to the instance", () => {
    const warn = vi.spyOn(logger, "warn");

    warnOnBooleanDeleteUnmanaged({ delete_unmanaged_quality_profiles: true, delete_unmanaged_tags: true }, "template");

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Use 'delete_unmanaged_quality_profiles: { enabled: true }' on the instance"),
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Use 'delete_unmanaged_tags: { enabled: true }' instead"));
  });

  test("merges template tag settings, with the instance taking the lead", async () => {
    // Mirrors delete_unmanaged_metadata_profiles: a template may set the block, the instance runs
    // last so its `enabled` wins, and the ignore lists union rather than replace.
    const templates: Map<string, MappedTemplates> = new Map([
      [
        "tagged",
        {
          tags: ["from-template"],
          delete_unmanaged_tags: { enabled: false, ignore: ["template-protected"] },
        } as MappedTemplates,
      ],
    ]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(templates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const base: InputConfigArrInstance = {
      api_key: "test",
      base_url: "http://sonarr:8989",
      include: [{ template: "tagged", source: "RECYCLARR" }],
    };

    // Template-only: its labels and ignore survive.
    const templateOnly = await mergeConfigsAndTemplates({}, base, "SONARR");
    expect(templateOnly.config.tags).toEqual(["from-template"]);
    expect(templateOnly.config.delete_unmanaged_tags).toEqual({ enabled: false, ignore: ["template-protected"] });

    // The instance enables cleanup and overrides the template's labels; both ignores are kept.
    const withInstance = await mergeConfigsAndTemplates(
      {},
      { ...base, tags: ["from-instance"], delete_unmanaged_tags: { enabled: true, ignore: ["instance-protected"] } },
      "SONARR",
    );
    expect(withInstance.config.tags).toEqual(["from-instance"]);
    expect(withInstance.config.delete_unmanaged_tags).toEqual({
      enabled: true,
      ignore: ["template-protected", "instance-protected"],
    });
  });

  test("a template can set media_type and the instance still overrides it", async () => {
    const templates: Map<string, MappedTemplates> = new Map([["books", { media_type: "audiobook" } as MappedTemplates]]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(templates);
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const base: InputConfigArrInstance = {
      api_key: "test",
      base_url: "http://chaptarr:8788",
      include: [{ template: "books" }],
    };

    const templateOnly = await mergeConfigsAndTemplates({}, base, "CHAPTARR");
    expect(templateOnly.config.media_type).toBe("audiobook");

    const overridden = await mergeConfigsAndTemplates({}, { ...base, media_type: "mixed" }, "CHAPTARR");
    expect(overridden.config.media_type).toBe("mixed");
  });

  test.each([
    { templateType: "audiobook", instanceType: undefined, key: "standardBookFormat", absent: "ebookStandardBookFormat" },
    { templateType: "audiobook", instanceType: "ebook", key: "ebookStandardBookFormat", absent: "standardBookFormat" },
    { templateType: "ebook", instanceType: "mixed", key: "standardBookFormat", absent: "ebookStandardBookFormat" },
  ] as const)(
    "chaptarr naming uses the merged media_type (template $templateType, instance $instanceType)",
    async ({ templateType, instanceType, key, absent }) => {
      const templates: Map<string, MappedTemplates> = new Map([
        ["books", { media_type: templateType, media_naming_api: { standardBookFormat: "{Author}/{Title}" } } as MappedTemplates],
      ]);
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(templates);
      const api = {
        getNaming: vi.fn(async () => ({ id: 1, standardBookFormat: "old", ebookStandardBookFormat: "old" })),
        updateNaming: vi.fn(async () => ({})),
      };
      const preMergeSync = new ChaptarrMediaManagementSync(api as never, instanceType);

      const { config } = await mergeConfigsAndTemplates(
        {},
        { api_key: "test", base_url: "http://chaptarr:8788", include: [{ template: "books" }], media_type: instanceType },
        "CHAPTARR",
        { mediaManagement: preMergeSync },
      );
      expect(config.media_naming_api).toEqual({ standardBookFormat: "{Author}/{Title}" });

      await new ChaptarrMediaManagementSync(api as never, config.media_type).persistNaming(config.media_naming_api, true);

      const sent = (api.updateNaming.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
      expect(sent[key]).toBe("{Author}/{Title}");
      expect(sent[absent]).toBe("old");
    },
  );

  test("an instance download_clients block keeps a template secret flag it does not set", async () => {
    const templates: Map<string, MappedTemplates> = new Map([
      [
        "clients",
        {
          download_clients: {
            update_password_on_test_fail: true,
            data: [{ name: "from-template", type: "qbittorrent" }],
          },
        } as MappedTemplates,
      ],
    ]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(templates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const kept = await mergeConfigsAndTemplates(
      {},
      {
        api_key: "test",
        base_url: "http://sonarr:8989",
        include: [{ template: "clients", source: "RECYCLARR" }],
        download_clients: { data: [{ name: "from-instance", type: "qbittorrent" }] },
      },
      "SONARR",
    );
    expect(kept.config.download_clients?.update_password_on_test_fail).toBe(true);
    expect(kept.config.download_clients?.data?.map((client) => client.name)).toEqual(["from-template", "from-instance"]);

    const overridden = await mergeConfigsAndTemplates(
      {},
      {
        api_key: "test",
        base_url: "http://sonarr:8989",
        include: [{ template: "clients", source: "RECYCLARR" }],
        download_clients: { update_password_on_test_fail: false, data: [] },
      },
      "SONARR",
    );
    expect(overridden.config.download_clients?.update_password_on_test_fail).toBe(false);
  });

  test("a template can enable cleanup when the instance does not override it", async () => {
    // Same authority as delete_unmanaged_metadata_profiles: the block is opt-in wherever it is set.
    const templates: Map<string, MappedTemplates> = new Map([
      ["tagged", { delete_unmanaged_tags: { enabled: true, ignore: ["template-protected"] } } as MappedTemplates],
    ]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(templates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const result = await mergeConfigsAndTemplates(
      {},
      { api_key: "test", base_url: "http://sonarr:8989", include: [{ template: "tagged", source: "RECYCLARR" }] },
      "SONARR",
    );

    expect(result.config.delete_unmanaged_tags).toEqual({ enabled: true, ignore: ["template-protected"] });
  });

  test("accumulates tag settings across multiple templates", async () => {
    // A later include must not drop what an earlier one contributed, least of all an ignore
    // list, which is a protection rather than a preference.
    const templates: Map<string, MappedTemplates> = new Map([
      ["first", { tags: ["a", "shared"], delete_unmanaged_tags: { enabled: true, ignore: ["keep-a"] } } as MappedTemplates],
      ["second", { tags: ["b", "shared"], delete_unmanaged_tags: { enabled: false, ignore: ["keep-b"] } } as MappedTemplates],
    ]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(templates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const result = await mergeConfigsAndTemplates(
      {},
      {
        api_key: "test",
        base_url: "http://sonarr:8989",
        include: [
          { template: "first", source: "RECYCLARR" },
          { template: "second", source: "RECYCLARR" },
        ],
      },
      "SONARR",
    );

    expect(result.config.tags).toEqual(["a", "shared", "b"]);
    expect(result.config.delete_unmanaged_tags).toEqual({ enabled: false, ignore: ["keep-a", "keep-b"] });
  });

  test("filters Recyclarr release profiles and warns", async () => {
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
    const loggerWarnSpy = vi.spyOn(logger, "warn");

    const inputConfig: InputConfigArrInstance = {
      release_profiles: [{ trash_ids: ["abc"] }, { name: "HEVC", required: ["hevc"] }],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(result.config.release_profiles).toEqual([{ name: "HEVC", required: ["hevc"] }]);
    expect(loggerWarnSpy.mock.calls.some((call) => String(call[0]).includes("Recyclarr-style release_profiles"))).toBe(true);
  });

  test("logs the merged config shape without leaking download client secrets", async () => {
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
    const loggerDebugSpy = vi.spyOn(logger, "debug").mockImplementation(() => undefined);

    const inputConfig: InputConfigArrInstance = {
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
      download_clients: {
        data: [{ name: "qBit", type: "qbittorrent", fields: { host: "qbittorrent", password: "SUPERSECRET123" } }],
      },
    };

    await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    const logged = loggerDebugSpy.mock.calls.map((call) => String(call[0])).join("\n");
    expect(logged).toContain("download_clients");
    expect(logged).not.toContain("SUPERSECRET123");

    loggerDebugSpy.mockRestore();
  });

  test("should handle missing templates gracefully", async () => {
    const fromConfig: ConfigQualityProfileItem[] = [{ name: "HDTV-1080p", enabled: false }];

    const profile: ConfigQualityProfile = {
      name: "profile1",
      min_format_score: 2,
      qualities: fromConfig,
      quality_sort: "sort",
      upgrade: { allowed: true, until_quality: "HDTV-1080p", until_score: 1000 },
      score_set: "default",
    };

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map<string, MappedTemplates>([
      ["template1", { custom_formats: [{ trash_ids: ["cf1"] }], quality_profiles: [profile] }],
    ]);
    const localTemplates: Map<string, MappedTemplates> = new Map<string, MappedTemplates>();
    const trashTemplates: Map<string, TrashQP> = new Map<string, TrashQP>();

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(localTemplates);
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(trashTemplates));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [
        { template: "unknown", source: "RECYCLARR" },
        { template: "unknown-2", source: "TRASH" },
      ],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(result.config.custom_formats.length).toBe(0);
    expect(result.config.quality_profiles.length).toBe(0);
  });

  test("returns the includes that could not be loaded next to the merged rest", async () => {
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map([["found", { tags: ["from-template"] }]]));
    vi.spyOn(trashGuide, "loadQPFromTrash").mockResolvedValue(new Map());
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockResolvedValue(new Map());
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockResolvedValue(new Map());
    const load = vi.spyOn(urlImporter, "loadTemplateFromUrl").mockResolvedValue(null);
    const url = "https://example.com/unreachable.yml";
    const merge = (include: InputConfigArrInstance["include"]) =>
      mergeConfigsAndTemplates({}, { include, api_key: "test", base_url: "http://sonarr:8989" }, "SONARR");

    try {
      const result = await merge([
        { template: "found" },
        { template: url },
        { template: url },
        { template: "missing-trash", source: "TRASH" },
        { template: "missing-recyclarr", source: "RECYCLARR" },
        { template: "missing-local" },
        // Lenient validation passes unknown sources through.
        { template: "found", source: "LOCAL" as never },
      ]);

      expect(result.config.tags).toEqual(["from-template"]);
      expect([...result.failedIncludes].sort()).toEqual(["found", url, "missing-local", "missing-recyclarr", "missing-trash"].sort());
      expect((await merge([{ template: "found" }])).failedIncludes).toEqual([]);
      expect((await merge(undefined)).failedIncludes).toEqual([]);
    } finally {
      load.mockRestore();
    }
  });

  test("throws on unknown include templates when enforcement is enabled", async () => {
    const envs = env.getEnvs();
    const spy = vi.spyOn(env, "getEnvs").mockReturnValue({
      ...envs,
      CONFIGARR_ENFORCE_CONFIG_VALIDATION: true,
    });

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "unknown", source: "RECYCLARR" }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    try {
      await expect(mergeConfigsAndTemplates({}, inputConfig, "SONARR")).rejects.toThrow(ConfigValidationError);
      await expect(mergeConfigsAndTemplates({}, inputConfig, "SONARR")).rejects.toThrow("No matching 'RECYCLARR' or 'LOCAL' template");
    } finally {
      spy.mockRestore();
    }
  });

  test("throws on preferred_ratio out of range when enforcement is enabled", () => {
    const envs = env.getEnvs();
    const spy = vi.spyOn(env, "getEnvs").mockReturnValue({
      ...envs,
      CONFIGARR_ENFORCE_CONFIG_VALIDATION: true,
    });

    try {
      expect(() =>
        validateMergedConfig({
          custom_formats: [],
          quality_profiles: [],
          quality_definition: { preferred_ratio: 2 },
        }),
      ).toThrow(ConfigValidationError);
      expect(() =>
        validateMergedConfig({
          custom_formats: [],
          quality_profiles: [],
          quality_definition: { preferred_ratio: 2 },
        }),
      ).toThrow("PreferredRatio must be between 0 and 1");
    } finally {
      spy.mockRestore();
    }
  });

  test("drops preferred_ratio out of range when enforcement is off", () => {
    const result = validateMergedConfig({
      custom_formats: [],
      quality_profiles: [],
      quality_definition: { preferred_ratio: 2 },
    });

    expect(result.quality_definition?.preferred_ratio).toBeUndefined();
  });

  describe("remote path validation", () => {
    const validate = (remotePaths: Array<{ host: string; remote_path: string; local_path: string }>) => () =>
      validateMergedConfig({
        custom_formats: [],
        quality_profiles: [],
        download_clients: { remote_paths: remotePaths },
      });

    test("accepts a UNC mapping", () => {
      expect(
        validate([{ host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads" }]),
      ).not.toThrow();
    });

    test("rejects a non-absolute remote_path at config load", () => {
      expect(validate([{ host: "download-client", remote_path: "downloads", local_path: "/data/downloads" }])).toThrow(
        ConfigValidationError,
      );
    });

    test("rejects a UNC path without a share at config load", () => {
      expect(validate([{ host: "download-client", remote_path: String.raw`\\server`, local_path: "/data/downloads" }])).toThrow(
        ConfigValidationError,
      );
      expect(validate([{ host: "download-client", remote_path: "\\\\", local_path: "/data/downloads" }])).toThrow(ConfigValidationError);
    });

    test("accepts a drive-relative path but warns that it is deprecated", () => {
      const warn = vi.spyOn(logger, "warn").mockImplementation(() => {});
      try {
        expect(validate([{ host: "download-client", remote_path: String.raw`C:downloads`, local_path: "/data/downloads" }])).not.toThrow();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining("drive-relative"));
      } finally {
        warn.mockRestore();
      }
    });

    test("treats UNC paths differing only by a trailing separator as duplicates", () => {
      expect(
        validate([
          { host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads" },
          { host: "download-client", remote_path: "\\\\server\\downloads\\", local_path: "/data/downloads2" },
        ]),
      ).toThrow(/Duplicate remote path mapping/);
    });

    test("does not treat mappings on different UNC servers as duplicates", () => {
      expect(
        validate([
          { host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads" },
          { host: "download-client", remote_path: String.raw`\\other\downloads`, local_path: "/data/downloads2" },
        ]),
      ).not.toThrow();
    });

    test("treats a forward-slash UNC path as distinct from a backslash UNC path", () => {
      expect(
        validate([
          { host: "download-client", remote_path: "//server/downloads", local_path: "/data/downloads" },
          { host: "download-client", remote_path: String.raw`\\server\downloads`, local_path: "/data/downloads2" },
        ]),
      ).not.toThrow();
    });
  });

  test("should prioritize config values over template values", async () => {
    const fromConfig: ConfigQualityProfileItem[] = [{ name: "HDTV-1080p", enabled: false }];

    const profile: ConfigQualityProfile = {
      name: "profile1",
      min_format_score: 2,
      qualities: fromConfig,
      quality_sort: "sort",
      upgrade: { allowed: true, until_quality: "HDTV-1080p", until_score: 1000 },
      score_set: "default",
    };

    const profile4 = cloneWithJSON(profile);
    profile4.name = "profile1";
    profile4.min_format_score = 5;

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map<string, MappedTemplates>([
      ["template1", { custom_formats: [{ trash_ids: ["cf1"] }], quality_profiles: [profile] }],
    ]);

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_formats: [{ trash_ids: ["cf4"] }],
      quality_profiles: [profile4],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(result.config.custom_formats.length).toBe(2);
    expect(result.config.quality_profiles.length).toBe(1);
    expect(result.config.quality_profiles[0]!.min_format_score).toBe(5);
  });

  test("should merge same-named quality profiles using a single pass", async () => {
    const fromConfig: ConfigQualityProfileItem[] = [{ name: "HDTV-1080p", enabled: false }];

    const baseProfile: ConfigQualityProfile = {
      name: "profile1",
      min_format_score: 2,
      quality_sizes: [{ quality: "WEBDL-1080p", min: 1, preferred: 60 }],
      qualities: fromConfig,
      quality_sort: "sort",
      upgrade: { allowed: true, until_quality: "HDTV-1080p", until_score: 1000 },
      score_set: "default",
    };

    // Same name, does not touch reset_unmatched_scores
    const profile1: ConfigQualityProfile = cloneWithJSON(baseProfile);
    profile1.min_format_score = 5;
    profile1.quality_sizes = [
      { quality: "WEBDL-1080p", max: 200 },
      { quality: "WEBRip-1080p", preferred: 75 },
    ];

    // Template only profile which carries reset_unmatched_scores
    const templateProfile2: ConfigQualityProfile = {
      ...cloneWithJSON(baseProfile),
      name: "profile2",
      reset_unmatched_scores: { enabled: false, except: ["SDTV"] },
    };

    // Instance only profile with the same name, which drops reset_unmatched_scores entirely
    const profile2: ConfigQualityProfile = cloneWithJSON(templateProfile2);
    delete profile2.reset_unmatched_scores;
    profile2.min_format_score = 7;

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map<string, MappedTemplates>([
      ["template1", { custom_formats: [{ trash_ids: ["cf1"] }], quality_profiles: [baseProfile, templateProfile2] }],
    ]);

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_formats: [{ trash_ids: ["cf4"] }],
      quality_profiles: [profile1, profile2],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(result.config.quality_profiles.length).toBe(2);

    const merged1 = result.config.quality_profiles.find((p) => p.name === "profile1")!;
    expect(merged1.min_format_score).toBe(5);
    expect(merged1.quality_sizes).toEqual([
      { quality: "WEBDL-1080p", min: 1, preferred: 60, max: 200 },
      { quality: "WEBRip-1080p", preferred: 75 },
    ]);
    // Neither side sets `enabled`, so the default of the surviving merge has to win
    expect(merged1.reset_unmatched_scores?.enabled).toBe(true);

    const merged2 = result.config.quality_profiles.find((p) => p.name === "profile2")!;
    expect(merged2.min_format_score).toBe(7);
    expect(merged2.reset_unmatched_scores).toEqual({ enabled: false, except: ["SDTV"] });
  });

  test("should handle recursive includes gracefully (not supported)", async () => {
    const fromConfig: ConfigQualityProfileItem[] = [{ name: "HDTV-1080p", enabled: false }];

    const profile: ConfigQualityProfile = {
      name: "profile1",
      min_format_score: 2,
      qualities: fromConfig,
      quality_sort: "sort",
      upgrade: { allowed: true, until_quality: "HDTV-1080p", until_score: 1000 },
      score_set: "default",
    };

    const profile4 = cloneWithJSON(profile);
    profile4.name = "profile1";
    profile4.min_format_score = 5;

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map<string, MappedTemplates>([
      [
        "template1",
        {
          include: [{ template: "template2", source: "RECYCLARR" }],
        },
      ],
      ["template2", { custom_formats: [{ trash_ids: ["cf1"] }], quality_profiles: [profile] }],
    ]);

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(result.config.custom_formats.length).toBe(0);
    expect(result.config.quality_profiles.length).toBe(0);
  });

  test("should throw error for invalid input configuration", async () => {
    await expect(mergeConfigsAndTemplates({}, null as any, "SONARR")).rejects.toThrow();
  });

  test("should integrate URL templates with config merging", async () => {
    const fromConfig: ConfigQualityProfileItem[] = [{ name: "HDTV-1080p", enabled: false }];

    const profile: ConfigQualityProfile = {
      name: "url-profile",
      min_format_score: 2,
      qualities: fromConfig,
      quality_sort: "sort",
      upgrade: { allowed: true, until_quality: "HDTV-1080p", until_score: 1000 },
      score_set: "default",
    };

    const urlTemplate: MappedTemplates = {
      custom_formats: [{ trash_ids: ["cf-url"], assign_scores_to: [{ name: "url-profile" }] }],
      quality_profiles: [profile],
    };

    mockKyGet.mockResolvedValue({
      text: async () => yaml.stringify(urlTemplate),
    });

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "https://example.com/template.yml" }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(mockKyGet).toHaveBeenCalledWith("https://example.com/template.yml", { timeout: 30000 });
    expect(result.config.custom_formats.length).toBe(1);
    expect(result.config.custom_formats[0]!.trash_ids).toEqual(["cf-url"]);
    expect(result.config.quality_profiles.length).toBe(1);
    expect(result.config.quality_profiles[0]!.name).toBe("url-profile");
  });

  test("should integrate TRASH URL templates with config merging", async () => {
    const trashTemplate: TrashQP = {
      trash_id: "test-trash-id",
      name: "TRASH Profile",
      trash_score_set: "default",
      upgradeAllowed: true,
      cutoff: "HDTV-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 1000,
      items: [{ name: "HDTV-1080p", allowed: true }],
      formatItems: {},
    };

    mockKyGet.mockResolvedValue({
      text: async () => JSON.stringify(trashTemplate),
    });

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "https://example.com/trash-template.json", source: "TRASH" }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");

    expect(mockKyGet).toHaveBeenCalledWith("https://example.com/trash-template.json", { timeout: 30000 });
    expect(result.config.quality_profiles.length).toBe(1);
    expect(result.config.quality_profiles[0]!.name).toBe("TRASH Profile");
  });

  test("should allow disabling auto-load of default optional CFs per instance", async () => {
    const trashTemplate: TrashQP = {
      trash_id: "test-trash-id",
      name: "TRASH Profile",
      trash_score_set: "default",
      upgradeAllowed: true,
      cutoff: "HDTV-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 1000,
      items: [{ name: "HDTV-1080p", allowed: true }],
      formatItems: {},
    };

    const groupRequired = { name: "cf-required", trash_id: "cf-required", required: true };
    const groupOptionalDefault = { name: "cf-optional-default", trash_id: "cf-optional-default", required: false, default: true };

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map([["trash-template", trashTemplate]])));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(
        new Map([
          [
            "group1",
            {
              name: "group1",
              trash_id: "group1",
              default: "true",
              custom_formats: [groupRequired, groupOptionalDefault],
              quality_profiles: { include: { "TRASH Profile": "test-trash-id" } },
            },
          ],
        ]),
      ),
    );

    const enabledInput: InputConfigArrInstance = {
      include: [{ template: "trash-template", source: "TRASH" }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const disabledInput: InputConfigArrInstance = {
      ...enabledInput,
      trash_cfgroup_config: { include_optional: false },
    };

    const enabledResult = await mergeConfigsAndTemplates({}, enabledInput, "SONARR");
    const disabledResult = await mergeConfigsAndTemplates({}, disabledInput, "SONARR");

    const enabledIds = enabledResult.config.custom_formats.flatMap((cf) => cf.trash_ids || []);
    const disabledIds = disabledResult.config.custom_formats.flatMap((cf) => cf.trash_ids || []);

    expect(enabledIds).toContain("cf-required");
    expect(enabledIds).toContain("cf-optional-default");
    expect(disabledIds).toContain("cf-required");
    expect(disabledIds).not.toContain("cf-optional-default");
  });

  test("should apply include-level TRASH CF-group overrides", async () => {
    const trashTemplate: TrashQP = {
      trash_id: "test-trash-id",
      name: "TRASH Profile",
      trash_score_set: "default",
      upgradeAllowed: true,
      cutoff: "HDTV-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 1000,
      items: [{ name: "HDTV-1080p", allowed: true }],
      formatItems: {},
    };

    const groupRequired = { name: "cf-required", trash_id: "cf-required", required: true };
    const groupOptionalDefault = { name: "cf-optional-default", trash_id: "cf-optional-default", required: false, default: true };
    const groupOptional = { name: "cf-optional", trash_id: "cf-optional", required: false };

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map([["trash-template", trashTemplate]])));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(
        new Map([
          [
            "group1",
            {
              name: "group1",
              trash_id: "group1",
              default: "true",
              custom_formats: [groupRequired, groupOptionalDefault, groupOptional],
              quality_profiles: { include: { "TRASH Profile": "test-trash-id" } },
            },
          ],
        ]),
      ),
    );

    const inputConfig: InputConfigArrInstance = {
      include: [
        {
          template: "trash-template",
          source: "TRASH",
          trash_cfgroup_include_unrequired: true,
          trash_cfgroup_include_cfs: [{ id: "cf-required" }, { id: "cf-optional" }],
          trash_cfgroup_exclude_cfs: [{ id: "cf-required" }],
        },
      ],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    const ids = result.config.custom_formats.flatMap((cf) => cf.trash_ids || []);
    expect(ids).toContain("cf-optional");
    expect(ids).not.toContain("cf-required");
    expect(ids).toContain("cf-optional-default");
  });

  test("should auto-detect QD JSON from TRASH URL and apply it to quality_definition", async () => {
    const qdTemplate: TrashQualityDefinition = {
      trash_id: "aed34b9f60ee115dfa7918b742336277",
      type: "movie",
      qualities: [
        { quality: "HDTV-720p", min: 10, preferred: 50, max: 67 },
        { quality: "Bluray-1080p", min: 17, preferred: 140, max: 400 },
      ],
    };

    mockKyGet.mockResolvedValue({
      text: async () => JSON.stringify(qdTemplate),
    });

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "https://example.com/quality-size.json", source: "TRASH" }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://radarr:7878",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "RADARR");

    expect(mockKyGet).toHaveBeenCalledWith("https://example.com/quality-size.json", { timeout: 30000 });
    expect(result.config.quality_definition).toBeDefined();
    expect(result.config.quality_definition?.qualities).toHaveLength(2);
    expect(result.config.quality_definition?.qualities?.[0]?.quality).toBe("HDTV-720p");
    expect(result.config.quality_definition?.qualities?.[1]?.quality).toBe("Bluray-1080p");
  });

  test("should resolve a TRaSH profile definition URL independent of include order", async () => {
    const trashId = "bef99584217af744e404ed44a33af589";
    const profileUrl = "https://example.com/profile.json";
    const qualityDefinitionUrl = "https://example.com/quality-size.json";
    const profile: TrashQP = {
      trash_id: "profile-id",
      name: "Series",
      trash_quality_definition: { series: trashId },
      upgradeAllowed: true,
      cutoff: "HDTV-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 1000,
      items: [{ name: "HDTV-1080p", allowed: true }],
      formatItems: {},
    };
    const definition: TrashQualityDefinition = {
      trash_id: trashId,
      type: "series",
      qualities: [{ quality: "HDTV-1080p", min: 10, preferred: 50, max: 90 }],
    };

    mockKyGet.mockImplementation((url: string) => ({
      text: async () => JSON.stringify(url === profileUrl ? profile : definition),
    }));

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [
        { template: profileUrl, source: "TRASH" },
        { template: qualityDefinitionUrl, source: "TRASH" },
      ],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR", { supportsProfileQualitySizes: true });

    expect(result.config.quality_profiles[0]?.quality_sizes).toEqual([{ quality: "HDTV-1080p", min: 10, preferred: 50, max: 90 }]);
  });

  test("should auto-detect QD JSON from TRASH URL and apply preferred_ratio", async () => {
    const qdTemplate: TrashQualityDefinition = {
      trash_id: "aed34b9f60ee115dfa7918b742336277",
      type: "movie",
      qualities: [{ quality: "Bluray-1080p", min: 0, preferred: 100, max: 400 }],
    };

    mockKyGet.mockResolvedValue({
      text: async () => JSON.stringify(qdTemplate),
    });

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "https://example.com/quality-size.json", source: "TRASH", preferred_ratio: 0.5 }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://radarr:7878",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "RADARR");

    expect(result.config.quality_definition).toBeDefined();
    expect(result.config.quality_definition?.qualities).toHaveLength(1);
    // preferred should be interpolated at ratio=0.5: min + (pref - min) * (0.5/0.5) = 0 + (100-0)*1 = 100
    expect(result.config.quality_definition?.qualities?.[0]?.preferred).toBe(100);
  });

  test("should auto-detect QD from named TRASH include and apply it to quality_definition", async () => {
    const trashId = "aed34b9f60ee115dfa7918b742336277";
    const qdTemplate: TrashQualityDefinition = {
      trash_id: trashId,
      type: "movie",
      qualities: [
        { quality: "HDTV-720p", min: 10, preferred: 50, max: 67 },
        { quality: "Bluray-1080p", min: 17, preferred: 140, max: 400 },
      ],
    };

    const trashQDMap: Map<string, TrashQualityDefinition> = new Map([[trashId, qdTemplate]]);

    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(Promise.resolve(trashQDMap));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: trashId.toUpperCase(), source: "TRASH", preferred_ratio: 0.5 }],
      custom_formats: [],
      quality_profiles: [],
      api_key: "test",
      base_url: "http://radarr:7878",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "RADARR");

    expect(result.config.quality_definition).toBeDefined();
    expect(result.config.quality_definition?.qualities).toHaveLength(2);
    expect(result.config.quality_definition?.qualities?.[0]?.quality).toBe("HDTV-720p");
    expect(result.config.quality_definition?.qualities?.[1]?.quality).toBe("Bluray-1080p");
  });
});

const dummyProfile = {
  name: "profile",
  min_format_score: 0,
  qualities: [],
  quality_sort: "sort",
  upgrade: { allowed: true, until_quality: "HDTV-1080p", until_score: 1000 },
  score_set: "default" as keyof import("./types/trashguide.types").TrashScores,
};

describe("custom_formats ordering", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  test("should order: includes -> customFormatGroups (from include) -> customFormatGroups (from instance) -> direct custom_formats", async () => {
    // Mock template with custom_formats and custom_format_groups
    const templateCF = { trash_ids: ["cf-template"] };
    const groupCF = { name: "cf-group", trash_id: "cf-group", required: true };
    const groupCF2 = { name: "cf-group2", trash_id: "cf-group2", required: true };
    const directCF = { trash_ids: ["cf-direct"] };

    const templateWithGroup = {
      custom_formats: [templateCF],
      custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile" }] }],
    };

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", templateWithGroup]]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(
        new Map([
          ["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF] }],
          ["group2", { name: "group2", trash_id: "group2", custom_formats: [groupCF2] }],
        ]),
      ),
    );

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_format_groups: [{ trash_guide: [{ id: "group2" }], assign_scores_to: [{ name: "profile" }] }],
      custom_formats: [directCF],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    const ids = result.config.custom_formats.map((cf) => cf.trash_ids?.[0]).filter(Boolean);
    expect(ids).toEqual(["cf-group", "cf-template", "cf-group2", "cf-direct"]); // updated order: group first
  });

  test("should handle empty customFormatGroups gracefully", async () => {
    const templateCF = { trash_ids: ["cf-template"] };
    const directCF = { trash_ids: ["cf-direct"] };
    const templateWithNoGroup = { custom_formats: [templateCF] };
    const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", templateWithNoGroup]]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_format_groups: [],
      custom_formats: [directCF],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };
    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    const ids = result.config.custom_formats.map((cf) => cf.trash_ids?.[0]).filter(Boolean);
    expect(ids).toEqual(["cf-template", "cf-direct"]);
  });

  test("should handle only customFormatGroups", async () => {
    const groupCF = { name: "cf-group", trash_id: "cf-group", required: true };
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF] }]])),
    );
    const inputConfig: InputConfigArrInstance = {
      include: [],
      custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile" }] }],
      custom_formats: [],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };
    const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    const ids = result.config.custom_formats.map((cf) => cf.trash_ids?.[0]).filter(Boolean);
    expect(ids).toEqual(["cf-group"]);
  });

  test("should merge ui_config from instance config into merged config", async () => {
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());

    const uiConfig = { theme: "dark", firstDayOfWeek: 0 };

    const inputConfig: InputConfigArrInstance = {
      quality_profiles: [],
      ui_config: uiConfig,
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    const result = await mergeConfigsAndTemplates({}, inputConfig, "LIDARR");

    expect(result.config.ui_config).toEqual(uiConfig);
  });

  test("should propagate silenceRequiredCfGroupExclusionWarnings to include and instance custom_format_groups", async () => {
    const loggerWarnSpy = vi.spyOn(logger, "warn");

    const groupCFRequired = { name: "cf-group-required", trash_id: "cf-group-required", required: true };
    const templateWithGroup: MappedTemplates = {
      custom_format_groups: [
        {
          trash_guide: [{ id: "group1", exclude: [{ id: "cf-group-required" }] }],
          assign_scores_to: [{ name: "profile" }],
        },
      ],
    };

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", templateWithGroup]]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCFRequired] }]])),
    );

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_format_groups: [
        { trash_guide: [{ id: "group1", exclude: [{ id: "cf-group-required" }] }], assign_scores_to: [{ name: "profile" }] },
      ],
      custom_formats: [],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    await mergeConfigsAndTemplates({ silenceRequiredCfGroupExclusionWarnings: true }, inputConfig, "SONARR");

    const requiredExclusionWarnCalls = loggerWarnSpy.mock.calls.filter((call) => String(call[0]).includes("exclude removes required CF"));
    expect(requiredExclusionWarnCalls).toHaveLength(0);
  });

  test("should overwrite custom format scores in correct order (in template overwrite, group)", async () => {
    const testCF1ProfileAssignment: NonNullable<InputConfigCustomFormat["assign_scores_to"]>[number] = {
      name: "profile",
      score: 1,
    };
    const testCF1: InputConfigCustomFormat = { trash_ids: ["test-cf"], assign_scores_to: [testCF1ProfileAssignment] };

    const template1: MappedTemplates = {
      custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile" }] }],
    };
    const groupCF1 = { name: "test-cf", trash_id: "test-cf", required: true };
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF1] }]])),
    );

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", template1]]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_format_groups: [],
      custom_formats: [],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    let result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    let cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(undefined); // should be 0 from template1

    template1.custom_formats = [testCF1];
    result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(1); // should be 0 from template1
  });

  test("should overwrite custom format scores in correct order (in template overwrite)", async () => {
    const testCF1ProfileAssignment: NonNullable<InputConfigCustomFormat["assign_scores_to"]>[number] = {
      name: "profile",
      score: undefined,
    };
    const testCF1: InputConfigCustomFormat = { trash_ids: ["test-cf"], assign_scores_to: [testCF1ProfileAssignment] };

    const template1: MappedTemplates = {
      custom_formats: [testCF1],
      custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile" }] }],
    };
    const groupCF1 = { name: "test-cf", trash_id: "test-cf", required: true };
    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF1] }]])),
    );

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", template1]]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_format_groups: [],
      custom_formats: [],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    let result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    let cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(undefined); // should be 0 from template1

    testCF1ProfileAssignment.score = 1; // overwrite score to 1
    result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(1); // should be 0 from template1
  });

  test("should overwrite custom format scores in correct order (in template -> template overwrite) [not supported yet]", async () => {
    const testCF1ProfileAssignment: NonNullable<InputConfigCustomFormat["assign_scores_to"]>[number] = {
      name: "profile",
      score: 2,
    };
    const testCF2ProfileAssignment: NonNullable<InputConfigCustomFormat["assign_scores_to"]>[number] = {
      name: "profile",
      score: 1,
    };
    const testCF1: InputConfigCustomFormat = { trash_ids: ["test-cf"], assign_scores_to: [testCF1ProfileAssignment] };
    const testCF2: InputConfigCustomFormat = { trash_ids: ["test-cf"], assign_scores_to: [testCF2ProfileAssignment] };

    const template1: MappedTemplates = { include: [{ template: "template2", source: "RECYCLARR" }] };
    const template2: MappedTemplates = { custom_formats: [testCF2] };
    const groupCF1 = { name: "test-cf", trash_id: "test-cf", required: true };

    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF1] }]])),
    );

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map([
      ["template1", template1],
      ["template2", template2],
    ]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_format_groups: [],
      custom_formats: [],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    let result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    let cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(undefined); // should be 1 if recursive implemented someday

    template1.custom_formats = [testCF1];
    result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(2);
  });

  test("should overwrite custom format scores in correct order (instance over template)", async () => {
    const testCF1ProfileAssignment: NonNullable<InputConfigCustomFormat["assign_scores_to"]>[number] = {
      name: "profile",
      score: 1,
    };
    const testCF2ProfileAssignment: NonNullable<InputConfigCustomFormat["assign_scores_to"]>[number] = {
      name: "profile",
      score: 2,
    };
    const testCF1: InputConfigCustomFormat = { trash_ids: ["test-cf"], assign_scores_to: [testCF1ProfileAssignment] };
    const testCF2: InputConfigCustomFormat = { trash_ids: ["test-cf"], assign_scores_to: [testCF2ProfileAssignment] };

    const template1: MappedTemplates = {
      custom_formats: [testCF1],
      custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile" }] }],
    };

    const groupCF1 = { name: "test-cf", trash_id: "test-cf", required: true };

    vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
      Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF1] }]])),
    );

    const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", template1]]);
    vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
    vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
    vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

    const inputConfig: InputConfigArrInstance = {
      include: [{ template: "template1", source: "RECYCLARR" }],
      custom_format_groups: [],
      custom_formats: [],
      quality_profiles: [dummyProfile],
      api_key: "test",
      base_url: "http://sonarr:8989",
    };

    let result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    let cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(1);

    // Group does not overwrite scores
    inputConfig.custom_format_groups = [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile" }] }];
    result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(1);

    inputConfig.custom_formats = [testCF2]; // overwrite with instance config
    result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
    cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
    expect(cf?.assign_scores_to?.[0]?.score).toBe(2);
  });

  describe("use_default_score flag", () => {
    test("should reset group score to default with use_default_score: true", async () => {
      // Scenario: Group sets score 0, instance CF uses use_default_score: true to reset to default
      const groupCF1 = { name: "test-cf", trash_id: "test-cf", required: true };
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
        Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF1] }]])),
      );

      const recyclarrTemplates: Map<string, MappedTemplates> = new Map();
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const inputConfig: InputConfigArrInstance = {
        include: [],
        custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile", score: 0 }] }],
        custom_formats: [{ trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", use_default_score: true }] }],
        quality_profiles: [dummyProfile],
        api_key: "test",
        base_url: "http://sonarr:8989",
      };

      const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
      const cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
      expect(cf?.assign_scores_to?.[0]?.use_default_score).toBe(true);
      expect(cf?.assign_scores_to?.[0]?.score).toBeUndefined();
    });

    test("should reset template score to default with use_default_score: true", async () => {
      // Scenario: Template sets score 10, instance CF uses use_default_score: true to reset to default
      const templateCF: InputConfigCustomFormat = {
        trash_ids: ["test-cf"],
        assign_scores_to: [{ name: "profile", score: 10 }],
      };
      const template1: MappedTemplates = { custom_formats: [templateCF] };

      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
      const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", template1]]);
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const inputConfig: InputConfigArrInstance = {
        include: [{ template: "template1", source: "RECYCLARR" }],
        custom_format_groups: [],
        custom_formats: [{ trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", use_default_score: true }] }],
        quality_profiles: [dummyProfile],
        api_key: "test",
        base_url: "http://sonarr:8989",
      };

      const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
      const cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
      expect(cf?.assign_scores_to?.[0]?.use_default_score).toBe(true);
    });

    test("should prefer use_default_score: true over explicit score in same entry", async () => {
      // When both use_default_score: true and score are set, use_default_score takes precedence
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const inputConfig: InputConfigArrInstance = {
        include: [],
        custom_format_groups: [],
        custom_formats: [
          {
            trash_ids: ["test-cf"],
            assign_scores_to: [{ name: "profile", score: 100, use_default_score: true }],
          },
        ],
        quality_profiles: [dummyProfile],
        api_key: "test",
        base_url: "http://sonarr:8989",
      };

      const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
      const cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
      expect(cf?.assign_scores_to?.[0]?.use_default_score).toBe(true);
      // Score should be undefined when use_default_score is true
      expect(cf?.assign_scores_to?.[0]?.score).toBeUndefined();
    });

    test("should not override score without use_default_score flag", async () => {
      // Scenario: Group sets score 0, instance CF without use_default_score keeps score 0
      const groupCF1 = { name: "test-cf", trash_id: "test-cf", required: true };
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
        Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF1] }]])),
      );

      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const inputConfig: InputConfigArrInstance = {
        include: [],
        custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile", score: 0 }] }],
        custom_formats: [{ trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile" }] }], // no score, no flag
        quality_profiles: [dummyProfile],
        api_key: "test",
        base_url: "http://sonarr:8989",
      };

      const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
      const cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
      // Without use_default_score, the group's score 0 should be kept
      expect(cf?.assign_scores_to?.[0]?.score).toBe(0);
      expect(cf?.assign_scores_to?.[0]?.use_default_score).toBeFalsy();
    });

    test("should allow explicit score to override use_default_score from earlier", async () => {
      // Scenario: First entry has use_default_score: true, later entry has explicit score
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const inputConfig: InputConfigArrInstance = {
        include: [],
        custom_format_groups: [],
        custom_formats: [
          { trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", use_default_score: true }] },
          { trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", score: 50 }] },
        ],
        quality_profiles: [dummyProfile],
        api_key: "test",
        base_url: "http://sonarr:8989",
      };

      const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
      const cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
      // Later explicit score should override use_default_score
      expect(cf?.assign_scores_to?.[0]?.score).toBe(50);
      expect(cf?.assign_scores_to?.[0]?.use_default_score).toBe(false);
    });

    test("complex scenario: template + group + instance with use_default_score", async () => {
      // Scenario: Template sets score 10, group sets score 0, instance uses use_default_score
      const groupCF1 = { name: "test-cf", trash_id: "test-cf", required: true };
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(
        Promise.resolve(new Map([["group1", { name: "group1", trash_id: "group1", custom_formats: [groupCF1] }]])),
      );

      const templateCF: InputConfigCustomFormat = {
        trash_ids: ["test-cf"],
        assign_scores_to: [{ name: "profile", score: 10 }],
      };
      const template1: MappedTemplates = {
        custom_formats: [templateCF],
        custom_format_groups: [{ trash_guide: [{ id: "group1" }], assign_scores_to: [{ name: "profile" }] }],
      };

      const recyclarrTemplates: Map<string, MappedTemplates> = new Map([["template1", template1]]);
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(recyclarrTemplates);
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const inputConfig: InputConfigArrInstance = {
        include: [{ template: "template1", source: "RECYCLARR" }],
        custom_format_groups: [],
        custom_formats: [{ trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", use_default_score: true }] }],
        quality_profiles: [dummyProfile],
        api_key: "test",
        base_url: "http://sonarr:8989",
      };

      const result = await mergeConfigsAndTemplates({}, inputConfig, "SONARR");
      const cf = result.config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"));
      // use_default_score: true should reset to default, overriding all previous scores
      expect(cf?.assign_scores_to?.[0]?.use_default_score).toBe(true);
      expect(cf?.assign_scores_to?.[0]?.score).toBeUndefined();
    });
  });

  describe("cloneQualityProfiles score assignments", () => {
    const mergeWithClone = async (
      customFormats: InputConfigCustomFormat[],
      cloneQualityProfiles: InputConfigArrInstance["cloneQualityProfiles"] = [{ from: "profile", to: "clone" }],
    ) => {
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map());
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const { config } = await mergeConfigsAndTemplates(
        {},
        {
          custom_formats: customFormats,
          quality_profiles: [dummyProfile],
          cloneQualityProfiles,
          api_key: "test",
          base_url: "http://sonarr:8989",
        },
        "SONARR",
      );
      return new Map(config.custom_formats[0]?.assign_scores_to?.map((assignment) => [assignment.name, assignment]));
    };

    test("should copy the score of the source profile", async () => {
      const scores = await mergeWithClone([{ trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", score: 10 }] }]);

      expect(scores.get("profile")?.score).toBe(10);
      expect(scores.get("clone")?.score).toBe(10);
    });

    test("should keep a score set for the clone next to the source profile", async () => {
      const scores = await mergeWithClone([
        {
          trash_ids: ["test-cf"],
          assign_scores_to: [
            { name: "profile", score: 10 },
            { name: "clone", score: 50 },
          ],
        },
      ]);

      expect(scores.get("profile")?.score).toBe(10);
      expect(scores.get("clone")?.score).toBe(50);
    });

    test("should use the score of the last source when two sources share a clone", async () => {
      const assign_scores_to = [
        { name: "profile", score: 10 },
        { name: "other", score: 20 },
      ];
      const clones = [
        { from: "profile", to: "clone" },
        { from: "other", to: "clone" },
      ];

      const inherited = await mergeWithClone([{ trash_ids: ["test-cf"], assign_scores_to }], clones);
      expect(inherited.get("clone")?.score).toBe(20);

      const overridden = await mergeWithClone(
        [{ trash_ids: ["test-cf"], assign_scores_to: [{ name: "clone", score: 50 }, ...assign_scores_to] }],
        clones,
      );
      expect(overridden.get("clone")?.score).toBe(50);
    });

    test("should copy use_default_score of the source profile", async () => {
      const scores = await mergeWithClone([
        { trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", score: 10 }] },
        { trash_ids: ["test-cf"], assign_scores_to: [{ name: "profile", use_default_score: true }] },
      ]);

      expect(scores.get("profile")).toMatchObject({ score: undefined, use_default_score: true });
      expect(scores.get("clone")).toMatchObject({ score: undefined, use_default_score: true });
    });
  });

  describe("cloneQualityProfiles", () => {
    type CloneInstance = Pick<
      InputConfigArrInstance,
      "cloneQualityProfiles" | "renameQualityProfiles" | "custom_formats" | "quality_profiles"
    >;

    const source = { ...dummyProfile, name: "source", min_format_score: 1 };
    const assign = (name: string, score?: number) => ({ trash_ids: ["test-cf"], assign_scores_to: [{ name, score }] });

    const merge = async (instance: CloneInstance, template?: MappedTemplates) => {
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map()));
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map());
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map(template ? [["template", template]] : []));
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map()));

      const { config } = await mergeConfigsAndTemplates(
        {},
        { ...instance, include: template ? [{ template: "template" }] : [], api_key: "test", base_url: "http://sonarr:8989" },
        "SONARR",
      );
      const scores = config.custom_formats.find((cf) => cf.trash_ids?.includes("test-cf"))?.assign_scores_to ?? [];
      return {
        profile: (name: string) => config.quality_profiles.find((profile) => profile.name === name),
        score: (name: string) => scores.find((assignment) => assignment.name === name)?.score,
      };
    };

    test.each([
      { order: "after", reverse: false },
      { order: "before", reverse: true },
    ])("keeps the clone's own settings when they stand $order those of the source", async ({ reverse }) => {
      const quality_profiles = [
        { name: "source", min_format_score: 3 },
        { name: "clone", min_format_score: 200 },
      ];
      const custom_formats = [assign("source", 80), assign("clone", -500)];

      const merged = await merge(
        {
          cloneQualityProfiles: [{ from: "source", to: "clone" }],
          quality_profiles: reverse ? quality_profiles.toReversed() : quality_profiles,
          custom_formats: reverse ? custom_formats.toReversed() : custom_formats,
        },
        { quality_profiles: [source], custom_formats: [assign("source", 100)] },
      );

      expect(merged.profile("source")?.min_format_score).toBe(3);
      expect(merged.profile("clone")?.min_format_score).toBe(200);
      expect(merged.profile("clone")?.qualities).toEqual(source.qualities);
      expect(merged.score("source")).toBe(80);
      expect(merged.score("clone")).toBe(-500);
    });

    test("follows instance settings of the source and allows opting out with score 0", async () => {
      const clone = { cloneQualityProfiles: [{ from: "source", to: "clone" }], quality_profiles: [source] };

      const inherited = await merge({ ...clone, custom_formats: [assign("source", 25)] });
      expect(inherited.score("clone")).toBe(25);

      const optedOut = await merge({ ...clone, custom_formats: [assign("clone", 0), assign("source", 25)] });
      expect(optedOut.score("clone")).toBe(0);
      expect(optedOut.score("source")).toBe(25);
    });

    test.each([
      { order: "listed", reverse: false },
      { order: "reversed", reverse: true },
    ])("clones a clone in $order order", async ({ reverse }) => {
      const clones = [
        { from: "source", to: "clone" },
        { from: "clone", to: "clone-of-clone" },
      ];
      const merged = await merge({
        cloneQualityProfiles: reverse ? clones.toReversed() : clones,
        quality_profiles: [{ name: "clone", min_format_score: 7 }, source],
        custom_formats: [assign("clone", -500), assign("source", 10)],
      });

      expect(merged.profile("clone-of-clone")).toMatchObject({ min_format_score: 7, qualities: source.qualities });
      expect(merged.score("clone-of-clone")).toBe(-500);
      expect(merged.score("source")).toBe(10);
    });

    test("runs after renameQualityProfiles", async () => {
      const merged = await merge({
        renameQualityProfiles: [{ from: "source", to: "renamed" }],
        cloneQualityProfiles: [{ from: "renamed", to: "clone" }],
        quality_profiles: [source],
        custom_formats: [assign("source", 10)],
      });

      expect(merged.profile("source")).toBeUndefined();
      expect(merged.profile("clone")?.qualities).toEqual(source.qualities);
      expect(merged.score("clone")).toBe(10);
    });

    test("does not reset scores of a clone when the source disables it", async () => {
      const merged = await merge({
        cloneQualityProfiles: [{ from: "source", to: "clone" }],
        quality_profiles: [
          { name: "clone", min_format_score: 2 },
          { name: "clone", language: "Any" },
          { ...source, reset_unmatched_scores: { enabled: false } },
        ],
      });

      expect(merged.profile("clone")).toMatchObject({ min_format_score: 2, language: "Any", reset_unmatched_scores: { enabled: false } });
    });
  });

  describe("include rename", () => {
    const trashProfile = {
      trash_id: "trash-web",
      name: "WEB-1080p",
      trash_score_set: "sqp-1-1080p",
      upgradeAllowed: true,
      cutoff: "WEB 1080p",
      minFormatScore: 0,
      cutoffFormatScore: 10000,
      language: "Original",
      items: [{ name: "WEB 1080p", allowed: true, items: ["WEBDL-1080p"] }],
      formatItems: { CF: "cf-profile" },
    } satisfies TrashQP;
    const cfGroup = {
      name: "group",
      trash_id: "group",
      default: "true",
      custom_formats: [{ name: "CF group", trash_id: "cf-group", required: true }],
      quality_profiles: { include: { "WEB-1080p": "trash-web" } },
    };

    const merge = async (
      instance: Pick<InputConfigArrInstance, "include" | "custom_formats" | "cloneQualityProfiles">,
      templates: Record<string, MappedTemplates> = {},
      localTemplates: Record<string, MappedTemplates> = {},
    ) => {
      vi.spyOn(trashGuide, "loadTrashCustomFormatGroups").mockReturnValue(Promise.resolve(new Map([["group", cfGroup]])));
      vi.spyOn(trashGuide, "loadAllQDsFromTrash").mockReturnValue(
        Promise.resolve(new Map([["qd", { trash_id: "qd", type: "series", qualities: [] }]])),
      );
      vi.spyOn(trashGuide, "loadQPFromTrash").mockReturnValue(Promise.resolve(new Map([["trash-web", trashProfile]])));
      vi.spyOn(reclarrImporter, "loadRecyclarrTemplates").mockReturnValue(new Map(Object.entries(templates)));
      vi.spyOn(localImporter, "loadLocalRecyclarrTemplate").mockReturnValue(new Map(Object.entries(localTemplates)));

      const { config } = await mergeConfigsAndTemplates({}, { ...instance, api_key: "test", base_url: "http://sonarr:8989" }, "SONARR");
      return {
        config,
        profiles: config.quality_profiles,
        scores: Object.fromEntries(
          config.custom_formats.map((cf) => [
            cf.trash_ids?.join(),
            Object.fromEntries((cf.assign_scores_to ?? []).map(({ name, score }) => [name, score])),
          ]),
        ),
      };
    };

    test("creates independent profiles from one TRaSH profile", async () => {
      const { profiles, scores } = await merge({
        include: [
          { template: "trash-web", source: "TRASH", rename: "Main" },
          { template: "trash-web", source: "TRASH", rename: "Kids" },
        ],
        custom_formats: [
          { trash_ids: ["cf-extra"], assign_scores_to: [{ name: "Main", score: 25 }] },
          { trash_ids: ["cf-group"], assign_scores_to: [{ name: "Kids", score: -5 }] },
        ],
      });

      expect(profiles.map(({ name, score_set }) => ({ name, score_set }))).toEqual([
        { name: "Main", score_set: "sqp-1-1080p" },
        { name: "Kids", score_set: "sqp-1-1080p" },
      ]);
      // Strict: a score left on the original name, or a missing assignment, would otherwise look the same as undefined.
      expect(scores).toStrictEqual({
        "cf-profile": { Main: undefined, Kids: undefined },
        "cf-group": { Main: undefined, Kids: -5 },
        "cf-extra": { Main: 25 },
      });
    });

    test("renames templates that keep profile and scores in separate files, and can be cloned", async () => {
      const templates: Record<string, MappedTemplates> = {
        profile: { quality_profiles: [{ ...dummyProfile, name: "WEB" }] },
        scores: { custom_formats: [{ trash_ids: ["cf"], assign_scores_to: [{ name: "WEB", score: 10 }] }] },
      };

      const { profiles, scores } = await merge(
        {
          include: ["Main", "Kids"].flatMap((rename) => Object.keys(templates).map((template) => ({ template, rename }))),
          cloneQualityProfiles: [{ from: "Kids", to: "Clone" }],
        },
        templates,
      );

      expect(profiles.map((p) => p.name)).toEqual(["Main", "Kids", "Clone"]);
      expect(scores).toEqual({ cf: { Main: 10, Kids: 10, Clone: 10 } });
    });

    test.each(["recyclarr", "local", "url"])("renames a %s template", async (source) => {
      const template: MappedTemplates = {
        quality_profiles: [{ ...dummyProfile, name: "WEB" }],
        custom_formats: [{ trash_ids: ["cf"], assign_scores_to: [{ name: "WEB", score: 10 }] }],
      };
      vi.spyOn(urlImporter, "loadTemplateFromUrl").mockResolvedValue(template);
      const name = source === "url" ? "https://example.com/web.yml" : "web";

      const { profiles, scores } = await merge(
        { include: [{ template: name, rename: "Main" }] },
        source === "recyclarr" ? { web: template } : {},
        source === "local" ? { web: template } : {},
      );

      expect(profiles.map((p) => p.name)).toEqual(["Main"]);
      expect(scores).toStrictEqual({ cf: { Main: 10 } });
    });

    test("takes settings other than profiles and scores only once from a repeated template", async () => {
      const shared: MappedTemplates = {
        quality_profiles: [{ ...dummyProfile, name: "WEB" }],
        download_clients: {
          data: [{ name: "qbit", type: "qbittorrent" }],
          remote_paths: [{ host: "h", remote_path: "/a", local_path: "/b" }],
        },
        metadata_profiles: [{ name: "MP" }],
      };

      const { profiles, config } = await merge(
        {
          include: [
            { template: "shared", rename: "Main" },
            { template: "shared", rename: "Kids" },
          ],
        },
        { shared },
      );

      expect(profiles.map((p) => p.name)).toEqual(["Main", "Kids"]);
      expect(config.download_clients?.data).toHaveLength(1);
      expect(config.download_clients?.remote_paths).toHaveLength(1);
      expect(config.metadata_profiles).toHaveLength(1);
    });

    test("shares one download between all includes of a URL", async () => {
      const template = { quality_profiles: [{ ...dummyProfile, name: "WEB" }], metadata_profiles: [{ name: "MP" }] };
      const url = "https://example.com/web.yml";
      const include = [
        { template: url, rename: "Main" },
        { template: url, rename: "Kids" },
      ];
      const load = vi.spyOn(urlImporter, "loadTemplateFromUrl").mockResolvedValueOnce(template).mockResolvedValue(null);

      const { profiles, config } = await merge({ include });
      expect(profiles.map((p) => p.name)).toEqual(["Main", "Kids"]);
      expect(config.metadata_profiles).toEqual([{ name: "MP" }]);
      expect(load).toHaveBeenCalledTimes(1);

      // A later include tries again after a failed download, and the result counts for all of them.
      load.mockReset().mockResolvedValueOnce(null).mockResolvedValue(template);
      expect((await merge({ include })).profiles.map((p) => p.name)).toEqual(["Main", "Kids"]);

      load.mockReset().mockResolvedValue(null);
      expect((await merge({ include })).profiles).toEqual([]);
    });

    test("lets the last include win when a template is repeated without rename", async () => {
      const { config } = await merge(
        { include: [{ template: "a" }, { template: "b" }, { template: "a" }] },
        { a: { media_management: { recycleBin: "/a" } }, b: { media_management: { recycleBin: "/b" } } },
      );

      expect(config.media_management).toEqual({ recycleBin: "/a" });
    });

    test("rejects includes without exactly one profile", async () => {
      const several = { quality_profiles: [dummyProfile, { ...dummyProfile, name: "other" }] };

      await expect(merge({ include: [{ template: "several", rename: "Main" }] }, { several })).rejects.toThrow(
        "Include 'several' cannot be renamed to 'Main'",
      );
      await expect(merge({ include: [{ template: "qd", source: "TRASH", rename: "Main" }] })).rejects.toThrow("found none");
    });

    test("is kept when the config is loaded", () => {
      const instance = { base_url: "http://sonarr", api_key: "test", include: [{ template: "a", rename: "Main" }] };

      expect(transformConfig({ sonarr: { instance } }).sonarr?.instance?.include?.[0]?.rename).toBe("Main");
    });
  });

  describe("CONFIGARR_ENABLE_MERGE (YAML merge keys)", () => {
    const configLocation = "/config/config.yml";

    beforeEach(() => {
      mockExistsSync.mockReturnValue(true);
    });

    // `getConfig` memoizes into a module level variable, so every case needs a fresh module graph.
    const loadConfig = async (enableMerge: boolean, configYaml: string) => {
      vi.resetModules();

      const envModule = await import("./env");
      vi.spyOn(envModule, "getHelpers").mockReturnValue({
        configLocation,
        secretLocation: "/config/secrets.yml",
        repoPath: "/repos",
        enableMerge,
      });
      // These cases are about merge-key handling, not about validation strictness. Without this the
      // unmerged fixture - which by design lacks the `type` it would inherit from the anchor - is
      // rejected when CONFIGARR_ENFORCE_CONFIG_VALIDATION is on, and the test only passes by accident
      // of whatever the ambient mode happens to be.
      const realEnvs = envModule.getEnvs();
      vi.spyOn(envModule, "getEnvs").mockReturnValue({
        ...realEnvs,
        CONFIGARR_ENFORCE_CONFIG_VALIDATION: false,
      } as ReturnType<typeof envModule.getEnvs>);

      mockReadFileSync.mockImplementation((path: string) => {
        if (path === configLocation) return configYaml.trim();
        return "";
      });

      const { getConfig } = await import("./config");
      return getConfig();
    };

    test("should merge YAML anchor when enableMerge is true", async () => {
      const yamlWithMerge = `
base: &qb_base
  type: qbittorrent
  fields:
    host: qbittorrent
    port: 8080
sonarr:
  instance1:
    base_url: http://sonarr:8989
    api_key: test
    download_clients:
      data:
        - <<: *qb_base
          name: "MyQbit"
          fields:
            tv_category: series
      update_password: false
`;

      const parsed = await loadConfig(true, yamlWithMerge);
      const data = parsed.sonarr?.instance1?.download_clients?.data ?? [];
      expect(data).toHaveLength(1);
      // Merge is shallow: base contributed type; override replaced fields entirely
      expect(data[0]).toMatchObject({
        name: "MyQbit",
        type: "qbittorrent",
        fields: { tv_category: "series" },
      });
    });

    test("should not merge when enableMerge is false (<< remains literal or alias only)", async () => {
      const yamlWithMerge = `
base: &qb_base
  type: qbittorrent
sonarr:
  instance1:
    base_url: http://sonarr:8989
    api_key: test
    download_clients:
      data:
        - <<: *qb_base
          name: "MyQbit"
`;

      const parsed = await loadConfig(false, yamlWithMerge);
      const data = parsed.sonarr?.instance1?.download_clients?.data ?? [];
      expect(data).toHaveLength(1);
      const entry = data[0]!;
      expect(entry.name).toBe("MyQbit");
      // With merge disabled, type from *qb_base is not merged into this object
      expect(entry.type).toBeUndefined();
    });
  });
});

describe("getSecrets", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockFastGlobSync.mockClear();
    mockExistsSync.mockClear();
    mockReadFileSync.mockClear();
    resetSecretsCache();
  });

  test("should load single secret file (backward compatibility)", () => {
    const secretLocation = "/config/secrets.yml";
    const secretContent = "API_KEY: test-key-123\nOTHER_SECRET: test-value";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockReturnValue([secretLocation]);
    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue(secretContent);

    const secrets = getSecrets();

    expect(secrets).toEqual({
      API_KEY: "test-key-123",
      OTHER_SECRET: "test-value",
    });
    expect(mockReadFileSync).toHaveBeenCalledWith(secretLocation, "utf8");
  });

  test("should throw error when single secret file does not exist", () => {
    const secretLocation = "/config/secrets-nonexistent.yml";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    // fast-glob returns empty for non-existent file
    mockFastGlobSync.mockReturnValue([]);
    // existsSync also returns false
    mockExistsSync.mockReturnValue(false);

    expect(() => getSecrets()).toThrow("Secret file not found.");
  });

  test("should load multiple secret files via glob pattern", () => {
    const secretLocation = "/config/secrets-glob/*.yml";
    const secretFile1 = "/config/secrets-glob/sonarr.yml";
    const secretFile2 = "/config/secrets-glob/radarr.yml";
    const secretContent1 = "SONARR_API_KEY: sonarr-key-123";
    const secretContent2 = "RADARR_API_KEY: radarr-key-456";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockReturnValue([secretFile1, secretFile2]);

    mockExistsSync.mockImplementation((path) => {
      return path === secretFile1 || path === secretFile2;
    });

    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      return "";
    });

    const secrets = getSecrets();

    expect(secrets).toEqual({
      SONARR_API_KEY: "sonarr-key-123",
      RADARR_API_KEY: "radarr-key-456",
    });
    expect(mockFastGlobSync).toHaveBeenCalled();
  });

  test("should merge multiple secret files with later files overriding earlier ones", () => {
    const secretLocation = "/config/secrets-merge/*.yml";
    const secretFile1 = "/config/secrets-merge/common.yml";
    const secretFile2 = "/config/secrets-merge/override.yml";
    const secretContent1 = "API_KEY: original-key\nCOMMON_VALUE: common";
    const secretContent2 = "API_KEY: overridden-key";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    // Mock fast-glob to return files in alphabetical order
    mockFastGlobSync.mockReturnValue([secretFile1, secretFile2]);

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      return "";
    });

    const secrets = getSecrets();

    // Later file should override earlier file's values
    expect(secrets).toEqual({
      API_KEY: "overridden-key",
      COMMON_VALUE: "common",
    });
  });

  test("should handle glob pattern with no matches", () => {
    const secretLocation = "/config/secrets-empty/*.yml";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    // Mock fast-glob to return empty array
    mockFastGlobSync.mockReturnValue([]);

    const secrets = getSecrets();

    // Should return empty object, not throw
    expect(secrets).toEqual({});
  });

  test("should skip invalid YAML files and continue with others", () => {
    const secretLocation = "/config/secrets-invalid/*.yml";
    const secretFile1 = "/config/secrets-invalid/valid.yml";
    const secretFile2 = "/config/secrets-invalid/invalid.yml";
    const secretContent1 = "VALID_KEY: valid-value";
    const secretContent2 = "invalid: yaml: content: [unclosed";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockReturnValue([secretFile1, secretFile2]);

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      return "";
    });

    // Mock yaml.parse to throw for invalid file
    const originalParse = yaml.parse;
    const parseSpy = vi.spyOn(yaml, "parse").mockImplementation((content: string) => {
      if (content === secretContent2) {
        throw new Error("Invalid YAML");
      }
      return originalParse(content);
    });

    const secrets = getSecrets();

    // Should only contain valid file's content
    expect(secrets).toEqual({
      VALID_KEY: "valid-value",
    });
  });

  test("should skip empty files and continue with others", () => {
    const secretLocation = "/config/secrets-empty-files/*.yml";
    const secretFile1 = "/config/secrets-empty-files/empty.yml";
    const secretFile2 = "/config/secrets-empty-files/valid.yml";
    const secretContent1 = "   \n  \n  ";
    const secretContent2 = "VALID_KEY: valid-value";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockReturnValue([secretFile1, secretFile2]);

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      return "";
    });

    const secrets = getSecrets();

    // Should only contain valid file's content
    expect(secrets).toEqual({
      VALID_KEY: "valid-value",
    });
  });

  test("should cache secrets after first load", () => {
    const secretLocation = "/config/secrets-cache.yml";
    const secretContent = "API_KEY: test-key";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockReturnValue([secretLocation]);
    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue(secretContent);

    const secrets1 = getSecrets();
    const secrets2 = getSecrets();

    // Should return same object (cached)
    expect(secrets1).toBe(secrets2);
    // Should only read file once (cached on second call)
    expect(mockReadFileSync).toHaveBeenCalledTimes(1);
  });

  test("should load multiple secret files via comma-separated list", () => {
    const secretLocation = "/config/secrets1.yml,/config/secrets2.yml";
    const secretFile1 = "/config/secrets1.yml";
    const secretFile2 = "/config/secrets2.yml";
    const secretContent1 = "SONARR_API_KEY: sonarr-key-123";
    const secretContent2 = "RADARR_API_KEY: radarr-key-456";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockImplementation((pattern: string) => {
      if (pattern === "/config/secrets1.yml") return [secretFile1];
      if (pattern === "/config/secrets2.yml") return [secretFile2];
      return [];
    });

    mockExistsSync.mockImplementation((path) => {
      return path === secretFile1 || path === secretFile2;
    });

    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      return "";
    });

    const secrets = getSecrets();

    expect(secrets).toEqual({
      SONARR_API_KEY: "sonarr-key-123",
      RADARR_API_KEY: "radarr-key-456",
    });
  });

  test("should merge comma-separated files with later files overriding earlier ones", () => {
    const secretLocation = "/config/common.yml,/config/override.yml";
    const secretFile1 = "/config/common.yml";
    const secretFile2 = "/config/override.yml";
    const secretContent1 = "API_KEY: original-key\nCOMMON_VALUE: common";
    const secretContent2 = "API_KEY: overridden-key";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockImplementation((pattern: string) => {
      if (pattern === "/config/common.yml") return [secretFile1];
      if (pattern === "/config/override.yml") return [secretFile2];
      return [];
    });

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      return "";
    });

    const secrets = getSecrets();

    // Later file should override earlier file's values
    expect(secrets).toEqual({
      API_KEY: "overridden-key",
      COMMON_VALUE: "common",
    });
  });

  test("should handle comma-separated list with whitespace", () => {
    const secretLocation = "/config/file1.yml , /config/file2.yml , /config/file3.yml";
    const secretFile1 = "/config/file1.yml";
    const secretFile2 = "/config/file2.yml";
    const secretFile3 = "/config/file3.yml";
    const secretContent1 = "KEY1: value1";
    const secretContent2 = "KEY2: value2";
    const secretContent3 = "KEY3: value3";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockImplementation((pattern: string) => {
      if (pattern === "/config/file1.yml") return [secretFile1];
      if (pattern === "/config/file2.yml") return [secretFile2];
      if (pattern === "/config/file3.yml") return [secretFile3];
      return [];
    });

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      if (path === secretFile3) return secretContent3;
      return "";
    });

    const secrets = getSecrets();

    expect(secrets).toEqual({
      KEY1: "value1",
      KEY2: "value2",
      KEY3: "value3",
    });
  });

  test("should handle empty comma-separated list", () => {
    const secretLocation = ",,,";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockReturnValue([]);

    const secrets = getSecrets();

    // Should return empty object, not throw
    expect(secrets).toEqual({});
  });

  test("should skip invalid files in comma-separated list and continue with others", () => {
    const secretLocation = "/config/valid.yml,/config/invalid.yml,/config/another-valid.yml";
    const secretFile1 = "/config/valid.yml";
    const secretFile2 = "/config/invalid.yml";
    const secretFile3 = "/config/another-valid.yml";
    const secretContent1 = "VALID_KEY1: value1";
    const secretContent2 = "invalid: yaml: [unclosed bracket";
    const secretContent3 = "VALID_KEY2: value2";

    vi.spyOn(env, "getHelpers").mockReturnValue({
      configLocation: "/config/config.yml",
      secretLocation,
      repoPath: "/repos",
      enableMerge: false,
    });

    mockFastGlobSync.mockImplementation((pattern: string) => {
      if (pattern === "/config/valid.yml") return [secretFile1];
      if (pattern === "/config/invalid.yml") return [secretFile2];
      if (pattern === "/config/another-valid.yml") return [secretFile3];
      return [];
    });

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockImplementation((path) => {
      if (path === secretFile1) return secretContent1;
      if (path === secretFile2) return secretContent2;
      if (path === secretFile3) return secretContent3;
      return "";
    });

    const secrets = getSecrets();

    // Should only contain valid files' content (invalid file will fail to parse)
    expect(secrets).toEqual({
      VALID_KEY1: "value1",
      VALID_KEY2: "value2",
    });
  });
});

describe("isTrashQualityDefinition", () => {
  test("returns true for valid QD JSON", () => {
    const qd = {
      trash_id: "aed34b9f60ee115dfa7918b742336277",
      type: "movie",
      qualities: [{ quality: "Bluray-1080p", min: 5, preferred: 95, max: 100 }],
    };
    expect(isTrashQualityDefinition(qd)).toBe(true);
  });

  test("returns false for quality profile JSON (has items array)", () => {
    const qp = {
      trash_id: "abc",
      name: "HD Bluray + WEB",
      items: [{ name: "Bluray-1080p", allowed: true }],
      formatItems: {},
      upgradeAllowed: true,
      cutoff: "Bluray-1080p",
      minFormatScore: 0,
      cutoffFormatScore: 10000,
      trash_score_set: "default",
    };
    expect(isTrashQualityDefinition(qp)).toBe(false);
  });

  test("returns false for null", () => {
    expect(isTrashQualityDefinition(null)).toBe(false);
  });

  test("returns false for non-object", () => {
    expect(isTrashQualityDefinition("string")).toBe(false);
  });

  test("returns false for empty object", () => {
    expect(isTrashQualityDefinition({})).toBe(false);
  });

  test("returns false when qualities array is empty", () => {
    expect(isTrashQualityDefinition({ trash_id: "abc", qualities: [] })).toBe(false);
  });

  test("returns false when first quality has missing or wrong-type preferred/max", () => {
    expect(
      isTrashQualityDefinition({
        trash_id: "abc",
        type: "movie",
        qualities: [{ quality: "Bluray-1080p", min: 5 }],
      }),
    ).toBe(false);
    expect(
      isTrashQualityDefinition({
        trash_id: "abc",
        type: "movie",
        qualities: [{ quality: "Bluray-1080p", min: 5, preferred: "95", max: 100 }],
      }),
    ).toBe(false);
  });

  test("returns false when a non-first quality is malformed", () => {
    expect(
      isTrashQualityDefinition({
        trash_id: "abc",
        type: "movie",
        qualities: [{ quality: "SDTV", min: 2, preferred: 50, max: 100 }, { quality: "HDTV-720p" }],
      }),
    ).toBe(false);
  });
});

describe("InputConfigSchemaSchema (regression)", () => {
  // Guards against the Zod schema silently drifting from what real, working configs actually
  // look like - it's a hand-maintained duplicate of the manual types with no compiler link
  // between them. Caught 3 real mismatches this way already (see git history for this test).
  test("accepts examples/full's config.yml as valid, unmodified", async () => {
    const actualFs = await vi.importActual<typeof import("node:fs")>("node:fs");
    const filePath = path.resolve(__dirname, "../examples/full/config/config.yml");
    const file = actualFs.readFileSync(filePath, "utf8");

    const stubSecretTag = {
      identify: (value: unknown) => value instanceof String,
      tag: "!secret",
      resolve: () => "placeholder-secret",
    };

    const rawConfig = yaml.parse(file, { customTags: [stubSecretTag] });

    const result = InputConfigSchemaSchema.safeParse(rawConfig);

    if (!result.success) {
      throw new Error(
        `examples/full/config/config.yml no longer matches InputConfigSchemaSchema:\n${result.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("\n")}`,
      );
    }

    expect(result.data.readarr?.instance1?.metadata_profiles?.find((p) => p.name === "Default")).toMatchObject({
      min_popularity: 10,
      skip_missing_date: true,
      allowed_languages: ["eng", "deu"],
      min_pages: 50,
    });
    expect(result.data.readarr?.instance1?.root_folders?.[0]).toMatchObject({
      path: "/app",
      monitor_new_items: "all",
    });
    expect(result.data.seerr?.instance1?.radarr_servers?.data?.[0]).toMatchObject({ name: "Radarr", default: true });
    expect(result.data.seerr?.instance1?.notifications?.data?.[0]?.type).toBe("webhook");

    expect(() => validateConfig(InputConfigSchemaSchema, rawConfig, "config file", true)).not.toThrow();
  });

  // Seerr is new and its docs carry the only full reference of its YAML; keep every snippet parseable.
  test.each([
    ["experimental-support.md", "## Seerr v3"],
    ["config-file.md", "## Seerr"],
  ])("accepts every YAML snippet in the Seerr section of %s", async (file, heading) => {
    const actualFs = await vi.importActual<typeof import("node:fs")>("node:fs");
    const markdown = actualFs.readFileSync(path.resolve(__dirname, "../docs/docs/configuration", file), "utf8");
    const start = markdown.indexOf(`\n${heading}`);
    expect(start).toBeGreaterThan(-1);
    const end = markdown.indexOf("\n## ", start + 1);
    const section = markdown.slice(start, end === -1 ? undefined : end);

    const snippets = [...section.matchAll(/```ya?ml[^\n]*\n([\s\S]*?)```/g)].map((match) => match[1] ?? "");
    expect(snippets.length).toBeGreaterThan(0);

    const stubSecretTag = { tag: "!secret", resolve: () => "placeholder-secret" };
    for (const snippet of snippets) {
      const result = InputConfigSchemaSchema.safeParse(yaml.parse(snippet, { customTags: [stubSecretTag] }));
      expect(result.error?.issues ?? [], snippet).toEqual([]);
    }
  });

  test("rejects unknown static configuration keys only when enforcement is enabled", () => {
    const config = {
      unknown_root_key: true,
      radarr: {
        main: {
          base_url: "http://radarr:7878",
          api_key: "key",
          unknown_instance_key: true,
          quality_profiles: [{ name: "HD", unknown_profile_key: true }],
        },
      },
    };

    const lenientResult = validateConfig(InputConfigSchemaSchema, config, "config file", false);
    expect(lenientResult).not.toHaveProperty("unknown_root_key");

    expect(() => validateConfig(InputConfigSchemaSchema, config, "config file", true)).toThrow(ConfigValidationError);
    try {
      validateConfig(InputConfigSchemaSchema, config, "config file", true);
      expect.unreachable();
    } catch (err) {
      expect((err as Error).message).toContain("unknown_root_key");
      expect((err as Error).message).toContain("unknown_instance_key");
      expect((err as Error).message).toMatch(/unknown_profile_key|quality_profiles\.0\.unknown_profile_key/);
    }
  });

  test("accepts Seerr passthrough keys when enforcement is enabled", () => {
    const server = { url: "http://arr:80", api_key: "key", active_profile: "HD", active_directory: "/data" };
    const config = {
      seerr: {
        main: {
          base_url: "http://seerr:5055",
          api_key: "key",
          main_settings: { application_title: "Seerr", default_quotas: { movie: { quota_limit: 1 } } },
          radarr_servers: { data: [{ ...server, name: "Radarr", minimum_availability: "released" }] },
          sonarr_servers: { data: [{ ...server, name: "Sonarr", enableSeasonFolders: true }] },
          media_server: { type: "jellyfin", url: "http://jellyfin:8096", jellyfin_forgot_password_url: "" },
          notifications: { data: [{ type: "webhook", options: { webhook_url: "http://example.com", auth_header: "x" } }] },
        },
      },
    };

    expect(() => validateConfig(InputConfigSchemaSchema, config, "config file", true)).not.toThrow();
  });

  test("still rejects unknown curated Seerr keys when enforcement is enabled", () => {
    const config = {
      seerr: {
        main: {
          base_url: "http://seerr:5055",
          api_key: "key",
          notifications: { data: [{ type: "webhook", unknown_agent_key: true }] },
        },
      },
    };

    expect(() => validateConfig(InputConfigSchemaSchema, config, "config file", true)).toThrow("unknown_agent_key");
  });

  test("allows dynamic fields that require server-specific validation", () => {
    const config = {
      radarr: {
        main: {
          base_url: "http://radarr:7878",
          api_key: "key",
          media_management: { renameMovies: true },
          ui_config: { movieInfoLanguage: 1 },
          media_naming_api: { standardMovieFormat: "{Movie Title}" },
          download_clients: {
            data: [{ name: "ruTorrent movies", type: "rtorrent", fields: { movie_imported_category: "movies" } }],
          },
        },
      },
    };

    const result = InputConfigSchemaSchema.safeParse(config);

    expect(result.success).toBe(true);
    expect(() => validateConfig(InputConfigSchemaSchema, config, "config file", true)).not.toThrow();
  });

  // Zod object schemas silently strip keys they don't recognize on a *successful* parse -
  // no warning, no error. validateConfig() returns that stripped result, not the original
  // input, so a field missing from the schema doesn't fail loudly - it just vanishes.
  test("does not silently strip silenceTrashConflictWarnings/silenceRequiredCfGroupExclusionWarnings", () => {
    const config = {
      silenceTrashConflictWarnings: true,
      silenceRequiredCfGroupExclusionWarnings: true,
    };

    const result = InputConfigSchemaSchema.parse(config);

    expect(result).toMatchObject(config);
  });

  test("does not silently strip an arr instance's trash_cfgroup_config", () => {
    const config = {
      base_url: "http://radarr:7878",
      api_key: "key",
      quality_profiles: [],
      trash_cfgroup_config: {
        include_optional: true,
        include_unrequired: false,
        include_cfs: [{ id: "cf-1" }],
        exclude_cfs: [{ id: "cf-2" }],
      },
    };

    const result = InputConfigArrInstanceSchema.parse(config);

    expect(result).toMatchObject({ trash_cfgroup_config: config.trash_cfgroup_config });
  });

  test("does not silently strip an include item's trash_cfgroup_* overrides", () => {
    const config = {
      template: "some-profile",
      source: "TRASH" as const,
      trash_cfgroup_include_optional: true,
      trash_cfgroup_include_unrequired: true,
      trash_cfgroup_include_cfs: [{ id: "cf-1" }],
      trash_cfgroup_exclude_cfs: [{ id: "cf-2" }],
    };

    const result = InputConfigIncludeItemSchema.parse(config);

    expect(result).toMatchObject(config);
  });

  test("does not silently strip a custom_format_groups trash_guide item's include/exclude", () => {
    const config = {
      trash_guide: [{ id: "group-1", include: [{ id: "cf-1" }], exclude: [{ id: "cf-2" }] }],
    };

    const result = InputConfigCustomFormatGroupSchema.parse(config);

    expect(result).toMatchObject(config);
  });

  test("does not silently strip Readarr metadata_profiles fields", () => {
    const profile = {
      name: "Default",
      min_popularity: 10,
      skip_missing_date: true,
      skip_missing_isbn: false,
      skip_parts_and_sets: false,
      skip_secondary_series: false,
      allowed_languages: ["eng", "deu"],
      min_pages: 50,
      must_not_contain: ["Text in title"],
    };

    expect(InputConfigMetadataProfileSchema.parse(profile)).toMatchObject(profile);
    expect(
      InputConfigArrInstanceSchema.parse({
        base_url: "http://readarr:8787",
        api_key: "key",
        metadata_profiles: [profile],
      }).metadata_profiles?.[0],
    ).toMatchObject(profile);
  });

  test("keeps quality_sizes and rejects duplicate or empty quality overrides", () => {
    const profile = {
      name: "WEB-1080p",
      quality_sizes: [{ quality: "WEBDL-1080p", min: 0, preferred: 50, max: 100 }],
    };
    const parsed = InputConfigArrInstanceSchema.parse({
      base_url: "http://sonarr:8989",
      api_key: "key",
      quality_profiles: [profile],
    });

    expect(parsed.quality_profiles?.[0]?.quality_sizes).toEqual(profile.quality_sizes);
    expect(() =>
      InputConfigArrInstanceSchema.parse({
        base_url: "http://sonarr:8989",
        api_key: "key",
        quality_profiles: [
          {
            name: "WEB-1080p",
            quality_sizes: [
              { quality: "WEBDL-1080p", min: 0 },
              { quality: "WEBDL-1080p", max: 100 },
            ],
          },
        ],
      }),
    ).toThrow();
    expect(() =>
      InputConfigArrInstanceSchema.parse({
        base_url: "http://sonarr:8989",
        api_key: "key",
        quality_profiles: [{ name: "WEB-1080p", quality_sizes: [{ quality: "WEBDL-1080p" }] }],
      }),
    ).toThrow();
  });

  test("validates per-profile quality_definition schema", () => {
    const valid = InputConfigArrInstanceSchema.parse({
      base_url: "http://sonarr:8989",
      api_key: "key",
      quality_profiles: [
        {
          name: "Anime",
          quality_definition: {
            type: "anime",
            preferred_ratio: 0.5,
            qualities: [{ quality: "WEBDL-1080p", max: 500 }],
          },
        },
        {
          name: "AnimeById",
          quality_definition: {
            trash_id: "387e6278d8e06083d813358762e0ac63",
          },
        },
      ],
    });
    expect(valid.quality_profiles?.[0]?.quality_definition).toEqual({
      type: "anime",
      preferred_ratio: 0.5,
      qualities: [{ quality: "WEBDL-1080p", max: 500 }],
    });
    expect(valid.quality_profiles?.[1]?.quality_definition).toEqual({
      trash_id: "387e6278d8e06083d813358762e0ac63",
    });

    const invalidCases = [
      { type: "anime", trash_id: "387e6278d8e06083d813358762e0ac63" },
      {},
      { type: "   " },
      { trash_id: "" },
      { type: "anime", preferred_ratio: 1.5 },
      { type: "anime", preferred_ratio: -0.1 },
      {
        type: "anime",
        qualities: [
          { quality: "WEBDL-1080p", min: 0 },
          { quality: "WEBDL-1080p", max: 500 },
        ],
      },
    ];
    for (const quality_definition of invalidCases) {
      expect(() =>
        InputConfigArrInstanceSchema.parse({
          base_url: "http://sonarr:8989",
          api_key: "key",
          quality_profiles: [{ name: "Anime", quality_definition }],
        }),
      ).toThrow();
    }
  });

  test("does not silently strip Lidarr metadata_profiles fields", () => {
    const profile = {
      name: "Default",
      primary_types: ["Album", "EP"],
      secondary_types: ["Studio"],
      release_statuses: ["Official"],
    };

    expect(InputConfigMetadataProfileSchema.parse(profile)).toMatchObject(profile);
  });

  test("does not silently strip Readarr root_folder fields", () => {
    const folder = {
      path: "/app",
      name: "App",
      metadata_profile: "Default",
      quality_profile: "ExampleProfile",
      monitor_new_items: "all" as const,
      is_calibre_library: false,
    };

    expect(InputConfigRootFolderSchema.parse(folder)).toMatchObject(folder);
  });

  test("host_config accepts a backup policy and keeps it", () => {
    const backup = { backup_folder: "Backups", backup_interval: 7, backup_retention: 28 };
    expect(HostConfigSchema.parse(backup)).toEqual(backup);
  });

  test("host_config accepts a long absolute backup folder", () => {
    const backup_folder = "/mnt/storage/application-backups/production/media-management/sonarr/backups";
    expect(HostConfigSchema.parse({ backup_folder })).toEqual({ backup_folder });
  });

  test.each([
    { label: "zero interval", config: { backup_interval: 0 } },
    { label: "zero retention", config: { backup_retention: 0 } },
    { label: "fractional interval", config: { backup_interval: 1.5 } },
    { label: "empty folder", config: { backup_folder: "" } },
  ])("host_config rejects $label", ({ config }) => {
    expect(() => HostConfigSchema.parse(config)).toThrow();
  });

  test("accepts a chaptarr instance and enable flag", () => {
    const parsed = InputConfigSchemaSchema.parse({
      chaptarrEnabled: true,
      chaptarr: { books: { base_url: "http://chaptarr", api_key: "key", media_type: "ebook" } },
    });
    expect(parsed.chaptarrEnabled).toBe(true);
    expect(parsed.chaptarr?.books?.media_type).toBe("ebook");
  });

  test("readarr media_type accepts ebook, audiobook and mixed", () => {
    for (const media_type of ["ebook", "audiobook", "mixed"] as const) {
      expect(InputConfigArrInstanceSchema.parse({ base_url: "http://readarr", api_key: "key", media_type }).media_type).toBe(media_type);
    }
    expect(() => InputConfigArrInstanceSchema.parse({ base_url: "http://readarr", api_key: "key", media_type: "paperback" })).toThrow();
  });
});
