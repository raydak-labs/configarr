import { z } from "zod";
import { passthroughSchema } from "./passthrough";

/** Seerr's notification agents: one fixed settings object per agent, reached at `/settings/notifications/<agent>`. */
export const SEERR_NOTIFICATION_AGENTS = [
  "discord",
  "email",
  "gotify",
  "ntfy",
  "pushbullet",
  "pushover",
  "slack",
  "telegram",
  "webhook",
  "webpush",
] as const;
export type SeerrNotificationAgent = (typeof SEERR_NOTIFICATION_AGENTS)[number];

/**
 * Seerr's `Notification` enum (server/lib/notifications/index.ts, v3.5.2) as the YAML event names.
 * TEST_NOTIFICATION (32) is left out: Seerr sends test notifications whatever `types` says.
 */
export const SEERR_NOTIFICATION_EVENTS = {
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
} as const;
export type SeerrNotificationEvent = keyof typeof SEERR_NOTIFICATION_EVENTS;
export const SEERR_NOTIFICATION_EVENT_NAMES = Object.keys(SEERR_NOTIFICATION_EVENTS) as [
  SeerrNotificationEvent,
  ...SeerrNotificationEvent[],
];

const SeerrNotificationSchema = z.object({
  type: z.enum(SEERR_NOTIFICATION_AGENTS),
  enabled: z.boolean().optional(),
  embed_poster: z.boolean().optional(),
  // The full set: unlisted events are turned off. Omit to leave the agent's events as they are.
  events: z.array(z.enum(SEERR_NOTIFICATION_EVENT_NAMES)).optional(),
  // Agents have no curated option keys, so nothing is owned.
  options: passthroughSchema({}).optional(),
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
