import { type ImportListResource, MonitorTypes, MovieStatusType } from "../__generated__/radarr/data-contracts";
import type { RadarrClient } from "../clients/radarr-client";
import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import { getEnvs } from "../env";
import type { InputConfigImportList, InputConfigImportListConfig } from "../types/config.types";
import { toEnumOrThrow } from "../util";
import { ConfigValidationError } from "../validation";
import { BaseImportListSync } from "./importListBase";

const RADARR_MINIMUM_AVAILABILITY = {
  Tba: MovieStatusType.Tba,
  Announced: MovieStatusType.Announced,
  InCinemas: MovieStatusType.InCinemas,
  Released: MovieStatusType.Released,
} as const;

// Radarr's OpenAPI contract types listSyncLevel as a plain string with no server-side validation.
const RADARR_LIST_SYNC_LEVEL = {
  Disabled: "disabled",
  LogOnly: "logOnly",
  KeepAndUnmonitor: "keepAndUnmonitor",
  RemoveAndKeep: "removeAndKeep",
  RemoveAndDelete: "removeAndDelete",
} as const;

const SONARR_ONLY_FIELDS = ["should_monitor", "monitor_new_items", "series_type", "season_folder"] as const;

export class RadarrImportListSync extends BaseImportListSync<ImportListResource> {
  constructor(private readonly client: RadarrClient) {
    super(client);
  }

  protected validate(config: InputConfigImportList): void {
    if (config.language !== undefined) throw new ConfigValidationError("Import list 'language' is only supported by Sonarr v5");
    for (const field of SONARR_ONLY_FIELDS) {
      if (config[field] !== undefined) throw new ConfigValidationError(`Import list '${field}' is only supported by Sonarr`);
    }
    if (config.monitor !== undefined) toEnumOrThrow(MonitorTypes, config.monitor, "Radarr monitor");
    if (config.minimum_availability !== undefined) {
      toEnumOrThrow(RADARR_MINIMUM_AVAILABILITY, config.minimum_availability, "Radarr minimum_availability");
    }
  }

  protected async validateGlobalConfig(config: InputConfigImportListConfig | undefined): Promise<void> {
    if (!config) return;
    if (config.list_sync_tag !== undefined) {
      throw new ConfigValidationError("Import list config 'list_sync_tag' is only supported by Sonarr");
    }
    if (config.list_sync_level !== undefined) {
      toEnumOrThrow(RADARR_LIST_SYNC_LEVEL, config.list_sync_level, "Radarr list_sync_level");
    }
  }

  protected map(
    config: InputConfigImportList,
    schema: ImportListResource,
    fields: NonNullable<ImportListResource["fields"]>,
    profileId: number,
    tags: number[],
  ): ImportListResource {
    return {
      ...schema,
      name: config.name,
      enabled: config.enabled ?? schema.enabled,
      enableAuto: config.enable_auto ?? schema.enableAuto,
      searchOnAdd: config.search_on_add ?? schema.searchOnAdd,
      monitor: config.monitor !== undefined ? toEnumOrThrow(MonitorTypes, config.monitor, "Radarr monitor") : schema.monitor,
      minimumAvailability:
        config.minimum_availability !== undefined
          ? toEnumOrThrow(RADARR_MINIMUM_AVAILABILITY, config.minimum_availability, "Radarr minimum_availability")
          : schema.minimumAvailability,
      qualityProfileId: profileId,
      rootFolderPath: config.root_folder ?? schema.rootFolderPath,
      fields,
      tags,
    };
  }

  protected specificChanges(config: InputConfigImportList, current: ImportListResource, desired: ImportListResource): FieldChange[] {
    const changes: FieldChange[] = [];
    if (config.enabled !== undefined && current.enabled !== desired.enabled)
      changes.push({ field: "enabled", from: current.enabled, to: desired.enabled });
    if (config.enable_auto !== undefined && current.enableAuto !== desired.enableAuto)
      changes.push({ field: "enable_auto", from: current.enableAuto, to: desired.enableAuto });
    if (config.search_on_add !== undefined && current.searchOnAdd !== desired.searchOnAdd)
      changes.push({ field: "search_on_add", from: current.searchOnAdd, to: desired.searchOnAdd });
    if (config.monitor !== undefined && current.monitor !== desired.monitor)
      changes.push({ field: "monitor", from: current.monitor, to: desired.monitor });
    if (config.minimum_availability !== undefined && current.minimumAvailability !== desired.minimumAvailability)
      changes.push({ field: "minimum_availability", from: current.minimumAvailability, to: desired.minimumAvailability });
    return changes;
  }

  protected async syncGlobalConfig(config: InputConfigImportListConfig | undefined): Promise<DiffEntry[]> {
    if (config?.list_sync_level === undefined) return [];
    const desiredLevel = toEnumOrThrow(RADARR_LIST_SYNC_LEVEL, config.list_sync_level, "Radarr list_sync_level");
    const current = await this.client.getImportListConfig();
    if (current.listSyncLevel === desiredLevel) return [];
    if (current.id == null) throw new ConfigValidationError("Import list config is missing an id");
    if (!getEnvs().DRY_RUN) {
      await this.client.updateImportListConfig(String(current.id), { ...current, listSyncLevel: desiredLevel });
    }
    return [
      {
        resourceType: "ImportListConfig",
        name: "Global",
        action: "update",
        fieldChanges: [{ field: "list_sync_level", from: current.listSyncLevel, to: desiredLevel }],
      },
    ];
  }
}
