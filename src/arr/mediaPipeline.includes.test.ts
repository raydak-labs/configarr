/**
 * An include that could not be loaded must never delete anything on the server.
 *
 * Runs the real Lidarr syncer, config merge and feature syncs against a fake client: Lidarr has every
 * cleanup of the media pipeline except import lists. Only the template download and local templates are stubbed.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getClient } from "../clients/client";
import { getEnvs } from "../env";
import { logger } from "../logger";
import type { InputConfigArrInstance } from "../types/config.types";
import { ConfigValidationError } from "../validation";
import { LidarrSyncer } from "./lidarrSyncer";

const mockKyGet = vi.hoisted(() => vi.fn());
vi.mock("ky", () => ({ default: { get: mockKyGet } }));
vi.mock("../logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../env", async (importOriginal) => ({ ...(await importOriginal<typeof import("../env")>()), getEnvs: vi.fn() }));
vi.mock("../clients/client", () => ({ getClient: vi.fn() }));
vi.mock("../config", async (importOriginal) => ({ ...(await importOriginal<typeof import("../config")>()), getConfig: () => ({}) }));
vi.mock("../local-importer", () => ({ loadLocalRecyclarrTemplate: () => new Map() }));
vi.mock("../telemetry", () => ({ Telemetry: { isEnabled: () => false }, getTelemetryInstance: vi.fn() }));

const TEMPLATE_URL = "https://templates.example.com/music.yml";

const setEnvs = (envs: { DRY_RUN?: boolean; CONFIGARR_ENFORCE_CONFIG_VALIDATION?: boolean } = {}) =>
  vi.mocked(getEnvs).mockReturnValue({ DRY_RUN: false, CONFIGARR_ENFORCE_CONFIG_VALIDATION: false, ...envs } as never);

/** Every resource an earlier run created from the template, next to the ones the instance config defines. */
const createClient = () => ({
  getSystemStatus: vi.fn(async () => ({ version: "3.0.0" })),
  getLanguages: vi.fn(async () => []),
  getQualityDefinitions: vi.fn(async () => []),
  getUiConfig: vi.fn(async () => ({ id: 1 })),
  getCustomFormats: vi.fn(async () => [{ id: 11, name: "Template CF", specifications: [] }]),
  deleteCustomFormat: vi.fn(async () => undefined),
  getQualityProfiles: vi.fn(async () => [{ id: 12, name: "Template Profile", items: [], formatItems: [] }]),
  deleteQualityProfile: vi.fn(async () => undefined),
  getMetadataProfiles: vi.fn(async () => [{ id: 13, name: "Template Metadata" }]),
  deleteMetadataProfile: vi.fn(async () => undefined),
  getRootfolders: vi.fn(async () => [{ id: 14, path: "/template", name: "template" }]),
  addRootFolder: vi.fn(async () => undefined),
  deleteRootFolder: vi.fn(async () => undefined),
  getDelayProfiles: vi.fn(async () => [
    { id: 1, tags: [], order: 100 },
    { id: 15, tags: [18], order: 1 },
  ]),
  createDelayProfile: vi.fn(async () => undefined),
  deleteDelayProfile: vi.fn(async () => undefined),
  getReleaseProfiles: vi.fn(async () => [{ id: 16, enabled: true, required: ["template"], ignored: [], tags: [] }]),
  createReleaseProfile: vi.fn(async () => undefined),
  deleteReleaseProfile: vi.fn(async () => undefined),
  getDownloadClientSchema: vi.fn(async () => []),
  getDownloadClients: vi.fn(async () => [{ id: 17, name: "Template Client" }]),
  deleteDownloadClient: vi.fn(async () => undefined),
  getRemotePathMappings: vi.fn(async () => [{ id: 19, host: "template", remotePath: "/remote/", localPath: "/local/" }]),
  createRemotePathMapping: vi.fn(async () => undefined),
  deleteRemotePathMapping: vi.fn(async () => undefined),
  getNotificationSchema: vi.fn(async () => []),
  getNotifications: vi.fn(async () => [{ id: 20, name: "Template Notification" }]),
  deleteNotification: vi.fn(async () => undefined),
  getTags: vi.fn(async () => [
    { id: 18, label: "template-tag" },
    { id: 21, label: "own-tag" },
  ]),
  deleteTag: vi.fn(async () => undefined),
});

type FakeClient = ReturnType<typeof createClient>;

const cleanup = { enabled: true };

/** Opts into every cleanup and sets the four features that delete without an opt-in. */
const instance = (include?: InputConfigArrInstance["include"]): InputConfigArrInstance => ({
  base_url: "http://lidarr:8686",
  api_key: "test",
  ...(include ? { include } : {}),
  delete_unmanaged_custom_formats: cleanup,
  delete_unmanaged_quality_profiles: cleanup,
  delete_unmanaged_metadata_profiles: cleanup,
  delete_unmanaged_tags: cleanup,
  root_folders: [{ path: "/own", name: "own", metadata_profile: "Template Metadata", quality_profile: "Template Profile" }],
  delay_profiles: { additional: [{ order: 2, tags: ["own-tag"] }] },
  release_profiles: [{ required: ["own"] }],
  download_clients: {
    delete_unmanaged: cleanup,
    remote_paths: [{ host: "own", remote_path: "/remote/", local_path: "/local/" }],
    delete_unmanaged_remote_paths: true,
  },
  notifications: { delete_unmanaged: cleanup },
});

