const DEFAULT_PORTS: Record<string, number> = { "http:": 80, "https:": 443 };

export type SplitUrl = { hostname: string; port: number; useSsl: boolean; baseUrl: string };

/** Seerr stores a server URL as host, port, SSL flag and base path. */
export const splitUrl = (url: string): SplitUrl => {
  const parsed = new URL(url);
  return {
    hostname: parsed.hostname,
    port: parsed.port === "" ? (DEFAULT_PORTS[parsed.protocol] ?? 80) : Number(parsed.port),
    useSsl: parsed.protocol === "https:",
    baseUrl: parsed.pathname.replace(/\/+$/, ""),
  };
};
