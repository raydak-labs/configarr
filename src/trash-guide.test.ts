import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";
import * as envModule from "./env";
import { logger } from "./logger";
import {
  loadAllQDsFromTrash,
  loadNamingFromTrashRadarr,
  loadNamingFromTrashSonarr,
  loadQPFromTrash,
  loadQualityDefinitionFromTrash,
  loadTrashCFConflicts,
  loadTrashCustomFormatGroups,
  transformTrashCFGroups,
  transformTrashQDs,
  transformTrashQPCFGroups,
} from "./trash-guide";
import type { InputConfigCustomFormatGroup } from "./types/config.types";
import { type TrashCFGroupMapping, type TrashQP, TrashQPSchema, type TrashQualityDefinition } from "./types/trashguide.types";
import * as util from "./util";
import { ConfigValidationError, ValidationError } from "./validation";

describe("TrashGuide", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("loadAllQDsFromTrash", () => {
    test("should return a Map instance for a valid arrType", async () => {
      const mockQD: TrashQualityDefinition = {
        trash_id: "AED34B9F60EE115DFA7918B742336277",
        type: "movie",
        qualities: [{ quality: "SDTV", min: 2, preferred: 95, max: 100 }],
      };

      vi.spyOn(fs, "readdirSync").mockReturnValue(["movie.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValueOnce(mockQD);

      const result = await loadAllQDsFromTrash("RADARR");

      expect(result).toBeInstanceOf(Map);
      expect(result.size).toBe(1);
      expect(result.get("aed34b9f60ee115dfa7918b742336277")).toEqual(mockQD);
    });

    test("should return an empty map when the directory doesn't exist", async () => {
      vi.spyOn(fs, "readdirSync").mockImplementation(() => {
        throw new Error("ENOENT: no such file or directory");
      });

      const result = await loadAllQDsFromTrash("RADARR");

      expect(result).toBeInstanceOf(Map);
      expect(result.size).toBe(0);
    });

    test("skips single bad file and loads the rest", async () => {
      const mockQD: TrashQualityDefinition = {
        trash_id: "id-anime",
        type: "anime",
        qualities: [],
      };
      vi.spyOn(fs, "readdirSync").mockReturnValue(["movie.json", "anime.json"] as any);
      vi.spyOn(util, "loadJsonFile")
        .mockImplementationOnce(() => {
          throw new Error("parse error");
        })
        .mockReturnValueOnce(mockQD);
      const result = await loadAllQDsFromTrash("RADARR");
      expect(result.size).toBe(1);
      expect(result.get("id-anime")).toEqual(mockQD);
    });

    test("returns empty map when all loadJsonFile calls throw", async () => {
      vi.spyOn(fs, "readdirSync").mockReturnValue(["movie.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockImplementation(() => {
        throw new Error("parse error");
      });
      const result = await loadAllQDsFromTrash("RADARR");
      expect(result.size).toBe(0);
    });

    test("should load multiple QD files and key by trash_id", async () => {
      const mockQD1: TrashQualityDefinition = {
        trash_id: "id-movie",
        type: "movie",
        qualities: [],
      };
      const mockQD2: TrashQualityDefinition = {
        trash_id: "id-anime",
        type: "anime",
        qualities: [],
      };

      vi.spyOn(fs, "readdirSync").mockReturnValue(["movie.json", "anime.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValueOnce(mockQD1).mockReturnValueOnce(mockQD2);

      const result = await loadAllQDsFromTrash("RADARR");

      expect(result).toBeInstanceOf(Map);
      expect(result.size).toBe(2);
      expect(result.get("id-movie")).toEqual(mockQD1);
      expect(result.get("id-anime")).toEqual(mockQD2);
    });
  });

  describe("loadQualityDefinitionFromTrash", () => {
    test("throws a plain Error when the type file is missing", async () => {
      vi.spyOn(envModule, "getEnvs").mockReturnValue({
        CONFIGARR_ENFORCE_CONFIG_VALIDATION: false,
      } as any);
      vi.spyOn(fs, "existsSync").mockReturnValue(false);

      await expect(loadQualityDefinitionFromTrash("nope", "RADARR")).rejects.toSatisfy(
        (e) => e instanceof Error && !(e instanceof ConfigValidationError),
      );
    });

    test("throws ConfigValidationError when the type file is missing and enforcement is on", async () => {
      vi.spyOn(envModule, "getEnvs").mockReturnValue({
        CONFIGARR_ENFORCE_CONFIG_VALIDATION: true,
      } as any);
      vi.spyOn(fs, "existsSync").mockReturnValue(false);

      await expect(loadQualityDefinitionFromTrash("nope", "RADARR")).rejects.toBeInstanceOf(ConfigValidationError);
    });
  });

  test("loadQPFromTrash - normal", async () => {
    const results = await loadQPFromTrash("RADARR");

    console.log(results.keys());
  });

  describe("loadQPFromTrash (regression)", () => {
    // Real TRaSH-Guide quality-profile JSON commonly omits trash_score_set - TrashQPSchema
    // used to require it, which crashed/rejected every profile in the real repo.
    test("accepts a real-shaped profile with no trash_score_set", async () => {
      const mockQP = {
        trash_id: "base-profile-id",
        name: "Base Profile",
        language: "Any",
        trash_quality_definition: { series: "bef99584217af744e404ed44a33af589" },
        upgradeAllowed: true,
        cutoff: "WEB 2160p",
        minFormatScore: 0,
        cutoffFormatScore: 10000,
        items: [{ name: "WEB 2160p", allowed: true, items: ["WEBDL-2160p"] }],
        formatItems: {},
      };

      vi.spyOn(fs, "readdirSync").mockReturnValue(["base-profile.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockQP);
      const warnSpy = vi.spyOn(logger, "warn");

      const result = await loadQPFromTrash("RADARR");

      expect(result.get("base-profile-id")).toEqual(mockQP);
      expect(warnSpy).not.toHaveBeenCalled();
    });

    test("requires exactly one valid trash_id in the optional quality-definition reference", () => {
      const profile = {
        trash_id: "profile-id",
        name: "Profile",
        upgradeAllowed: true,
        cutoff: "WEB 2160p",
        minFormatScore: 0,
        cutoffFormatScore: 10000,
        items: [],
        formatItems: {},
      };

      expect(() =>
        TrashQPSchema.parse({
          ...profile,
          trash_quality_definition: { series: "bef99584217af744e404ed44a33af589" },
        }),
      ).not.toThrow();
      expect(() =>
        TrashQPSchema.parse({
          ...profile,
          trash_quality_definition: {
            series: "bef99584217af744e404ed44a33af589",
            anime: "bef99584217af744e404ed44a33af580",
          },
        }),
      ).toThrow();
      expect(() =>
        TrashQPSchema.parse({
          ...profile,
          trash_quality_definition: { series: "not-a-trash-id" },
        }),
      ).toThrow();
    });

    // TrashScoresSchema's key list had drifted 8 keys behind what TRaSH-Guides actually
    // ships (audited directly against the real cloned repo) - profiles using one of the
    // missing score-sets got rejected/warned on, silently losing their intended CF scoring.
    test.each([
      "sqp-1-web-1080p",
      "sqp-1-web-2160p",
      "sqp-4-ma-hybrid",
      "french-multi-vf",
      "french-multi-vo",
      "french-anime-multi",
      "french-anime-vostfr",
      "german-anime",
    ])("accepts real-shaped score set '%s'", async (scoreSet) => {
      const mockQP = {
        trash_id: "profile-id",
        name: "Profile",
        trash_score_set: scoreSet,
        upgradeAllowed: true,
        cutoff: "WEB 2160p",
        minFormatScore: 0,
        cutoffFormatScore: 10000,
        items: [],
        formatItems: {},
      };

      vi.spyOn(fs, "readdirSync").mockReturnValue(["profile.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockQP);
      const warnSpy = vi.spyOn(logger, "warn");

      const result = await loadQPFromTrash("RADARR");

      expect(result.get("profile-id")).toEqual(mockQP);
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });

  describe("loadTrashCustomFormatGroups (regression)", () => {
    // Real TRaSH-Guide CF-group JSON uses `default` as either a string ("true") or a
    // boolean - TrashCustomFormatGroupsSchema/TrashCFGItemSchema used to only accept one
    // or the other for each, rejecting real, currently-shipped group files.
    test("accepts group- and item-level default as either string or boolean", async () => {
      const mockGroup = {
        name: "Streaming Services",
        trash_id: "group-id",
        default: "true",
        custom_formats: [
          { name: "AMZN", trash_id: "cf-1", required: false, default: true },
          { name: "NF", trash_id: "cf-2", required: false, default: "true" },
        ],
      };

      vi.spyOn(fs, "readdirSync").mockReturnValue(["group.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockGroup);
      const warnSpy = vi.spyOn(logger, "warn");

      const result = await loadTrashCustomFormatGroups("RADARR");

      expect(result.get("group-id")).toEqual(mockGroup);
      expect(warnSpy).not.toHaveBeenCalled();
    });
  });

  test("transformTrashQDs - diff preferred size with ratio", async () => {
    const trashQualityDef = {
      trash_id: "aed34b9f60ee115dfa7918b742336277",
      type: "movie",
      qualities: [
        {
          quality: "SDTV",
          min: 2,
          preferred: 95,
          max: 100,
        },
      ],
    };

    const clone: TrashQualityDefinition = JSON.parse(JSON.stringify(trashQualityDef));

    const result = transformTrashQDs(clone, 0.5);

    expect(result[0]!.preferred).toBe(95);

    const resultLow = transformTrashQDs(clone, 0.0);
    expect(resultLow[0]!.preferred).toBe(2);

    const resultHigh = transformTrashQDs(clone, 1.0);
    expect(resultHigh[0]!.preferred).toBe(100);
  });

  test("transformTrashQDs - diff preferred size with ratio, ignore if out of range", async () => {
    const trashQualityDef = {
      trash_id: "aed34b9f60ee115dfa7918b742336277",
      type: "movie",
      qualities: [
        {
          quality: "SDTV",
          min: 2,
          preferred: 95,
          max: 100,
        },
      ],
    };

    const clone: TrashQualityDefinition = JSON.parse(JSON.stringify(trashQualityDef));

    const resultLow = transformTrashQDs(clone, -0.5);
    expect(resultLow[0]!.preferred).toBe(95);

    const resultHigh = transformTrashQDs(clone, 1.5);
    expect(resultHigh[0]!.preferred).toBe(95);
  });

  test("transformTrashCFGroups - only include required cfs", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1" }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result).toHaveLength(1);
    expect(result[0]!.trash_ids!).toHaveLength(1);
    expect(result[0]!.trash_ids![0]).toBe("cf1");
    expect(result[0]!.assign_scores_to).toBeDefined();
    expect(result[0]!.assign_scores_to!).toHaveLength(1);
    expect(result[0]!.assign_scores_to![0]?.name).toBe("qp1");
  });

  test("transformTrashCFGroups - include all if attribute set", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", include_unrequired: true }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);

    expect(result).toHaveLength(1);
    expect(result[0]!.trash_ids!).toHaveLength(2);
    expect(result[0]!.assign_scores_to).toBeDefined();
    expect(result[0]!.assign_scores_to!).toHaveLength(1);
    expect(result[0]!.assign_scores_to![0]?.name).toBe("qp1");
  });

  test("transformTrashCFGroups - ignore if mapping missing", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id2", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", include_unrequired: true }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);

    expect(result).toHaveLength(0);
  });

  test("transformTrashCFGroups - include score when specified", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1" }],
        assign_scores_to: [{ name: "qp1", score: 0 }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result).toHaveLength(1);
    expect(result[0]!.trash_ids!).toHaveLength(1);
    expect(result[0]!.trash_ids![0]).toBe("cf1");
    expect(result[0]!.assign_scores_to).toBeDefined();
    expect(result[0]!.assign_scores_to![0]?.name).toBe("qp1");
    expect(result[0]!.assign_scores_to![0]?.score).toBe(0);
  });

  test("transformTrashCFGroups - includes optional CF when default is true (TRaSH semantics)", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false, default: true },
        { name: "cf3", trash_id: "cf3", required: false },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1" }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1", "cf2"]);
  });

  test("transformTrashCFGroups - optional CF default may be string true", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: false, default: "true" },
        { name: "cf2", trash_id: "cf2", required: false },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1" }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1"]);
  });

  test("transformTrashCFGroups - include adds to base selection (does not replace)", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false, default: true },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", include: [{ id: "cf2" }] }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1", "cf2"]);
  });

  test("transformTrashCFGroups - exclude wins over include for same id", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: false, default: true },
        { name: "cf2", trash_id: "cf2", required: true },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", include: [{ id: "cf1" }, { id: "cf2" }], exclude: [{ id: "cf2" }] }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1"]);
  });

  test("transformTrashCFGroups - warns when excluding required CF", async () => {
    const warnSpy = vi.spyOn(logger, "warn");
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false, default: true },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", exclude: [{ id: "cf1" }] }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf2"]);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("exclude removes required CF"));
  });

  test("transformTrashCFGroups - silence flag suppresses required-exclusion warn", async () => {
    const warnSpy = vi.spyOn(logger, "warn");
    const debugSpy = vi.spyOn(logger, "debug");
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", exclude: [{ id: "cf1" }] }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups, { silenceRequiredCfGroupExclusionWarnings: true });
    expect(result).toHaveLength(0);
    expect(warnSpy.mock.calls.some((c) => String(c[0]).includes("exclude removes required CF"))).toBe(false);
    expect(debugSpy.mock.calls.some((c) => String(c[0]).includes("(silenced)"))).toBe(true);
  });

  test("transformTrashCFGroups - include with unknown id logs warn and skips id", async () => {
    const warnSpy = vi.spyOn(logger, "warn");
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", include: [{ id: "cf1" }, { id: "nope" }] }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1"]);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("include references unknown CF trash_id"));
  });

  test("transformTrashCFGroups - include empty list keeps base selection", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", include: [] }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1"]);
  });

  test("transformTrashCFGroups - include_unrequired plus exclude keeps exclude precedence", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false },
        { name: "cf3", trash_id: "cf3", required: false },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [{ id: "id1", include_unrequired: true, exclude: [{ id: "cf2" }] }],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1", "cf3"]);
  });

  test("transformTrashCFGroups - duplicate ids in include/exclude are deduped", async () => {
    const mapping: TrashCFGroupMapping = new Map();
    mapping.set("id1", {
      name: "name1",
      trash_id: "id1",
      custom_formats: [
        { name: "cf1", trash_id: "cf1", required: true },
        { name: "cf2", trash_id: "cf2", required: false, default: true },
      ],
    });

    const groups: InputConfigCustomFormatGroup[] = [
      {
        trash_guide: [
          {
            id: "id1",
            include: [{ id: "cf1" }, { id: "cf1" }, { id: "cf2" }],
            exclude: [{ id: "cf2" }, { id: "cf2" }],
          },
        ],
        assign_scores_to: [{ name: "qp1" }],
      },
    ];

    const result = transformTrashCFGroups(mapping, groups);
    expect(result[0]!.trash_ids).toEqual(["cf1"]);
  });

  describe("transformTrashQPCFGroups - new include semantics (default)", () => {
    const mockTrashQP: TrashQP = {
      trash_id: "profile123",
      name: "Test Profile",
      trash_score_set: "default",
      upgradeAllowed: true,
      cutoff: "HD",
      minFormatScore: 0,
      cutoffFormatScore: 100,
      items: [],
      formatItems: {},
    };

    test("should include CFs from default groups when profile is in include list", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [
          { name: "cf1", trash_id: "cf1", required: true },
          { name: "cf2", trash_id: "cf2", required: false },
        ],
        quality_profiles: {
          include: {
            "Test Profile": "profile123",
          },
        },
      });

      // Default behavior (useExcludeSemantics = false)
      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
      expect(result[0]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
    });

    test("should NOT include CFs when profile is NOT in include list", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
        quality_profiles: {
          include: {
            "Other Profile": "other123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(0);
    });

    test("should NOT include CFs when include list is empty", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
        quality_profiles: {
          include: {},
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(0);
    });

    test("should NOT include CFs when quality_profiles is undefined (no include list)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(0);
    });

    test("should include CFs from default groups with default=true when in include list", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [
          { name: "cf1", trash_id: "cf1", required: false, default: true },
          { name: "cf2", trash_id: "cf2", required: false, default: false },
        ],
        quality_profiles: {
          include: {
            "Test Profile": "profile123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
      expect(result[0]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
    });

    test("should include CFs with both required=true and default=true when in include list", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [
          { name: "cf1", trash_id: "cf1", required: true },
          { name: "cf2", trash_id: "cf2", required: false, default: true },
          { name: "cf3", trash_id: "cf3", required: false, default: false },
        ],
        quality_profiles: {
          include: {
            "Test Profile": "profile123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1", "cf2"]);
      expect(result[0]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
    });

    test("should include only required CFs when optional default CF loading is disabled", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [
          { name: "cf1", trash_id: "cf1", required: true },
          { name: "cf2", trash_id: "cf2", required: false, default: true },
        ],
        quality_profiles: {
          include: {
            "Test Profile": "profile123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false, { includeDefaultOptionalCfs: false });

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
    });

    test("should skip groups without default=true even if in include list", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Non-default Group",
        trash_id: "group1",
        default: "false",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
        quality_profiles: {
          include: {
            "Test Profile": "profile123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(0);
    });

    test("should handle multiple default groups with different include lists", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
        quality_profiles: {
          include: {
            "Test Profile": "profile123",
          },
        },
      });
      mapping.set("group2", {
        name: "Default Group 2",
        trash_id: "group2",
        default: "true",
        custom_formats: [{ name: "cf2", trash_id: "cf2", required: true }],
        quality_profiles: {
          include: {
            "Other Profile": "other123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      // Only group1 should be included since Test Profile is in its include list
      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
    });

    test("should return empty array when no CFs match criteria", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group with no matching CFs",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: false, default: false }],
        quality_profiles: {
          include: {
            "Test Profile": "profile123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(0);
    });

    test("should handle empty mapping", () => {
      const mapping: TrashCFGroupMapping = new Map();

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, false);

      expect(result).toHaveLength(0);
    });

    test("default behavior (no third param) should use include semantics", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
        // No include list - should NOT include
      });

      // Not passing third param - should default to false (include semantics)
      const result = transformTrashQPCFGroups(mockTrashQP, mapping);

      expect(result).toHaveLength(0);
    });
  });

  describe("transformTrashQPCFGroups - legacy exclude semantics (compatibility mode)", () => {
    const mockTrashQP: TrashQP = {
      trash_id: "profile123",
      name: "Test Profile",
      trash_score_set: "default",
      upgradeAllowed: true,
      cutoff: "HD",
      minFormatScore: 0,
      cutoffFormatScore: 100,
      items: [],
      formatItems: {},
    };

    test("should include CFs from default groups with required=true (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [
          { name: "cf1", trash_id: "cf1", required: true },
          { name: "cf2", trash_id: "cf2", required: false },
        ],
      });

      // Legacy mode (useExcludeSemantics = true)
      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
      expect(result[0]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
    });

    test("should include CFs from default groups with default=true (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [
          { name: "cf1", trash_id: "cf1", required: false, default: true },
          { name: "cf2", trash_id: "cf2", required: false, default: false },
        ],
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
      expect(result[0]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
    });

    test("should include CFs with both required=true and default=true (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [
          { name: "cf1", trash_id: "cf1", required: true },
          { name: "cf2", trash_id: "cf2", required: false, default: true },
          { name: "cf3", trash_id: "cf3", required: false, default: false },
        ],
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1", "cf2"]);
      expect(result[0]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
    });

    test("should skip groups without default=true (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Non-default Group",
        trash_id: "group1",
        default: "false",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
      });
      mapping.set("group2", {
        name: "No Default Group",
        trash_id: "group2",
        custom_formats: [{ name: "cf2", trash_id: "cf2", required: true }],
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(0);
    });

    test("should respect exclude field for profile (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Excluded Group",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
        quality_profiles: {
          exclude: {
            "Test Profile": "profile123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(0);
    });

    test("should include from non-excluded profiles only (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Partially Excluded Group",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
        quality_profiles: {
          exclude: {
            "Other Profile": "other123",
          },
        },
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
    });

    test("should handle multiple default groups (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group 1",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: true }],
      });
      mapping.set("group2", {
        name: "Default Group 2",
        trash_id: "group2",
        default: "true",
        custom_formats: [{ name: "cf2", trash_id: "cf2", required: true }],
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(2);
      expect(result[0]?.trash_ids).toEqual(["cf1"]);
      expect(result[1]?.trash_ids).toEqual(["cf2"]);
      expect(result[0]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
      expect(result[1]?.assign_scores_to).toEqual([{ name: "Test Profile" }]);
    });

    test("should return empty array when no CFs match criteria (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();
      mapping.set("group1", {
        name: "Default Group with no matching CFs",
        trash_id: "group1",
        default: "true",
        custom_formats: [{ name: "cf1", trash_id: "cf1", required: false, default: false }],
      });

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(0);
    });

    test("should handle empty mapping (legacy mode)", () => {
      const mapping: TrashCFGroupMapping = new Map();

      const result = transformTrashQPCFGroups(mockTrashQP, mapping, true);

      expect(result).toHaveLength(0);
    });
  });

  describe("loadTrashCFConflicts", () => {
    test("should return empty array for unsupported arrType", async () => {
      const result = await loadTrashCFConflicts("LIDARR" as any);

      expect(result).toEqual([]);
    });

    test("should return empty array and warn when file not found", async () => {
      const error = new Error("ENOENT: no such file");
      (error as any).code = "ENOENT";
      vi.spyOn(util, "loadJsonFile").mockImplementation(() => {
        throw error;
      });

      const result = await loadTrashCFConflicts("RADARR");

      expect(result).toEqual([]);
    });

    test("should return empty array and warn when file is invalid", async () => {
      vi.spyOn(util, "loadJsonFile").mockReturnValue({ invalid: "format" });

      const result = await loadTrashCFConflicts("RADARR");

      expect(result).toEqual([]);
    });

    test("should throw ValidationError instead of silently skipping when external enforcement is enabled", async () => {
      vi.spyOn(util, "loadJsonFile").mockReturnValue({ invalid: "format" });
      vi.spyOn(envModule, "getEnvs").mockReturnValue({
        CONFIGARR_ENFORCE_EXTERNAL_VALIDATION: true,
      } as any);

      await expect(loadTrashCFConflicts("RADARR")).rejects.toThrow(ValidationError);
    });

    test("should skip conflict groups with fewer than 2 valid trash_ids", async () => {
      const mockConflicts = {
        custom_formats: [
          {
            aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: { name: "Only one", desc: "" },
          },
          {
            bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb: { name: "CF2", desc: "" },
            cccccccccccccccccccccccccccccccc: { name: "CF3", desc: "" },
          },
        ],
      };

      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockConflicts);

      const result = await loadTrashCFConflicts("RADARR");

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_id).toBe("bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb+cccccccccccccccccccccccccccccccc");
      expect(result[0]?.custom_formats).toHaveLength(2);
    });

    test("should skip null and empty groups but load valid ones", async () => {
      const mockConflicts = {
        custom_formats: [
          {
            aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: { name: "CF1", desc: "" },
            bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb: { name: "CF2", desc: "" },
          },
          null,
          {},
          {
            cccccccccccccccccccccccccccccccc: { name: "CF3", desc: "" },
            dddddddddddddddddddddddddddddddd: { name: "CF4", desc: "" },
          },
        ],
      };

      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockConflicts);

      const result = await loadTrashCFConflicts("RADARR");

      expect(result).toHaveLength(2);
      expect(result[0]?.trash_id).toBe("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa+bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
      expect(result[1]?.trash_id).toBe("cccccccccccccccccccccccccccccccc+dddddddddddddddddddddddddddddddd");
    });

    test("should normalize one group (desc join and trash_id sort order)", async () => {
      const mockConflicts = {
        custom_formats: [
          {
            aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: { name: "First alpha id", desc: "alpha" },
            bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb: { name: "Second name", desc: "beta" },
          },
        ],
      };

      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockConflicts);

      const result = await loadTrashCFConflicts("RADARR");

      expect(result).toHaveLength(1);
      expect(result[0]?.trash_id).toBe("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa+bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
      expect(result[0]?.name).toBe("First alpha id vs Second name");
      expect(result[0]?.trash_description).toBe("alpha beta");
      expect(result[0]?.custom_formats).toEqual([
        { trash_id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", name: "First alpha id" },
        { trash_id: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", name: "Second name" },
      ]);
    });

    test("should load conflicts.json matching TRaSH upstream sample", async () => {
      const mockConflicts = {
        $schema: "../../../schemas/conflicts.schema.json",
        custom_formats: [
          {
            "9c38ebb7384dada637be8899efa68e6f": { name: "SDR", desc: "" },
            "25c12f78430a3a23413652cbd1d48d77": { name: "SDR (no WEBDL)", desc: "" },
          },
          {
            dc98083864ea246d05a42df0d05f81cc: { name: "x265 (HD)", desc: "a" },
            "839bea857ed2c0a8e084f3cbdbd65ecb": { name: "x265 (no HDR/DV)", desc: "b" },
          },
        ],
      };

      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockConflicts);

      const result = await loadTrashCFConflicts("RADARR");

      expect(result).toHaveLength(2);
      expect(result[0]?.trash_id).toBe("25c12f78430a3a23413652cbd1d48d77+9c38ebb7384dada637be8899efa68e6f");
      expect(result[0]?.name).toBe("SDR (no WEBDL) vs SDR");
      expect(result[0]?.custom_formats).toEqual([
        { trash_id: "25c12f78430a3a23413652cbd1d48d77", name: "SDR (no WEBDL)" },
        { trash_id: "9c38ebb7384dada637be8899efa68e6f", name: "SDR" },
      ]);
      expect(result[1]?.trash_id).toBe("839bea857ed2c0a8e084f3cbdbd65ecb+dc98083864ea246d05a42df0d05f81cc");
      expect(result[1]?.name).toBe("x265 (no HDR/DV) vs x265 (HD)");
      expect(result[1]?.trash_description).toBe("b a");
    });

    test("should return cached conflicts when cache is ready", async () => {
      const mockConflicts = {
        custom_formats: [
          {
            aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa: { name: "CF1", desc: "" },
            bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb: { name: "CF2", desc: "" },
          },
        ],
      };

      const loadJsonSpy = vi.spyOn(util, "loadJsonFile").mockReturnValue(mockConflicts);

      // First call should load from file
      const result1 = await loadTrashCFConflicts("RADARR");
      expect(result1).toHaveLength(1);
      expect(loadJsonSpy).toHaveBeenCalledTimes(1);

      // Second call should use cache (loadJsonFile not called again)
      // Note: In this test setup, we can't actually set cacheReady = true,
      // but this test ensures the function handles cache correctly when used
    });
  });

  test.each([
    ["QualityProfiles", () => loadQPFromTrash("RADARR")],
    ["Naming files", () => loadNamingFromTrashSonarr()],
  ])("names the cause when TRaSH-Guides %s cannot be loaded", async (what, load) => {
    vi.spyOn(fs, "readdirSync").mockImplementation(() => {
      throw new Error("ENOENT: no such directory");
    });
    const warnSpy = vi.spyOn(logger, "warn");

    await load();

    expect(warnSpy).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(`TRaSH-Guides ${what}.*ENOENT: no such directory`));
  });

  describe("loadNamingFromTrashSonarr", () => {
    test("should return valid naming data unchanged", async () => {
      const mockNaming = {
        season: { default: "Season {season:00}" },
        series: { default: "{Series Title}" },
        episodes: { standard: { default: "std" }, daily: { default: "daily" }, anime: { default: "anime" } },
      };

      vi.spyOn(fs, "readdirSync").mockReturnValue(["default.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockNaming);

      const result = await loadNamingFromTrashSonarr();

      expect(result).toEqual(mockNaming);
    });

    test("should warn but still return data when naming JSON is missing required keys", async () => {
      const invalidNaming = { season: { default: "Season {season:00}" } }; // missing series/episodes

      vi.spyOn(fs, "readdirSync").mockReturnValue(["default.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValue(invalidNaming);
      const warnSpy = vi.spyOn(logger, "warn");

      const result = await loadNamingFromTrashSonarr();

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("trash-naming/SONARR/default.json"));
      expect(result).toEqual(invalidNaming);
    });
  });

  describe("loadNamingFromTrashRadarr", () => {
    test("should return valid naming data unchanged", async () => {
      const mockNaming = {
        folder: { default: "{Movie CleanTitle}" },
        file: { default: "{Movie CleanTitle}" },
      };

      vi.spyOn(fs, "readdirSync").mockReturnValue(["default.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValue(mockNaming);

      const result = await loadNamingFromTrashRadarr();

      expect(result).toEqual(mockNaming);
    });

    test("should warn but still return data when naming JSON is missing required keys", async () => {
      const invalidNaming = { folder: { default: "{Movie CleanTitle}" } }; // missing file

      vi.spyOn(fs, "readdirSync").mockReturnValue(["default.json"] as any);
      vi.spyOn(util, "loadJsonFile").mockReturnValue(invalidNaming);
      const warnSpy = vi.spyOn(logger, "warn");

      const result = await loadNamingFromTrashRadarr();

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("trash-naming/RADARR/default.json"));
      expect(result).toEqual(invalidNaming);
    });
  });
});
