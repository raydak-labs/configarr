import { afterEach, expect, test, vi } from "vitest";
import { ServerCache } from "../cache";
import { RadarrClient } from "../clients/radarr-client";
import { initEnvs } from "../env";
import type { MergedConfigInstance } from "../types/config.types";
import { RadarrImportListSync } from "./importListRadarr";

afterEach(() => vi.unstubAllGlobals());

test("preserves a masked provider secret on unchanged and unrelated updates", async () => {
  const fields = [
    { name: "apiKey", value: "********", privacy: "password" },
    { name: "credential", value: "********", privacy: "password" },
    { name: "listId", value: "old" },
  ];
  const item = { id: 2, name: "list", implementation: "Provider", enabled: false, qualityProfileId: 1, rootFolderPath: "/movies", fields };
  const writes: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (request.method === "PUT") {
        writes.push(await request.json());
        return Response.json(item);
      }
      if (path.endsWith("/importlist/schema")) return Response.json([{ implementation: "Provider", fields }]);
      if (path.endsWith("/importlist")) return Response.json([item]);
      if (path.endsWith("/qualityprofile")) return Response.json([{ id: 1, name: "HD" }]);
      if (path.endsWith("/rootfolder")) return Response.json([{ id: 1, path: "/movies" }]);
      throw new Error(`Unexpected path: ${path}`);
    }),
  );
  const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
  const instance = {} as MergedConfigInstance;
  const config = { name: "list", type: "Provider", fields: { api_key: "configured-secret", credential: "private-value", list_id: "old" } };
  expect(await sync.sync({ data: [config] }, new ServerCache(), instance)).toEqual([]);
  expect(writes).toHaveLength(0);
  const report = await sync.sync({ data: [{ ...config, fields: { ...config.fields, list_id: "new" } }] }, new ServerCache(), instance);
  expect(report).toHaveLength(1);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    fields: [
      { name: "apiKey", value: "********" },
      { name: "credential", value: "********" },
      { name: "listId", value: "new" },
    ],
  });
  expect(JSON.stringify(report)).not.toContain("configured-secret");
});

test.each([
  {
    label: "root folder",
    instance: { root_folders: ["/other"], quality_profiles: [] },
    message: "root folder is scheduled for removal",
    serverRoot: "/movies",
  },
  {
    label: "root folder with a trailing slash",
    instance: { root_folders: ["/movies"], quality_profiles: [] },
    message: "root folder is scheduled for removal",
    serverRoot: "/movies/",
    existingRoot: "/movies/",
  },
  {
    label: "existing root while switching to a new root",
    instance: { root_folders: ["/new"], quality_profiles: [] },
    message: "root folder is scheduled for removal",
    serverRoot: "/movies",
    existingRoot: "/movies",
    requestedRoot: "/new",
  },
  {
    label: "quality profile",
    instance: { quality_profiles: [], delete_unmanaged_quality_profiles: { enabled: true } },
    message: "quality profile is scheduled for removal",
    serverRoot: "/movies",
  },
  {
    label: "existing profile while switching to an ignored profile",
    instance: { quality_profiles: [], root_folders: ["/movies"], delete_unmanaged_quality_profiles: { enabled: true, ignore: ["HD"] } },
    message: "quality profile is scheduled for removal",
    serverRoot: "/movies",
    existingRoot: "/movies",
    existingProfileId: 2,
  },
])(
  "rejects an import list whose $label would be removed by the same run",
  async ({ instance, message, serverRoot, existingRoot, existingProfileId, requestedRoot }) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (path.endsWith("/importlist/schema")) return Response.json([{ implementation: "Provider", fields: [] }]);
        if (path.endsWith("/importlist"))
          return Response.json(
            existingRoot
              ? [
                  {
                    id: 2,
                    name: "list",
                    implementation: "Provider",
                    qualityProfileId: existingProfileId ?? 1,
                    rootFolderPath: existingRoot,
                  },
                ]
              : [],
          );
        if (path.endsWith("/qualityprofile"))
          return Response.json([
            { id: 1, name: "HD" },
            { id: 2, name: "Old" },
          ]);
        if (path.endsWith("/rootfolder")) return Response.json([{ id: 1, path: serverRoot }]);
        throw new Error(`Unexpected path: ${path}`);
      }),
    );
    const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
    await expect(
      sync.validateConfig(
        { data: [{ name: "list", type: "Provider", quality_profile: "HD", root_folder: requestedRoot ?? serverRoot }] },
        { ...instance, custom_formats: [] },
      ),
    ).rejects.toThrow(message);
  },
);

