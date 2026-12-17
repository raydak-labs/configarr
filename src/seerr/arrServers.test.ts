import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SeerrArrServerApi, SeerrRadarrSettings, SeerrSonarrSettings } from "../clients/seerr-client";
import { syncRadarrServers, syncSonarrServers } from "./arrServers";
import { SeerrRadarrServersSchema, SeerrSonarrServersSchema } from "./arrServers.types";

const choices = {
  profiles: [
    { id: 1, name: "Any" },
    { id: 4, name: "HD-1080p" },
  ],
  rootFolders: [{ id: 1, path: "/movies" }],
  tags: [{ id: 3, label: "seerr" }],
};

const existingRadarr = (extra: Partial<SeerrRadarrSettings> = {}): SeerrRadarrSettings => ({
  id: 0,
  name: "Radarr",
  hostname: "radarr",
  port: 7878,
  useSsl: false,
  baseUrl: "",
  apiKey: "key",
  activeProfileId: 4,
  activeProfileName: "HD-1080p",
  activeDirectory: "/movies",
  is4k: false,
  isDefault: true,
  minimumAvailability: "released",
  syncEnabled: false,
  ...extra,
});

const fakeApi = <Server>(servers: Server[]) => ({
  list: vi.fn(async () => servers),
  test: vi.fn(async () => choices),
  create: vi.fn(async () => undefined),
  update: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined),
});

const radarrData = (...servers: Record<string, unknown>[]) =>
  SeerrRadarrServersSchema.parse({
    data: (servers.length > 0 ? servers : [{}]).map((extra) => ({
      name: "Radarr",
      url: "http://radarr:7878",
      api_key: "key",
      active_profile: "HD-1080p",
      active_directory: "/movies",
      default: true,
      ...extra,
    })),
  });

describe("syncRadarrServers", () => {
  let api: ReturnType<typeof fakeApi<SeerrRadarrSettings>> & SeerrArrServerApi<SeerrRadarrSettings>;

  beforeEach(() => {
    api = fakeApi([existingRadarr()]);
  });

  it("tests each server with its own connection", async () => {
    await syncRadarrServers(api, radarrData({ url: "https://r.example.com/radarr", api_key: "other" }), false);

    expect(api.test).toHaveBeenCalledWith({ hostname: "r.example.com", port: 443, useSsl: true, baseUrl: "/radarr", apiKey: "other" });
  });

  it("does nothing when the matched server already matches", async () => {
    const result = await syncRadarrServers(api, radarrData(), false);

    expect(result).toEqual({ entries: [], errors: [], warnings: [] });
    expect(api.update).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });

  it("puts the existing server with the configured keys overlaid, keeping unlisted ones", async () => {
    const result = await syncRadarrServers(api, radarrData({ api_key: "rotated", sync_enabled: true }), false);

    expect(result.entries).toEqual([
      {
        resourceType: "SeerrRadarrServer",
        name: "Radarr",
        action: "update",
        fieldChanges: [
          { field: "syncEnabled", from: false, to: true },
          { field: "apiKey", from: "key", to: "rotated" },
        ],
      },
    ]);
    const { id: _id, ...body } = existingRadarr({ apiKey: "rotated", syncEnabled: true });
    expect(api.update).toHaveBeenCalledWith(0, body);
  });

  it("creates a server no existing name matches, with Seerr's required defaults", async () => {
    const result = await syncRadarrServers(api, radarrData({ name: "Radarr 4K", is_4k: true, default: false }), false);

    expect(result.entries).toEqual([{ resourceType: "SeerrRadarrServer", name: "Radarr 4K", action: "create" }]);
    expect(api.create).toHaveBeenCalledWith({
      name: "Radarr 4K",
      hostname: "radarr",
      port: 7878,
      useSsl: false,
      baseUrl: "",
      apiKey: "key",
      activeProfileId: 4,
      activeProfileName: "HD-1080p",
      activeDirectory: "/movies",
      is4k: true,
      isDefault: false,
      minimumAvailability: "released",
    });
  });

  it("skips a name more than one existing server has, and continues", async () => {
    api = fakeApi([existingRadarr(), existingRadarr({ id: 1 })]);

    const result = await syncRadarrServers(api, radarrData({ api_key: "rotated" }, { name: "Other", default: false }), false);

    expect(result.errors).toEqual(["Radarr server 'Radarr': 2 Seerr servers have this name; rename or remove the extras in Seerr."]);
    expect(api.update).not.toHaveBeenCalled();
    expect(api.create).toHaveBeenCalledTimes(1);
  });

  it("skips a server whose /test fails, and continues", async () => {
    api.test.mockRejectedValueOnce(new Error("HTTP 500"));

    const result = await syncRadarrServers(api, radarrData({ api_key: "rotated" }, { name: "Other", default: false }), false);

    expect(result.errors).toEqual(["Radarr server 'Radarr': Seerr could not connect (HTTP 500)"]);
    expect(api.update).not.toHaveBeenCalled();
    expect(result.entries).toEqual([expect.objectContaining({ name: "Other", action: "create" })]);
  });

  it("skips a server with an unknown name", async () => {
    const result = await syncRadarrServers(api, radarrData({ active_profile: "Ultra" }), false);

    expect(result.errors).toEqual([expect.stringMatching(/^Radarr server 'Radarr': active_profile 'Ultra' not found/)]);
    expect(api.update).not.toHaveBeenCalled();
  });

  it("reports a rejected write as an error for that server", async () => {
    api.update.mockRejectedValueOnce(new Error("HTTP 400"));

    const result = await syncRadarrServers(api, radarrData({ api_key: "rotated" }), false);

    expect(result.errors).toEqual(["Radarr server 'Radarr': Seerr rejected the update (HTTP 400)"]);
  });

  it("reports changes on a dry run and writes nothing", async () => {
    const result = await syncRadarrServers(api, radarrData({ api_key: "rotated" }, { name: "Other", default: false }), true);

    expect(result.entries.map((entry) => entry.action)).toEqual(["update", "create"]);
    expect(api.update).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
  });
});

