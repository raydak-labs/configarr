import { z } from "zod";
import { type ConfigarrCF, ConfigarrCFSchema } from "../customFormats/customFormat.types";
import { SeerrRadarrServersSchema, SeerrSonarrServersSchema } from "../seerr/arrServers.types";
import { MediaServerConfigSchema } from "../seerr/mediaServer.types";
import { SeerrNotificationsSchema } from "../seerr/notifications.types";
import { passthroughSchema } from "../seerr/passthrough";
import { type TrashCF, TrashCFSchema, TrashQualityDefinitionQualitySchema, TrashScoresSchema } from "./trashguide.types";

// Each type below is derived from its Zod schema (type X = z.infer<typeof XSchema>)
// so the compiler enforces that they can never drift apart - a field missing from
// a schema becomes a compile error at every place the code reads it, instead of
// silently disappearing at runtime (Zod strips unrecognized keys on a successful
// parse). Two kinds of exception keep a manually-written type instead:
//   - ImportCF/ConfigarrCF (customFormat.types.ts) extend generated __generated__ API
//     client types, which aren't reasonably re-modeled in Zod.
//   - The "Derived types" section at the end (ConfigArrInstance, ConfigQualityProfile,
//     etc.) is the merged/output shape produced by this app's own code (transformConfig,
//     mergeConfigsAndTemplates) - never parsed from external bytes, so there's nothing
//     to validate and no schema for it.

export const CustomFormatDefinitionsSchema = z.array(z.union([TrashCFSchema, ConfigarrCFSchema]));
export type CustomFormatDefinitions = (TrashCF | ConfigarrCF)[];

const ScoreAssignmentSchema = z.object({
  name: z.string(),
  score: z.number().optional(),
  use_default_score: z.boolean().optional(),
});

export const InputConfigIncludeItemSchema = z.object({
  // depends on source what this actually is. Can be the filename -> recyclarr or id in the files -> trash
  template: z.string(),
  source: z.enum(["TRASH", "RECYCLARR"]).optional(),
  // Optional preferred ratio (0.0 - 1.0) applied when this include resolves to a
  // TRaSH quality definition. Has no effect for quality profile includes.
  preferred_ratio: z.number().min(0).max(1).optional(),
  // @experimental @since v1.28.0 - TRaSH quality-profile include only: include optional
  // `default:true` CFs from default groups. Defaults to instance-level setting, then true.
  trash_cfgroup_include_optional: z.boolean().optional(),
  // @experimental @since v1.28.0 - TRaSH quality-profile include only: include all CFs
  // from matched default groups.
  trash_cfgroup_include_unrequired: z.boolean().optional(),
  // @experimental @since v1.28.0 - TRaSH quality-profile include only: add CF trash IDs
  // on top of matched default-group selection.
  trash_cfgroup_include_cfs: z.array(z.object({ id: z.string() })).optional(),
  // @experimental @since v1.28.0 - TRaSH quality-profile include only: explicit deny-list
  // of CF trash IDs from matched default groups (wins over include).
  trash_cfgroup_exclude_cfs: z.array(z.object({ id: z.string() })).optional(),
  // @experimental @since v1.44.0 - New name for the quality profile of this template, including its scores.
  // The template must refer to exactly one quality profile.
  rename: z.string().min(1).optional(),
});
export type InputConfigIncludeItem = z.infer<typeof InputConfigIncludeItemSchema>;

export const InputConfigQualityProfileItemSchema = z.object({
  name: z.string(),
  // Stable id for a quality group. The *arr apps number groups from 1000 upwards. When omitted, configarr
  // reuses the id of an existing server group with the same name, so reordering groups in YAML does not
  // renumber them (and does not invalidate cutoffs pointing at a group).
  id: z.number().int().min(1000, "quality group id must be >= 1000").optional(),
  qualities: z.array(z.string()).optional(),
  enabled: z.boolean().optional(),
});
export type InputConfigQualityProfileItem = z.infer<typeof InputConfigQualityProfileItemSchema>;

export const InputConfigQualitySizeSchema = z
  .object({
    quality: z.string(),
    min: z.number().optional(),
    preferred: z.number().optional(),
    max: z.number().optional(),
  })
  .refine(
    ({ min, preferred, max }) => min !== undefined || preferred !== undefined || max !== undefined,
    "At least one of min, preferred, or max must be configured.",
  );
export type InputConfigQualitySize = z.infer<typeof InputConfigQualitySizeSchema>;

const qualitySizeListSchema = z.array(InputConfigQualitySizeSchema).superRefine((sizes, ctx) => {
  const seen = new Set<string>();
  for (const [index, size] of sizes.entries()) {
    const quality = size.quality.trim();
    if (quality.length === 0) {
      ctx.addIssue({ code: "custom", path: [index, "quality"], message: "Quality name must not be empty." });
    } else if (seen.has(quality)) {
      ctx.addIssue({ code: "custom", path: [index, "quality"], message: `Quality '${quality}' is listed more than once.` });
    }
    seen.add(quality);
  }
});

