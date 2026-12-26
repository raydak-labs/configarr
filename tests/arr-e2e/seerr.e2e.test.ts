/**
 * Live Seerr e2e (experimental), against the Seerr container. seed-seerr.sh has created the
 * admin user, so the API key reaches /settings/*.
 */
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { MainSettings } from "../../src/__generated__/seerr/data-contracts";
import { RadarrClient } from "../../src/clients/radarr-client";
import {
  SEERR_NOTIFICATION_AGENTS,
  type SeerrArrServerApi,
  type SeerrJellyfinSettings,
  type SeerrNotificationAgent,
  type SeerrNotificationAgentSettings,
} from "../../src/clients/seerr-client";
import { SonarrClient } from "../../src/clients/sonarr-client";
import { splitUrl } from "../../src/seerr/url";
import { arrConnection, E2E_ROOT_A, seerrConnection } from "./config";
import {
  assertDiffUpToDate,
  assertNoErrorLogs,
  assertPipelineSucceeded,
  configureJellyfinStub,
  createSeerrClient,
  findNamed,
  type JellyfinStubRequest,
  jellyfinStubConnection,
  nonE2eNames,
  resetJellyfinStub,
  syncConfig,
  takeJellyfinStubRequests,
  teardown,
} from "./helpers";

const seerrConfig = (instance: Record<string, unknown>) => ({ telemetry: false, seerr: { e2e: { ...seerrConnection(), ...instance } } });

const RADARR = arrConnection("RADARR");
const SONARR = arrConnection("SONARR");

type ArrServer = { id?: number; name: string; isDefault?: boolean };

/**
 * Seerr clears the other servers' default flag when one becomes default. Snapshot the non-e2e defaults
 * before a suite changes them; the returned function sets them back. Matched by id, since names may repeat;
 * Seerr keeps an id across deletes of other servers.
 */
const keepDefaults = async <Server extends ArrServer>(api: SeerrArrServerApi<Server>) => {
  const defaults = new Set((await api.list()).filter((server) => server.isDefault && !server.name.startsWith("e2e-")).map((s) => s.id));
  return async () => {
    for (const { id, ...server } of await api.list()) {
      if (id !== undefined && !server.isDefault && defaults.has(id)) await api.update(id, { ...server, isDefault: true });
    }
  };
};