const deletions = (client: FakeClient) =>
  Object.entries(client)
    .filter(([name, method]) => name.startsWith("delete") && method.mock.calls.length > 0)
    .map(([name]) => name)
    .sort();

const run = async (config: InputConfigArrInstance) => {
  const client = createClient();
  vi.mocked(getClient).mockReturnValue(client as never);
  const { report, errors } = await new LidarrSyncer().run({}, config, "test");
  return { client, report, errors };
};

beforeEach(() => {
  vi.clearAllMocks();
  setEnvs();
  mockKyGet.mockRejectedValue(new Error("503 Service Unavailable"));
});

describe("media pipeline with an include that could not be loaded", () => {
  it("runs every cleanup when no include is missing", async () => {
    const { client } = await run(instance());

    expect(deletions(client)).toEqual([
      "deleteCustomFormat",
      "deleteDelayProfile",
      "deleteDownloadClient",
      "deleteMetadataProfile",
      "deleteNotification",
      "deleteQualityProfile",
      "deleteReleaseProfile",
      "deleteRemotePathMapping",
      "deleteRootFolder",
      "deleteTag",
    ]);
  });

  it.each([
    ["URL", { template: TEMPLATE_URL }],
    ["TRASH URL", { template: TEMPLATE_URL, source: "TRASH" as const }],
    ["TRASH", { template: "unknown", source: "TRASH" as const }],
    ["RECYCLARR", { template: "unknown", source: "RECYCLARR" as const }],
    ["LOCAL", { template: "unknown" }],
  ])("deletes nothing when a %s include is missing", async (_source, include) => {
    const { client, report } = await run(instance([include]));

    expect(deletions(client)).toEqual([]);
    expect(report.entries.filter((entry) => entry.action === "delete")).toEqual([]);
  });

  it.each([
    "root_folders: maintenance",
    "root_folders: false",
    "customFormatDefinitions: maintenance",
    "customFormatDefinitions: false",
    '{ "message": "Too many requests" }',
  ])("deletes nothing when the template content is unusable: %s", async (content) => {
    mockKyGet.mockResolvedValue({ text: async () => content });

    const { client } = await run(instance([{ template: TEMPLATE_URL }]));

    expect(deletions(client)).toEqual([]);
    expect(client.addRootFolder).toHaveBeenCalledWith(expect.objectContaining({ path: "/own" }));
  });

  it("treats a blank section of a template as no entries", async () => {
    mockKyGet.mockResolvedValue({ text: async () => "root_folders:\n#  - /disabled\n" });

    expect(deletions((await run(instance([{ template: TEMPLATE_URL }]))).client)).toContain("deleteRootFolder");
  });

  it("names the missing include in one warning and still creates what the config defines", async () => {
    const { client, errors } = await run(instance([{ template: TEMPLATE_URL }]));

    expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/^Skipping all deletions for LIDARR - test: .*templates\.example\.com/));
    expect(client.addRootFolder).toHaveBeenCalledWith(expect.objectContaining({ path: "/own" }));
    expect(client.createReleaseProfile).toHaveBeenCalledOnce();
    expect(client.createRemotePathMapping).toHaveBeenCalledWith(expect.objectContaining({ host: "own" }));
    // Creating it would replace the additional profile on the server.
    expect(client.createDelayProfile).not.toHaveBeenCalled();
    expect(errors).toEqual([]);
  });

  it("reports no deletions on a dry run", async () => {
    setEnvs({ DRY_RUN: true });

    const complete = await run(instance());
    const incomplete = await run(instance([{ template: TEMPLATE_URL }]));

    expect(complete.report.entries.filter((entry) => entry.action === "delete")).not.toEqual([]);
    expect(incomplete.report.entries.filter((entry) => entry.action === "delete")).toEqual([]);
    expect(incomplete.report.entries).toContainEqual({ resourceType: "RootFolder", name: "/own", action: "create" });
    expect(deletions(incomplete.client)).toEqual([]);
    expect(incomplete.client.addRootFolder).not.toHaveBeenCalled();
  });

  it("fails the instance before any write in strict mode", async () => {
    setEnvs({ CONFIGARR_ENFORCE_CONFIG_VALIDATION: true });
    const client = createClient();
    vi.mocked(getClient).mockReturnValue(client as never);

    await expect(new LidarrSyncer().run({}, instance([{ template: TEMPLATE_URL }]), "test")).rejects.toThrow(
      new ConfigValidationError(`Failed to load template from URL: '${TEMPLATE_URL}'`),
    );

    expect(deletions(client)).toEqual([]);
    expect(client.addRootFolder).not.toHaveBeenCalled();
  });
});
