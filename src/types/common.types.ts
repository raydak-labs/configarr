import type { ConfigQualityProfile, InputConfigArrInstance } from "./config.types";

export type DynamicImportType<T> = { default: T };

export type MappedTemplates = Partial<
  Pick<
    InputConfigArrInstance,
    | "quality_definition"
    | "custom_formats"
    | "custom_format_groups"
    | "include"
    | "customFormatDefinitions"
    | "media_management"
    | "media_naming"
    | "media_naming_api"
    | "ui_config"
    | "host_config"
    | "media_type"
    | "metadata"
    | "indexer_settings"
    | "indexer_config"
    | "notifications"
    | "delete_unmanaged_custom_formats"
    | "delete_unmanaged_quality_profiles"
    | "delete_unmanaged_metadata_profiles"
    | "metadata_profiles"
    | "root_folders"
    | "delay_profiles"
    | "release_profiles"
    | "download_clients"
    | "import_lists"
    | "tags"
    | "delete_unmanaged_tags"
  >
> & {
  // Not picked from InputConfigArrInstance: by the time profiles live in mergedTemplates
  // they're being progressively resolved/defaulted toward the fully-merged shape (see
  // mergeConfigsAndTemplates), not the raw, possibly-sparse input shape.
  quality_profiles?: ConfigQualityProfile[];
};

export type MappedMergedTemplates = MappedTemplates & Required<Pick<MappedTemplates, "custom_formats" | "quality_profiles">>;

export type DeletionOptions = {
  /** Set when an include could not be loaded, so the config is incomplete. */
  skipDeletions?: boolean;
};

export const ArrTypeConst = ["RADARR", "SONARR", "WHISPARR", "READARR", "CHAPTARR", "LIDARR", "PROWLARR", "SEERR"] as const;
export type ArrType = (typeof ArrTypeConst)[number];
export type MediaArrType = Exclude<ArrType, "PROWLARR" | "SEERR">;

export type QualityDefinitionsSonarr = "anime" | "series" | "custom";
export type QualityDefinitionsRadarr = "movie" | "sqp-streaming" | "sqp-uhd" | "custom";
