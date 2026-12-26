import { beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "../logger";
import { syncMediaServer } from "./mediaServer";
import { MediaServerConfigSchema } from "./mediaServer.types";

vi.mock("../logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const JELLYFIN = 2;
const EMBY = 3;

const current = {
  name: "Jellyfin",
  ip: "jellyfin",
  port: 8096,
  useSsl: false,
  urlBase: "",
  externalHostname: "",
  apiKey: "old-key",
  serverId: "abc",
  libraries: [],
};

const libraries = [
  { id: "m", name: "Movies", enabled: true },
  { id: "s", name: "Shows", enabled: false },
];

const clientWith = () => ({
  getJellyfinSettings: vi.fn(async () => current),
  updateJellyfinSettings: vi.fn(async () => undefined),
  getJellyfinLibraries: vi.fn(async () => libraries),
  syncJellyfinLibraries: vi.fn(async () => libraries),
  updateJellyfinLibrary: vi.fn(async (_id: string, _enabled: boolean): Promise<void> => undefined),
});

const config = (input: Record<string, unknown>) =>
  MediaServerConfigSchema.parse({ type: "jellyfin", url: "http://jellyfin:8096", ...input });

const httpError = (status: number) => new Error(`HTTP ${status}`, { cause: { response: { status } } });

describe("syncMediaServer", () => {
  let client: ReturnType<typeof clientWith>;

  beforeEach(() => {
    vi.clearAllMocks();
    client = clientWith();
  });

  it("skips and reports a value error when type does not match Seerr's media server type", async () => {
    const result = await syncMediaServer(client, { mediaServerType: EMBY }, config({ api_key: "new-key" }), false);

    expect(result).toEqual({
      entries: [],
      errors: ["media_server: type is 'jellyfin' but Seerr's media server is emby; media_server skipped."],
    });
    expect(client.getJellyfinSettings).not.toHaveBeenCalled();
    expect(client.updateJellyfinSettings).not.toHaveBeenCalled();
    // run.ts logs value errors; logging here too would print each twice.
    expect(logger.warn).not.toHaveBeenCalled();
  });

  describe("settings", () => {
    it("splits url, diffs field by field and posts the desired fields", async () => {
      const result = await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({
          url: "https://media.example.com/jellyfin/",
          external_url: "https://jellyfin.example.com",
          api_key: "new-key",
          jellyfin_forgot_password_url: "https://jellyfin.example.com/forgot",
        }),
        false,
      );

      const desired = {
        ip: "media.example.com",
        port: 443,
        useSsl: true,
        urlBase: "/jellyfin",
        externalHostname: "https://jellyfin.example.com",
        apiKey: "new-key",
        jellyfinForgotPasswordUrl: "https://jellyfin.example.com/forgot",
      };
      expect(client.updateJellyfinSettings).toHaveBeenCalledWith(desired);
      expect(result).toEqual({
        entries: [
          {
            resourceType: "SeerrMediaServer",
            name: "jellyfin",
            action: "update",
            fieldChanges: [
              { field: "ip", from: "jellyfin", to: "media.example.com" },
              { field: "port", from: 8096, to: 443 },
              { field: "useSsl", from: false, to: true },
              { field: "urlBase", from: "", to: "/jellyfin" },
              { field: "externalHostname", from: "", to: "https://jellyfin.example.com" },
              { field: "apiKey", from: "old-key", to: "new-key" },
              { field: "jellyfinForgotPasswordUrl", from: undefined, to: "https://jellyfin.example.com/forgot" },
            ],
          },
        ],
        errors: [],
      });
    });

    it("makes no POST when nothing differs, leaving an omitted api_key as it is", async () => {
      const result = await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({}), false);

      expect(result).toEqual({ entries: [], errors: [] });
      expect(client.updateJellyfinSettings).not.toHaveBeenCalled();
    });

    it("stops after the diff on a dry run", async () => {
      const result = await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({ api_key: "new-key", libraries: ["Shows"] }),
        true,
      );

      expect(result.entries.map((entry) => `${entry.resourceType}:${entry.name}`)).toEqual([
        "SeerrMediaServer:jellyfin",
        "SeerrLibrary:Movies",
        "SeerrLibrary:Shows",
      ]);
      expect(client.updateJellyfinSettings).not.toHaveBeenCalled();
      expect(client.syncJellyfinLibraries).not.toHaveBeenCalled();
      expect(client.updateJellyfinLibrary).not.toHaveBeenCalled();
    });

    it("writes Emby through the same settings when Seerr's type is emby", async () => {
      const result = await syncMediaServer(client, { mediaServerType: EMBY }, config({ type: "emby", api_key: "new-key" }), false);

      expect(client.updateJellyfinSettings).toHaveBeenCalledWith(expect.objectContaining({ apiKey: "new-key" }));
      expect(result.entries).toEqual([expect.objectContaining({ resourceType: "SeerrMediaServer", name: "emby" })]);
    });

    it.each([
      [httpError(401), "media_server: Seerr's test of jellyfin at http://jellyfin:8096 failed (HTTP 401): Jellyfin rejected api_key."],
      [httpError(502), "media_server: Seerr's test of jellyfin at http://jellyfin:8096 failed (HTTP 502): Seerr could not reach it."],
      [httpError(500), "media_server: Seerr's test of jellyfin at http://jellyfin:8096 failed (HTTP 500)."],
      [new Error("Request timed out"), "media_server: Seerr's test of jellyfin at http://jellyfin:8096 failed: Request timed out"],
    ])("reports a failed POST as a value error and skips libraries (%s)", async (error, message) => {
      client.updateJellyfinSettings.mockRejectedValue(error);

      const result = await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({ api_key: "bad", libraries: ["Shows"] }), false);

      expect(result).toEqual({ entries: [], errors: [message] });
      expect(client.getJellyfinLibraries).not.toHaveBeenCalled();
      expect(client.updateJellyfinLibrary).not.toHaveBeenCalled();
    });

    it("names Emby in the api_key hint", async () => {
      client.updateJellyfinSettings.mockRejectedValue(httpError(401));

      const result = await syncMediaServer(client, { mediaServerType: EMBY }, config({ type: "emby", api_key: "bad" }), false);

      expect(result.errors).toEqual([expect.stringContaining("Emby rejected api_key.")]);
    });
  });

  describe("libraries", () => {
    const run = (input: Record<string, unknown>) => syncMediaServer(client, { mediaServerType: JELLYFIN }, config(input), false);

    it("enables and disables libraries until the enabled set is exactly the list, without a sync", async () => {
      const result = await run({ libraries: ["Shows"] });

      expect(client.syncJellyfinLibraries).not.toHaveBeenCalled();
      expect(client.updateJellyfinLibrary.mock.calls).toEqual([
        ["m", false],
        ["s", true],
      ]);
      expect(result).toEqual({
        entries: [
          { resourceType: "SeerrLibrary", name: "Movies", action: "update", fieldChanges: [{ field: "enabled", from: true, to: false }] },
          { resourceType: "SeerrLibrary", name: "Shows", action: "update", fieldChanges: [{ field: "enabled", from: false, to: true }] },
        ],
        errors: [],
      });
    });

    it("writes nothing when the enabled set already matches", async () => {
      expect(await run({ libraries: ["Movies"] })).toEqual({ entries: [], errors: [] });
      expect(client.updateJellyfinLibrary).not.toHaveBeenCalled();
    });

    it("syncs first when a listed library is missing", async () => {
      client.getJellyfinLibraries.mockResolvedValue([libraries[0]!]);

      const result = await run({ libraries: ["Movies", "Shows"] });

      expect(client.syncJellyfinLibraries).toHaveBeenCalledOnce();
      expect(client.updateJellyfinLibrary.mock.calls).toEqual([["s", true]]);
      expect(result.errors).toEqual([]);
    });

    it("syncs first when the connection changed", async () => {
      await run({ api_key: "new-key", libraries: ["Movies"] });

      expect(client.syncJellyfinLibraries).toHaveBeenCalledOnce();
    });

    it("does not sync when only a non-connection field changed", async () => {
      await run({ external_url: "https://jellyfin.example.com", libraries: ["Movies"] });

      expect(client.syncJellyfinLibraries).not.toHaveBeenCalled();
    });

    it("reports a name still unknown after the sync and changes no library", async () => {
      const result = await run({ libraries: ["Shows", "Anime"] });

      expect(client.syncJellyfinLibraries).toHaveBeenCalledOnce();
      expect(client.updateJellyfinLibrary).not.toHaveBeenCalled();
      expect(result).toEqual({
        entries: [],
        errors: ["media_server.libraries: jellyfin has no library named 'Anime' (known: Movies, Shows); libraries skipped."],
      });
    });

    it("reports a failed sync, such as Seerr's 500 for a server with zero libraries", async () => {
      const store = {
        listPending: vi.fn(() => ({ ok: true as const, ids: [] })),
        markPending: vi.fn(() => ({ ok: true as const, id: "m1" })),
        clearPending: vi.fn(),
      };
      client.getJellyfinLibraries.mockResolvedValue([]);
      client.syncJellyfinLibraries.mockRejectedValue(httpError(500));

      const result = await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({ libraries: ["Movies"] }), false, store);

      expect(client.updateJellyfinLibrary).not.toHaveBeenCalled();
      expect(store.markPending).not.toHaveBeenCalled();
      expect(result.errors).toEqual([
        "media_server.libraries: Seerr's library sync failed (HTTP 500; Seerr answers 500 when jellyfin has no libraries); libraries skipped.",
      ]);
    });

    it("reports a rejected library update as a value error and still updates the others", async () => {
      client.updateJellyfinLibrary.mockImplementation(async (id: string) => {
        if (id === "m") throw httpError(500);
      });

      const result = await run({ libraries: ["Shows"] });

      expect(client.updateJellyfinLibrary.mock.calls).toEqual([
        ["m", false],
        ["s", true],
      ]);
      expect(result.entries).toEqual([
        { resourceType: "SeerrLibrary", name: "Shows", action: "update", fieldChanges: [{ field: "enabled", from: false, to: true }] },
      ]);
      expect(result.errors).toEqual(["media_server.libraries: Seerr rejected disabling 'Movies' (HTTP 500)."]);
    });

    it("keeps the settings entry when the libraries step fails", async () => {
      const result = await run({ api_key: "new-key", libraries: ["Anime"] });

      expect(result.entries).toEqual([expect.objectContaining({ resourceType: "SeerrMediaServer" })]);
      expect(result.errors).toHaveLength(1);
    });

    it("keeps the library refresh pending after a failed connection-change sync and retries on the next run", async () => {
      const pending = new Set<string>();
      let seq = 0;
      const store = {
        listPending: vi.fn(() => ({ ok: true as const, ids: [...pending] })),
        markPending: vi.fn(() => {
          const id = `attempt-${++seq}`;
          pending.add(id);
          return { ok: true as const, id };
        }),
        clearPending: vi.fn((ids: readonly string[]) => {
          for (const id of ids) pending.delete(id);
        }),
      };

      // Run 1: connection changes, marker is persisted before settings POST, library sync fails.
      client.syncJellyfinLibraries.mockRejectedValueOnce(httpError(500));
      const first = await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({ api_key: "new-key", libraries: ["Movies"] }),
        false,
        store,
      );

      expect(first.entries).toEqual([expect.objectContaining({ resourceType: "SeerrMediaServer" })]);
      expect(first.errors).toEqual([expect.stringContaining("library sync failed")]);
      expect(client.getJellyfinLibraries).not.toHaveBeenCalled();
      expect(store.markPending).toHaveBeenCalledTimes(2);
      expect(store.markPending.mock.invocationCallOrder[0]).toBeLessThan(
        client.updateJellyfinSettings.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
      );
      expect(store.clearPending).not.toHaveBeenCalled();

      // Run 2: identical settings (no connection change), cached names already match, but pending refresh forces sync.
      client.getJellyfinSettings.mockResolvedValueOnce({ ...current, apiKey: "new-key" });
      const serverBLibraries = [
        { id: "b-movies", name: "Movies", enabled: false },
        { id: "b-shows", name: "Shows", enabled: false },
      ];
      client.syncJellyfinLibraries.mockResolvedValueOnce(serverBLibraries);
      const second = await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({ api_key: "new-key", libraries: ["Movies"] }),
        false,
        store,
      );

      expect(client.syncJellyfinLibraries).toHaveBeenCalledTimes(2);
      expect(client.updateJellyfinLibrary).toHaveBeenCalledWith("b-movies", true);
      expect(store.clearPending).toHaveBeenCalledWith(["attempt-1", "attempt-2"]);
      expect(second.errors).toEqual([]);

      // Run 3: unchanged run after successful sync does not contact the media server.
      client.getJellyfinSettings.mockResolvedValueOnce({ ...current, apiKey: "new-key" });
      client.getJellyfinLibraries.mockResolvedValueOnce([
        { id: "b-movies", name: "Movies", enabled: true },
        { id: "b-shows", name: "Shows", enabled: false },
      ]);
      const third = await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({ api_key: "new-key", libraries: ["Movies"] }),
        false,
        store,
      );

      expect(client.syncJellyfinLibraries).toHaveBeenCalledTimes(2);
      expect(client.updateJellyfinLibrary).toHaveBeenCalledTimes(1);
      expect(third).toEqual({ entries: [], errors: [] });
    });

    it("clears a pending refresh as soon as library sync succeeds, even if a listed library is still missing", async () => {
      const store = {
        listPending: vi.fn(() => ({ ok: true as const, ids: ["attempt-1"] })),
        markPending: vi.fn(() => ({ ok: true as const, id: "attempt-2" })),
        clearPending: vi.fn(),
      };

      const result = await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({ libraries: ["Anime"] }), false, store);

      expect(client.syncJellyfinLibraries).toHaveBeenCalledOnce();
      expect(store.clearPending).toHaveBeenCalledWith(["attempt-1"]);
      expect(result.errors).toEqual([expect.stringContaining("no library named 'Anime'")]);
    });

    it("does not clear or mutate a pending refresh on a dry run, and logs that a sync is pending", async () => {
      const store = {
        listPending: vi.fn(() => ({ ok: true as const, ids: ["attempt-1"] })),
        markPending: vi.fn(() => ({ ok: true as const, id: "attempt-2" })),
        clearPending: vi.fn(),
      };

      const result = await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({ libraries: ["Movies"] }), true, store);

      expect(result).toEqual({ entries: [], errors: [] });
      expect(client.syncJellyfinLibraries).not.toHaveBeenCalled();
      expect(store.markPending).not.toHaveBeenCalled();
      expect(store.clearPending).not.toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith("media_server.libraries: library sync is pending; a real run syncs libraries first.");
    });

    it("does not touch the pending store when libraries is omitted", async () => {
      const store = {
        listPending: vi.fn(() => ({ ok: true as const, ids: [] })),
        markPending: vi.fn(() => ({ ok: true as const, id: "attempt-1" })),
        clearPending: vi.fn(),
      };

      await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({ api_key: "new-key" }), false, store);

      expect(store.listPending).not.toHaveBeenCalled();
      expect(store.markPending).not.toHaveBeenCalled();
      expect(store.clearPending).not.toHaveBeenCalled();
    });

    it("forces a library refresh when pending state cannot be read", async () => {
      const store = {
        listPending: vi.fn(() => ({ ok: false as const, error: "EACCES: permission denied" })),
        markPending: vi.fn(() => ({ ok: true as const, id: "attempt-1" })),
        clearPending: vi.fn(),
      };

      const result = await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({ libraries: ["Movies"] }), false, store);

      expect(client.syncJellyfinLibraries).toHaveBeenCalledOnce();
      expect(result.errors).toEqual([]);
    });

    it("stops before updateJellyfinSettings when the pending marker cannot be persisted", async () => {
      const store = {
        listPending: vi.fn(() => ({ ok: true as const, ids: [] })),
        markPending: vi.fn(() => ({ ok: false as const, error: "EROFS: read-only file system" })),
        clearPending: vi.fn(),
      };

      const result = await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({ api_key: "new-key", libraries: ["Movies"] }),
        false,
        store,
      );

      expect(client.updateJellyfinSettings).not.toHaveBeenCalled();
      expect(result.entries).toEqual([]);
      expect(result.errors).toEqual([expect.stringContaining("could not persist pending library refresh state")]);
    });

    it("rolls back only this attempt's marker on a 4xx rejection, and keeps it on ambiguous errors", async () => {
      client.updateJellyfinSettings.mockRejectedValueOnce(httpError(401));
      const rejectedStore = {
        listPending: vi.fn(() => ({ ok: true as const, ids: ["older-attempt"] })),
        markPending: vi.fn(() => ({ ok: true as const, id: "this-attempt" })),
        clearPending: vi.fn(),
      };

      await syncMediaServer(client, { mediaServerType: JELLYFIN }, config({ api_key: "bad", libraries: ["Movies"] }), false, rejectedStore);

      expect(rejectedStore.clearPending).toHaveBeenCalledWith(["this-attempt"]);

      client.updateJellyfinSettings.mockRejectedValueOnce(new Error("Request timed out"));
      const timeoutStore = {
        listPending: vi.fn(() => ({ ok: true as const, ids: [] })),
        markPending: vi.fn(() => ({ ok: true as const, id: "timeout-attempt" })),
        clearPending: vi.fn(),
      };

      await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({ api_key: "new-key", libraries: ["Movies"] }),
        false,
        timeoutStore,
      );

      expect(timeoutStore.clearPending).not.toHaveBeenCalled();

      client.updateJellyfinSettings.mockRejectedValueOnce(httpError(502));
      const serverErrorStore = {
        listPending: vi.fn(() => ({ ok: true as const, ids: [] })),
        markPending: vi.fn(() => ({ ok: true as const, id: "502-attempt" })),
        clearPending: vi.fn(),
      };

      await syncMediaServer(
        client,
        { mediaServerType: JELLYFIN },
        config({ api_key: "new-key", libraries: ["Movies"] }),
        false,
        serverErrorStore,
      );

      expect(serverErrorStore.clearPending).not.toHaveBeenCalled();
    });
  });
});