test("accepts an existing normalized root alias when one matching server root is retained", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/importlist/schema")) return Response.json([{ implementation: "Provider", fields: [] }]);
      if (path.endsWith("/importlist"))
        return Response.json([{ id: 2, name: "list", implementation: "Provider", qualityProfileId: 1, rootFolderPath: "/movies//" }]);
      if (path.endsWith("/qualityprofile")) return Response.json([{ id: 1, name: "HD" }]);
      if (path.endsWith("/rootfolder"))
        return Response.json([
          { id: 1, path: "/movies" },
          { id: 2, path: "/movies/" },
        ]);
      throw new Error(`Unexpected path: ${path}`);
    }),
  );
  const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
  await expect(
    sync.validateConfig(
      { data: [{ name: "list", type: "Provider", quality_profile: "HD", root_folder: "/movies//" }] },
      { custom_formats: [], quality_profiles: [], root_folders: ["/movies/"] },
    ),
  ).resolves.toBeUndefined();
});

test.each([
  {
    label: "retained server root referenced with a trailing slash",
    serverRoot: "/movies",
    requestedRoot: "/movies/",
    rootFolders: ["/movies"],
    ignore: ["HD"],
  },
  { label: "root created in the same run", serverRoot: "/other", requestedRoot: "/movies", rootFolders: ["/movies"], ignore: ["HD"] },
  {
    label: "new root replacing an equivalent existing root",
    serverRoot: "/movies/",
    requestedRoot: "/movies",
    rootFolders: ["/movies"],
    ignore: ["HD"],
  },
])("accepts a $label and an ignored quality profile", async ({ serverRoot, requestedRoot, rootFolders, ignore }) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/importlist/schema")) return Response.json([{ implementation: "Provider", fields: [] }]);
      if (path.endsWith("/importlist")) return Response.json([]);
      if (path.endsWith("/qualityprofile")) return Response.json([{ id: 1, name: "HD" }]);
      if (path.endsWith("/rootfolder")) return Response.json([{ id: 1, path: serverRoot }]);
      throw new Error(`Unexpected path: ${path}`);
    }),
  );
  const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
  await expect(
    sync.validateConfig(
      { data: [{ name: "list", type: "Provider", quality_profile: "HD", root_folder: requestedRoot }] },
      { custom_formats: [], quality_profiles: [], root_folders: rootFolders, delete_unmanaged_quality_profiles: { enabled: true, ignore } },
    ),
  ).resolves.toBeUndefined();
});

test("does not treat an unlisted root folder as scheduled for removal when deletions are skipped", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/importlist/schema")) return Response.json([{ implementation: "Provider", fields: [] }]);
      if (path.endsWith("/importlist")) return Response.json([]);
      if (path.endsWith("/qualityprofile")) return Response.json([{ id: 1, name: "HD" }]);
      if (path.endsWith("/rootfolder")) return Response.json([{ id: 1, path: "/template" }]);
      throw new Error(`Unexpected path: ${path}`);
    }),
  );
  const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
  const lists = { data: [{ name: "list", type: "Provider", quality_profile: "HD", root_folder: "/template" }] };
  const instance = { custom_formats: [], quality_profiles: [], root_folders: ["/own"] };

  await expect(sync.validateConfig(lists, instance)).rejects.toThrow("root folder is scheduled for removal");
  await expect(sync.validateConfig(lists, instance, { skipDeletions: true })).resolves.toBeUndefined();
});

