import {
  type ImportListResource,
  ListSyncLevelType,
  MonitorTypes,
  NewItemMonitorTypes,
  SeriesTypes,
} from "../__generated__/sonarr-v5/data-contracts";
import type { ServerCache } from "../cache";
import type { SonarrClient } from "../clients/sonarr-client";
import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import { getEnvs } from "../env";
import { buildTagPlaceholders, ensureTags } from "../tags/tags";
import type { InputConfigImportList, InputConfigImportListConfig } from "../types/config.types";
import { toEnumOrThrow } from "../util";
import { ConfigValidationError } from "../validation";
import { BaseImportListSync } from "./importListBase";

const SONARR_SHOULD_MONITOR = {
  All: MonitorTypes.All,
  Future: MonitorTypes.Future,
  Missing: MonitorTypes.Missing,
  Existing: MonitorTypes.Existing,
  FirstSeason: MonitorTypes.FirstSeason,
  LastSeason: MonitorTypes.LastSeason,
  Pilot: MonitorTypes.Pilot,
  Recent: MonitorTypes.Recent,
  MonitorSpecials: MonitorTypes.MonitorSpecials,
  UnmonitorSpecials: MonitorTypes.UnmonitorSpecials,
  None: MonitorTypes.None,
} as const;

const RADARR_ONLY_FIELDS = ["enabled", "monitor", "minimum_availability"] as const;

export class SonarrImportListSync extends BaseImportListSync<ImportListResource> {
  private languages: Array<{ id?: number; name?: string | null }> = [];
  private supportsLanguage = false;
  private retainedSyncTagId?: number;

  constructor(private readonly client: SonarrClient) {
    super(client);
  }

  override getRetainedTagIds(): number[] {
    return this.retainedSyncTagId != null ? [this.retainedSyncTagId] : [];
  }

  protected validate(config: InputConfigImportList): void {
    for (const field of RADARR_ONLY_FIELDS) {
      if (config[field] !== undefined) throw new ConfigValidationError(`Import list '${field}' is only supported by Radarr`);
    }
    if (config.should_monitor !== undefined) toEnumOrThrow(SONARR_SHOULD_MONITOR, config.should_monitor, "Sonarr should_monitor");
    if (config.monitor_new_items !== undefined) {
      toEnumOrThrow(NewItemMonitorTypes, config.monitor_new_items, "Sonarr monitor_new_items");
    }
    if (config.series_type !== undefined) toEnumOrThrow(SeriesTypes, config.series_type, "Sonarr series_type");
  }

  protected async validateGlobalConfig(config: InputConfigImportListConfig | undefined): Promise<void> {
    if (!config) return;
    const desiredLevel =
      config.list_sync_level !== undefined ? toEnumOrThrow(ListSyncLevelType, config.list_sync_level, "Sonarr list_sync_level") : undefined;
    if (desiredLevel === ListSyncLevelType.KeepAndTag && config.list_sync_tag === null) {
      throw new ConfigValidationError("Import list config 'list_sync_tag' cannot be null when 'list_sync_level' is 'keepAndTag'");
    }
    if (
      (desiredLevel === ListSyncLevelType.KeepAndTag && config.list_sync_tag === undefined) ||
      (desiredLevel === undefined && config.list_sync_tag === null)
    ) {
      const current = await this.client.getImportListConfig();
      const effectiveLevel = desiredLevel ?? current.listSyncLevel;
      const hasEffectiveTag = config.list_sync_tag === null ? false : (current.listSyncTag ?? 0) > 0;
      if (effectiveLevel === ListSyncLevelType.KeepAndTag && !hasEffectiveTag) {
        throw new ConfigValidationError("Import list config 'list_sync_tag' is required when 'list_sync_level' is 'keepAndTag'");
      }
    }
  }

  protected async validateItems(items: InputConfigImportList[]): Promise<void> {
    if (!items.length) return;
    this.supportsLanguage = await this.client.supportsImportListLanguage();
    if (!this.supportsLanguage && items.some((item) => item.language !== undefined)) {
      throw new ConfigValidationError("Import list language is only supported by Sonarr v5");
    }
    if (!items.some((item) => item.language !== undefined)) return;
    this.languages = await this.client.getLanguages();
    for (const item of items) {
      if (
        item.language !== undefined &&
        !this.languages.some((language) => language.id && language.name?.toLowerCase() === item.language?.toLowerCase())
      ) {
        throw new ConfigValidationError(`Import list '${item.name}': language not found`);
      }
    }
  }

  protected validateProvider(config: InputConfigImportList, template: ImportListResource, match: ImportListResource | undefined): void {
    if (this.supportsLanguage && !match && config.language === undefined && template.language == null) {
      throw new ConfigValidationError(`Import list '${config.name}': language is required for Sonarr v5`);
    }
  }

