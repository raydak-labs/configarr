import { z } from "zod";
import { SEERR_NOTIFICATION_AGENTS } from "../clients/seerr-client";
import { acceptsAnyKeys } from "../validation";
import { passthroughSchema } from "./passthrough";

export const SEERR_NOTIFICATION_EVENT_NAMES = [
  "media_pending",
  "media_approved",
  "media_available",
  "media_failed",
  "media_declined",
  "media_auto_approved",
  "issue_created",
  "issue_comment",
  "issue_resolved",
  "issue_reopened",
  "media_auto_requested",
] as const;
export type SeerrNotificationEvent = (typeof SEERR_NOTIFICATION_EVENT_NAMES)[number];

/**
 * Seerr's `Notification` enum (server/lib/notifications/index.ts, v3.5.2) as the YAML event names.
 * TEST_NOTIFICATION (32) is left out: Seerr sends test notifications whatever `types` says.
 */
export const SEERR_NOTIFICATION_EVENTS: Readonly<Record<SeerrNotificationEvent, number>> = {
  media_pending: 2,
  media_approved: 4,
  media_available: 8,
  media_failed: 16,
  media_declined: 64,
  media_auto_approved: 128,
  issue_created: 256,
  issue_comment: 512,
  issue_resolved: 1024,
  issue_reopened: 2048,
  media_auto_requested: 4096,
};

const SeerrNotificationSchema = z
  .object({
    type: z.enum(SEERR_NOTIFICATION_AGENTS),
    enabled: z.boolean().optional(),
    embed_poster: z.boolean().optional(),
    // The full set: unlisted events are turned off. Omit to leave the agent's events as they are.
    events: z.array(z.enum(SEERR_NOTIFICATION_EVENT_NAMES)).optional(),
    // Agents have no curated option keys, so nothing is owned.
    options: passthroughSchema({}).optional(),
  })
  .transform((entry, ctx) => {
    // Telegram's key is `botAPI`, which `bot_api` does not camelCase to; the alias is Telegram's alone.
    if (entry.type !== "telegram" || entry.options?.botApi === undefined) return entry;
    const { botApi, ...options } = entry.options;
    if (options.botAPI !== undefined) {
      ctx.addIssue({ code: "custom", path: ["options", "botAPI"], message: "'bot_api' and 'botAPI' are the same key; set it once." });
      return z.NEVER;
    }
    return { ...entry, options: acceptsAnyKeys({ ...options, botAPI: botApi }) };
  });
export type SeerrNotificationConfig = z.infer<typeof SeerrNotificationSchema>;

export const SeerrNotificationsSchema = z.object({
  data: z
    .array(SeerrNotificationSchema)
    .optional()
    .superRefine((data, ctx) => {
      const seen = new Set<string>();
      data?.forEach((entry, index) => {
        if (seen.has(entry.type)) {
          ctx.addIssue({
            code: "custom",
            path: [index, "type"],
            message: `Notification agent '${entry.type}' is configured more than once.`,
          });
        }
        seen.add(entry.type);
      });
    }),
  // Agents cannot be deleted; cleanup disables enabled agents in neither `data` nor `ignore`.
  delete_unmanaged: z.object({ enabled: z.boolean(), ignore: z.array(z.enum(SEERR_NOTIFICATION_AGENTS)).optional() }).optional(),
});
export type SeerrNotificationsConfig = z.infer<typeof SeerrNotificationsSchema>;