export const InputConfigProfileQualityDefinitionSchema = z
  .object({
    type: z.string().optional(),
    trash_id: z.string().optional(),
    preferred_ratio: z.number().min(0).max(1).optional(),
    qualities: qualitySizeListSchema.optional(),
  })
  .superRefine((qd, ctx) => {
    if (qd.type !== undefined && qd.type.trim().length === 0) {
      ctx.addIssue({ code: "custom", path: ["type"], message: "Quality definition type must not be empty." });
    }
    if (qd.trash_id !== undefined && qd.trash_id.trim().length === 0) {
      ctx.addIssue({ code: "custom", path: ["trash_id"], message: "Quality definition trash_id must not be empty." });
    }
    if (qd.type !== undefined && qd.trash_id !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["trash_id"],
        message: "Use either 'type' or 'trash_id', not both.",
      });
    }
    if (
      qd.type === undefined &&
      qd.trash_id === undefined &&
      qd.preferred_ratio === undefined &&
      (qd.qualities === undefined || qd.qualities.length === 0)
    ) {
      ctx.addIssue({
        code: "custom",
        message: "At least one of 'type', 'trash_id', 'preferred_ratio', or 'qualities' must be configured.",
      });
    }
  });
export type InputConfigProfileQualityDefinition = z.infer<typeof InputConfigProfileQualityDefinitionSchema>;

export const InputConfigQualityProfileSchema = z.object({
  name: z.string(),
  quality_definition: InputConfigProfileQualityDefinitionSchema.optional(),
  quality_sizes: qualitySizeListSchema.optional(),
  reset_unmatched_scores: z
    .object({
      enabled: z.boolean(),
      except: z.array(z.string()).optional(),
    })
    .optional(),
  // Not a discriminated union on `allowed`: real-world configs (e.g. examples/full)
  // omit `allowed` entirely and rely on its runtime-truthy default of "disabled"
  // (see qualityProfileSyncBase.ts). The until_quality-required-when-allowed=true invariant
  // is enforced there too, with a clearer error message than Zod could give here.
  upgrade: z
    .object({
      allowed: z.boolean().optional(),
      until_quality: z.string().optional(),
      until_score: z.number().optional(),
      min_format_score: z.number().optional(),
    })
    .optional(),
  min_format_score: z.number().optional(),
  // .keyof() derives from TrashScoresSchema instead of a bare z.string() so this is a
  // single source of truth with TrashQPSchema.trash_score_set (and so a typo'd score-set
  // name gets caught by validation instead of silently resolving to no score at all).
  score_set: TrashScoresSchema.keyof().optional(),
  quality_sort: z.string().optional(),
  language: z.string().optional(),
  qualities: z.array(InputConfigQualityProfileItemSchema).optional(),
});
export type InputConfigQualityProfile = z.infer<typeof InputConfigQualityProfileSchema>;

export const InputConfigCustomFormatSchema = z.object({
  trash_ids: z.array(z.string()).optional(),
  /** @deprecated replaced with assign_scores_to */
  quality_profiles: z.array(ScoreAssignmentSchema).optional(),
  assign_scores_to: z.array(ScoreAssignmentSchema).optional(),
});
export type InputConfigCustomFormat = z.infer<typeof InputConfigCustomFormatSchema>;

/** One TRaSH cf-group reference under `custom_format_groups[].trash_guide`. */
export const InputConfigCfGroupTrashGuideItemSchema = z.object({
  id: z.string(),
  include_unrequired: z.boolean().optional(),
  /** If set, these CF `trash_id`s are added to the group base selection (must exist in the group JSON). */
  include: z.array(z.object({ id: z.string() })).optional(),
  /** Remove these CF `trash_id`s from the selection; wins over `include` when both list the same id. */
  exclude: z.array(z.object({ id: z.string() })).optional(),
});
export type InputConfigCfGroupTrashGuideItem = z.infer<typeof InputConfigCfGroupTrashGuideItemSchema>;

export const InputConfigCustomFormatGroupSchema = z.object({
  trash_guide: z.array(InputConfigCfGroupTrashGuideItemSchema).optional(),
  assign_scores_to: z
    .array(
      z.object({
        name: z.string(),
        score: z.number().optional(),
      }),
    )
    .optional(),
});
export type InputConfigCustomFormatGroup = z.infer<typeof InputConfigCustomFormatGroupSchema>;

/**
 * @experimental
 * @since v1.28.0
 */
export const InputConfigTrashCfGroupConfigSchema = z.object({
  // @experimental include optional `default:true` CFs in TRaSH auto-group loading. @default true
  include_optional: z.boolean().optional(),
  // @experimental include all CFs from matched TRaSH groups. @default false
  include_unrequired: z.boolean().optional(),
  // @experimental add specific CF ids on top of TRaSH auto-group base selection.
  include_cfs: z.array(z.object({ id: z.string() })).optional(),
  // @experimental deny-list CF ids for TRaSH auto-group loading (wins over include).
  exclude_cfs: z.array(z.object({ id: z.string() })).optional(),
});
export type InputConfigTrashCfGroupConfig = z.infer<typeof InputConfigTrashCfGroupConfigSchema>;

