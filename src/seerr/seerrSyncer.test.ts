import { beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "../logger";
import { MediaServerConfigSchema } from "./mediaServer.types";
import { SeerrSyncer } from "./seerrSyncer";

const seerrClient = {
  getMainSettings: vi.fn(),
  updateMainSettings: vi.fn(),
  radarrServers: vi.fn(),
  sonarrServers: vi.fn(),
  getNotificationAgent: vi.fn(),
  updateNotificationAgent: vi.fn(),
};

const arrApi = () => ({
  list: vi.fn(async () => []),
  test: vi.fn(async () => ({ profiles: [{ id: 1, name: "Any" }], rootFolders: [{ path: "/data" }], tags: [] })),
  create: vi.fn(async () => undefined),
  update: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined),
});

const server = (name: string) => ({
  name,
  url: "http://arr:80",
  api_key: "key",
  active_profile: "Any",
  active_directory: "/data",
  is_4k: false,
  default: false,
  passthrough: {},
});

vi.mock("../logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock("../clients/client", () => ({ getClient: vi.fn(() => seerrClient) }));

const instance = { base_url: "http://seerr:5055", api_key: "key" };
const httpError = (status: number) => new Error(`HTTP ${status}`, { cause: { response: { status } } });

describe("SeerrSyncer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reports an empty diff for a set-up instance", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });

    const result = await new SeerrSyncer().run(instance, "main");

    expect(result).toEqual({ report: { arrType: "SEERR", instanceName: "main", entries: [] }, errors: [] });
  });

  it("reports a 403 from the settings API as a set-up error instead of throwing", async () => {
    seerrClient.getMainSettings.mockRejectedValue(httpError(403));

    const result = await new SeerrSyncer().run(instance, "main");

    expect(result.report.entries).toEqual([]);
    expect(result.errors).toEqual([expect.stringContaining("Seerr must be set up before configarr can manage it")]);
  });

  it("syncs main_settings and reports the change", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });

    const result = await new SeerrSyncer().run({ ...instance, main_settings: { applicationTitle: "Configarr" } }, "main");

    expect(seerrClient.updateMainSettings).toHaveBeenCalledWith({ applicationTitle: "Configarr" });
    expect(result.report.entries).toEqual([expect.objectContaining({ resourceType: "SeerrMainSettings", action: "update" })]);
  });

  it("reports a media_server value error and still syncs main_settings", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr", mediaServerType: 4 });

    const result = await new SeerrSyncer().run(
      {
        ...instance,
        main_settings: { applicationTitle: "Configarr" },
        media_server: MediaServerConfigSchema.parse({ type: "jellyfin", url: "http://jellyfin:8096" }),
      },
      "main",
    );

    expect(seerrClient.updateMainSettings).toHaveBeenCalled();
    expect(result.errors).toEqual([expect.stringContaining("media_server: type is 'jellyfin'")]);
  });

  it("syncs both server lists and reports a server that cannot be tested as an error", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });
    const radarr = arrApi();
    const sonarr = arrApi();
    sonarr.test.mockRejectedValue(new Error("HTTP 500"));
    seerrClient.radarrServers.mockReturnValue(radarr);
    seerrClient.sonarrServers.mockReturnValue(sonarr);

    const result = await new SeerrSyncer().run(
      { ...instance, radarr_servers: { data: [server("Radarr")] }, sonarr_servers: { data: [{ ...server("Sonarr"), passthrough: {} }] } },
      "main",
    );

    expect(radarr.create).toHaveBeenCalled();
    expect(result.report.entries).toEqual([{ resourceType: "SeerrRadarrServer", name: "Radarr", action: "create" }]);
    expect(result.errors).toEqual(["Sonarr server 'Sonarr': Seerr could not connect (HTTP 500)"]);
  });

  it("cleans up a server list that has no data, and logs a lost default", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });
    const sonarr = arrApi();
    sonarr.list.mockResolvedValue([{ id: 0, name: "Old", is4k: false, isDefault: true }] as never);
    seerrClient.sonarrServers.mockReturnValue(sonarr);

    const result = await new SeerrSyncer().run({ ...instance, sonarr_servers: { delete_unmanaged: { enabled: true } } }, "main");

    expect(sonarr.delete).toHaveBeenCalledWith(0);
    expect(result.report.entries).toEqual([{ resourceType: "SeerrSonarrServer", name: "Old", action: "delete" }]);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("non-4K Sonarr"));
  });

  it("syncs notifications and fails the instance at the end for a failed agent", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });
    seerrClient.getNotificationAgent.mockResolvedValue({ enabled: false, types: 0, options: {} });
    seerrClient.updateNotificationAgent.mockImplementation(async (agent: string) => {
      if (agent === "discord") throw new Error("HTTP 400");
    });

    const result = await new SeerrSyncer().run(
      {
        ...instance,
        notifications: {
          data: [
            { type: "discord", enabled: true },
            { type: "slack", enabled: true },
          ],
        },
      },
      "main",
    );

    expect(result.report.entries).toEqual([expect.objectContaining({ resourceType: "SeerrNotification", name: "slack" })]);
    expect(result.errors).toEqual(["notifications.discord: HTTP 400"]);
  });

  it("keeps earlier entries and runs later features when a server list read fails", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });
    seerrClient.getNotificationAgent.mockResolvedValue({ enabled: false, types: 0, options: {} });
    seerrClient.updateNotificationAgent.mockResolvedValue(undefined);
    const radarr = arrApi();
    radarr.list.mockRejectedValue(new Error("HTTP 500"));
    seerrClient.radarrServers.mockReturnValue(radarr);

    const result = await new SeerrSyncer().run(
      {
        ...instance,
        main_settings: { applicationTitle: "Configarr" },
        radarr_servers: { data: [server("Radarr")] },
        notifications: { data: [{ type: "slack", enabled: true }] },
      },
      "main",
    );

    expect(result.report.entries).toEqual([
      expect.objectContaining({ resourceType: "SeerrMainSettings" }),
      expect.objectContaining({ resourceType: "SeerrNotification", name: "slack" }),
    ]);
    expect(result.errors).toEqual(["radarr_servers: HTTP 500"]);
  });

  it("reports a failed main_settings write with its entry and still runs later features", async () => {
    seerrClient.getMainSettings.mockResolvedValue({ applicationTitle: "Seerr" });
    seerrClient.updateMainSettings.mockRejectedValueOnce(new Error("HTTP 500"));
    seerrClient.getNotificationAgent.mockResolvedValue({ enabled: false, types: 0, options: {} });
    seerrClient.updateNotificationAgent.mockResolvedValue(undefined);

    const result = await new SeerrSyncer().run(
      { ...instance, main_settings: { applicationTitle: "Configarr" }, notifications: { data: [{ type: "slack", enabled: true }] } },
      "main",
    );

    expect(result.report.entries).toEqual([
      expect.objectContaining({ resourceType: "SeerrMainSettings" }),
      expect.objectContaining({ resourceType: "SeerrNotification" }),
    ]);
    expect(result.errors).toEqual(["main_settings: Seerr rejected the update (HTTP 500)"]);
  });

  it("lets any other settings failure fail the instance", async () => {
    seerrClient.getMainSettings.mockRejectedValue(httpError(500));

    await expect(new SeerrSyncer().run(instance, "main")).rejects.toThrow("HTTP 500");
  });
});