describe("seerr main settings", () => {
  const client = createSeerrClient();
  let original: MainSettings;

  beforeAll(async () => {
    original = await client.getMainSettings();
  });

  afterAll(async () => {
    // POST deep-merges, so posting the snapshot puts every key the tests touched back. apiKey is read-only.
    const { apiKey: _apiKey, ...restorable } = original;
    await client.updateMainSettings(restorable);
  });

  const mainSettings = (applicationTitle: string) => ({
    application_title: applicationTitle,
    hide_available: !original.hideAvailable,
    defaultPermissions: 32 + 2048,
  });

  test("create, update, then an idempotent second run", async () => {
    const created = await syncConfig(seerrConfig({ main_settings: mainSettings("e2e-seerr") }));
    assertPipelineSucceeded(created.result, ["SEERR"]);
    assertNoErrorLogs(created.result);
    expect(created.result.stdout).toContain("SeerrMainSettings");
    expect(await client.getMainSettings()).toMatchObject({
      applicationTitle: "e2e-seerr",
      hideAvailable: !original.hideAvailable,
      defaultPermissions: 32 + 2048,
    });

    const updated = await syncConfig(seerrConfig({ main_settings: mainSettings("e2e-seerr-updated") }), created.workspace);
    assertPipelineSucceeded(updated.result, ["SEERR"]);
    // Unlisted keys are left as they were.
    expect(await client.getMainSettings()).toEqual({
      ...original,
      applicationTitle: "e2e-seerr-updated",
      hideAvailable: !original.hideAvailable,
      defaultPermissions: 32 + 2048,
    });

    const second = await syncConfig(seerrConfig({ main_settings: mainSettings("e2e-seerr-updated") }), created.workspace);
    assertDiffUpToDate(second.result, ["SEERR"]);
  });

  test("a dry run reports the change and writes nothing", async () => {
    const before = await client.getMainSettings();

    const { result } = await syncConfig(seerrConfig({ main_settings: { application_title: "e2e-seerr-dry" } }), undefined, {
      dryRun: true,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("SeerrMainSettings");
    expect((await client.getMainSettings()).applicationTitle).toBe(before.applicationTitle);
  });
});

describe("seerr media server", () => {
  const client = createSeerrClient();
  const stub = jellyfinStubConnection();
  const JELLYFIN = 2;
  let originalType: number | undefined;
  let originalJellyfin: SeerrJellyfinSettings | undefined;

  beforeAll(async () => {
    // configarr only asserts the type; a real instance gets it from the setup wizard.
    originalType = (await client.getMainSettings()).mediaServerType;
    originalJellyfin = await client.getJellyfinSettings();
    await client.updateMainSettings({ mediaServerType: JELLYFIN });
    // Start apart from `created`, so a rerun after an interrupted create still writes.
    await resetJellyfinStub();
    const { hostname, port, useSsl, baseUrl } = splitUrl(stub.seerrUrl);
    await client.updateJellyfinSettings({
      ip: hostname,
      port,
      useSsl,
      urlBase: baseUrl,
      apiKey: stub.token,
      externalHostname: "https://jellyfin-e2e-seed.example.com",
    });
    await client.syncJellyfinLibraries();
    await takeJellyfinStubRequests();
  });

  afterAll(async () => {
    // Seerr live-tests every POST, so only a configured, reachable baseline can be written back; libraries ride along.
    if (originalJellyfin?.ip) {
      await client.updateJellyfinSettings({ ...originalJellyfin }).catch((error: unknown) => {
        console.warn(`Could not restore Seerr Jellyfin settings: ${String(error)}`);
      });
    }
    await client.updateMainSettings({ mediaServerType: originalType });
  });

  const mediaServer = (input: Record<string, unknown>) => ({
    media_server: { type: "jellyfin", url: stub.seerrUrl, api_key: stub.token, ...input },
  });
  const enabledLibraries = async () =>
    (await client.getJellyfinLibraries())
      .filter((library) => library.enabled)
      .map((library) => library.name)
      .sort();
  const paths = (requests: JellyfinStubRequest[]) => requests.map((request) => `${request.method} ${request.path}`);

  const created = mediaServer({ external_url: "https://jellyfin-e2e.example.com", libraries: ["E2E Movies"] });
  const updated = mediaServer({ external_url: "https://jellyfin-e2e-updated.example.com", libraries: ["E2E Shows"] });

  test("create, update, then an idempotent second run that never contacts the media server", async () => {
    const create = await syncConfig(seerrConfig(created));
    assertPipelineSucceeded(create.result, ["SEERR"]);
    assertNoErrorLogs(create.result);
    expect(create.result.stdout).toContain("SeerrMediaServer");
    const { hostname, port, useSsl, baseUrl } = splitUrl(stub.seerrUrl);
    expect(await client.getJellyfinSettings()).toMatchObject({
      ip: hostname,
      port,
      useSsl,
      urlBase: baseUrl,
      externalHostname: "https://jellyfin-e2e.example.com",
      apiKey: stub.token,
      serverId: "e2e-jellyfin-stub",
    });
    expect(await enabledLibraries()).toEqual(["E2E Movies"]);
    expect(paths(await takeJellyfinStubRequests())).toContain("GET /System/Info");

    const update = await syncConfig(seerrConfig(updated), create.workspace);
    assertPipelineSucceeded(update.result, ["SEERR"]);
    expect(update.result.stdout).toContain("SeerrLibrary");
    expect((await client.getJellyfinSettings()).externalHostname).toBe("https://jellyfin-e2e-updated.example.com");
    expect(await enabledLibraries()).toEqual(["E2E Shows"]);
    // A connection-unchanged update tests live but does not re-sync libraries it already knows.
    expect(paths(await takeJellyfinStubRequests())).toEqual(["GET /System/Info"]);

    const second = await syncConfig(seerrConfig(updated), create.workspace);
    assertDiffUpToDate(second.result, ["SEERR"]);
    expect(await takeJellyfinStubRequests()).toEqual([]);
  });

  test("a wrong api_key is a value error that writes nothing", async () => {
    const before = await client.getJellyfinSettings();

    const { result } = await syncConfig(seerrConfig({ media_server: { ...updated.media_server, api_key: "wrong" } }));

    // The e2e env sets STOP_ON_ERROR, so the failed instance ends the run.
    expect(result.exitCode).not.toBe(0);
    expect(result.stdout + result.stderr).toContain("Jellyfin rejected api_key");
    expect(await takeJellyfinStubRequests()).toEqual([{ method: "GET", path: "/System/Info", authorized: false }]);
    expect(await client.getJellyfinSettings()).toEqual(before);
  });

  test("retries a failed library sync after a connection change, then stays read-only on an unchanged run", async () => {
    const tokenB = `${stub.token}-server-b`;
    const serverBFolders = {
      Items: [
        { Id: "e2e-movies-b", Name: "E2E Movies", Type: "CollectionFolder", CollectionType: "movies" },
        { Id: "e2e-shows-b", Name: "E2E Shows", Type: "CollectionFolder", CollectionType: "tvshows" },
      ],
      TotalRecordCount: 2,
    };

    try {
      // Establish server A's libraries in Seerr (E2E Movies has ID e2e-movies).
      const initial = await syncConfig(seerrConfig(created));
      assertPipelineSucceeded(initial.result, ["SEERR"]);
      expect(await client.getJellyfinLibraries()).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "e2e-movies", name: "E2E Movies", enabled: true })]),
      );
      await takeJellyfinStubRequests();

      // Switch the stub to server B (same library names, new IDs) and make /Library/MediaFolders fail.
      await configureJellyfinStub({
        token: tokenB,
        systemInfo: { Id: "e2e-jellyfin-stub-b", ServerName: "E2E Jellyfin B", Version: "10.10.7" },
        mediaFolders: serverBFolders,
        failMediaFolders: true,
      });

      const serverBConfig = seerrConfig(
        mediaServer({ api_key: tokenB, external_url: "https://jellyfin-e2e.example.com", libraries: ["E2E Movies"] }),
      );
      const failedSync = await syncConfig(serverBConfig, initial.workspace);
      expect(failedSync.result.exitCode).not.toBe(0);
      expect(failedSync.result.stdout + failedSync.result.stderr).toContain("library sync failed");
      // Seerr saved the new connection, but kept server A's stale library IDs.
      expect(await client.getJellyfinSettings()).toMatchObject({ apiKey: tokenB, serverId: "e2e-jellyfin-stub-b" });
      expect(await client.getJellyfinLibraries()).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: "e2e-movies", name: "E2E Movies", enabled: true })]),
      );
      await takeJellyfinStubRequests();

      // Allow /Library/MediaFolders to succeed and rerun the exact same config.
      await configureJellyfinStub({ failMediaFolders: false });
      const retry = await syncConfig(serverBConfig, initial.workspace);
      assertPipelineSucceeded(retry.result, ["SEERR"]);
      assertNoErrorLogs(retry.result);
      expect(paths(await takeJellyfinStubRequests())).toEqual(["GET /Library/MediaFolders"]);
      expect(await client.getJellyfinLibraries()).toEqual([
        expect.objectContaining({ id: "e2e-movies-b", name: "E2E Movies", enabled: true }),
        expect.objectContaining({ id: "e2e-shows-b", name: "E2E Shows", enabled: false }),
      ]);

      // An unchanged run after the successful refresh does not contact the media server.
      const idempotent = await syncConfig(serverBConfig, initial.workspace);
      assertDiffUpToDate(idempotent.result, ["SEERR"]);
      expect(await takeJellyfinStubRequests()).toEqual([]);
    } finally {
      await resetJellyfinStub();
      const { hostname, port, useSsl, baseUrl } = splitUrl(stub.seerrUrl);
      await client.updateJellyfinSettings({ ip: hostname, port, useSsl, urlBase: baseUrl, apiKey: stub.token });
      await client.syncJellyfinLibraries();
      await takeJellyfinStubRequests();
    }
  });
});

