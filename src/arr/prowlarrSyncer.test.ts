import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InputConfigProwlarrInstance } from "../types/config.types";
import { ProwlarrSyncer } from "./prowlarrSyncer";

const providerEntries = [{ resourceType: "Indexer", name: "i", action: "create" as const }];
const syncProviders = vi.fn(async () => providerEntries);
const deleteUnmanagedInstanceTags = vi.fn(async (..._args: unknown[]) => ({
  added: 0,
  removed: 1,
  diffEntries: [{ resourceType: "Tag", name: "t", action: "delete" as const }],
}));
const syncDownloadClients = vi.fn(async () => ({ added: 0, updated: 0, removed: 0, failed: 0, errors: [] as string[], diffEntries: [] }));
const loadServerTags = vi.fn(async () => [{ id: 1, label: "keep" }]);
const syncNotifications = vi.fn(async () => [{ resourceType: "Notification", name: "n", action: "create" as const }]);
const validateNotifications = vi.fn(async () => undefined);

const prowlarrClient = {
  getSystemStatus: vi.fn(async () => ({ version: "1" })),
  getHostConfig: vi.fn(async () => ({ id: 1, backupFolder: "Backups", backupInterval: 7, backupRetention: 28 })),
  updateHostConfig: vi.fn(async () => undefined),
};
vi.mock("../logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../clients/client", () => ({ getClient: vi.fn(() => prowlarrClient) }));
vi.mock("../prowlarr/prowlarrSyncer", () => ({ syncProwlarrProviders: (...args: unknown[]) => syncProviders(...(args as [])) }));
vi.mock("../notifications/notifications", () => ({
  syncNotifications: (...args: unknown[]) => syncNotifications(...(args as [])),
  validateNotifications: (...args: unknown[]) => validateNotifications(...(args as [])),
}));
vi.mock("../tags/tags", () => ({
  loadServerTags: (...args: unknown[]) => loadServerTags(...(args as [])),
  deleteUnmanagedInstanceTags: (...args: unknown[]) => deleteUnmanagedInstanceTags(...(args as [])),
}));
vi.mock("../downloadClients/downloadClientProwlarr", () => ({
  ProwlarrDownloadClientSync: class {
    syncDownloadClients = syncDownloadClients;
  },
}));

const instance = (extra: Partial<InputConfigProwlarrInstance> = {}): InputConfigProwlarrInstance =>
  ({
    base_url: "http://prowlarr",
    api_key: "key",
    delete_unmanaged_tags: { enabled: true },
    download_clients: { data: [{ name: "bh", type: "TorrentBlackhole" }] },
    ...extra,
  }) as InputConfigProwlarrInstance;

describe("ProwlarrSyncer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    syncProviders.mockResolvedValue(providerEntries);
    loadServerTags.mockResolvedValue([{ id: 1, label: "keep" }]);
    syncDownloadClients.mockResolvedValue({ added: 0, updated: 0, removed: 0, failed: 0, errors: [], diffEntries: [] });
  });

  it("deletes unmanaged tags after download clients and reports both", async () => {
    const { report } = await new ProwlarrSyncer().run(instance(), "e2e");

    expect(syncDownloadClients).toHaveBeenCalledTimes(1);
    expect(deleteUnmanagedInstanceTags).toHaveBeenCalledTimes(1);
    // The wrapper no longer resolves its own client, so the syncer hands its own down.
    expect(deleteUnmanagedInstanceTags.mock.calls[0]![0]).toBe(prowlarrClient);
    // Reloaded once up front and once before the tag cleanup, so provider-created tags are seen.
    expect(loadServerTags).toHaveBeenCalledTimes(2);
    expect(report.entries.map((e) => e.resourceType)).toEqual(["Indexer", "Tag"]);
  });

  it("keeps an instance tag that no provider references", async () => {
    // A tag listed under `tags:` is created up front; cleanup must not then delete it, or every
    // run would create and delete the same tag.
    await new ProwlarrSyncer().run(instance({ tags: ["declared"] }), "e2e");

    expect(deleteUnmanagedInstanceTags.mock.calls[0]![2]).toMatchObject({ instanceLabels: ["declared"] });
  });

  it("syncs the backup policy from host_config", async () => {
    const { report } = await new ProwlarrSyncer().run(instance({ host_config: { backup_interval: 1 } }), "e2e");

    expect(prowlarrClient.updateHostConfig).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({ backupFolder: "Backups", backupInterval: 1, backupRetention: 28 }),
    );
    expect(report.entries).toContainEqual(
      expect.objectContaining({ resourceType: "HostConfig", fieldChanges: [{ field: "backupInterval", from: 7, to: 1 }] }),
    );
  });

  it("rejects authentication host_config before syncing providers", async () => {
    await expect(new ProwlarrSyncer().run(instance({ host_config: { oidcScopes: "openid" } }), "e2e")).rejects.toThrow(
      "Prowlarr host_config supports only",
    );
    expect(syncProviders).not.toHaveBeenCalled();
  });

  it("skips tag cleanup when a download client change failed", async () => {
    syncDownloadClients.mockResolvedValue({
      added: 0,
      updated: 0,
      removed: 0,
      failed: 1,
      errors: ["Update download client 'bh' failed: HTTP 400"],
      diffEntries: [],
    });

    const { report, errors } = await new ProwlarrSyncer().run(instance(), "e2e");

    expect(deleteUnmanagedInstanceTags).not.toHaveBeenCalled();
    expect(report.entries.map((e) => e.resourceType)).toEqual(["Indexer"]);
    expect(errors).toEqual(["Update download client 'bh' failed: HTTP 400"]);
  });

  it("skips tag cleanup when the download client sync throws", async () => {
    syncDownloadClients.mockRejectedValueOnce(new Error("boom"));

    const { errors } = await new ProwlarrSyncer().run(instance(), "e2e");

    expect(deleteUnmanagedInstanceTags).not.toHaveBeenCalled();
    expect(errors).toEqual(["Failed to sync download clients: boom"]);
  });

  it("does not reload tags when delete_unmanaged_tags is off", async () => {
    await new ProwlarrSyncer().run(instance({ delete_unmanaged_tags: undefined }), "e2e");

    expect(deleteUnmanagedInstanceTags).not.toHaveBeenCalled();
    expect(loadServerTags).toHaveBeenCalledTimes(1);
  });

  it("refuses indexer_config on Prowlarr", async () => {
    await expect(new ProwlarrSyncer().run(instance({ indexer_config: { rss_sync_interval: 60 } }), "e2e")).rejects.toThrow(
      "indexer_config is not supported on Prowlarr",
    );
  });

  it("validates and syncs notifications on Prowlarr, passing notification tags to deleteUnmanagedInstanceTags", async () => {
    const { report } = await new ProwlarrSyncer().run(
      instance({
        notifications: {
          data: [{ name: "prowlarr-hook", type: "Webhook", tags: ["prowlarr-tag"] }],
        },
      }),
      "e2e",
    );

    expect(validateNotifications).toHaveBeenCalledTimes(1);
    expect(syncNotifications).toHaveBeenCalledTimes(1);
    expect(deleteUnmanagedInstanceTags).toHaveBeenCalledTimes(1);
    const deleteTagsOpts = deleteUnmanagedInstanceTags.mock.calls[0]![2] as { referencedTagLists: unknown[] };
    expect(deleteTagsOpts.referencedTagLists).toContainEqual(["prowlarr-tag"]);
    expect(report.entries.map((e) => e.resourceType)).toContain("Notification");
  });
});
