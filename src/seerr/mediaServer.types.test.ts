import { describe, expect, it } from "vitest";
import { MediaServerConfigSchema } from "./mediaServer.types";

const base = { type: "jellyfin", url: "http://jellyfin:8096" };

describe("MediaServerConfigSchema", () => {
  it("keeps the curated keys and passes the rest through in camelCase", () => {
    const parsed = MediaServerConfigSchema.parse({
      ...base,
      external_url: "https://jellyfin.example.com",
      api_key: "key",
      libraries: ["Movies"],
      jellyfin_forgot_password_url: "https://jellyfin.example.com/forgot",
    });

    expect(parsed).toEqual({
      type: "jellyfin",
      url: "http://jellyfin:8096",
      external_url: "https://jellyfin.example.com",
      api_key: "key",
      libraries: ["Movies"],
      passthrough: { jellyfinForgotPasswordUrl: "https://jellyfin.example.com/forgot" },
    });
  });

  it("accepts emby", () => {
    expect(MediaServerConfigSchema.parse({ ...base, type: "emby" }).type).toBe("emby");
  });

  it("rejects plex, saying it is unsupported", () => {
    const result = MediaServerConfigSchema.safeParse({ ...base, type: "plex" });

    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Plex is not supported as a Seerr media server; use 'jellyfin' or 'emby'.",
    ]);
  });

  it("rejects a url it cannot split", () => {
    expect(MediaServerConfigSchema.safeParse({ ...base, url: "jellyfin:8096" }).success).toBe(false);
  });

  it.each([
    ["ip", "url"],
    ["port", "url"],
    ["use_ssl", "url"],
    ["urlBase", "url"],
    ["externalHostname", "external_url"],
    ["apiKey", "api_key"],
    ["name", "url"],
    ["server_id", "url"],
  ])("rejects the owned key %s, naming %s", (key, curated) => {
    const result = MediaServerConfigSchema.safeParse({ ...base, [key]: "x" });

    expect(result.error?.issues.map((issue) => issue.message)).toEqual([expect.stringContaining(`set '${curated}' instead`)]);
  });

  it("rejects passthrough libraries in favour of the curated list", () => {
    // `libraries` is curated, so a non-list value fails the curated schema rather than reaching passthrough.
    expect(MediaServerConfigSchema.safeParse({ ...base, libraries: "Movies" }).success).toBe(false);
  });
});
