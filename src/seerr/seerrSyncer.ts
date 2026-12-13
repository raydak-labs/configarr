import { getClient } from "../clients/client";
import { httpStatus } from "../clients/connection";
import type { SeerrMainSettings } from "../clients/seerr-client";
import { DiffCollector } from "../diffReport/diffCollector";
import type { InstanceRunResult } from "../diffReport/diffReport.types";
import { getEnvs } from "../env";
import { logger } from "../logger";
import type { InputConfigSeerrInstance } from "../types/config.types";
import { syncRadarrServers, syncSonarrServers } from "./arrServers";
import { syncMainSettings } from "./mainSettings";

const NOT_SET_UP = "Seerr must be set up before configarr can manage it (no admin user yet, or api_key is wrong).";

export class SeerrSyncer {
  /**
   * Run synchronization for a Seerr instance. Expected failures come back in `errors`;
   * anything else throws and fails the instance as for the other apps.
   */
  async run(instance: InputConfigSeerrInstance, instanceName: string): Promise<InstanceRunResult> {
    const client = getClient("SEERR");
    const diffCollector = new DiffCollector();
    const result = (errors: string[]): InstanceRunResult => ({
      report: { arrType: "SEERR", instanceName, entries: diffCollector.getEntries() },
      errors,
    });

    let main: SeerrMainSettings;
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

    if (instance.main_settings) {
      diffCollector.add(await syncMainSettings(client, main, instance.main_settings, dryRun));
    }

    if (instance.radarr_servers?.data) {
      const servers = await syncRadarrServers(client.radarrServers(), instance.radarr_servers.data, dryRun);
      diffCollector.add(servers.entries);
      errors.push(...servers.errors);
    }

    if (instance.sonarr_servers?.data) {
      const servers = await syncSonarrServers(client.sonarrServers(), instance.sonarr_servers.data, dryRun);
      diffCollector.add(servers.entries);
      errors.push(...servers.errors);
    }

    return result(errors);
  }
}