test("sets monitor and minimum_availability on create, detects drift on update, and preserves omitted keys", async () => {
  const schema = [
    {
      implementation: "RadarrImport",
      monitor: "movieAndCollection",
      minimumAvailability: "tba",
      enabled: true,
      enableAuto: true,
      searchOnAdd: true,
      fields: [],
    },
  ];
  let current: Array<Record<string, unknown>> = [];
  const writes: Array<{ method: string; body: Record<string, unknown> }> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (request.method === "POST" && path.endsWith("/importlist")) {
        const body = (await request.json()) as Record<string, unknown>;
        writes.push({ method: "POST", body });
        current = [{ id: 10, ...body }];
        return Response.json(current[0]);
      }
      if (request.method === "PUT" && path.endsWith("/importlist/10")) {
        const body = (await request.json()) as Record<string, unknown>;
        writes.push({ method: "PUT", body });
        current = [body];
        return Response.json(body);
      }
      if (path.endsWith("/importlist/schema")) return Response.json(schema);
      if (path.endsWith("/importlist")) return Response.json(current);
      if (path.endsWith("/qualityprofile")) return Response.json([{ id: 1, name: "HD" }]);
      if (path.endsWith("/rootfolder")) return Response.json([{ id: 1, path: "/movies" }]);
      throw new Error(`Unexpected request: ${request.method} ${path}`);
    }),
  );

  const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
  const instance = {} as MergedConfigInstance;
  const item = {
    name: "Primary",
    type: "RadarrImport",
    quality_profile: "HD",
    root_folder: "/movies",
    monitor: "movieOnly",
    minimum_availability: "released",
  };

  expect(await sync.sync({ data: [item] }, new ServerCache(), instance)).toEqual([
    { resourceType: "ImportList", name: "Primary", action: "create" },
  ]);
  expect(writes[0]).toMatchObject({
    method: "POST",
    body: { monitor: "movieOnly", minimumAvailability: "released" },
  });

  // Unchanged second run writes nothing.
  expect(await sync.sync({ data: [item] }, new ServerCache(), instance)).toEqual([]);
  expect(writes).toHaveLength(1);

  // Drift in UI is detected and corrected.
  current = [{ ...current[0], monitor: "movieAndCollection", minimumAvailability: "announced" }];
  expect(await sync.sync({ data: [item] }, new ServerCache(), instance)).toEqual([
    {
      resourceType: "ImportList",
      name: "Primary",
      action: "update",
      fieldChanges: [
        { field: "monitor", from: "movieAndCollection", to: "movieOnly" },
        { field: "minimum_availability", from: "announced", to: "released" },
      ],
    },
  ]);
  expect(writes[1]).toMatchObject({
    method: "PUT",
    body: { monitor: "movieOnly", minimumAvailability: "released" },
  });

  // Omitting monitor and minimum_availability preserves existing server values without drift.
  current = [{ ...current[0], monitor: "none", minimumAvailability: "inCinemas" }];
  const { monitor: _m, minimum_availability: _a, ...omitted } = item;
  expect(await sync.sync({ data: [omitted] }, new ServerCache(), instance)).toEqual([]);
  expect(writes).toHaveLength(2);
});

test.each([
  { field: "monitor", value: "invalid", message: "Unknown Radarr monitor value 'invalid'" },
  { field: "minimum_availability", value: "deleted", message: "Unknown Radarr minimum_availability value 'deleted'" },
  { field: "should_monitor", value: "all", message: "Import list 'should_monitor' is only supported by Sonarr" },
  { field: "monitor_new_items", value: "all", message: "Import list 'monitor_new_items' is only supported by Sonarr" },
  { field: "series_type", value: "standard", message: "Import list 'series_type' is only supported by Sonarr" },
  { field: "season_folder", value: true, message: "Import list 'season_folder' is only supported by Sonarr" },
  { field: "language", value: "English", message: "Import list 'language' is only supported by Sonarr v5" },
])("rejects $field=$value during Radarr validateConfig", async ({ field, value, message }) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/importlist/schema")) return Response.json([{ implementation: "RadarrImport", fields: [] }]);
      if (path.endsWith("/importlist")) return Response.json([]);
      if (path.endsWith("/qualityprofile")) return Response.json([{ id: 1, name: "HD" }]);
      if (path.endsWith("/rootfolder")) return Response.json([{ id: 1, path: "/movies" }]);
      throw new Error(`Unexpected path: ${path}`);
    }),
  );
  const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
  await expect(
    sync.validateConfig(
      { data: [{ name: "Primary", type: "RadarrImport", quality_profile: "HD", root_folder: "/movies", [field]: value }] },
      { custom_formats: [], quality_profiles: [] },
    ),
  ).rejects.toThrow(message);
});

