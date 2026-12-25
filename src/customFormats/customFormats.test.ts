import fs from "node:fs";
import { beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { CustomFormatResource } from "../__generated__/radarr/data-contracts";
import type { CustomFormatsClient } from "../clients/capabilities";
import * as config from "../config";
import * as env from "../env";
import { logger } from "../logger";
import { loadTrashCFs } from "../trash-guide";
import type { ConfigCustomFormatList } from "../types/config.types";
import type { TrashCF } from "../types/trashguide.types";
import * as util from "../util";
import type { CFIDToConfigGroup, CFProcessing, ConfigarrCF, CustomFormatRequest } from "./customFormat.types";
import {
  calculateCFsToManage,
  loadCustomFormatDefinitions,
  loadLocalCfs,
  loadServerCustomFormats,
  manageCf,
  mergeCfSources,
} from "./customFormats";

vi.mock("node:fs");
vi.mock("../trash-guide");

describe("CustomFormats", () => {
  let customCF: TrashCF;

  beforeEach(() => {
    vi.resetAllMocks();

    customCF = {
      trash_id: "custom-size-more-40gb",
      trash_scores: {
        default: -10000,
      },
      trash_description: "Size: Block sizes over 40GB",
      name: "Size: Block More 40GB",
      includeCustomFormatWhenRenaming: false,
      specifications: [
        {
          name: "Size",
          implementation: "SizeSpecification",
          negate: false,
          required: true,
          fields: {
            min: 1,
            max: 9,
          },
        },
      ],
    };
  });

  describe("loadLocalCfs", () => {
    it("should return null when no local path is configured", async () => {
      vi.spyOn(config, "getConfig").mockReturnValue({ localCustomFormatsPath: undefined });

      const result = await loadLocalCfs();
      expect(result.size).toBe(0);
    });

    it("should return null when configured path doesn't exist", async () => {
      vi.spyOn(config, "getConfig").mockReturnValue({ localCustomFormatsPath: "/fake/path" });
      vi.spyOn(fs, "existsSync").mockReturnValue(false);

      const result = await loadLocalCfs();
      expect(result.size).toBe(0);
    });

    it("should load and process JSON files from configured path", async () => {
      vi.spyOn(config, "getConfig").mockReturnValue({ localCustomFormatsPath: "/valid/path" });
      vi.spyOn(fs, "existsSync").mockReturnValue(true);

      vi.spyOn(fs, "readdirSync").mockReturnValue(["test.json"] as any);
      //vi.spyOn(fs, "readFileSync").mockImplementationOnce(() => "{}");

      vi.spyOn(util, "loadJsonFile").mockReturnValueOnce(customCF);

      const result = await loadLocalCfs();
      expect(result).not.toBeNull();
      expect(result.size).toBe(1);
      expect(result.get(customCF.trash_id)).not.toBeNull();
    });
  });

  describe("mergeCfSources", () => {
    const mkCfPair = (id: string, name: string, specCount: number) => {
      const specifications = Array.from({ length: specCount }, (_, i) => ({
        name: `S${i}`,
        implementation: "ReleaseGroupSpecification" as const,
        negate: false,
        required: false,
        fields: { value: `^(${i})$` },
      }));
      const carrConfig = { configarr_id: id, name, specifications } as unknown as ConfigarrCF;
      return { carrConfig, requestConfig: util.mapImportCfToRequestCf(carrConfig) };
    };

    it("should merge multiple CF sources correctly", () => {
      const source1: CFIDToConfigGroup = new Map([["id1", { carrConfig: { configarr_id: "id1", name: "CF1" }, requestConfig: {} }]]);

      const source2: CFIDToConfigGroup = new Map([["id2", { carrConfig: { configarr_id: "id2", name: "CF2" }, requestConfig: {} }]]);

      const result = mergeCfSources(new Set(["id1", "id2"]), [source1, source2, null]);

      expect(result.carrIdMapping.size).toBe(2);
      expect(result.cfNameToCarrConfig.size).toBe(2);
      expect(result.carrIdMapping.has("id1")).toBeTruthy();
      expect(result.carrIdMapping.has("id2")).toBeTruthy();
    });

    it("should keep one cfNameToCarrConfig winner when two trash_ids share the same CF name", () => {
      const first = mkCfPair("id-a", "Dup", 3);
      const second = mkCfPair("id-b", "Dup", 1);
      const source: CFIDToConfigGroup = new Map([
        ["id-a", { carrConfig: first.carrConfig, requestConfig: first.requestConfig }],
        ["id-b", { carrConfig: second.carrConfig, requestConfig: second.requestConfig }],
      ]);

      const result = mergeCfSources(new Set(["id-a", "id-b"]), [source, null]);

      expect(result.carrIdMapping.size).toBe(2);
      expect(result.cfNameToCarrConfig.size).toBe(1);
      expect(result.cfNameToCarrConfig.get("Dup")?.configarr_id).toBe("id-b");
      expect(result.cfNameToCarrConfig.get("Dup")?.specifications?.length).toBe(1);
      const winnerCarr = result.cfNameToCarrConfig.get("Dup")!;
      const idB = result.carrIdMapping.get("id-b")!;
      expect(util.compareCustomFormats(util.mapImportCfToRequestCf(winnerCarr), idB.requestConfig).equal).toBe(true);
    });

    it("should warn when two trash_ids share a name but have different specifications", () => {
      const warnSpy = vi.spyOn(logger, "warn").mockImplementation(() => {});

      const first = mkCfPair("id-a", "Dup", 2);
      const second = mkCfPair("id-b", "Dup", 1);
      const source: CFIDToConfigGroup = new Map([
        ["id-a", { carrConfig: first.carrConfig, requestConfig: first.requestConfig }],
        ["id-b", { carrConfig: second.carrConfig, requestConfig: second.requestConfig }],
      ]);

      mergeCfSources(new Set(["id-a", "id-b"]), [source, null]);

      expect(warnSpy).toHaveBeenCalledWith(expect.stringMatching(/trash_id 'id-b' wins over 'id-a'.*Sync uses 'id-b'/));
      warnSpy.mockRestore();
    });
  });

  describe("calculateCFsToManage", () => {
    it("should collect all trash IDs from custom format list", () => {
      const yaml: ConfigCustomFormatList = {
        custom_formats: [
          { trash_ids: ["t1", "t2"], assign_scores_to: [{ name: "default", score: 100 }] },
          { trash_ids: ["t3"], assign_scores_to: [{ name: "default", score: 100 }] },
          { trash_ids: ["t2"], assign_scores_to: [{ name: "default", score: 100 }] }, // Duplicate to test Set behavior
        ],
      };

      const result = calculateCFsToManage(yaml);

      expect(result.size).toBe(3);
      expect(result.has("t1")).toBeTruthy();
      expect(result.has("t2")).toBeTruthy();
      expect(result.has("t3")).toBeTruthy();
    });
  });

  describe("loadCustomFormatDefinitions", () => {
    it("should load and merge (trash CFDs", async () => {
      const mockTrashCFs: CFIDToConfigGroup = new Map([
        ["trash1", { carrConfig: { configarr_id: "trash1", name: "trash1" }, requestConfig: {} }],
      ]);

      vi.mocked(loadTrashCFs).mockResolvedValue(mockTrashCFs);
      vi.spyOn(config, "getConfig").mockReturnValue({ localCustomFormatsPath: undefined });

      const result = await loadCustomFormatDefinitions(new Set(["trash1"]), [], mockTrashCFs);

      expect(result.carrIdMapping.size).toBe(1);
      expect(result.carrIdMapping.has("trash1")).toBeTruthy();
    });

    it("should load and merge (additional CFDs)", async () => {
      const mockTrashCFs: CFIDToConfigGroup = new Map([
        ["trash1", { carrConfig: { configarr_id: "trash1", name: "trash1" }, requestConfig: {} }],
      ]);

      vi.mocked(loadTrashCFs).mockResolvedValue(mockTrashCFs);
      vi.spyOn(config, "getConfig").mockReturnValue({ localCustomFormatsPath: undefined });

      const result = await loadCustomFormatDefinitions(new Set(["trash1", customCF.trash_id]), [customCF], mockTrashCFs);

      expect(result.carrIdMapping.size).toBe(2);
      expect(result.carrIdMapping.has("trash1")).toBeTruthy();
    });

    it("should ignore not managed CFs", async () => {
      const mockTrashCFs: CFIDToConfigGroup = new Map([
        ["trash1", { carrConfig: { configarr_id: "trash1", name: "trash1" }, requestConfig: {} }],
      ]);

      vi.mocked(loadTrashCFs).mockResolvedValue(mockTrashCFs);
      vi.spyOn(config, "getConfig").mockReturnValue({ localCustomFormatsPath: undefined });

      const result = await loadCustomFormatDefinitions(new Set(["trash1"]), [customCF], mockTrashCFs);

      expect(result.carrIdMapping.size).toBe(1);
      expect(result.carrIdMapping.has("trash1")).toBeTruthy();
    });
  });

  describe("manageCf", () => {
    it("should update each CF name at most once when server already matches desired state", async () => {
      vi.spyOn(env, "getEnvs").mockReturnValue({
        DRY_RUN: false,
      } as ReturnType<typeof env.getEnvs>);

      const specifications = [
        {
          name: "S0",
          implementation: "ReleaseGroupSpecification" as const,
          negate: false,
          required: false,
          fields: { value: "^(0)$" },
        },
      ];
      const carrConfigB = { configarr_id: "id-b", name: "Dup", specifications } as unknown as ConfigarrCF;
      const requestConfigB = util.mapImportCfToRequestCf(carrConfigB);
      const carrConfigA = {
        configarr_id: "id-a",
        name: "Dup",
        specifications: [...specifications, { ...specifications[0], name: "S1" }],
      } as unknown as ConfigarrCF;
      const requestConfigA = util.mapImportCfToRequestCf(carrConfigA);

      const cfProcessing: CFProcessing = {
        carrIdMapping: new Map([
          ["id-a", { carrConfig: carrConfigA, requestConfig: requestConfigA }],
          ["id-b", { carrConfig: carrConfigB, requestConfig: requestConfigB }],
        ]),
        cfNameToCarrConfig: new Map([[carrConfigB.name!, carrConfigB]]),
      };

      const serverCf: CustomFormatRequest = { id: 1, name: "Dup", ...requestConfigB };
      const serverCfs = new Map<string, CustomFormatRequest>([["Dup", serverCf]]);

      const updateCustomFormat = vi.fn();
      const mockClient = {
        updateCustomFormat,
        createCustomFormat: vi.fn(),
      };

      const out = await manageCf(mockClient as any, cfProcessing, serverCfs);

      expect(updateCustomFormat).not.toHaveBeenCalled();
      expect(out.errorCFs.length).toBe(0);
    });

    it("should apply a single update per CF name using cfNameToCarrConfig winner when server matches a non-winner trash_id body", async () => {
      vi.spyOn(env, "getEnvs").mockReturnValue({ DRY_RUN: false } as ReturnType<typeof env.getEnvs>);

      const specifications = [
        {
          name: "S0",
          implementation: "ReleaseGroupSpecification" as const,
          negate: false,
          required: false,
          fields: { value: "^(0)$" },
        },
      ];
      const carrConfigB = { configarr_id: "id-b", name: "Dup", specifications } as unknown as ConfigarrCF;
      const requestConfigB = util.mapImportCfToRequestCf(carrConfigB);
      const carrConfigA = {
        configarr_id: "id-a",
        name: "Dup",
        specifications: [...specifications, { ...specifications[0], name: "S1" }],
      } as unknown as ConfigarrCF;
      const requestConfigA = util.mapImportCfToRequestCf(carrConfigA);

      const cfProcessing: CFProcessing = {
        carrIdMapping: new Map([
          ["id-a", { carrConfig: carrConfigA, requestConfig: requestConfigA }],
          ["id-b", { carrConfig: carrConfigB, requestConfig: requestConfigB }],
        ]),
        cfNameToCarrConfig: new Map([[carrConfigB.name!, carrConfigB]]),
      };

      const serverCfStale: CustomFormatRequest = { id: 1, name: "Dup", ...requestConfigA };
      const serverCfs = new Map<string, CustomFormatRequest>([["Dup", serverCfStale]]);

      const updateCustomFormat = vi.fn().mockResolvedValue({ id: 1, name: "Dup", ...requestConfigB });
      const mockClient = {
        updateCustomFormat,
        createCustomFormat: vi.fn(),
      };

      await manageCf(mockClient as any, cfProcessing, serverCfs);

      expect(updateCustomFormat).toHaveBeenCalledTimes(1);
      const updatePayload = updateCustomFormat.mock.calls[0]?.[1];
      expect(updatePayload).toBeDefined();
      expect(updatePayload).toMatchObject({ ...requestConfigB });
    });
  });

  describe("manageCf - diffEntries", () => {
    it("emits a create DiffEntry for a new CF", async () => {
      vi.spyOn(env, "getEnvs").mockReturnValue({ DRY_RUN: false } as ReturnType<typeof env.getEnvs>);

      const carrConfig = { configarr_id: "id-a", name: "NewCF", specifications: [] } as unknown as ConfigarrCF;
      const requestConfig = util.mapImportCfToRequestCf(carrConfig);

      const cfProcessing: CFProcessing = {
        carrIdMapping: new Map([["id-a", { carrConfig, requestConfig }]]),
        cfNameToCarrConfig: new Map([[carrConfig.name!, carrConfig]]),
      };

      const serverCfs = new Map<string, CustomFormatRequest>();

      const mockClient = {
        createCustomFormat: vi.fn().mockResolvedValue({ id: 1, name: "NewCF", ...requestConfig }),
        updateCustomFormat: vi.fn(),
      };

      const out = await manageCf(mockClient as any, cfProcessing, serverCfs);

      expect(out.diffEntries).toEqual([{ resourceType: "CustomFormat", name: "NewCF", action: "create" }]);
    });

    it("counts a new CF as created on a dry run without creating it", async () => {
      vi.spyOn(env, "getEnvs").mockReturnValue({ DRY_RUN: true } as ReturnType<typeof env.getEnvs>);
      const carrConfig: ConfigarrCF = { configarr_id: "id-new", name: "NewCF", specifications: [] };
      const cfProcessing: CFProcessing = {
        carrIdMapping: new Map([["id-new", { carrConfig, requestConfig: util.mapImportCfToRequestCf(carrConfig) }]]),
        cfNameToCarrConfig: new Map([["NewCF", carrConfig]]),
      };
      const mockClient = { createCustomFormat: vi.fn(), updateCustomFormat: vi.fn() };

      const out = await manageCf(mockClient as any, cfProcessing, new Map());

      expect(out.createCFs.map((cf) => cf.name)).toEqual(["NewCF"]);
      expect(mockClient.createCustomFormat).not.toHaveBeenCalled();
    });

    it("emits an update DiffEntry with fieldChanges for a changed CF", async () => {
      vi.spyOn(env, "getEnvs").mockReturnValue({ DRY_RUN: true } as ReturnType<typeof env.getEnvs>);

      const specifications = [
        { name: "S0", implementation: "ReleaseGroupSpecification" as const, negate: false, required: false, fields: { value: "^(0)$" } },
      ];
      const carrConfig = { configarr_id: "id-a", name: "ChangedCF", specifications } as unknown as ConfigarrCF;
      const requestConfig = util.mapImportCfToRequestCf(carrConfig);

      const cfProcessing: CFProcessing = {
        carrIdMapping: new Map([["id-a", { carrConfig, requestConfig }]]),
        cfNameToCarrConfig: new Map([[carrConfig.name!, carrConfig]]),
      };

      const existingCf: CustomFormatRequest = JSON.parse(JSON.stringify({ id: 1, ...requestConfig }));
      existingCf.specifications![0]!.negate = true;
      const serverCfs = new Map<string, CustomFormatRequest>([["ChangedCF", existingCf]]);

      const mockClient = {
        createCustomFormat: vi.fn(),
        updateCustomFormat: vi.fn(),
      };

      const out = await manageCf(mockClient as any, cfProcessing, serverCfs);

      expect(out.diffEntries).toHaveLength(1);
      expect(out.diffEntries[0]!.resourceType).toBe("CustomFormat");
      expect(out.diffEntries[0]!.action).toBe("update");
      expect(out.diffEntries[0]!.fieldChanges).toContainEqual({ field: "specifications[0].negate", from: true, to: false });
    });
  });

  describe("loadServerCustomFormats", () => {
    // `presets` only exists on the generated resource, never on the write-shaped CustomFormatRequest.
    const serverCfs: CustomFormatResource[] = [
      {
        id: 1,
        name: "Server CF",
        includeCustomFormatWhenRenaming: true,
        specifications: [
          {
            id: 7,
            name: "Release Title",
            implementation: "ReleaseTitleSpecification",
            fields: [{ name: "value", value: "^(0)$", order: 0 }],
            presets: [],
          },
        ],
      },
    ];

    const makeClient = (): CustomFormatsClient<CustomFormatResource> => ({
      getCustomFormats: vi.fn(async () => serverCfs),
      createCustomFormat: vi.fn(),
      updateCustomFormat: vi.fn(),
      deleteCustomFormat: vi.fn(),
    });

    it("returns the server payload unchanged, including server-only fields", async () => {
      vi.spyOn(env, "getEnvs").mockReturnValue({ DRY_RUN: false } as ReturnType<typeof env.getEnvs>);

      const loaded = await loadServerCustomFormats(makeClient());

      expect(loaded).toEqual(serverCfs);
    });

    it("types the result as the client's own custom-format resource", async () => {
      vi.spyOn(env, "getEnvs").mockReturnValue({ DRY_RUN: false } as ReturnType<typeof env.getEnvs>);

      const loaded = await loadServerCustomFormats(makeClient());

      // Radarr's resource, not the write-shaped CustomFormatRequest; the second member is the
      // local-samples branch. Both `CustomFormatsClient` and this stage stay parameterized per arr.
      expectTypeOf(loaded).toEqualTypeOf<CustomFormatResource[] | CustomFormatRequest[]>();
    });
  });
});