const MonitorSchema = z.enum(["all", "future", "missing", "existing", "latest", "first", "none", "unknown"]);

export const InputConfigRootFolderLidarrSchema = z.object({
  path: z.string(),
  name: z.string(),
  metadata_profile: z.string(),
  quality_profile: z.string(),
  monitor: MonitorSchema.optional(),
  monitor_new_album: z.enum(["all", "none", "new"]).optional(),
  tags: z.array(z.string()).optional(),
});
export type InputConfigRootFolderLidarr = z.infer<typeof InputConfigRootFolderLidarrSchema>;

export const ChaptarrMediaTypeSchema = z.enum(["ebook", "audiobook", "mixed"]);
export type ChaptarrMediaType = z.infer<typeof ChaptarrMediaTypeSchema>;

const calibreRootFolderShape = {
  is_calibre_library: z.boolean().optional(),
  calibre_host: z.string().optional(),
  calibre_port: z.number().optional(),
  calibre_url_base: z.string().optional(),
  calibre_username: z.string().optional(),
  calibre_password: z.string().optional(),
  calibre_library: z.string().optional(),
  calibre_output_format: z.string().optional(),
  calibre_output_profile: z.string().optional(),
  calibre_use_ssl: z.boolean().optional(),
};

export const InputConfigRootFolderReadarrSchema = z.object({
  path: z.string(),
  name: z.string(),
  metadata_profile: z.string(),
  quality_profile: z.string(),
  monitor: MonitorSchema.optional(),
  monitor_new_items: z.enum(["all", "none", "new"]).optional(),
  tags: z.array(z.string()).optional(),
  ...calibreRootFolderShape,
});
export type InputConfigRootFolderReadarr = z.infer<typeof InputConfigRootFolderReadarrSchema>;

export const InputConfigRootFolderChaptarrSchema = z.object({
  path: z.string(),
  name: z.string(),
  metadata_profile: z.string(),
  quality_profile: z.string(),
  // Typed folders. For a mixed folder each side falls back to the primary profile.
  ebook_quality_profile: z.string().optional(),
  ebook_metadata_profile: z.string().optional(),
  audiobook_quality_profile: z.string().optional(),
  audiobook_metadata_profile: z.string().optional(),
  tags: z.array(z.string()).optional(),
  ...calibreRootFolderShape,
});
export type InputConfigRootFolderChaptarr = z.infer<typeof InputConfigRootFolderChaptarrSchema>;

export const InputConfigRootFolderGenericSchema = z.string();
export type InputConfigRootFolderGeneric = z.infer<typeof InputConfigRootFolderGenericSchema>;

export const InputConfigRootFolderSchema = z.union([
  InputConfigRootFolderGenericSchema,
  z.object({
    ...InputConfigRootFolderLidarrSchema.shape,
    ...InputConfigRootFolderReadarrSchema.shape,
    ...InputConfigRootFolderChaptarrSchema.shape,
  }),
]);
export type InputConfigRootFolder = z.infer<typeof InputConfigRootFolderSchema>;

export const InputConfigDownloadClientConfigSchema = z.object({
  download_client_working_folders: z.string().optional(),
  enable_completed_download_handling: z.boolean().optional(),
  auto_redownload_failed: z.boolean().optional(),
  auto_redownload_failed_from_interactive_search: z.boolean().optional(),
  check_for_finished_download_interval: z.number().optional(),
});
export type InputConfigDownloadClientConfig = z.infer<typeof InputConfigDownloadClientConfigSchema>;

export const InputConfigRemotePathSchema = z.object({
  host: z.string(),
  remote_path: z.string(),
  local_path: z.string(),
});
export type InputConfigRemotePath = z.infer<typeof InputConfigRemotePathSchema>;

export const InputConfigDelayProfileItemSchema = z.object({
  name: z.string(),
  protocol: z.string(),
  allowed: z.boolean().optional(),
  delay: z.number().optional(),
});
export type InputConfigDelayProfileItem = z.infer<typeof InputConfigDelayProfileItemSchema>;

// Lidarr nightly (plugin support) uses items[]; Sonarr/Radarr/etc. still use enableUsenet/enableTorrent.
// Accept YAML `Items` as alias for `items`.
export const InputConfigDelayProfileSchema = z.preprocess(
  (raw) => {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      const obj = raw as Record<string, unknown>;
      if (obj.Items !== undefined && obj.items === undefined) {
        const { Items, ...rest } = obj;
        return { ...rest, items: Items };
      }
    }
    return raw;
  },
  z.object({
    enableUsenet: z.boolean().optional(),
    enableTorrent: z.boolean().optional(),
    preferredProtocol: z.string().optional(),
    usenetDelay: z.number().optional(),
    torrentDelay: z.number().optional(),
    bypassIfHighestQuality: z.boolean().optional(),
    bypassIfAboveCustomFormatScore: z.boolean().optional(),
    minimumCustomFormatScore: z.number().optional(),
    order: z.number().optional(),
    tags: z.array(z.string()).optional(),
    items: z.array(InputConfigDelayProfileItemSchema).optional(),
  }),
);
export type InputConfigDelayProfile = z.infer<typeof InputConfigDelayProfileSchema>;