test("syncs Radarr global import_lists.config without touching list endpoints when data is omitted", async () => {
  let serverConfig = { id: 1, listSyncLevel: "disabled" };
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      requests.push(`${request.method} ${path}`);
      if (request.method === "GET" && path === "/api/v3/config/importlist") return Response.json(serverConfig);
      if (request.method === "PUT" && path === "/api/v3/config/importlist/1") {
        serverConfig = (await request.json()) as { id: number; listSyncLevel: string };
        return Response.json(serverConfig);
      }
      throw new Error(`Unexpected request: ${request.method} ${path}`);
    }),
  );

  const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
  const instance = {} as MergedConfigInstance;

  await expect(sync.validateConfig({ config: { list_sync_level: "removeAndKeep" } }, instance)).resolves.toBeUndefined();
  expect(requests).toEqual([]);

  const first = await sync.sync({ config: { list_sync_level: "removeAndKeep" } }, new ServerCache(), instance);
  expect(first).toEqual([
    {
      resourceType: "ImportListConfig",
      name: "Global",
      action: "update",
      fieldChanges: [{ field: "list_sync_level", from: "disabled", to: "removeAndKeep" }],
    },
  ]);
  expect(serverConfig).toEqual({ id: 1, listSyncLevel: "removeAndKeep" });
  expect(requests).toEqual(["GET /api/v3/config/importlist", "PUT /api/v3/config/importlist/1"]);

  // Idempotent second run makes no PUT.
  const second = await sync.sync({ config: { list_sync_level: "removeAndKeep" } }, new ServerCache(), instance);
  expect(second).toEqual([]);
  expect(requests).toEqual(["GET /api/v3/config/importlist", "PUT /api/v3/config/importlist/1", "GET /api/v3/config/importlist"]);

  // Empty config block makes no API calls at all.
  const empty = await sync.sync({ config: {} }, new ServerCache(), instance);
  expect(empty).toEqual([]);
  expect(requests).toHaveLength(3);
});

test("respects DRY_RUN for Radarr import_lists.config and rejects unsupported options", async () => {
  const prevDryRun = process.env.DRY_RUN;
  process.env.DRY_RUN = "true";
  initEnvs();
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const path = new URL(request.url).pathname;
      requests.push(`${request.method} ${path}`);
      if (request.method === "GET" && path === "/api/v3/config/importlist") {
        return Response.json({ id: 1, listSyncLevel: "disabled" });
      }
      throw new Error(`Unexpected request: ${request.method} ${path}`);
    }),
  );

  try {
    const sync = new RadarrImportListSync(new RadarrClient("http://radarr.test", "key"));
    const instance = {} as MergedConfigInstance;

    expect(await sync.sync({ config: { list_sync_level: "keepAndUnmonitor" } }, new ServerCache(), instance)).toEqual([
      {
        resourceType: "ImportListConfig",
        name: "Global",
        action: "update",
        fieldChanges: [{ field: "list_sync_level", from: "disabled", to: "keepAndUnmonitor" }],
      },
    ]);
    expect(requests).toEqual(["GET /api/v3/config/importlist"]);

    await expect(sync.validateConfig({ config: { list_sync_level: "keepAndTag" } }, instance)).rejects.toThrow(
      "Unknown Radarr list_sync_level value 'keepAndTag'",
    );
    await expect(sync.validateConfig({ config: { list_sync_tag: "removed" } }, instance)).rejects.toThrow(
      "Import list config 'list_sync_tag' is only supported by Sonarr",
    );
  } finally {
    if (prevDryRun === undefined) delete process.env.DRY_RUN;
    else process.env.DRY_RUN = prevDryRun;
    initEnvs();
  }
});
