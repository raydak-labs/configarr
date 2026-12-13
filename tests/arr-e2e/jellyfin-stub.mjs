// Jellyfin stand-in for the Seerr e2e: only the routes Seerr calls for its live test (/System/Info)
// and library sync (/Library/MediaFolders). Every route but the request log answers 401 unless the
// MediaBrowser `Token` matches, as a wizard-completed Jellyfin does for a wrong API key.
// GET /__requests lists the requests logged so far; DELETE /__requests returns them and clears
// the log, so tests can assert whether Seerr contacted the media server.
import { createServer } from "node:http";

const TOKEN = process.env.JELLYFIN_STUB_TOKEN ?? "";
const PORT = Number(process.env.JELLYFIN_STUB_PORT ?? 8096);

const SYSTEM_INFO = { Id: "e2e-jellyfin-stub", ServerName: "E2E Jellyfin", Version: "10.10.7" };
const MEDIA_FOLDERS = {
  Items: [
    { Id: "e2e-movies", Name: "E2E Movies", Type: "CollectionFolder", CollectionType: "movies" },
    { Id: "e2e-shows", Name: "E2E Shows", Type: "CollectionFolder", CollectionType: "tvshows" },
  ],
  TotalRecordCount: 2,
};

const requests = [];

const tokenOf = (req) => /Token="([^"]*)"/.exec(req.headers.authorization ?? "")?.[1] ?? req.headers["x-emby-token"];

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(body === undefined ? undefined : JSON.stringify(body));
};

createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://stub").pathname;

  if (path === "/__requests") {
    const logged = [...requests];
    if (req.method === "DELETE") requests.length = 0;
    return send(res, 200, logged);
  }

  const authorized = TOKEN !== "" && tokenOf(req) === TOKEN;
  requests.push({ method: req.method, path, authorized });
  if (!authorized) return send(res, 401, { message: "Unauthorized" });

  if (req.method === "GET" && path === "/System/Info") return send(res, 200, SYSTEM_INFO);
  if (req.method === "GET" && path === "/Library/MediaFolders") return send(res, 200, MEDIA_FOLDERS);
  return send(res, 404, { message: "Not stubbed" });
}).listen(PORT, () => console.log(`jellyfin stub listening on ${PORT}`));