export const InputConfigReleaseProfileSchema = z
  .object({
    name: z.string().optional(),
    enabled: z.boolean().optional(),
    required: z.array(z.string()).optional(),
    ignored: z.array(z.string()).optional(),
    indexer: z.string().optional(),
    indexers: z
      .array(z.string())
      .optional()
      .superRefine((indexers, ctx) => {
        const seen = new Set<string>();
        for (const [index, name] of (indexers ?? []).entries()) {
          const normalized = name.trim();
          const comparisonName = normalized.toLowerCase();
          if (normalized.length === 0) {
            ctx.addIssue({ code: "custom", path: [index], message: "Indexer name must not be empty." });
          } else if (seen.has(comparisonName)) {
            ctx.addIssue({ code: "custom", path: [index], message: `Indexer '${normalized}' is listed more than once.` });
          }
          seen.add(comparisonName);
        }
      }),
    tags: z.array(z.string()).optional(),
    excluded_tags: z
      .array(z.string())
      .optional()
      .superRefine((tags, ctx) => {
        const seen = new Set<string>();
        for (const [index, tag] of (tags ?? []).entries()) {
          const normalized = tag.trim();
          const comparisonTag = normalized.toLowerCase();
          if (seen.has(comparisonTag)) {
            ctx.addIssue({ code: "custom", path: [index], message: `Excluded tag '${normalized}' is listed more than once.` });
          }
          seen.add(comparisonTag);
        }
      }),
    air_date_restriction: z.boolean().optional(),
    air_date_grace_period: z.number().int().nonnegative().optional(),
    allow_season_pack_without_all_episodes_aired: z.boolean().optional(),
  })
  .superRefine((profile, ctx) => {
    if (profile.indexer !== undefined && profile.indexers !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["indexers"],
        message: "Use either 'indexer' or 'indexers', not both.",
      });
    }
  });
export type InputConfigReleaseProfile = z.infer<typeof InputConfigReleaseProfileSchema>;

export const InputConfigRecyclarrReleaseProfileSchema = z.looseObject({ trash_ids: z.unknown() });
export type InputConfigRecyclarrReleaseProfile = z.infer<typeof InputConfigRecyclarrReleaseProfileSchema>;

export const InputConfigReleaseProfilesSchema = z
  .array(z.union([InputConfigRecyclarrReleaseProfileSchema, InputConfigReleaseProfileSchema]))
  .optional();

export const InputConfigDownloadClientSchema = z.object({
  name: z.string(),
  type: z.string(),
  enable: z.boolean().optional(),
  priority: z.number().optional(),
  remove_completed_downloads: z.boolean().optional(),
  remove_failed_downloads: z.boolean().optional(),
  fields: z.record(z.string(), z.any()).optional(),
  sensitive_fields: z.array(z.string().trim().min(1)).optional(),
  tags: z.array(z.union([z.string(), z.number()])).optional(),
});
export type InputConfigDownloadClient = z.infer<typeof InputConfigDownloadClientSchema>;

// APIs are not consistent across different *arrs, so keep arbitrary server-defined keys available.
export const MediaManagementTypeSchema = z
  .object({
    skipFreeSpaceCheckWhenGrabbing: z.boolean().optional(),
    seasonPackUpgrade: z.enum(["all", "threshold", "any"]).optional(),
    seasonPackUpgradeThreshold: z.number().min(0).max(100).optional(),
    userRejectedExtensions: z.string().optional(),
  })
  .passthrough();
export type MediaManagementType = z.infer<typeof MediaManagementTypeSchema>;

export const UiConfigTypeSchema = z.object({}).passthrough();
export type UiConfigType = z.infer<typeof UiConfigTypeSchema>;

export const MetadataSettingsSchema = z
  .object({
    data: z.array(
      z.object({ type: z.string().min(1), enable: z.boolean().optional(), fields: z.record(z.string(), z.unknown()).optional() }).strict(),
    ),
  })
  .strict();
export type MetadataSettings = z.infer<typeof MetadataSettingsSchema>;

export const IndexerSettingsSchema = z
  .object({
    data: z.array(
      z
        .object({
          name: z.string().min(1),
          multi_languages: z.array(z.string().min(1)).optional(),
          fail_downloads: z.array(z.string().min(1)).optional(),
          download_client: z.string().min(1).nullable().optional(),
        })
        .strict(),
    ),
  })
  .strict();
