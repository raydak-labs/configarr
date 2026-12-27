import { afterEach, expect, test, vi } from "vitest";
import { ServerCache } from "../cache";
import { SonarrClient } from "../clients/sonarr-client";
import { initEnvs } from "../env";
import type { MergedConfigInstance } from "../types/config.types";
import { SonarrImportListSync } from "./importListSonarr";

afterEach(() => vi.unstubAllGlobals());

test("sets Sonarr monitor options on create, detects drift on update, and preserves omitted keys", async () => {
  const schema = [
    {
      implementation: "CustomImport",
      enableAutomaticAdd: true,
      searchForMissingEpisodes: false,
      shouldMonitor: "all",
      monitorNewItems: "all",
      seriesType: "standard",
      seasonFolder: true,
      fields: [{ name: "baseUrl", value: "" }],
    },
  ];
  let current: Array<Record<string, unknown>> = [];
  const writes: Array<{ method: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === "/api") return Response.json({ current: "v3", deprecated: [] });
      if (request.method === "POST" && path === "/api/v3/importlist") {
        const body = (await request.json()) as Record<string, unknown>;
        writes.push({ method: "POST", body });
        current = [{ id: 7, ...body }];
        return Response.json(current[0]);
      }
      if (request.method === "PUT" && path === "/api/v3/importlist/7") {
        const body = (await request.json()) as Record<string, unknown>;
        writes.push({ method: "PUT", body });
        current = [body];
        return Response.json(body);
      }
      if (path === "/api/v3/importlist/schema") return Response.json(schema);
      if (path === "/api/v3/importlist") return Response.json(current);
      if (path === "/api/v3/qualityprofile") return Response.json([{ id: 1, name: "HD" }]);
      if (path === "/api/v3/rootfolder") return Response.json([{ id: 1, path: "/tv" }]);
      throw new Error(`Unexpected request: ${request.method} ${path}`);
    }),
  );

  const sync = new SonarrImportListSync(new SonarrClient("http://sonarr.test", "key"));
  const instance = {} as MergedConfigInstance;
  const item = {
    name: "My list",
    type: "CustomImport",
    enable_auto: false,
    search_on_add: true,
    should_monitor: "future",
    monitor_new_items: "none",
    series_type: "anime",
    season_folder: false,
    quality_profile: "HD",
    root_folder: "/tv",
    fields: { base_url: "http://127.0.0.1:1" },
  };

  expect(await sync.sync({ data: [item] }, new ServerCache(), instance)).toEqual([
    { resourceType: "ImportList", name: "My list", action: "create" },
  ]);
  expect(writes[0]).toMatchObject({
    method: "POST",
    body: {
      enableAutomaticAdd: false,
      searchForMissingEpisodes: true,
      shouldMonitor: "future",
      monitorNewItems: "none",
      seriesType: "anime",
      seasonFolder: false,
    },
  });

  // Idempotent second run writes nothing.
  expect(await sync.sync({ data: [item] }, new ServerCache(), instance)).toEqual([]);
  expect(writes).toHaveLength(1);

  // Drift in Sonarr UI is detected and corrected.
  current = [
    {
      ...current[0],
      shouldMonitor: "all",
      monitorNewItems: "all",
      seriesType: "standard",
      seasonFolder: true,
      searchForMissingEpisodes: false,
    },
  ];
  expect(await sync.sync({ data: [item] }, new ServerCache(), instance)).toEqual([
    {
      resourceType: "ImportList",
      name: "My list",
      action: "update",
      fieldChanges: [
        { field: "search_on_add", from: false, to: true },
        { field: "should_monitor", from: "all", to: "future" },
        { field: "monitor_new_items", from: "all", to: "none" },
        { field: "series_type", from: "standard", to: "anime" },
        { field: "season_folder", from: true, to: false },
      ],
    },
  ]);
  expect(writes[1]).toMatchObject({
    method: "PUT",
    body: {
      searchForMissingEpisodes: true,
      shouldMonitor: "future",
      monitorNewItems: "none",
      seriesType: "anime",
      seasonFolder: false,
    },
  });

  // Omitted keys preserve existing server values without reporting drift.
  current = [{ ...current[0], shouldMonitor: "pilot", monitorNewItems: "all", seriesType: "daily", seasonFolder: true }];
  const { should_monitor: _sm, monitor_new_items: _mn, series_type: _st, season_folder: _sf, ...omitted } = item;
  expect(await sync.sync({ data: [omitted] }, new ServerCache(), instance)).toEqual([]);
  expect(writes).toHaveLength(2);
});

