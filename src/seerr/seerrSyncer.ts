import type { MainSettings } from "../__generated__/seerr/data-contracts";
import { getClient } from "../clients/client";
import { errorMessage, httpStatus } from "../clients/connection";
import { DiffCollector } from "../diffReport/diffCollector";
import type { InstanceRunResult } from "../diffReport/diffReport.types";
import { getEnvs, getStateDir } from "../env";
import { logger } from "../logger";
import type { InputConfigSeerrInstance } from "../types/config.types";
import { syncRadarrServers, syncSonarrServers } from "./arrServers";
import { syncMainSettings } from "./mainSettings";
import { syncMediaServer } from "./mediaServer";
import { syncNotifications } from "./notifications";
import { createPendingRefreshStore } from "./pendingRefreshState";
import type { SeerrFeatureResult } from "./seerrDiff";

const NOT_SET_UP = "Seerr must be set up before configarr can manage it (no admin user yet, or api_key is wrong).";

export class SeerrSyncer {
  /**
   * Run synchronization for a Seerr instance. Feature failures come back in `errors` beside the
   * report; only a failed first settings read throws and fails the instance as for the other apps.
   */
  async run(instance: InputConfigSeerrInstance, instanceName: string): Promise<InstanceRunResult> {
    const client = getClient("SEERR");
    const diffCollector = new DiffCollector();
    const result = (errors: string[]): InstanceRunResult => ({
      report: { arrType: "SEERR", instanceName, entries: diffCollector.getEntries() },
      errors,
    });

    let main: MainSettings;
    try {
      main = await client.getMainSettings();
    } catch (error: unknown) {
      // Seerr answers /settings/* with 403 until its setup wizard has created the admin user the API key acts as.
      if (httpStatus(error) === 403) {
        return result([NOT_SET_UP]);
      }
      throw error;
    }

    const dryRun = getEnvs().DRY_RUN;
    const errors: string[] = [];

    // A feature that throws (an unreachable Seerr, a failed list read) fails the instance but keeps
    // the entries earlier features reported, and later features still run.
    const add = async (feature: string, sync: () => Promise<SeerrFeatureResult>) => {
      let result: SeerrFeatureResult;
      try {
        result = await sync();
      } catch (error: unknown) {
        errors.push(`${feature}: ${errorMessage(error)}`);
        return;
      }
      diffCollector.add(result.entries);
      errors.push(...result.errors);
      for (const warning of result.warnings ?? []) logger.warn(warning);
    };

    const { main_settings, radarr_servers, sonarr_servers, media_server, notifications } = instance;
    if (main_settings) await add("main_settings", () => syncMainSettings(client, main, main_settings, dryRun));
    if (radarr_servers) await add("radarr_servers", () => syncRadarrServers(client.radarrServers(), radarr_servers, dryRun));
    if (sonarr_servers) await add("sonarr_servers", () => syncSonarrServers(client.sonarrServers(), sonarr_servers, dryRun));
    if (media_server) {
      const refreshState = createPendingRefreshStore(getStateDir(), instance.base_url);
      await add("media_server", () => syncMediaServer(client, main, media_server, dryRun, refreshState));
    }
    if (notifications) await add("notifications", () => syncNotifications(client, notifications, dryRun));

    return result(errors);
  }
}