export type IndexerSettings = z.infer<typeof IndexerSettingsSchema>;

export const IndexerConfigSchema = z
  .object({
    rss_sync_interval: z
      .number()
      .int()
      .refine((val) => val === 0 || (val >= 10 && val <= 120), {
        message: "rss_sync_interval must be between 10 and 120 or 0 to disable",
      })
      .optional(),
    retention: z.number().int().min(0, "retention must be a nonnegative integer").optional(),
    minimum_age: z.number().int().min(0, "minimum_age must be a nonnegative integer").optional(),
    maximum_size: z.number().int().min(0, "maximum_size must be a nonnegative integer").optional(),
  })
  .strict();
export type IndexerConfig = z.infer<typeof IndexerConfigSchema>;

export const MediaNamingApiTypeSchema = z.object({}).passthrough();
export type MediaNamingApiType = z.infer<typeof MediaNamingApiTypeSchema>;

export const MediaNamingTypeSchema = z.object({
  folder: z.string().optional(),
  movie: z
    .object({
      rename: z.boolean().optional(),
      standard: z.string().optional(),
    })
    .optional(),
  series: z.string().optional(),
  season: z.string().optional(),
  episodes: z
    .object({
      rename: z.boolean().optional(),
      standard: z.string().optional(),
      daily: z.string().optional(),
      anime: z.string().optional(),
    })
    .optional(),
});
export type MediaNamingType = z.infer<typeof MediaNamingTypeSchema>;

const DeleteUnmanagedSchema = z.object({
  enabled: z.boolean(),
  ignore: z.array(z.string()).optional(),
});

export const InputConfigLidarrMetadataProfileSchema = z.object({
  name: z.string(),
  primary_types: z.array(z.string()).optional(),
  secondary_types: z.array(z.string()).optional(),
  release_statuses: z.array(z.string()).optional(),
});
export type InputConfigLidarrMetadataProfile = z.infer<typeof InputConfigLidarrMetadataProfileSchema>;

export const InputConfigReadarrMetadataProfileSchema = z.object({
  name: z.string(),
  min_popularity: z.number().optional(),
  skip_missing_date: z.boolean().optional(),
  skip_missing_isbn: z.boolean().optional(),
  skip_parts_and_sets: z.boolean().optional(),
  skip_secondary_series: z.boolean().optional(),
  allowed_languages: z.array(z.string()).nullable().optional(),
  min_pages: z.number().nullable().optional(),
  must_not_contain: z.array(z.string()).optional(),
});
export type InputConfigReadarrMetadataProfile = z.infer<typeof InputConfigReadarrMetadataProfileSchema>;

export const InputConfigMetadataProfileSchema = z.object({
  ...InputConfigLidarrMetadataProfileSchema.shape,
  ...InputConfigReadarrMetadataProfileSchema.shape,
});
export type InputConfigMetadataProfile = z.infer<typeof InputConfigMetadataProfileSchema>;

// Prowlarr (experimental) is an indexer manager, not a media manager, so it gets a
// dedicated instance schema instead of reusing InputConfigArrInstanceSchema.

// "Sync Profiles" in the Prowlarr UI; `appprofile` in its API. Referenced by name from
// indexers via `sync_profile`.
export const InputConfigSyncProfileSchema = z.object({
  name: z.string().min(1),
  enable_rss: z.boolean().optional(),
  enable_automatic_search: z.boolean().optional(),
  enable_interactive_search: z.boolean().optional(),
  minimum_seeders: z.number().int().nonnegative().optional(),
});
export type InputConfigSyncProfile = z.infer<typeof InputConfigSyncProfileSchema>;

export const InputConfigApplicationSchema = z.object({
  name: z.string().min(1),
  // Prowlarr implementation name, e.g. "Sonarr", "Radarr", "LazyLibrarian".
  type: z.string().min(1),
  sync_level: z.enum(["disabled", "addOnly", "fullSync"]).optional(),
  fields: z.record(z.string(), z.any()).optional(),
  tags: z.array(z.union([z.string(), z.number()])).optional(),
});
export type InputConfigApplication = z.infer<typeof InputConfigApplicationSchema>;

export const InputConfigIndexerSchema = z.object({
  name: z.string().min(1),
  // Prowlarr schema `definitionName`, e.g. "1337x", "Nyaa.si", "The Pirate Bay".
  definition: z.string().min(1),
  enable: z.boolean().optional(),
  // Sync profile name (resolved to id); must exist in Prowlarr or be listed under
  // `sync_profiles`. Defaults to the indexer's existing profile on update, otherwise the
  // first profile on the server.
  sync_profile: z.string().optional(),
  priority: z.number().int().optional(),
  fields: z.record(z.string(), z.any()).optional(),
  tags: z.array(z.union([z.string(), z.number()])).optional(),
});
export type InputConfigIndexer = z.infer<typeof InputConfigIndexerSchema>;