describe("seerr arr servers", () => {
  const client = createSeerrClient();
  const radarrApi = client.radarrServers();
  const sonarrApi = client.sonarrServers();
  // Seerr reaches the arrs over the compose network, not through the host ports configarr uses.
  const radarrUrl = "http://radarr:7878";
  const sonarrUrl = "http://sonarr:8989";
  const radarr = new RadarrClient(RADARR.baseUrl, RADARR.apiKey);
  const sonarr = new SonarrClient(SONARR.baseUrl, SONARR.apiKey);
  const restoreDefaults: (() => Promise<void>)[] = [];
  const createdRootFolders: { arr: RadarrClient | SonarrClient; id: string }[] = [];
  const createdTags: { arr: RadarrClient | SonarrClient; id: string }[] = [];
  const STALE_KEY = "e2e-stale-api-key";

  const ensureRootAndTag = async (arr: RadarrClient | SonarrClient) => {
    if (!(await arr.getRootfolders()).some((folder) => folder.path === E2E_ROOT_A)) {
      const folder = await arr.addRootFolder({ path: E2E_ROOT_A });
      createdRootFolders.push({ arr, id: String(folder.id) });
    }
    if (!(await arr.getTags()).some((tag) => tag.label === "e2e-seerr")) {
      const tag = await arr.createTag({ label: "e2e-seerr" });
      createdTags.push({ arr, id: String(tag.id) });
    }
  };

  const seedRadarr = (name: string) =>
    radarrApi.create({
      name,
      hostname: "radarr",
      port: 7878,
      useSsl: false,
      apiKey: STALE_KEY,
      activeProfileId: 1,
      activeProfileName: "Any",
      activeDirectory: E2E_ROOT_A,
      is4k: false,
      isDefault: false,
      minimumAvailability: "announced",
      syncEnabled: false,
    });

  const deleteE2eServers = async () => {
    for (const api of [radarrApi, sonarrApi]) {
      const servers = (await api.list()).filter((server) => server.name.startsWith("e2e-")).reverse();
      for (const server of servers) if (server.id !== undefined) await api.delete(server.id);
    }
  };

  beforeAll(async () => {
    restoreDefaults.push(await keepDefaults(radarrApi), await keepDefaults(sonarrApi));
    await Promise.all([ensureRootAndTag(radarr), ensureRootAndTag(sonarr)]);
    await deleteE2eServers();
    await seedRadarr("e2e-radarr-update");
  });

  afterAll(async () => {
    const steps: Array<() => Promise<unknown>> = [deleteE2eServers, ...restoreDefaults];
    for (const { arr, id } of createdTags) steps.push(() => arr.deleteTag(id));
    for (const { arr, id } of createdRootFolders) steps.push(() => arr.deleteRootFolder(id));
    await teardown(...steps);
  });

  const radarrCreate = {
    name: "e2e-radarr",
    url: radarrUrl,
    api_key: RADARR.apiKey,
    active_profile: "HD-1080p",
    active_directory: E2E_ROOT_A,
    tags: ["e2e-seerr"],
    default: true,
    minimum_availability: "released",
  };
  const radarrUpdate = {
    name: "e2e-radarr-update",
    url: radarrUrl,
    api_key: RADARR.apiKey,
    active_profile: "HD-1080p",
    active_directory: E2E_ROOT_A,
    is_4k: true,
    minimumAvailability: "inCinemas",
    sync_enabled: true,
  };
  const servers = {
    radarr_servers: { data: [radarrCreate, radarrUpdate] },
    sonarr_servers: {
      data: [
        {
          name: "e2e-sonarr",
          url: sonarrUrl,
          api_key: SONARR.apiKey,
          active_profile: "HD-1080p",
          active_directory: E2E_ROOT_A,
          anime_profile: "Any",
          anime_directory: E2E_ROOT_A,
          anime_tags: ["e2e-seerr"],
          default: true,
          enable_season_folders: true,
        },
      ],
    },
  };

  const countByName = (items: { name: string }[]) =>
    items.reduce<Record<string, number>>((counts, { name }) => ({ ...counts, [name]: (counts[name] ?? 0) + 1 }), {});

  test("create, update, then an idempotent second run", async () => {
    const first = await syncConfig(seerrConfig(servers));
    assertPipelineSucceeded(first.result, ["SEERR"]);
    assertNoErrorLogs(first.result);
    expect(first.result.stdout).toContain("SeerrRadarrServer");
    expect(first.result.stdout).toContain("SeerrSonarrServer");
    // The rotated api_key is reported, masked.
    expect(first.result.stdout).toContain("apiKey");
    expect(first.result.stdout).not.toContain(STALE_KEY);

    const radarrServers = await radarrApi.list();
    const sonarrServers = await sonarrApi.list();
    expect(countByName(radarrServers)).toMatchObject({ "e2e-radarr": 1, "e2e-radarr-update": 1 });
    expect(countByName(sonarrServers)).toMatchObject({ "e2e-sonarr": 1 });

    const radarrTag = (await radarr.getTags()).find((tag) => tag.label === "e2e-seerr");
    expect(findNamed(radarrServers, "e2e-radarr")).toMatchObject({
      hostname: "radarr",
      port: 7878,
      useSsl: false,
      activeProfileName: "HD-1080p",
      activeDirectory: E2E_ROOT_A,
      tags: [radarrTag?.id],
      isDefault: true,
      minimumAvailability: "released",
    });
    expect(findNamed(radarrServers, "e2e-radarr-update")).toMatchObject({
      apiKey: RADARR.apiKey,
      activeProfileName: "HD-1080p",
      is4k: true,
      minimumAvailability: "inCinemas",
      syncEnabled: true,
    });
    const sonarrTag = (await sonarr.getTags()).find((tag) => tag.label === "e2e-seerr");
    expect(findNamed(sonarrServers, "e2e-sonarr")).toMatchObject({
      activeProfileName: "HD-1080p",
      activeAnimeProfileName: "Any",
      activeAnimeDirectory: E2E_ROOT_A,
      animeTags: [sonarrTag?.id],
      enableSeasonFolders: true,
      isDefault: true,
    });

    const second = await syncConfig(seerrConfig(servers), first.workspace);
    assertDiffUpToDate(second.result, ["SEERR"]);
    expect(await radarrApi.list()).toHaveLength(radarrServers.length);
    expect(await sonarrApi.list()).toHaveLength(sonarrServers.length);
  });

  test("a name two Seerr servers share is an error and changes nothing", async () => {
    await seedRadarr("e2e-radarr-dup");
    await seedRadarr("e2e-radarr-dup");
    const before = await radarrApi.list();

    const { result } = await syncConfig(seerrConfig({ radarr_servers: { data: [{ ...radarrUpdate, name: "e2e-radarr-dup" }] } }));

    expect(result.exitCode).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toContain("2 Seerr servers have this name");
    expect(await radarrApi.list()).toEqual(before);
  });

  test("an unknown profile name is an error for that server only", async () => {
    const before = await radarrApi.list();
    const unknown = { ...radarrCreate, name: "e2e-radarr-unknown", active_profile: "e2e-no-such-profile" };

    const { result } = await syncConfig(seerrConfig({ radarr_servers: { data: [unknown] } }));

    expect(result.exitCode).not.toBe(0);
    expect(`${result.stdout}\n${result.stderr}`).toContain("active_profile 'e2e-no-such-profile' not found");
    expect(await radarrApi.list()).toEqual(before);
  });
});

