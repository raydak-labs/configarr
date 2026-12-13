import { z } from "zod";
import { acceptsAnyKeys } from "../validation";
import { normalizePassthrough, type OwnedKeys } from "./passthrough";

const SHARED_OWNED: OwnedKeys = {
  name: "name",
  id: "name",
  hostname: "url",
  port: "url",
  useSsl: "url",
  baseUrl: "url",
  externalUrl: "external_url",
  apiKey: "api_key",
  activeProfileId: "active_profile",
  activeProfileName: "active_profile",
  activeDirectory: "active_directory",
  tags: "tags",
  is4k: "is_4k",
  isDefault: "default",
};

const SONARR_OWNED: OwnedKeys = {
  ...SHARED_OWNED,
  activeAnimeProfileId: "anime_profile",
  activeAnimeProfileName: "anime_profile",
  activeAnimeDirectory: "anime_directory",
  animeTags: "anime_tags",
};

const sharedShape = {
  name: z.string().min(1),
  url: z.url(),
  external_url: z.string().optional(),
  api_key: z.string().min(1),
  active_profile: z.string(),
  active_directory: z.string(),
  tags: z.array(z.string()).optional(),
  is_4k: z.boolean().default(false),
  default: z.boolean().default(false),
};

const sonarrShape = {
  ...sharedShape,
  anime_profile: z.string().optional(),
  anime_directory: z.string().optional(),
  anime_tags: z.array(z.string()).optional(),
};

/**
 * Curated keys parse as declared; every other key is Seerr API passthrough, converted to camelCase
 * and checked against the API keys a curated key owns.
 */
const serverSchema = <Shape extends z.ZodRawShape>(shape: Shape, owned: OwnedKeys) =>
  z.looseObject(shape).transform((input, ctx) => {
    const curated: Record<string, unknown> = {};
    const rest: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (key in shape) curated[key] = value;
      else rest[key] = value;
    }

    const result = normalizePassthrough(rest, owned);
    if (!result.ok) {
      for (const error of result.errors) ctx.addIssue({ code: "custom", path: error.path, message: error.message });
      return z.NEVER;
    }
    // Unknown input keys moved under `passthrough`.
    return acceptsAnyKeys({ ...(curated as z.output<z.ZodObject<Shape>>), passthrough: result.value });
  });

const DeleteUnmanagedSchema = z.object({ enabled: z.boolean(), ignore: z.array(z.string()).optional() });

type ServerIdentity = { name: string; is_4k: boolean; default: boolean };

const checkServerList = (servers: ServerIdentity[], ctx: z.RefinementCtx) => {
  const names = new Set<string>();
  const defaults = new Map<boolean, string>();
  for (const [index, server] of servers.entries()) {
    if (names.has(server.name)) {
      ctx.addIssue({ code: "custom", path: [index, "name"], message: `Server '${server.name}' is listed more than once.` });
    }
    names.add(server.name);

    if (!server.default) continue;
    // Seerr keeps one default per is4k and silently unsets the others.
    const existing = defaults.get(server.is_4k);
    if (existing !== undefined) {
      const kind = server.is_4k ? "4K" : "non-4K";
      ctx.addIssue({
        code: "custom",
        path: [index, "default"],
        message: `Only one ${kind} server can be the default; '${existing}' already is.`,
      });
    } else {
      defaults.set(server.is_4k, server.name);
    }
  }
};

const serversSchema = <Server extends z.ZodType<ServerIdentity>>(server: Server) =>
  z.object({
    data: z.array(server).superRefine(checkServerList).optional(),
    delete_unmanaged: DeleteUnmanagedSchema.optional(),
  });

export const SeerrRadarrServerSchema = serverSchema(sharedShape, SHARED_OWNED);
export type SeerrRadarrServerConfig = z.output<typeof SeerrRadarrServerSchema>;
export const SeerrRadarrServersSchema = serversSchema(SeerrRadarrServerSchema);
export type SeerrRadarrServers = z.output<typeof SeerrRadarrServersSchema>;

export const SeerrSonarrServerSchema = serverSchema(sonarrShape, SONARR_OWNED);
export type SeerrSonarrServerConfig = z.output<typeof SeerrSonarrServerSchema>;
export const SeerrSonarrServersSchema = serversSchema(SeerrSonarrServerSchema);
export type SeerrSonarrServers = z.output<typeof SeerrSonarrServersSchema>;