test.each([
  { field: "enabled", value: true, message: "Import list 'enabled' is only supported by Radarr" },
  { field: "monitor", value: "movieOnly", message: "Import list 'monitor' is only supported by Radarr" },
  { field: "minimum_availability", value: "released", message: "Import list 'minimum_availability' is only supported by Radarr" },
  { field: "should_monitor", value: "unknown", message: "Unknown Sonarr should_monitor value 'unknown'" },
  { field: "should_monitor", value: "skip", message: "Unknown Sonarr should_monitor value 'skip'" },
  { field: "should_monitor", value: "latestSeason", message: "Unknown Sonarr should_monitor value 'latestSeason'" },
  { field: "monitor_new_items", value: "future", message: "Unknown Sonarr monitor_new_items value 'future'" },
  { field: "series_type", value: "movie", message: "Unknown Sonarr series_type value 'movie'" },
])("rejects $field=$value during Sonarr validateConfig", async ({ field, value, message }) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === "/api") return Response.json({ current: "v3", deprecated: [] });
      if (path === "/api/v3/importlist/schema") return Response.json([{ implementation: "CustomImport", fields: [] }]);
      if (path === "/api/v3/importlist") return Response.json([]);
      if (path === "/api/v3/qualityprofile") return Response.json([{ id: 1, name: "HD" }]);
      if (path === "/api/v3/rootfolder") return Response.json([{ id: 1, path: "/tv" }]);
      throw new Error(`Unexpected path: ${path}`);
    }),
  );
  const sync = new SonarrImportListSync(new SonarrClient("http://sonarr.test", "key"));
  await expect(
    sync.validateConfig(
      { data: [{ name: "My list", type: "CustomImport", quality_profile: "HD", root_folder: "/tv", [field]: value }] },
      { custom_formats: [], quality_profiles: [] },
    ),
  ).rejects.toThrow(message);
});

test.each([
  { apiVersion: "v3" as const, configPath: "/api/v3/config/importlist", tagPath: "/api/v3/tag" },
  { apiVersion: "v5" as const, configPath: "/api/v5/settings/importlist", tagPath: "/api/v5/tag" },
])("syncs Sonarr global import_lists.config and creates list_sync_tag on API $apiVersion", async ({ apiVersion, configPath, tagPath }) => {
  let serverConfig = { id: 1, listSyncLevel: "disabled", listSyncTag: 0 };
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      requests.push(`${request.method} ${path}`);
      if (path === "/api") return Response.json({ current: apiVersion, deprecated: [] });
      if (request.method === "GET" && path === configPath) return Response.json(serverConfig);
      if (request.method === "PUT" && path === `${configPath}/1`) {
        serverConfig = (await request.json()) as { id: number; listSyncLevel: string; listSyncTag: number };
        return Response.json(serverConfig);
      }
      if (request.method === "POST" && path === tagPath) {
        const body = (await request.json()) as { label: string };
        return Response.json({ id: 9, label: body.label });
      }
      throw new Error(`Unexpected request: ${request.method} ${path}`);
    }),
  );

  const sync = new SonarrImportListSync(new SonarrClient("http://sonarr.test", "key"));
  const instance = {} as MergedConfigInstance;
  const cache = new ServerCache();

  const first = await sync.sync({ config: { list_sync_level: "keepAndTag", list_sync_tag: "removed-from-list" } }, cache, instance);
  expect(first).toEqual([
    {
      resourceType: "ImportListConfig",
      name: "Global",
      action: "update",
      fieldChanges: [
        { field: "list_sync_level", from: "disabled", to: "keepAndTag" },
        { field: "list_sync_tag", from: 0, to: 9 },
      ],
    },
  ]);
  expect(serverConfig).toEqual({ id: 1, listSyncLevel: "keepAndTag", listSyncTag: 9 });
  expect(cache.tags).toEqual([{ id: 9, label: "removed-from-list" }]);
  expect(requests).toEqual(["GET /api", `GET ${configPath}`, `POST ${tagPath}`, `PUT ${configPath}/1`]);

  // Second run with different tag casing is idempotent.
  const second = await sync.sync({ config: { list_sync_level: "keepAndTag", list_sync_tag: "Removed-From-List" } }, cache, instance);
  expect(second).toEqual([]);

  // Switching away from keepAndTag and clearing list_sync_tag sets tag back to 0.
  const cleared = await sync.sync({ config: { list_sync_level: "disabled", list_sync_tag: null } }, cache, instance);
  expect(cleared).toEqual([
    {
      resourceType: "ImportListConfig",
      name: "Global",
      action: "update",
      fieldChanges: [
        { field: "list_sync_level", from: "keepAndTag", to: "disabled" },
        { field: "list_sync_tag", from: 9, to: 0 },
      ],
    },
  ]);
  expect(serverConfig).toEqual({ id: 1, listSyncLevel: "disabled", listSyncTag: 0 });

  // Numeric tag ID passes through without creating a tag.
  const numeric = await sync.sync({ config: { list_sync_level: "keepAndTag", list_sync_tag: 5 } }, cache, instance);
  expect(numeric).toEqual([
    {
      resourceType: "ImportListConfig",
      name: "Global",
      action: "update",
      fieldChanges: [
        { field: "list_sync_level", from: "disabled", to: "keepAndTag" },
        { field: "list_sync_tag", from: 0, to: 5 },
      ],
    },
  ]);
  expect(serverConfig).toEqual({ id: 1, listSyncLevel: "keepAndTag", listSyncTag: 5 });

  // Empty config block makes no API calls.
  const beforeEmpty = requests.length;
  expect(await sync.sync({ config: {} }, cache, instance)).toEqual([]);
  expect(requests).toHaveLength(beforeEmpty);
  expect(sync.getRetainedTagIds()).toEqual([]);

  // Omitting list_sync_tag under keepAndTag retains the server tag ID for unmanaged-tag protection.
  expect(await sync.sync({ config: { list_sync_level: "keepAndTag" } }, cache, instance)).toEqual([]);
  expect(sync.getRetainedTagIds()).toEqual([5]);

  // Explicit null clears the tag and drops retained-tag protection.
  expect(await sync.sync({ config: { list_sync_level: "disabled", list_sync_tag: null } }, cache, instance)).toHaveLength(1);
  expect(sync.getRetainedTagIds()).toEqual([]);
});

