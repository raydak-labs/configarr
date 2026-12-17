import { describe, expect, it } from "vitest";
import { z } from "zod";
import { normalizePassthrough, passthroughSchema } from "./passthrough";

const owned = { hostname: "url", apiKey: "api_key", useSsl: "url" };

describe("normalizePassthrough", () => {
  it("converts snake_case keys to camelCase at every depth and keeps camelCase keys", () => {
    const result = normalizePassthrough(
      {
        application_title: "Seerr",
        defaultPermissions: 32,
        partial_requests: { movie_quota: { quota_limit: 5 } },
        region_list: [{ region_code: "US" }],
      },
      {},
    );

    expect(result).toEqual({
      ok: true,
      value: {
        applicationTitle: "Seerr",
        defaultPermissions: 32,
        partialRequests: { movieQuota: { quotaLimit: 5 } },
        regionList: [{ regionCode: "US" }],
      },
    });
  });

  it("reports a key given in both casings with its path", () => {
    const result = normalizePassthrough({ nested: { embed_poster: true, embedPoster: false } }, {});

    expect(result).toEqual({
      ok: false,
      errors: [{ path: ["nested", "embedPoster"], message: "'embed_poster' and 'embedPoster' are the same key; set it once." }],
    });
  });

  it("rejects a top-level key a curated key owns, naming the curated key, in either casing", () => {
    const result = normalizePassthrough({ api_key: "x", hostname: "radarr", tags: [] }, owned);

    expect(result).toEqual({
      ok: false,
      errors: [
        { path: ["apiKey"], message: "'apiKey' is managed by configarr; set 'api_key' instead." },
        { path: ["hostname"], message: "'hostname' is managed by configarr; set 'url' instead." },
      ],
    });
  });

  it("checks owned keys only at the top level", () => {
    expect(normalizePassthrough({ nested: { api_key: "x" } }, owned)).toEqual({ ok: true, value: { nested: { apiKey: "x" } } });
  });

  it("does not treat Object.prototype keys as owned", () => {
    expect(normalizePassthrough({ toString: "custom" }, owned)).toEqual({ ok: true, value: { toString: "custom" } });
  });
});

describe("passthroughSchema", () => {
  const schema = z.object({ url: z.string(), options: passthroughSchema(owned) });

  it("yields camelCase output from a Zod parse", () => {
    expect(schema.parse({ url: "http://x", options: { webhook_url: "y" } })).toEqual({ url: "http://x", options: { webhookUrl: "y" } });
  });

  it("surfaces each error as a Zod issue under the passthrough path", () => {
    const result = schema.safeParse({ url: "http://x", options: { use_ssl: true } });

    expect(result.success).toBe(false);
    expect(result.error?.issues).toMatchObject([
      { path: ["options", "useSsl"], message: "'useSsl' is managed by configarr; set 'url' instead." },
    ]);
  });
});
