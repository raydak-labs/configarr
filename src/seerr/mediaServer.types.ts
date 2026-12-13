import { z } from "zod";
import { acceptsAnyKeys } from "../validation";
import { normalizePassthrough, type OwnedKeys } from "./passthrough";

const PLEX_UNSUPPORTED = "Plex is not supported as a Seerr media server; use 'jellyfin' or 'emby'.";

/** Seerr's Jellyfin/Emby settings keys a curated `media_server` key owns. `name`/`serverId` Seerr reads from the server at `url`. */
const OWNED: OwnedKeys = {
  ip: "url",
  port: "url",
  useSsl: "url",
  urlBase: "url",
  externalHostname: "external_url",
  apiKey: "api_key",
  libraries: "libraries",
  name: "url",
  serverId: "url",
};

export const MediaServerConfigSchema = z
  .looseObject({
    // Asserts Seerr's mediaServerType; configarr never writes it.
    type: z.enum(["jellyfin", "emby"], { error: (issue) => (issue.input === "plex" ? PLEX_UNSUPPORTED : undefined) }),
    url: z.url({ protocol: /^https?$/ }),
    external_url: z.string().optional(),
    api_key: z.string().optional(),
    // The full enabled set; omitted leaves libraries untouched.
    libraries: z.array(z.string()).optional(),
  })
  .transform(({ type, url, external_url, api_key, libraries, ...rest }, ctx) => {
    const result = normalizePassthrough(rest, OWNED);
    if (!result.ok) {
      for (const error of result.errors) {
        ctx.addIssue({ code: "custom", path: error.path, message: error.message });
      }
      return z.NEVER;
    }
    // Unknown input keys moved under `passthrough`.
    return acceptsAnyKeys({ type, url, external_url, api_key, libraries, passthrough: result.value });
  });

export type MediaServerConfig = z.infer<typeof MediaServerConfigSchema>;
