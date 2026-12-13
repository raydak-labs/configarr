import type {
  RadarrSettings as GeneratedRadarrSettings,
  SonarrSettings as GeneratedSonarrSettings,
  JellyfinSettings,
  MainSettings,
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

export type SeerrMainSettings = MainSettings;

/** Seerr (experimental): a request manager configured through its `/api/v1/settings/*` routes. */
export class SeerrClient {
  private settings: Settings<unknown>;
  private status: Status<unknown>;

  constructor(baseUrl: string, apiKey: string) {
    validateClientParams(baseUrl, apiKey, "SEERR");

    const httpClient = new KyHttpClient({
      headers: { "X-Api-Key": apiKey },
      prefix: `${baseUrl.replace(/\/+$/, "")}/api/v1`,
      timeout: REQUEST_TIMEOUT_MS,
    });

    this.settings = new Settings(httpClient);
    this.status = new Status(httpClient);
  }

  async getMainSettings(): Promise<SeerrMainSettings> {
    return this.settings.mainList();
  }

  /** Seerr deep-merges the body into its main settings. Keys beyond the spec pass through as the user wrote them. */
  async updateMainSettings(data: Record<string, unknown>): Promise<void> {
    await this.settings.mainCreate(data);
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
