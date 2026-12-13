import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SeerrClient } from "./seerr-client";

vi.mock("../logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const fetchMock = vi.fn<(request: Request) => Promise<Response>>();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("SeerrClient", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("requires a base url and api key", () => {
    expect(() => new SeerrClient("", "key")).toThrow();
    expect(() => new SeerrClient("http://seerr:5055", "")).toThrow();
  });

  it("calls the /api/v1 routes with the X-Api-Key header", async () => {
    fetchMock.mockResolvedValue(json({ applicationTitle: "Seerr" }));

    const settings = await new SeerrClient("http://seerr:5055/", "secret").getMainSettings();

    expect(settings).toEqual({ applicationTitle: "Seerr" });
    const request = fetchMock.mock.calls[0]![0];
    expect(request.url).toBe("http://seerr:5055/api/v1/settings/main");
    expect(request.headers.get("X-Api-Key")).toBe("secret");
  });

  it("enables a Jellyfin library by id", async () => {
    let sent = "";
    fetchMock.mockImplementation(async (request) => {
      sent = `${request.method} ${request.url} ${await request.text()}`;
      return json({ id: "m", name: "Movies", enabled: true });
    });

    await new SeerrClient("http://seerr:5055", "secret").updateJellyfinLibrary("m", true);

    expect(sent).toBe('PUT http://seerr:5055/api/v1/settings/jellyfin/library/m {"enabled":true}');
  });

  it("routes each arr's server calls to its own settings path", async () => {
    fetchMock.mockImplementation(async () => json({}));
    const client = new SeerrClient("http://seerr:5055", "secret");
    const connection = { hostname: "sonarr", port: 8989, apiKey: "k", useSsl: false };

    await client.sonarrServers().test(connection);
    await client.sonarrServers().update(2, {
      ...connection,
      name: "Sonarr",
      activeProfileId: 1,
      activeProfileName: "Any",
      activeDirectory: "/tv",
      is4k: false,
      enableSeasonFolders: false,
      isDefault: false,
    });
    await client.radarrServers().delete(1);

    const calls = fetchMock.mock.calls.map(([request]) => `${request.method} ${new URL(request.url).pathname}`);
    expect(calls).toEqual(["POST /api/v1/settings/sonarr/test", "PUT /api/v1/settings/sonarr/2", "DELETE /api/v1/settings/radarr/1"]);
  });

  it("reports a reachable instance as connected", async () => {
    fetchMock.mockResolvedValue(json({ version: "3.5.2" }));

    await expect(new SeerrClient("http://seerr:5055", "secret").testConnection()).resolves.toBe(true);
    expect(fetchMock.mock.calls[0]![0].url).toBe("http://seerr:5055/api/v1/status");
  });

  it("reports an unreachable instance as not connected", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    await expect(new SeerrClient("http://seerr:5055", "secret").testConnection()).resolves.toBe(false);
  });
});