  protected async map(
    config: InputConfigImportList,
    schema: ImportListResource,
    fields: NonNullable<ImportListResource["fields"]>,
    profileId: number,
    tags: number[],
  ): Promise<ImportListResource> {
    let language = schema.language;
    if (config.language !== undefined) {
      language = this.languages.find((item) => item.name?.toLowerCase() === config.language?.toLowerCase());
      if (!language?.id) throw new ConfigValidationError(`Import list '${config.name}': language not found`);
    }
    return {
      ...schema,
      name: config.name,
      enableAutomaticAdd: config.enable_auto ?? schema.enableAutomaticAdd,
      searchForMissingEpisodes: config.search_on_add ?? schema.searchForMissingEpisodes,
      shouldMonitor:
        config.should_monitor !== undefined
          ? toEnumOrThrow(SONARR_SHOULD_MONITOR, config.should_monitor, "Sonarr should_monitor")
          : schema.shouldMonitor,
      monitorNewItems:
        config.monitor_new_items !== undefined
          ? toEnumOrThrow(NewItemMonitorTypes, config.monitor_new_items, "Sonarr monitor_new_items")
          : schema.monitorNewItems,
      seriesType:
        config.series_type !== undefined ? toEnumOrThrow(SeriesTypes, config.series_type, "Sonarr series_type") : schema.seriesType,
      seasonFolder: config.season_folder ?? schema.seasonFolder,
      qualityProfileId: profileId,
      rootFolderPath: config.root_folder ?? schema.rootFolderPath,
      fields,
      tags,
      language,
    };
  }

  protected specificChanges(config: InputConfigImportList, current: ImportListResource, desired: ImportListResource): FieldChange[] {
    const changes: FieldChange[] = [];
    if (config.enable_auto !== undefined && current.enableAutomaticAdd !== desired.enableAutomaticAdd)
      changes.push({ field: "enable_auto", from: current.enableAutomaticAdd, to: desired.enableAutomaticAdd });
    if (config.search_on_add !== undefined && current.searchForMissingEpisodes !== desired.searchForMissingEpisodes)
      changes.push({ field: "search_on_add", from: current.searchForMissingEpisodes, to: desired.searchForMissingEpisodes });
    if (config.should_monitor !== undefined && current.shouldMonitor !== desired.shouldMonitor)
      changes.push({ field: "should_monitor", from: current.shouldMonitor, to: desired.shouldMonitor });
    if (config.monitor_new_items !== undefined && current.monitorNewItems !== desired.monitorNewItems)
      changes.push({ field: "monitor_new_items", from: current.monitorNewItems, to: desired.monitorNewItems });
    if (config.series_type !== undefined && current.seriesType !== desired.seriesType)
      changes.push({ field: "series_type", from: current.seriesType, to: desired.seriesType });
    if (config.season_folder !== undefined && current.seasonFolder !== desired.seasonFolder)
      changes.push({ field: "season_folder", from: current.seasonFolder, to: desired.seasonFolder });
    if (config.language !== undefined && current.language?.id !== desired.language?.id)
      changes.push({ field: "language", from: current.language?.name, to: desired.language?.name });
    return changes;
  }

  protected async syncGlobalConfig(config: InputConfigImportListConfig | undefined, cache: ServerCache): Promise<DiffEntry[]> {
    this.retainedSyncTagId = undefined;
    if (!config || (config.list_sync_level === undefined && config.list_sync_tag === undefined)) return [];
    const desiredLevel =
      config.list_sync_level !== undefined ? toEnumOrThrow(ListSyncLevelType, config.list_sync_level, "Sonarr list_sync_level") : undefined;
    const current = await this.client.getImportListConfig();
    if (current.id == null) throw new ConfigValidationError("Import list config is missing an id");
    const effectiveLevel = desiredLevel ?? current.listSyncLevel;
    let desiredTagId = current.listSyncTag ?? 0;
    let reportedTagValue: number | string = desiredTagId;
    let isPlaceholder = false;

    if (config.list_sync_tag === null) {
      desiredTagId = 0;
      reportedTagValue = 0;
    } else if (config.list_sync_tag !== undefined) {
      const placeholders =
        getEnvs().DRY_RUN && typeof config.list_sync_tag === "string"
          ? buildTagPlaceholders([config.list_sync_tag], cache.tags)
          : undefined;
      const resolved = await ensureTags(this.client, cache, [config.list_sync_tag], { placeholders });
      const resolvedId = resolved.ids[0];
      if (resolvedId == null) {
        throw new ConfigValidationError(`Import list config 'list_sync_tag' '${config.list_sync_tag}' could not be resolved`);
      }
      desiredTagId = resolvedId;
      isPlaceholder = placeholders !== undefined && desiredTagId < 0;
      reportedTagValue = isPlaceholder ? config.list_sync_tag : desiredTagId;
    }

    if (effectiveLevel === ListSyncLevelType.KeepAndTag && !isPlaceholder && desiredTagId <= 0) {
      throw new ConfigValidationError("Import list config 'list_sync_tag' is required when 'list_sync_level' is 'keepAndTag'");
    }
    if (effectiveLevel === ListSyncLevelType.KeepAndTag && config.list_sync_tag === undefined && desiredTagId > 0) {
      this.retainedSyncTagId = desiredTagId;
    }

    const changes: FieldChange[] = [];
    if (desiredLevel !== undefined && current.listSyncLevel !== desiredLevel) {
      changes.push({ field: "list_sync_level", from: current.listSyncLevel, to: desiredLevel });
    }
    if (config.list_sync_tag !== undefined && (current.listSyncTag ?? 0) !== desiredTagId) {
      changes.push({ field: "list_sync_tag", from: current.listSyncTag ?? 0, to: reportedTagValue });
    }
    if (!changes.length) return [];
    if (!getEnvs().DRY_RUN) {
      await this.client.updateImportListConfig(String(current.id), {
        ...current,
        listSyncLevel: effectiveLevel,
        listSyncTag: desiredTagId,
      });
    }
    return [{ resourceType: "ImportListConfig", name: "Global", action: "update", fieldChanges: changes }];
  }
}