describe("syncRadarrServers with delete_unmanaged", () => {
  const withCleanup = (list: ReturnType<typeof radarrData>, ignore?: string[]) => ({
    ...list,
    delete_unmanaged: { enabled: true, ignore },
  });

  it("deletes servers named in neither data nor ignore, highest id first, after the writes", async () => {
    const api = fakeApi([
      existingRadarr(),
      existingRadarr({ id: 1, name: "Old", isDefault: false }),
      existingRadarr({ id: 2, name: "Kept", isDefault: false }),
      existingRadarr({ id: 3, name: "Older 4K", is4k: true, isDefault: false }),
    ]);

    const result = await syncRadarrServers(api, withCleanup(radarrData({ api_key: "rotated" }), ["Kept"]), false);

    expect(result.entries).toEqual([
      expect.objectContaining({ name: "Radarr", action: "update" }),
      { resourceType: "SeerrRadarrServer", name: "Older 4K", action: "delete" },
      { resourceType: "SeerrRadarrServer", name: "Old", action: "delete" },
    ]);
    expect(api.delete.mock.calls).toEqual([[3], [1]]);
    expect(api.update.mock.invocationCallOrder[0]).toBeLessThan(api.delete.mock.invocationCallOrder[0] ?? 0);
  });

  it("keeps a configured server whose /test failed", async () => {
    const api = fakeApi([existingRadarr()]);
    api.test.mockRejectedValueOnce(new Error("HTTP 500"));

    const result = await syncRadarrServers(api, withCleanup(radarrData({ api_key: "rotated" })), false);

    expect(result.errors).toHaveLength(1);
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("keeps every server sharing a configured name, and deletes all unmanaged duplicates", async () => {
    const api = fakeApi([
      existingRadarr(),
      existingRadarr({ id: 1, isDefault: false }),
      existingRadarr({ id: 2, name: "Dup", isDefault: false }),
      existingRadarr({ id: 3, name: "Dup", isDefault: false }),
    ]);

    const result = await syncRadarrServers(api, withCleanup(radarrData()), false);

    expect(result.errors).toEqual([expect.stringContaining("2 Seerr servers have this name")]);
    expect(api.delete.mock.calls).toEqual([[3], [2]]);
  });

  it("reports deletes on a dry run and deletes nothing", async () => {
    const api = fakeApi([existingRadarr(), existingRadarr({ id: 1, name: "Old", isDefault: false })]);

    const result = await syncRadarrServers(api, withCleanup(radarrData()), true);

    expect(result.entries).toEqual([{ resourceType: "SeerrRadarrServer", name: "Old", action: "delete" }]);
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("deletes nothing when cleanup is off", async () => {
    const api = fakeApi([existingRadarr(), existingRadarr({ id: 1, name: "Old", isDefault: false })]);

    const result = await syncRadarrServers(api, { ...radarrData(), delete_unmanaged: { enabled: false } }, false);

    expect(result.entries).toEqual([]);
    expect(api.delete).not.toHaveBeenCalled();
  });

  it("warns when a delete leaves a pair that had a default without one", async () => {
    const api = fakeApi([
      existingRadarr({ isDefault: false }),
      existingRadarr({ id: 1, name: "Old", isDefault: true }),
      existingRadarr({ id: 2, name: "Old 4K", is4k: true, isDefault: true }),
    ]);

    const result = await syncRadarrServers(api, withCleanup(radarrData({ default: false }), ["Old 4K"]), false);

    expect(result.warnings).toEqual(["No default non-4K Radarr server; requests will not be sent."]);
  });

  it("does not warn about a pair that had no default before the run", async () => {
    const api = fakeApi([existingRadarr({ isDefault: false }), existingRadarr({ id: 1, name: "Old", is4k: true, isDefault: false })]);

    const result = await syncRadarrServers(api, withCleanup(radarrData({ default: false })), false);

    expect(result.warnings).toEqual([]);
  });

  it("warns when an update unsets the only default", async () => {
    const api = fakeApi([existingRadarr()]);

    const result = await syncRadarrServers(api, radarrData({ default: false }), false);

    expect(result.warnings).toEqual(["No default non-4K Radarr server; requests will not be sent."]);
  });

  it("does not warn when the default moves to another server", async () => {
    const api = fakeApi([existingRadarr(), existingRadarr({ id: 1, name: "Old", isDefault: false })]);

    const result = await syncRadarrServers(api, withCleanup(radarrData({ default: false }, { name: "New", default: true })), false);

    expect(result.warnings).toEqual([]);
  });
});

describe("syncSonarrServers", () => {
  it("creates a Sonarr server with season folders off unless configured", async () => {
    const api = fakeApi<SeerrSonarrSettings>([]);
    const data = SeerrSonarrServersSchema.parse({
      data: [{ name: "Sonarr", url: "http://sonarr:8989", api_key: "key", active_profile: "Any", active_directory: "/movies" }],
    });

    const result = await syncSonarrServers(api, data, false);

    expect(result.entries).toEqual([{ resourceType: "SeerrSonarrServer", name: "Sonarr", action: "create" }]);
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ activeProfileId: 1, enableSeasonFolders: false }));
  });
});