test("reports pending tag label and existing tag id accurately during Sonarr DRY_RUN", async () => {
  const prevDryRun = process.env.DRY_RUN;
  process.env.DRY_RUN = "true";
  initEnvs();
  let serverConfig = { id: 1, listSyncLevel: "disabled", listSyncTag: 0 };
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      requests.push(`${request.method} ${path}`);
      if (path === "/api") return Response.json({ current: "v3", deprecated: [] });
      if (request.method === "GET" && path === "/api/v3/config/importlist") {
        return Response.json(serverConfig);
      }
      throw new Error(`Unexpected request: ${request.method} ${path}`);
    }),
  );

  try {
    const sync = new SonarrImportListSync(new SonarrClient("http://sonarr.test", "key"));
    const instance = {} as MergedConfigInstance;

    const pending = await sync.sync(
      { config: { list_sync_level: "keepAndTag", list_sync_tag: "new-sync-tag" } },
      new ServerCache(),
      instance,
    );
    expect(pending).toEqual([
      {
        resourceType: "ImportListConfig",
        name: "Global",
        action: "update",
        fieldChanges: [
          { field: "list_sync_level", from: "disabled", to: "keepAndTag" },
          { field: "list_sync_tag", from: 0, to: "new-sync-tag" },
        ],
      },
    ]);

    // Existing tag in cache reports its numeric ID when changing, and no diff when already matching.
    const cache = new ServerCache();
    cache.tags = [{ id: 12, label: "existing-sync-tag" }];
    const existingChanged = await sync.sync(
      { config: { list_sync_level: "keepAndTag", list_sync_tag: "existing-sync-tag" } },
      cache,
      instance,
    );
    expect(existingChanged).toEqual([
      {
        resourceType: "ImportListConfig",
        name: "Global",
        action: "update",
        fieldChanges: [
          { field: "list_sync_level", from: "disabled", to: "keepAndTag" },
          { field: "list_sync_tag", from: 0, to: 12 },
        ],
      },
    ]);

    serverConfig = { id: 1, listSyncLevel: "keepAndTag", listSyncTag: 12 };
    expect(await sync.sync({ config: { list_sync_level: "keepAndTag", list_sync_tag: "existing-sync-tag" } }, cache, instance)).toEqual([]);

    expect(requests).toEqual([
      "GET /api",
      "GET /api/v3/config/importlist",
      "GET /api/v3/config/importlist",
      "GET /api/v3/config/importlist",
    ]);
  } finally {
    if (prevDryRun === undefined) delete process.env.DRY_RUN;
    else process.env.DRY_RUN = prevDryRun;
    initEnvs();
  }
});

test("validates Sonarr list_sync_level and keepAndTag tag requirement upfront", async () => {
  let serverConfig = { id: 1, listSyncLevel: "disabled", listSyncTag: 0 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path === "/api") return Response.json({ current: "v3", deprecated: [] });
      if (request.method === "GET" && path === "/api/v3/config/importlist") return Response.json(serverConfig);
      throw new Error(`Unexpected request: ${request.method} ${path}`);
    }),
  );

  const sync = new SonarrImportListSync(new SonarrClient("http://sonarr.test", "key"));
  const instance = {} as MergedConfigInstance;

  await expect(sync.validateConfig({ config: { list_sync_level: "removeAndKeep" } }, instance)).rejects.toThrow(
    "Unknown Sonarr list_sync_level value 'removeAndKeep'",
  );
  await expect(sync.validateConfig({ config: { list_sync_level: "keepAndTag", list_sync_tag: null } }, instance)).rejects.toThrow(
    "cannot be null when 'list_sync_level' is 'keepAndTag'",
  );
  await expect(sync.validateConfig({ config: { list_sync_level: "keepAndTag" } }, instance)).rejects.toThrow(
    "is required when 'list_sync_level' is 'keepAndTag'",
  );

  // Valid when server already has a sync tag.
  serverConfig = { id: 1, listSyncLevel: "keepAndTag", listSyncTag: 4 };
  await expect(sync.validateConfig({ config: { list_sync_level: "keepAndTag" } }, instance)).resolves.toBeUndefined();

  // Rejects clearing the tag while server stays on keepAndTag.
  await expect(sync.validateConfig({ config: { list_sync_tag: null } }, instance)).rejects.toThrow(
    "is required when 'list_sync_level' is 'keepAndTag'",
  );
});
