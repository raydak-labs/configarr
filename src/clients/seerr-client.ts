import type {
  RadarrSettings as GeneratedRadarrSettings,
  SonarrSettings as GeneratedSonarrSettings,
  JellyfinLibrary,
  JellyfinSettings,
  MainSettings,
  ServarrTag,
} from "../__generated__/seerr/data-contracts";
import { Settings } from "../__generated__/seerr/Settings";
import { Status } from "../__generated__/seerr/Status";
import { KyHttpClient } from "../ky-client";
import { logger } from "../logger";
import { logConnectionError, validateClientParams } from "./connection";

/** Seerr's own live tests run without a timeout; a hung media server must not stall the run. */
const REQUEST_TIMEOUT_MS = 30_000;

// seerr-api.yml v3.5.2 omits fields the server reads and returns. Recorded here, the only Seerr client file.
type ArrServerSpecGaps = {
  tags?: number[];
  tagRequests?: boolean;
  overrideRule?: number[];
};

export type SeerrRadarrSettings = GeneratedRadarrSettings & ArrServerSpecGaps;

export type SeerrSonarrSettings = GeneratedSonarrSettings &
  ArrServerSpecGaps & {
    seriesType?: string;
    animeTags?: number[];
    monitorNewItems?: string;
  };

/** The spec's JellyfinSettings predates API-key auth; `hostname`/`adminUser`/`adminPass` are not what the server uses. */
export type SeerrJellyfinSettings = JellyfinSettings & {
  ip?: string;
  port?: number;
  useSsl?: boolean;
  urlBase?: string;
  apiKey?: string;
  externalHostname?: string;
  jellyfinForgotPasswordUrl?: string;
};

/** What Seerr needs to reach an arr; the body of `POST /settings/{arr}/test`. */
export type SeerrArrConnection = Pick<SeerrRadarrSettings, "hostname" | "port" | "apiKey" | "useSsl" | "baseUrl">;

/** The spec lists only `profiles`; the server also returns the arr's root folders and tags. */
export type SeerrArrTestResult = Awaited<ReturnType<Settings<unknown>["radarrTestCreate"]>> & {
  rootFolders?: { id?: number; path?: string }[];
  tags?: ServarrTag[];
};

/** One arr's server routes, `/settings/radarr` or `/settings/sonarr`. */
export type SeerrArrServerApi<Server> = {
  list(): Promise<Server[]>;
  /** Seerr connects to the arr and lists its choices; rejects when the arr is unreachable or the key is wrong. */
  test(connection: SeerrArrConnection): Promise<SeerrArrTestResult>;
  create(server: Server): Promise<unknown>;
  /** PUT replaces the whole server. */
  update(id: number, server: Omit<Server, "id">): Promise<unknown>;
  delete(id: number): Promise<unknown>;
};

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
 * One notification agent as GET returns it and POST replaces it. The spec omits `embedPoster`
 * and types each agent's `options` narrowly; options are user passthrough, so they stay open here.
 */
export type SeerrNotificationAgentSettings = {
  enabled?: boolean;
  embedPoster?: boolean;
  types?: number;
  options?: Record<string, unknown>;
};

type AgentRoutes = {
  get: () => Promise<SeerrNotificationAgentSettings>;
  update: (settings: SeerrNotificationAgentSettings) => Promise<unknown>;
};

const notificationRoutes = (settings: Settings<unknown>): Record<SeerrNotificationAgent, AgentRoutes> => ({
  discord: { get: settings.notificationsDiscordList, update: settings.notificationsDiscordCreate },
  email: { get: settings.notificationsEmailList, update: settings.notificationsEmailCreate },
  gotify: { get: settings.notificationsGotifyList, update: settings.notificationsGotifyCreate },
  ntfy: { get: settings.notificationsNtfyList, update: settings.notificationsNtfyCreate },
  pushbullet: { get: settings.notificationsPushbulletList, update: settings.notificationsPushbulletCreate },
  pushover: { get: settings.notificationsPushoverList, update: settings.notificationsPushoverCreate },
  slack: { get: settings.notificationsSlackList, update: settings.notificationsSlackCreate },
  telegram: { get: settings.notificationsTelegramList, update: settings.notificationsTelegramCreate },
  webhook: { get: settings.notificationsWebhookList, update: settings.notificationsWebhookCreate },
  webpush: { get: settings.notificationsWebpushList, update: settings.notificationsWebpushCreate },
});