describe("seerr arr servers cleanup", () => {
  const radarrApi = createSeerrClient().radarrServers();
  const radarr = new RadarrClient(RADARR.baseUrl, RADARR.apiKey);
  const KEPT = "seerr-cleanup-kept";
  let createdRootFolder: string | undefined;
  let restoreDefaults: () => Promise<void> = async () => {};

  const seed = (name: string, isDefault: boolean) =>
    radarrApi.create({
      name,
      hostname: "radarr",
      port: 7878,
      useSsl: false,
      apiKey: RADARR.apiKey,
      activeProfileId: 1,
      activeProfileName: "Any",
      activeDirectory: E2E_ROOT_A,
      is4k: false,
      isDefault,
      minimumAvailability: "released",
    });

  const deleteOwnServers = async () => {
    const own = (await radarrApi.list()).filter((server) => server.name.startsWith("e2e-") || server.name === KEPT).reverse();
    for (const server of own) if (server.id !== undefined) await radarrApi.delete(server.id);
  };

  beforeAll(async () => {
    restoreDefaults = await keepDefaults(radarrApi);
    // The managed server resolves its directory through Radarr, so this suite cannot rely on the previous one's root.
    if (!(await radarr.getRootfolders()).some((folder) => folder.path === E2E_ROOT_A)) {
      createdRootFolder = String((await radarr.addRootFolder({ path: E2E_ROOT_A })).id);
    }
    await deleteOwnServers();
    await seed(KEPT, false);
    await seed("e2e-orphan", true);
  });

  afterAll(async () => {
    const folderId = createdRootFolder;
    await teardown(
      () => deleteOwnServers(),
      () => restoreDefaults(),
      ...(folderId !== undefined ? [() => radarr.deleteRootFolder(folderId)] : []),
    );
  });

  test("deletes unmanaged servers, keeps ignored ones, then an idempotent second run", async () => {
    const config = seerrConfig({
      radarr_servers: {
        data: [
          {
            name: "e2e-radarr-managed",
            url: "http://radarr:7878",
            api_key: RADARR.apiKey,
            active_profile: "Any",
            active_directory: E2E_ROOT_A,
          },
        ],
        delete_unmanaged: { enabled: true, ignore: nonE2eNames(await radarrApi.list()) },
      },
    });

    const first = await syncConfig(config);
    assertPipelineSucceeded(first.result, ["SEERR"]);
    assertNoErrorLogs(first.result);
    expect(first.result.stdout).toContain("e2e-orphan");

    // Seerr still answers with no default server left.
    const servers = await radarrApi.list();
    const names = servers.map((server) => server.name);
    expect(names).toEqual(expect.arrayContaining([KEPT, "e2e-radarr-managed"]));
    expect(names).not.toContain("e2e-orphan");
    expect(servers.filter((server) => server.isDefault)).toEqual([]);

    const second = await syncConfig(config, first.workspace);
    assertDiffUpToDate(second.result, ["SEERR"]);
    expect(await radarrApi.list()).toEqual(servers);
  });
});

