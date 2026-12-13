import { describe, expect, it } from "vitest";
import { splitUrl } from "./url";

describe("splitUrl", () => {
  it.each([
    ["http://radarr:7878", { hostname: "radarr", port: 7878, useSsl: false, baseUrl: "" }],
    ["https://radarr.example.com", { hostname: "radarr.example.com", port: 443, useSsl: true, baseUrl: "" }],
    ["http://radarr", { hostname: "radarr", port: 80, useSsl: false, baseUrl: "" }],
    ["https://host:8443/radarr/", { hostname: "host", port: 8443, useSsl: true, baseUrl: "/radarr" }],
    ["http://10.0.0.2:7878/a/b", { hostname: "10.0.0.2", port: 7878, useSsl: false, baseUrl: "/a/b" }],
  ])("%s", (url, expected) => {
    expect(splitUrl(url)).toEqual(expected);
  });
});