/** Seerr (experimental): a request manager configured through its `/api/v1/settings/*` routes. */
export class SeerrClient {
  private settings: Settings<unknown>;
  private status: Status<unknown>;
  private notifications: Record<SeerrNotificationAgent, AgentRoutes>;

  constructor(baseUrl: string, apiKey: string) {
    validateClientParams(baseUrl, apiKey, "SEERR");

    const httpClient = new KyHttpClient({
      headers: { "X-Api-Key": apiKey },
      prefix: `${baseUrl.replace(/\/+$/, "")}/api/v1`,
      timeout: REQUEST_TIMEOUT_MS,
    });

    this.settings = new Settings(httpClient);
    this.status = new Status(httpClient);
    this.notifications = notificationRoutes(this.settings);
  }

  async getMainSettings(): Promise<MainSettings> {
    return this.settings.mainList();
  }

  /** Seerr deep-merges the body into its main settings. Keys beyond the spec pass through as the user wrote them. */
  async updateMainSettings(data: Record<string, unknown>): Promise<void> {
    await this.settings.mainCreate(data);
  }

  async getJellyfinSettings(): Promise<SeerrJellyfinSettings> {
    return this.settings.jellyfinList();
  }

  /** Seerr tests the server live before saving and merges the body's top-level keys into its settings. */
  async updateJellyfinSettings(data: Record<string, unknown>): Promise<void> {
    await this.settings.jellyfinCreate(data);
  }

  async getJellyfinLibraries(): Promise<JellyfinLibrary[]> {
    return this.settings.jellyfinLibraryList();
  }

  /** Needs the media server; keeps each library's `enabled` flag. */
  async syncJellyfinLibraries(): Promise<JellyfinLibrary[]> {
    return this.settings.jellyfinLibrarySyncCreate();
  }

  async updateJellyfinLibrary(libraryId: string, enabled: boolean): Promise<void> {
    await this.settings.jellyfinLibraryUpdate(libraryId, { enabled });
  }

  radarrServers(): SeerrArrServerApi<SeerrRadarrSettings> {
    return {
      list: () => this.settings.radarrList(),
      test: (connection) => this.settings.radarrTestCreate(connection),
      create: (server) => this.settings.radarrCreate(server),
      update: (id, server) => this.settings.radarrUpdate(id, server),
      delete: (id) => this.settings.radarrDelete(id),
    };
  }

  sonarrServers(): SeerrArrServerApi<SeerrSonarrSettings> {
    return {
      list: () => this.settings.sonarrList(),
      test: (connection) => this.settings.sonarrTestCreate(connection),
      create: (server) => this.settings.sonarrCreate(server),
      update: (id, server) => this.settings.sonarrUpdate(id, server),
      delete: (id) => this.settings.sonarrDelete(id),
    };
  }

  async getNotificationAgent(agent: SeerrNotificationAgent): Promise<SeerrNotificationAgentSettings> {
    return this.notifications[agent].get();
  }

  /** POST replaces the agent's settings as a whole. */
  async updateNotificationAgent(agent: SeerrNotificationAgent, settings: SeerrNotificationAgentSettings): Promise<void> {
    await this.notifications[agent].update(settings);
  }

  /** `/status` is public, so this checks reachability only; `/settings/*` access is checked by the syncer. */
  async testConnection(): Promise<boolean> {
    try {
      await this.status.statusList();
    } catch (error) {
      logger.error(logConnectionError(error, "SEERR"));
      return false;
    }

    return true;
  }
}