describe("seerr notifications", () => {
  const client = createSeerrClient();
  const snapshot = new Map<SeerrNotificationAgent, SeerrNotificationAgentSettings>();

  beforeAll(async () => {
    for (const agent of SEERR_NOTIFICATION_AGENTS) {
      snapshot.set(agent, await client.getNotificationAgent(agent));
    }
  });

  afterAll(async () => {
    // POST replaces an agent as a whole, so posting the snapshot puts each agent back.
    for (const [agent, settings] of snapshot) {
      await client.updateNotificationAgent(agent, settings);
    }
  });

  const PAYLOAD = '{"event":"{{event}}","subject":"{{subject}}"}';
  const notifications = (discordEvents: string[], webhookUrl: string, jsonPayload: string) => ({
    data: [
      {
        type: "discord",
        enabled: true,
        embed_poster: false,
        events: discordEvents,
        options: { webhook_url: webhookUrl, bot_username: "e2e" },
      },
      { type: "webhook", enabled: true, events: ["media_available"], options: { webhookUrl: "http://hook.invalid/e2e", jsonPayload } },
    ],
  });

  test("create, update, then an idempotent second run", async () => {
    const created = await syncConfig(
      seerrConfig({
        notifications: notifications(["media_pending", "media_available"], "https://discord.invalid/api/webhooks/1/first", PAYLOAD),
      }),
    );
    assertPipelineSucceeded(created.result, ["SEERR"]);
    assertNoErrorLogs(created.result);
    expect(created.result.stdout).toContain("SeerrNotification");
    expect(created.result.stdout).not.toContain("webhooks/1/first");
    const discord = await client.getNotificationAgent("discord");
    expect(discord).toMatchObject({
      enabled: true,
      embedPoster: false,
      types: 2 + 8,
      options: { webhookUrl: "https://discord.invalid/api/webhooks/1/first", botUsername: "e2e" },
    });
    // Option keys the config leaves out keep their server values.
    expect(discord.options?.enableMentions).toBe(snapshot.get("discord")?.options?.enableMentions);
    expect(await client.getNotificationAgent("webhook")).toMatchObject({ enabled: true, types: 8, options: { jsonPayload: PAYLOAD } });

    // Same payload, other whitespace and key order: no change for the webhook.
    const reformatted = '{\n  "subject": "{{subject}}",\n  "event": "{{event}}"\n}';
    const updatedConfig = seerrConfig({
      notifications: notifications(["media_approved"], "https://discord.invalid/api/webhooks/1/second", reformatted),
    });
    const updated = await syncConfig(updatedConfig, created.workspace);
    assertPipelineSucceeded(updated.result, ["SEERR"]);
    expect(await client.getNotificationAgent("discord")).toMatchObject({
      types: 4,
      options: { webhookUrl: "https://discord.invalid/api/webhooks/1/second" },
    });
    expect((await client.getNotificationAgent("webhook")).options?.jsonPayload).toBe(PAYLOAD);

    const second = await syncConfig(updatedConfig, created.workspace);
    assertDiffUpToDate(second.result, ["SEERR"]);
  });

  test("delete_unmanaged disables enabled agents outside data and ignore", async () => {
    const slack = { ...snapshot.get("slack"), enabled: true, types: 8, options: { webhookUrl: "https://hooks.slack.invalid/e2e" } };
    await client.updateNotificationAgent("slack", slack);
    await client.updateNotificationAgent("gotify", {
      ...snapshot.get("gotify"),
      enabled: true,
      types: 2,
      options: { url: "http://gotify.invalid", token: "e2e", priority: 0 },
    });

    const config = seerrConfig({
      notifications: { data: [{ type: "discord", enabled: true }], delete_unmanaged: { enabled: true, ignore: ["gotify", "webhook"] } },
    });
    const cleaned = await syncConfig(config);
    assertPipelineSucceeded(cleaned.result, ["SEERR"]);
    expect(await client.getNotificationAgent("slack")).toEqual({ ...slack, enabled: false });
    expect((await client.getNotificationAgent("gotify")).enabled).toBe(true);

    const second = await syncConfig(config, cleaned.workspace);
    assertDiffUpToDate(second.result, ["SEERR"]);
  });
});
