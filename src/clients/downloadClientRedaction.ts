import { expect, vi } from "vitest";
import { logger } from "../logger";

const SECRET_PROXY_URL = "http://qui:7476/proxy/s3cr3t-proxy-key/api/v2/app/webapiVersion";

type DownloadClientRequester = {
  getDownloadClientSchema(): Promise<unknown>;
  getDownloadClients(): Promise<unknown>;
  createDownloadClient(client: never): Promise<unknown>;
  updateDownloadClient(id: string, client: never): Promise<unknown>;
};

/** Asserts failed download client reads/writes log status only, not server error details. */
export async function expectDownloadClientRedacted(client: DownloadClientRequester, apiVersion: "v3" | "v5" = "v3"): Promise<void> {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      if (url.pathname === "/api") {
        return Response.json({ current: apiVersion, deprecated: apiVersion === "v5" ? ["v3"] : [] });
      }
      if (/^\/api\/v\d\/downloadclient(\/schema|\/\d+)?$/.test(url.pathname) && ["GET", "POST", "PUT"].includes(request.method)) {
        return Response.json([{ propertyName: "UrlBase", errorMessage: `Unable to connect to ${SECRET_PROXY_URL}` }], { status: 400 });
      }
      throw new Error(`Unexpected request ${request.method} ${url.pathname}`);
    }),
  );
  const lines: string[] = [];
  for (const level of ["trace", "debug", "info", "warn", "error", "fatal"] as const) {
    if (typeof logger[level] !== "function") continue;
    vi.spyOn(logger, level).mockImplementation(((...args: unknown[]) => {
      lines.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
    }) as never);
  }

  try {
    const payload = {
      name: "qui",
      implementation: "QBittorrent",
      fields: [{ name: "urlBase", value: "/proxy/s3cr3t-proxy-key" }],
    };
    const schemaError = await client.getDownloadClientSchema().catch((error: Error) => error);
    const listError = await client.getDownloadClients().catch((error: Error) => error);
    const createError = await client.createDownloadClient(payload as never).catch((error: Error) => error);
    const updateError = await client.updateDownloadClient("1", { ...payload, id: 1 } as never).catch((error: Error) => error);

    for (const error of [schemaError, listError, createError, updateError]) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).toContain("HTTP 400");
      expect((error as Error).message).not.toContain("s3cr3t-proxy-key");
    }
    expect(lines.join("\n")).not.toContain("s3cr3t-proxy-key");
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
}