export const InputConfigIndexerProxySchema = z.object({
  name: z.string().min(1),
  // Prowlarr implementation name, e.g. "FlareSolverr", "Http", "Socks4", "Socks5".
  type: z.string().min(1),
  fields: z.record(z.string(), z.any()).optional(),
  tags: z.array(z.union([z.string(), z.number()])).optional(),
});
export type InputConfigIndexerProxy = z.infer<typeof InputConfigIndexerProxySchema>;

// Prowlarr has no download client config or remote path mappings, so this is a
// narrower version of the arr instance's `download_clients` block.
export const InputConfigProwlarrDownloadClientsSchema = z.object({
  data: z.array(InputConfigDownloadClientSchema).optional(),
  update_password: z.boolean().optional(),
  update_password_on_test_fail: z.boolean().optional(),
  delete_unmanaged: DeleteUnmanagedSchema.optional(),
});
export type InputConfigProwlarrDownloadClients = z.infer<typeof InputConfigProwlarrDownloadClientsSchema>;

export const InputConfigNotificationSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  events: z.record(z.string(), z.boolean()).optional(),
  include_health_warnings: z.boolean().optional(),
  fields: z.record(z.string(), z.unknown()).optional(),
  tags: z.array(z.union([z.string(), z.number()])).optional(),
});
export type InputConfigNotification = z.infer<typeof InputConfigNotificationSchema>;

export const InputConfigNotificationsSchema = z.object({
  data: z.array(InputConfigNotificationSchema).optional(),
  update_password: z.boolean().optional(),
  delete_unmanaged: DeleteUnmanagedSchema.optional(),
});
export type InputConfigNotifications = z.infer<typeof InputConfigNotificationsSchema>;

export const HostConfigSchema = z
  .object({
    authenticationMethod: z.string().optional(),
    authenticationRequired: z.string().optional(),
    allowedHosts: z.string().optional(),
    oidcAuthority: z.string().optional(),
    oidcClientId: z.string().optional(),
    oidcUserIdentifier: z.string().optional(),
    oidcScopes: z.string().optional(),
    enableSsl: z.boolean().optional(),
    sslCertPath: z.string().optional(),
    sslKeyPath: z.string().optional(),
    oidcClientSecret: z.string().optional(),
    update_oidc_client_secret: z.boolean().optional(),
    whisparrAutoMatchOnDate: z.boolean().optional(),
    whisparrCorruptFileDetection: z.boolean().optional(),
    // Backup policy. Supported by every *arr; a relative `backup_folder` resolves against the
    // app data directory, an absolute one is used as-is, so no length limit applies here.
    backup_folder: z.string().min(1).optional(),
    backup_interval: z.number().int().min(1).optional(),
    backup_retention: z.number().int().min(1).optional(),
  })
  .strict();

export const InputConfigProwlarrInstanceSchema = z.object({
  base_url: z.string(),
  api_key: z.string(),
  enabled: z.boolean().optional(),
  // Ensure these tag labels exist on the server (created if missing).
  tags: z.array(z.string()).optional(),
  // Delete server tags not listed in `tags` (and not referenced by managed resources).
  delete_unmanaged_tags: DeleteUnmanagedSchema.optional(),
  applications: z
    .object({
      data: z.array(InputConfigApplicationSchema).optional(),
      delete_unmanaged: DeleteUnmanagedSchema.optional(),
      // After applications are synced, trigger Prowlarr's global "ApplicationIndexerSync"
      // command so it pushes its indexers to the configured applications.
      sync_indexers: z.boolean().optional(),
    })
    .optional(),
  sync_profiles: z
    .object({
      data: z.array(InputConfigSyncProfileSchema).optional(),
      delete_unmanaged: DeleteUnmanagedSchema.optional(),
    })
    .optional(),
  indexers: z
    .object({
      data: z.array(InputConfigIndexerSchema).optional(),
      delete_unmanaged: DeleteUnmanagedSchema.optional(),
    })
    .optional(),
  indexer_proxies: z
    .object({
      data: z.array(InputConfigIndexerProxySchema).optional(),
      delete_unmanaged: DeleteUnmanagedSchema.optional(),
    })
    .optional(),
  download_clients: InputConfigProwlarrDownloadClientsSchema.optional(),
  notifications: InputConfigNotificationsSchema.optional(),
  indexer_config: z.unknown().optional(),
  host_config: HostConfigSchema.optional(),
});
export type InputConfigProwlarrInstance = z.infer<typeof InputConfigProwlarrInstanceSchema>;

// Seerr (experimental) is a request manager with its own pipeline; feature keys arrive per feature.
export const InputConfigSeerrInstanceSchema = z.object({
  base_url: z.string(),
  api_key: z.string(),
  enabled: z.boolean().optional(),
  main_settings: passthroughSchema({ apiKey: "api_key", mediaServerType: "media_server.type" }).optional(),
  radarr_servers: SeerrRadarrServersSchema.optional(),
  sonarr_servers: SeerrSonarrServersSchema.optional(),
  media_server: MediaServerConfigSchema.optional(),
  notifications: SeerrNotificationsSchema.optional(),
});
export type InputConfigSeerrInstance = z.infer<typeof InputConfigSeerrInstanceSchema>;

