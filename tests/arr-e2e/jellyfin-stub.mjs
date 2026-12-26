// Jellyfin stand-in for the Seerr e2e: only the routes Seerr calls for its live test (/System/Info)
// and library sync (/Library/MediaFolders). Every route but the control endpoints answers 401 unless
// the MediaBrowser `Token` matches, as a wizard-completed Jellyfin does for a wrong API key.
// GET /__requests lists the requests logged so far; DELETE /__requests returns them and clears
// the log, so tests can assert whether Seerr contacted the media server.
// PUT /__config overrides token, systemInfo, mediaFolders, or failMediaFolders; DELETE /__config resets them.
import { createServer } from "node:http";

const DEFAULT_TOKEN = process.env.JELLYFIN_STUB_TOKEN ?? "";
const PORT = Number(process.env.JELLYFIN_STUB_PORT ?? 8096);

const DEFAULT_SYSTEM_INFO = { Id: "e2e-jellyfin-stub", ServerName: "E2E Jellyfin", Version: "10.10.7" };
const DEFAULT_MEDIA_FOLDERS = {
  Items: [
    { Id: "e2e-movies", Name: "E2E Movies", Type: "CollectionFolder", CollectionType: "movies" },
    { Id: "e2e-shows", Name: "E2E Shows", Type: "CollectionFolder", CollectionType: "tvshows" },
  ],
  TotalRecordCount: 2,
};

let state = {
  token: DEFAULT_TOKEN,
  systemInfo: DEFAULT_SYSTEM_INFO,
  mediaFolders: DEFAULT_MEDIA_FOLDERS,
  failMediaFolders: false,
};

const requests = [];

const tokenOf = (req) => /Token="([^"]*)"/.exec(req.headers.authorization ?? "")?.[1] ?? req.headers["x-emby-token"];

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};

const readJson = (req) =>
  new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      try {
        resolve(raw === "" ? {} : JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });

createServer(async (req, res) => {
  const path = new URL(req.url ?? "/", "http://stub").pathname;

  if (path === "/__requests") {
    const logged = [...requests];
    if (req.method === "DELETE") requests.length = 0;
    return send(res, 200, logged);
  }

  if (path === "/__config") {
    if (req.method === "DELETE") {
      state = {
        token: DEFAULT_TOKEN,
        systemInfo: DEFAULT_SYSTEM_INFO,
        mediaFolders: DEFAULT_MEDIA_FOLDERS,
        failMediaFolders: false,
      };
      return send(res, 200, state);
    }
    if (req.method === "PUT") {
      try {
        const body = await readJson(req);
        if (typeof body.token === "string") state.token = body.token;
        if (body.systemInfo && typeof body.systemInfo === "object") state.systemInfo = body.systemInfo;
        if (body.mediaFolders && typeof body.mediaFolders === "object") state.mediaFolders = body.mediaFolders;
        if (typeof body.failMediaFolders === "boolean") state.failMediaFolders = body.failMediaFolders;
        return send(res, 200, state);
      } catch {
        return send(res, 400, { message: "Invalid JSON" });
      }
    }
    return send(res, 405, { message: "Method not allowed" });
  }

  const authorized = state.token !== "" && tokenOf(req) === state.token;
  requests.push({ method: req.method, path, authorized });
  if (!authorized) return send(res, 401, { message: "Unauthorized" });

  if (req.method === "GET" && path === "/System/Info") return send(res, 200, state.systemInfo);
  if (req.method === "GET" && path === "/Library/MediaFolders") {
    if (state.failMediaFolders) return send(res, 500, { message: "Simulated library sync failure" });
    return send(res, 200, state.mediaFolders);
  }
  return send(res, 404, { message: "Not stubbed" });
}).listen(PORT, () => console.log(`jellyfin stub listening on ${PORT}`));
