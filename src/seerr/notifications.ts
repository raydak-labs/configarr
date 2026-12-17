import { isDeepStrictEqual } from "node:util";
import { errorMessage } from "../clients/connection";
import { SEERR_NOTIFICATION_AGENTS, type SeerrNotificationAgent, type SeerrNotificationAgentSettings } from "../clients/seerr-client";
import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import { isSecretFieldName, SECRET_MASK } from "../diffReport/redactSecrets";
import { isRecord } from "../validation";
import {
  SEERR_NOTIFICATION_EVENT_NAMES,
  SEERR_NOTIFICATION_EVENTS,
  type SeerrNotificationConfig,
  type SeerrNotificationEvent,
  type SeerrNotificationsConfig,
} from "./notifications.types";
import type { SeerrFeatureResult } from "./seerrDiff";

export type NotificationsClient = {
  getNotificationAgent(agent: SeerrNotificationAgent): Promise<SeerrNotificationAgentSettings>;
  updateNotificationAgent(agent: SeerrNotificationAgent, settings: SeerrNotificationAgentSettings): Promise<void>;
};

export const eventsToTypes = (events: readonly SeerrNotificationEvent[]): number =>
  events.reduce((types, event) => types | SEERR_NOTIFICATION_EVENTS[event], 0);

/** Event names for a bitmask; bits without a name stay visible as their number. */
export const typesToEvents = (types: number): (SeerrNotificationEvent | number)[] => {
  const named = SEERR_NOTIFICATION_EVENT_NAMES.filter((event) => (types & SEERR_NOTIFICATION_EVENTS[event]) !== 0);
  const rest = types & ~eventsToTypes(named);
  return rest === 0 ? named : [...named, rest];
};

const parseJson = (value: unknown): unknown => {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

// Seerr stores the webhook payload base64-encoded and GET returns it re-serialized, so text equality would churn.
const optionEqual = (key: string, from: unknown, to: unknown): boolean =>
  key === "jsonPayload" ? isDeepStrictEqual(parseJson(from), parseJson(to)) : isDeepStrictEqual(from, to);

/** Field changes for the keys the config sets; everything else on the agent is left out of the diff. */
const diffAgent = (current: SeerrNotificationAgentSettings, config: SeerrNotificationConfig): FieldChange[] => {
  const changes: FieldChange[] = [];
  if (config.enabled !== undefined && config.enabled !== current.enabled) {
    changes.push({ field: "enabled", from: current.enabled, to: config.enabled });
  }
  if (config.embed_poster !== undefined && config.embed_poster !== current.embedPoster) {
    changes.push({ field: "embedPoster", from: current.embedPoster, to: config.embed_poster });
  }
  if (config.events !== undefined) {
    const types = eventsToTypes(config.events);
    if (types !== (current.types ?? 0)) {
      changes.push({ field: "events", from: typesToEvents(current.types ?? 0), to: typesToEvents(types) });
    }
  }
  for (const [key, to] of Object.entries(config.options ?? {})) {
    const from = current.options?.[key];
    if (!optionEqual(key, from, to)) changes.push({ field: `options.${key}`, from: reported(key, from), to: reported(key, to) });
  }
  return changes;
};

const SECRET_HEADER = /auth|cookie|session/i;

/** Webhook custom headers are `{ key, value }` pairs; the header name decides whether its value is a secret. */
const maskHeaders = (headers: unknown): unknown =>
  Array.isArray(headers)
    ? headers.map((header) =>
        isRecord(header) && typeof header.key === "string" && (isSecretFieldName(header.key) || SECRET_HEADER.test(header.key))
          ? { ...header, value: SECRET_MASK }
          : header,
      )
    : headers;

/**
 * How an option value appears in the diff report; the POST still sends the configured value.
 * The report's own redaction goes by field names, which header values and a webhook payload's text do not carry.
 */
const reported = (key: string, value: unknown): unknown => {
  if (key === "customHeaders") return maskHeaders(value);
  if (key === "jsonPayload" && value !== undefined && value !== "") return SECRET_MASK;
  return value;
};

/** The agent as POST must send it: the current settings with the configured keys laid over them. */
const overlayAgent = (current: SeerrNotificationAgentSettings, config: SeerrNotificationConfig): SeerrNotificationAgentSettings => ({
  ...current,
  ...(config.enabled === undefined ? {} : { enabled: config.enabled }),
  ...(config.embed_poster === undefined ? {} : { embedPoster: config.embed_poster }),
  ...(config.events === undefined ? {} : { types: eventsToTypes(config.events) }),
  ...(config.options === undefined ? {} : { options: { ...current.options, ...config.options } }),
});

/** Agents cannot be deleted, so cleanup disables: only `enabled` changes, options and types stay. */
const disableConfig = (type: SeerrNotificationAgent): SeerrNotificationConfig => ({ type, enabled: false });

const syncAgent = async (
  client: NotificationsClient,
  config: SeerrNotificationConfig,
  dryRun: boolean,
  onlyIfEnabled = false,
): Promise<DiffEntry | undefined> => {
  const current = await client.getNotificationAgent(config.type);
  if (onlyIfEnabled && current.enabled !== true) return undefined;
  const fieldChanges = diffAgent(current, config);
  if (fieldChanges.length === 0) return undefined;
  if (!dryRun) await client.updateNotificationAgent(config.type, overlayAgent(current, config));
  return { resourceType: "SeerrNotification", name: config.type, action: "update", fieldChanges };
};

/** Agents that cleanup may disable: those in neither `data` nor `ignore`. */
const unmanagedAgents = (config: SeerrNotificationsConfig): SeerrNotificationAgent[] => {
  const managed = new Set<string>([...(config.data ?? []).map((entry) => entry.type), ...(config.delete_unmanaged?.ignore ?? [])]);
  return SEERR_NOTIFICATION_AGENTS.filter((agent) => !managed.has(agent));
};

/**
 * Sync each configured agent (GET, overlay, POST on change), then disable unmanaged enabled agents
 * when cleanup is on. A failing agent is recorded and the others still sync.
 */
export async function syncNotifications(
  client: NotificationsClient,
  config: SeerrNotificationsConfig,
  dryRun: boolean,
): Promise<SeerrFeatureResult> {
  const cleanup = config.delete_unmanaged?.enabled
    ? unmanagedAgents(config).map((agent) => ({ config: disableConfig(agent), onlyIfEnabled: true }))
    : [];
  const work = [...(config.data ?? []).map((entry) => ({ config: entry, onlyIfEnabled: false })), ...cleanup];

  const result: SeerrFeatureResult = { entries: [], errors: [] };
  for (const item of work) {
    try {
      const entry = await syncAgent(client, item.config, dryRun, item.onlyIfEnabled);
      if (entry) result.entries.push(entry);
    } catch (error: unknown) {
      result.errors.push(`notifications.${item.config.type}: ${errorMessage(error)}`);
    }
  }
  return result;
}