export const InputConfigImportListConfigSchema = z
  .object({
    list_sync_level: z.string().min(1).optional(),
    list_sync_tag: z.union([z.string().min(1), z.number().int().positive(), z.null()]).optional(),
  })
  .strict();
export type InputConfigImportListConfig = z.infer<typeof InputConfigImportListConfigSchema>;

export const InputConfigImportListSchema = z
  .object({
    name: z.string().min(1),
    type: z.string().min(1),
    enabled: z.boolean().optional(),
    enable_auto: z.boolean().optional(),
    search_on_add: z.boolean().optional(),
    monitor: z.string().min(1).optional(),
    minimum_availability: z.string().min(1).optional(),
    should_monitor: z.string().min(1).optional(),
    monitor_new_items: z.string().min(1).optional(),
    series_type: z.string().min(1).optional(),
    season_folder: z.boolean().optional(),
    language: z.string().min(1).optional(),
    quality_profile: z.string().optional(),
    root_folder: z.string().optional(),
    tags: z.array(z.union([z.string(), z.number()])).optional(),
    fields: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();
export type InputConfigImportList = z.infer<typeof InputConfigImportListSchema>;
export const InputConfigImportListsSchema = z
  .object({
    data: z.array(InputConfigImportListSchema).optional(),
    delete_unmanaged: DeleteUnmanagedSchema.optional(),
    config: InputConfigImportListConfigSchema.optional(),
  })
  .strict();

export const InputConfigArrInstanceSchema = z.object({
  base_url: z.string(),
  api_key: z.string(),
  enabled: z.boolean().optional(),
  // Ensure these tag labels exist on the server (created if missing).
  tags: z.array(z.string()).optional(),
  // Delete server tags not listed in `tags` (and not referenced by managed resources).
  delete_unmanaged_tags: DeleteUnmanagedSchema.optional(),
  delete_unmanaged_custom_formats: DeleteUnmanagedSchema.optional(),
  delete_unmanaged_quality_profiles: DeleteUnmanagedSchema.optional(),
  quality_definition: z
    .object({
      type: z.string().optional(),
      preferred_ratio: z.number().min(0).max(1).optional(),
      qualities: z.array(TrashQualityDefinitionQualitySchema).optional(),
    })
    .optional(),
  include: z.array(InputConfigIncludeItemSchema).optional(),
  // @experimental since v1.12.0 (expanded cf-group semantics since v1.28.0)
  custom_format_groups: z.array(InputConfigCustomFormatGroupSchema).optional(),
  // @experimental @since v1.28.0 - Instance-level defaults for TRaSH auto CF-group loading.
  // Can be overridden per include item with `trash_cfgroup_*` fields.
  trash_cfgroup_config: InputConfigTrashCfGroupConfigSchema.optional(),
  custom_formats: z.array(InputConfigCustomFormatSchema).optional(),
  // Optional at the input stage: an instance can rely entirely on `include` templates
  // for its profiles without declaring any directly (see examples/full's sonarr instance).
  quality_profiles: z.array(InputConfigQualityProfileSchema).optional(),
  media_management: MediaManagementTypeSchema.optional(),
  ui_config: UiConfigTypeSchema.optional(),
  // @experimental @since v1.39.0
  host_config: HostConfigSchema.optional(),
  // Chaptarr only: which media side the instance manages. Rejected on every other app.
  media_type: ChaptarrMediaTypeSchema.optional(),
  // @experimental @since v1.39.0
  import_lists: InputConfigImportListsSchema.optional(),
  // @experimental @since v1.39.0
  metadata: MetadataSettingsSchema.optional(),
  // @experimental @since v1.39.0
  indexer_settings: IndexerSettingsSchema.optional(),
  indexer_config: IndexerConfigSchema.optional(),
  notifications: InputConfigNotificationsSchema.optional(),
  media_naming_api: MediaNamingApiTypeSchema.optional(),
  renameQualityProfiles: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
  cloneQualityProfiles: z.array(z.object({ from: z.string(), to: z.string() })).optional(),
  media_naming: MediaNamingTypeSchema.optional(),
  metadata_profiles: z.array(InputConfigMetadataProfileSchema).optional(),
  delete_unmanaged_metadata_profiles: DeleteUnmanagedSchema.optional(),
  root_folders: z.array(InputConfigRootFolderSchema).optional(),
  delay_profiles: z
    .object({
      default: InputConfigDelayProfileSchema.optional(),
      additional: z.array(InputConfigDelayProfileSchema).optional(),
    })
    .optional(),
  release_profiles: InputConfigReleaseProfilesSchema,
  download_clients: z
    .object({
      data: z.array(InputConfigDownloadClientSchema).optional(),
      update_password: z.boolean().optional(),
      update_password_on_test_fail: z.boolean().optional(),
      delete_unmanaged: DeleteUnmanagedSchema.optional(),
      config: InputConfigDownloadClientConfigSchema.optional(),
      remote_paths: z.array(InputConfigRemotePathSchema).optional(),
      delete_unmanaged_remote_paths: z.boolean().optional(),
    })
    .optional(),
  customFormatDefinitions: CustomFormatDefinitionsSchema.optional(),
});
export type InputConfigArrInstance = z.infer<typeof InputConfigArrInstanceSchema>;

export const InputConfigSchemaSchema = z.object({
  trashGuideUrl: z.string().optional(),
  trashRevision: z.string().optional(),
  recyclarrConfigUrl: z.string().optional(),
  recyclarrRevision: z.string().optional(),
  localCustomFormatsPath: z.string().optional(),
  localConfigTemplatesPath: z.string().optional(),
  enableFullGitClone: z.boolean().optional(),
  telemetry: z.boolean().optional(),
  customFormatDefinitions: CustomFormatDefinitionsSchema.optional(),
  compatibilityTrashGuide20260219Enabled: z.boolean().optional(),
  // Silences warnings emitted when a Quality Profile contains CustomFormats that TRaSH-Guides
  // marks as mutually exclusive in `conflicts.json`. Sync behavior itself is not changed - only
  // the log output is suppressed. Useful when conflicting CFs are intentionally configured.
  // @default false
  silenceTrashConflictWarnings: z.boolean().optional(),
  // Suppresses warnings when `custom_format_groups` excludes a CF that TRaSH marks as `required`
  // in the cf-group JSON. Sync behavior unchanged - only log output affected.
  // @since v1.28.0 @default false
  silenceRequiredCfGroupExclusionWarnings: z.boolean().optional(),

  sonarr: z.record(z.string(), InputConfigArrInstanceSchema).optional(),
  sonarrEnabled: z.boolean().optional(),

  radarr: z.record(z.string(), InputConfigArrInstanceSchema).optional(),
  radarrEnabled: z.boolean().optional(),

  whisparr: z.record(z.string(), InputConfigArrInstanceSchema).optional(),
  whisparrEnabled: z.boolean().optional(),

  readarr: z.record(z.string(), InputConfigArrInstanceSchema).optional(),
  readarrEnabled: z.boolean().optional(),

  chaptarr: z.record(z.string(), InputConfigArrInstanceSchema).optional(),
  chaptarrEnabled: z.boolean().optional(),

  lidarr: z.record(z.string(), InputConfigArrInstanceSchema).optional(),
  lidarrEnabled: z.boolean().optional(),

  prowlarr: z.record(z.string(), InputConfigProwlarrInstanceSchema).optional(),
  prowlarrEnabled: z.boolean().optional(),

  seerr: z.record(z.string(), InputConfigSeerrInstanceSchema).optional(),
  seerrEnabled: z.boolean().optional(),
});
export type InputConfigSchema = z.infer<typeof InputConfigSchemaSchema>;

// Derived types - built by this app's own code (transformConfig, mergeConfigsAndTemplates)
// from the schema-derived types above. Never independently parsed from external input,
// so there's no schema for these; ordinary TypeScript type composition is enough.

export type ConfigSchema = InputConfigSchema;

export type ConfigCustomFormat = Pick<InputConfigCustomFormat, "trash_ids"> & Pick<InputConfigCustomFormat, "assign_scores_to">;

export type ConfigCustomFormatList = Pick<ConfigArrInstance, "custom_formats">;

export type ConfigArrInstance = OmitTyped<
  InputConfigArrInstance,
  "custom_formats" | "include" | "quality_profiles" | "release_profiles"
> & {
  include?: ConfigIncludeItem[];
  custom_formats: ConfigCustomFormat[];
  quality_profiles: ConfigQualityProfile[];
  metadata_profiles?: InputConfigMetadataProfile[];
  release_profiles?: InputConfigReleaseProfile[];
};

export type ConfigQualityProfile = OmitTyped<
  Required<InputConfigQualityProfile>,
  "qualities" | "quality_definition" | "quality_sizes" | "reset_unmatched_scores" | "language" | "score_set"
> & {
  qualities: ConfigQualityProfileItem[];
  quality_definition?: InputConfigProfileQualityDefinition;
  quality_sizes?: InputConfigQualitySize[];
  reset_unmatched_scores?: InputConfigQualityProfile["reset_unmatched_scores"];
} & Pick<InputConfigQualityProfile, "language" | "score_set">;

export type ConfigQualityProfileItem = InputConfigQualityProfileItem;

export type ConfigIncludeItem = OmitTyped<InputConfigIncludeItem, "source"> & {
  source: InputConfigIncludeItem["source"];
};

export type InputConfigInstance = OmitTyped<InputConfigArrInstance, "api_key" | "base_url">;
export type MergedConfigInstance = OmitTyped<ConfigArrInstance, "api_key" | "base_url" | "include">;
