import fs from "node:fs";
import type {
  DownloadClientResource as ChaptarrDownloadClientResource,
  MediaManagementConfigResource as ChaptarrMediaManagementConfigResource,
  NamingConfigResource as ChaptarrNamingConfigResource,
  QualityDefinitionResource as ChaptarrQualityDefinitionResource,
  ReleaseProfileResource as ChaptarrReleaseProfileResource,
} from "../__generated__/chaptarr/data-contracts";
import type {
  DownloadClientResource as LidarrDownloadClientResource,
  MediaManagementConfigResource as LidarrMediaManagementConfigResource,
  NamingConfigResource as LidarrNamingConfigResource,
  QualityDefinitionResource as LidarrQualityDefinitionResource,
  QualityProfileResource as LidarrQualityProfileResource,
  ReleaseProfileResource as LidarrReleaseProfileResource,
} from "../__generated__/lidarr/data-contracts";
import type {
  DownloadClientResource as RadarrDownloadClientResource,
  MediaManagementConfigResource as RadarrMediaManagementConfigResource,
  NamingConfigResource as RadarrNamingConfigResource,
  QualityDefinitionResource as RadarrQualityDefinitionResource,
  QualityProfileResource as RadarrQualityProfileResource,
  ReleaseProfileResource as RadarrReleaseProfileResource,
} from "../__generated__/radarr/data-contracts";
import type {
  DownloadClientResource as ReadarrDownloadClientResource,
  MediaManagementConfigResource as ReadarrMediaManagementConfigResource,
  NamingConfigResource as ReadarrNamingConfigResource,
  QualityDefinitionResource as ReadarrQualityDefinitionResource,
  QualityProfileResource as ReadarrQualityProfileResource,
  ReleaseProfileResource as ReadarrReleaseProfileResource,
} from "../__generated__/readarr/data-contracts";
import type {
  MetadataResource,
  DownloadClientResource as SonarrDownloadClientResource,
  NamingConfigResource as SonarrNamingConfigResource,
  QualityDefinitionResource as SonarrQualityDefinitionResource,
  QualityProfileResource as SonarrQualityProfileResource,
  ReleaseProfileResource as SonarrReleaseProfileResource,
} from "../__generated__/sonarr/data-contracts";
import type {
  DownloadClientResource as WhisparrDownloadClientResource,
  MediaManagementConfigResource as WhisparrMediaManagementConfigResource,
  NamingConfigResource as WhisparrNamingConfigResource,
  QualityDefinitionResource as WhisparrQualityDefinitionResource,
  QualityProfileResource as WhisparrQualityProfileResource,
  ReleaseProfileResource as WhisparrReleaseProfileResource,
} from "../__generated__/whisparr/data-contracts";
import { ServerCache } from "../cache";
import type { IndexerConfigClient, MetadataClient } from "../clients/capabilities";
import type { ArrTypeToClient } from "../clients/client";
import type { SonarrMediaManagementResource } from "../clients/sonarr-resource-mapper";
import { mergeConfigsAndTemplates } from "../configMerge";
import type { CFIDToConfigGroup, CFProcessing, CustomFormatRef } from "../customFormats/customFormat.types";
import {
  calculateCFsToManage,
  deleteCustomFormat,
  loadCustomFormatDefinitions,
  loadServerCustomFormats,
  manageCf,
} from "../customFormats/customFormats";
import type { DelayProfileShared } from "../delayProfiles/delayProfile.types";
import { type BaseDelayProfileSync, delayProfilesToDiffEntries } from "../delayProfiles/delayProfileBase";
import { DiffCollector } from "../diffReport/diffCollector";
import type { DiffEntry, InstanceRunResult } from "../diffReport/diffReport.types";
import { downloadClientConfigDiffToDiffEntries, syncDownloadClientConfig } from "../downloadClientConfig/downloadClientConfigSyncer";
import type { BaseDownloadClientSync } from "../downloadClients/downloadClientBase";
import { getEnvs } from "../env";
import type { HostConfig } from "../hostConfig/hostConfigSync";
import { syncIndexerConfig } from "../indexerConfig/indexerConfigSync";
import { type IndexerSettingsClient, prepareIndexerSettings, syncIndexerSettings } from "../indexerSettings/indexerSettings";
import { logger } from "../logger";
import { type MediaManagementSync, mediamanagementDiffToDiffEntries, namingDiffToDiffEntries } from "../mediaManagement/mediaManagement";
import { prepareMetadata, syncMetadata } from "../metadata/metadataSync";
import { syncNotifications, validateNotifications } from "../notifications/notifications";
import { type QualityDefinitionSync, qualityDefinitionsToDiffEntries } from "../qualityDefinitions/qualityDefinition";
import { getUnmanagedQualityProfiles, qualityProfilesToDiffEntries } from "../qualityProfiles/qualityProfileBase";
import type { ChaptarrQualityProfileResource } from "../qualityProfiles/qualityProfileChaptarr.types";
import type { BaseQualityProfileSync } from "../qualityProfiles/qualityProfileSyncBase";
import type { BaseReleaseProfileSync } from "../releaseProfiles/releaseProfileBase";
import { syncRemotePaths } from "../remotePaths/remotePathSyncer";
import type { BaseRootFolderSync } from "../rootFolder/rootFolderBase";
import { validateChaptarrRootFolderFields } from "../rootFolder/rootFolderChaptarr";
import { TagDeletionError } from "../tags/tag.types";
import { deleteUnmanagedInstanceTags, ensureTags, loadServerTags, syncInstanceTags } from "../tags/tags";
import { getTelemetryInstance, Telemetry } from "../telemetry";
import type { DeletionOptions, MediaArrType } from "../types/common.types";
import {
  HostConfigSchema,
  IndexerConfigSchema,
  IndexerSettingsSchema,
  type InputConfigArrInstance,
  InputConfigImportListsSchema,
  InputConfigNotificationsSchema,
  type InputConfigSchema,
  type MergedConfigInstance,
  MetadataSettingsSchema,
} from "../types/config.types";
import type { TrashQualityDefinitionQuality } from "../types/trashguide.types";
import { syncUiConfig, uiConfigDiffToDiffEntries } from "../uiConfigs/uiConfigSyncer";
import { ConfigValidationError } from "../validation";
import { withoutDeletions } from "./withoutDeletions";

/**
 * The generated resource each *arr client returns for a feature. This is what binds a
 * `MediaFeatureSyncs` bag to one *arr.
 *
 * What it actually buys: a wrong-arr bag is rejected wherever two *arrs' generated resources are mutually
 * non-assignable, for example Sonarr and Radarr quality profiles (`Quality.source`). It is not a complete
 * barrier - the generated resources are field-for-field identical for release profiles and for Sonarr/Radarr
 * download clients, so those slots accept a sync built for either arr. Adding a nominal brand to the bag would
 * close that, at the cost of a hand-written marker type per feature.
 */
type MediaArrResources = {
  LIDARR: {
    qualityDefinition: LidarrQualityDefinitionResource;
    naming: LidarrNamingConfigResource;
    mediaManagement: LidarrMediaManagementConfigResource;
    qualityProfile: LidarrQualityProfileResource;
    releaseProfile: LidarrReleaseProfileResource;
    downloadClient: LidarrDownloadClientResource;
  };
  RADARR: {
    qualityDefinition: RadarrQualityDefinitionResource;
    naming: RadarrNamingConfigResource;
    mediaManagement: RadarrMediaManagementConfigResource;
    qualityProfile: RadarrQualityProfileResource;
    releaseProfile: RadarrReleaseProfileResource;
    downloadClient: RadarrDownloadClientResource;
  };
  READARR: {
    qualityDefinition: ReadarrQualityDefinitionResource;
    naming: ReadarrNamingConfigResource;
    mediaManagement: ReadarrMediaManagementConfigResource;
    qualityProfile: ReadarrQualityProfileResource;
    releaseProfile: ReadarrReleaseProfileResource;
    downloadClient: ReadarrDownloadClientResource;
  };
  CHAPTARR: {
    qualityDefinition: ChaptarrQualityDefinitionResource;
    naming: ChaptarrNamingConfigResource;
    mediaManagement: ChaptarrMediaManagementConfigResource;
    qualityProfile: ChaptarrQualityProfileResource;
    releaseProfile: ChaptarrReleaseProfileResource;
    downloadClient: ChaptarrDownloadClientResource;
  };
  SONARR: {
    qualityDefinition: SonarrQualityDefinitionResource;
    naming: SonarrNamingConfigResource;
    mediaManagement: SonarrMediaManagementResource;
    qualityProfile: SonarrQualityProfileResource;
    releaseProfile: SonarrReleaseProfileResource;
    downloadClient: SonarrDownloadClientResource;
  };
  WHISPARR: {
    qualityDefinition: WhisparrQualityDefinitionResource;
    naming: WhisparrNamingConfigResource;
    mediaManagement: WhisparrMediaManagementConfigResource;
    qualityProfile: WhisparrQualityProfileResource;
    releaseProfile: WhisparrReleaseProfileResource;
    downloadClient: WhisparrDownloadClientResource;
  };
};

export type MediaFeatureSyncs<T extends MediaArrType = MediaArrType> = {
  hostConfig?: { validate(config: HostConfig, version: string | undefined | null): void; sync(config: HostConfig): Promise<DiffEntry[]> };
  importLists?: {
    validateConfig(
      config: NonNullable<MergedConfigInstance["import_lists"]>,
      instance: MergedConfigInstance,
      options?: DeletionOptions,
    ): Promise<void>;
    sync(
      config: NonNullable<MergedConfigInstance["import_lists"]>,
      cache: ServerCache,
      instance: MergedConfigInstance,
      options?: DeletionOptions,
    ): Promise<DiffEntry[]>;
    getRetainedTagIds?(): number[];
  };

  metadata?: MetadataClient<MetadataResource>;
  indexerSettings?: IndexerSettingsClient;
  indexerConfig?: IndexerConfigClient;
  qd: QualityDefinitionSync<MediaArrResources[T]["qualityDefinition"]>;
  mm: MediaManagementSync<MediaArrResources[T]["naming"], MediaArrResources[T]["mediaManagement"]>;
  qp: BaseQualityProfileSync<MediaArrResources[T]["qualityProfile"]>;
  // Delay profiles are synced through the shared `StandardDelayProfile` shape plus Lidarr's
  // plugin extension, so this slot intentionally is not per-arr resource typed: a per-arr
  // slot would need a union across the two implementations and would loosen the bag rather
  // than tighten it. Replace it once `DelayProfilesWriter` is generic on the delay resource,
  // which is also the point where both delay implementations can share one resource type.
  delay: BaseDelayProfileSync<DelayProfileShared>;
  releaseProfiles: BaseReleaseProfileSync<MediaArrResources[T]["releaseProfile"]>;
  root: BaseRootFolderSync;
  downloadClients: BaseDownloadClientSync<MediaArrResources[T]["downloadClient"]>;
};

export type MediaTrashOps = {
  loadCFs: () => Promise<CFIDToConfigGroup>;
  checkConflicts: (mergedCFs: CFProcessing, config: MergedConfigInstance) => Promise<void>;
  loadQdType: (type: string, preferredRatio?: number) => Promise<TrashQualityDefinitionQuality[]>;
};

export type MediaSyncContext<T extends MediaArrType = MediaArrType> = {
  arrType: T;
  instanceName: string;
  client: ArrTypeToClient[T];
  config: MergedConfigInstance;
  serverCache: ServerCache;
  collector: DiffCollector;
  syncs: MediaFeatureSyncs<T>;
  qualityDefinitionDefaults: TrashQualityDefinitionQuality[];
  /** Only for features that delete without an opt-in: `config` already has the opt-in cleanups turned off. */
  skipDeletions: boolean;
};

export type MediaSyncToQualityProfilesArgs<T extends MediaArrType = MediaArrType> = {
  arrType: T;
  instanceName: string;
  globalConfig: InputConfigSchema;
  instanceConfig: InputConfigArrInstance;
  client: ArrTypeToClient[T];
  syncs: MediaFeatureSyncs<T>;
  /**
   * Media-dependent syncs, rebuilt from the merged media type. Templates can supply
   * `media_type`, so the runtime value is only final after the merge.
   */
  mediaSyncs?: (mediaType: MergedConfigInstance["media_type"]) => Pick<MediaFeatureSyncs<T>, "mm" | "qp" | "root">;
  trash?: MediaTrashOps;
  supportsProfileQualitySizes?: boolean;
};

/**
 * Run initial media synchronization steps through quality profile diffing and validation.
 * Returns the media sync context for downstream sync phases, or throws a ConfigValidationError if configuration fails validation.
 */
export const runMediaSyncToQualityProfiles = async <T extends MediaArrType>(
  args: MediaSyncToQualityProfilesArgs<T>,
): Promise<MediaSyncContext<T>> => {
  const { arrType, instanceName, globalConfig, instanceConfig, client, syncs, trash, supportsProfileQualitySizes = false } = args;
  const qdSync = syncs.qd;
  const collector = new DiffCollector();
  let qualityDefinitionDefaults: TrashQualityDefinitionQuality[] = [];

  const system = await client.getSystemStatus();
  logger.info(`System status: ${JSON.stringify(system)}`);

  const serverCFs = await loadServerCustomFormats(client);
  const serverQD = await qdSync.loadFromServer();
  const languages = await client.getLanguages();

  const serverCache = new ServerCache({
    qualityDefinitions: serverQD,
    customFormats: serverCFs,
    languages,
  });

  logger.info(`Server objects: CustomFormats ${serverCFs.length}`);

  const { config: mergedConfig, failedIncludes } = await mergeConfigsAndTemplates(globalConfig, instanceConfig, arrType, {
    supportsProfileQualitySizes,
    mediaManagement: syncs.mm,
    qualityDefinitions: serverQD,
  });
  const skipDeletions = failedIncludes.length > 0;
  const config = skipDeletions ? withoutDeletions(mergedConfig) : mergedConfig;
  if (skipDeletions) {
    logger.warn(
      `Skipping all deletions for ${arrType} - ${instanceName}: could not fully load include(s) '${failedIncludes.join("', '")}', so their resources would look unmanaged. Creates and updates continue.`,
    );
  }
  // A template can set media_type, so rebuild the media-dependent syncs from the merged value.
  if (args.mediaSyncs) Object.assign(syncs, args.mediaSyncs(config.media_type));
  const { mm: mmSync, qp: qpSync } = syncs;
  if (config.host_config !== undefined) {
    const parsed = HostConfigSchema.safeParse(config.host_config);
    if (!parsed.success)
      throw new ConfigValidationError("Invalid host_config: " + parsed.error.issues.map((issue) => issue.message).join("; "));
    config.host_config = parsed.data;
    if (!syncs.hostConfig) throw new ConfigValidationError("host_config requires Radarr v7 or Sonarr v5");
    syncs.hostConfig.validate(config.host_config, system.version);
  }
  if (config.media_type !== undefined && arrType !== "CHAPTARR") {
    throw new ConfigValidationError(`media_type is supported only by Chaptarr, not ${arrType}`);
  }
  validateChaptarrRootFolderFields(config.root_folders, arrType, config.media_type);
  if (config.import_lists && !syncs.importLists) throw new ConfigValidationError("import_lists is not supported for this application");
  if (config.import_lists) {
    const parsed = InputConfigImportListsSchema.safeParse(config.import_lists);
    if (!parsed.success) throw new ConfigValidationError(`Invalid import_lists configuration: ${parsed.error.message}`);
  }
  if (config.metadata !== undefined) {
    if (!syncs.metadata) throw new ConfigValidationError("metadata is supported only by Sonarr and Radarr");
    const parsed = MetadataSettingsSchema.safeParse(config.metadata);
    if (!parsed.success) throw new ConfigValidationError(`Invalid metadata configuration: ${parsed.error.message}`);
    config.metadata = parsed.data;
  }
  if (config.metadata && syncs.metadata) await prepareMetadata(syncs.metadata, config.metadata);
  if (config.indexer_settings !== undefined) {
    if (!syncs.indexerSettings) throw new ConfigValidationError("indexer_settings is supported only by Sonarr and Radarr");
    const parsed = IndexerSettingsSchema.safeParse(config.indexer_settings);
    if (!parsed.success) throw new ConfigValidationError(`Invalid indexer_settings configuration: ${parsed.error.message}`);
    config.indexer_settings = parsed.data;
    await prepareIndexerSettings(syncs.indexerSettings, config.indexer_settings, config, true);
  }
  if (config.indexer_config !== undefined) {
    const parsed = IndexerConfigSchema.safeParse(config.indexer_config);
    if (!parsed.success) throw new ConfigValidationError(`Invalid indexer_config configuration: ${parsed.error.message}`);
    config.indexer_config = parsed.data;
  }
  if (config.notifications !== undefined) {
    const parsed = InputConfigNotificationsSchema.safeParse(config.notifications);
    if (!parsed.success) throw new ConfigValidationError(`Invalid notifications configuration: ${parsed.error.message}`);
    config.notifications = parsed.data;
    await validateNotifications(client, config.notifications);
  }
  await qpSync.validateConfig(config);
  await mmSync.validateConfig(config.media_management);
  await syncs.releaseProfiles.validateConfig(config.release_profiles ?? []);
  if (config.import_lists && syncs.importLists) {
    await syncs.importLists.validateConfig(config.import_lists, config, { skipDeletions });
  }

  if (Telemetry.isEnabled()) {
    getTelemetryInstance().trackInstanceConfig(config, arrType);
  }

  const idsToManage = calculateCFsToManage(config);
  logger.debug(Array.from(idsToManage), `CustomFormats to manage`);

  const trashCFs = trash ? await trash.loadCFs() : new Map();
  const mergedCFs = await loadCustomFormatDefinitions(idsToManage, config.customFormatDefinitions || [], trashCFs);
  if (trash && !globalConfig.silenceTrashConflictWarnings) {
    await trash.checkConflicts(mergedCFs, config);
  }

  const serverCFMapping = serverCache.customFormats.reduce((p, c) => {
    p.set(c.name!, c);
    return p;
  }, new Map<string, CustomFormatRef>());

  const cfUpdateResult = await manageCf(client, mergedCFs, serverCFMapping);
  collector.add(cfUpdateResult.diffEntries);

  if (!getEnvs().DRY_RUN && (cfUpdateResult.createCFs.length > 0 || cfUpdateResult.updatedCFs.length > 0)) {
    // Later stages need the custom formats created or updated above.
    serverCache.customFormats = await loadServerCustomFormats(client);
  }

  if (config.delete_unmanaged_custom_formats?.enabled) {
    const idToCf = mergedCFs.carrIdMapping;

    const mm = Array.from(idsToManage).reduce((p, c) => {
      const cfName = idToCf.get(c)?.carrConfig.name;
      if (cfName != null) {
        p.set(cfName, true);
      }
      return p;
    }, new Map<string, boolean>());

    config.delete_unmanaged_custom_formats.ignore?.forEach((e) => {
      mm.set(e, true);
    });

    const cfsToDelete = serverCache.customFormats.filter((e) => (e.name && mm.get(e.name)) !== true);

    if (cfsToDelete.length > 0) {
      collector.add(cfsToDelete.map((e) => ({ resourceType: "CustomFormat", name: e.name!, action: "delete" as const })));

      if (getEnvs().DRY_RUN) {
        logger.info(`DryRun: Would delete CF: ${cfsToDelete.map((e) => e.name).join(", ")}`);
      } else {
        logger.info(`Deleting ${cfsToDelete.length} CustomFormats ...`);
        logger.debug(
          cfsToDelete.map((e) => e.name),
          `This CustomFormats will be deleted:`,
        );

        for (const element of cfsToDelete) {
          await deleteCustomFormat(client, element);
        }
      }
    }
  }

  logger.info(`CustomFormats synchronized`);

  const serverTags = await loadServerTags(client);
  serverCache.tags = serverTags;

  // Up front so every feature below can resolve tags by the time it runs.
  collector.add((await syncInstanceTags(client, serverCache, config.tags)).diffEntries);

  if (config.quality_definition != null) {
    const mergedQDs: TrashQualityDefinitionQuality[] = [];
    const qualityDefinitionType = config.quality_definition.type;

    // TODO: maybe add id reference as usage
    if (qualityDefinitionType != null) {
      if (!trash) {
        logger.warn(`QualityDefinition type is not supported for ${arrType} (${qualityDefinitionType}).`);
      } else {
        try {
          mergedQDs.push(...(await trash.loadQdType(qualityDefinitionType, config.quality_definition?.preferred_ratio)));
        } catch (e: unknown) {
          if (e instanceof ConfigValidationError) {
            throw e;
          }
          if (e instanceof Error) {
            logger.error(e.message);
          } else {
            throw e;
          }
        }
      }
    } else {
      logger.debug(`QualityDefinition: No TRaSH-Guide filename defined (type).`);
    }

    if (config.quality_definition.qualities) {
      mergedQDs.push(...config.quality_definition.qualities);
    }
    qualityDefinitionDefaults = mergedQDs;

    const writeQd = !getEnvs().DRY_RUN;
    const { changeMap, restData } = await qdSync.persist(serverCache.qualityDefinitions, mergedQDs, writeQd);

    if (restData.length > 0) {
      serverCache.qualityDefinitions = restData;
    }
    if (changeMap.size > 0) {
      collector.add(qualityDefinitionsToDiffEntries(changeMap));

      if (!writeQd) {
        logger.info("DryRun: Would update QualityDefinitions.");
      } else {
        logger.info(`Diffs in quality definitions found ${changeMap.values()}`);
        logger.info(`Updated QualityDefinitions`);
      }
    } else {
      logger.info(`QualityDefinitions do not need update!`);
    }
  } else {
    logger.debug(`No QualityDefinition configured.`);
  }

  const write = !getEnvs().DRY_RUN;
  const namingDiff = await mmSync.persistNaming(config.media_naming_api, write);

  if (namingDiff) {
    collector.add(namingDiffToDiffEntries(namingDiff));

    if (!write) {
      logger.info("DryRun: Would update MediaNaming.");
    } else {
      logger.info(`Updated MediaNaming`);
    }
  }

  const managementDiff = await mmSync.persistMediamanagement(config.media_management, write);

  if (managementDiff) {
    collector.add(mediamanagementDiffToDiffEntries(managementDiff));

    if (!write) {
      logger.info("DryRun: Would update MediaManagement.");
    } else {
      logger.info(`Updated MediaManagement`);
    }
  }

  const uiConfigResult = await syncUiConfig(client, arrType, config.ui_config);
  collector.add(uiConfigDiffToDiffEntries(uiConfigResult));
  if (config.metadata && syncs.metadata) {
    // Refresh before writing so omitted fields retain any changes made since preflight.
    const metadataPlan = await prepareMetadata(syncs.metadata, config.metadata);
    collector.add(await syncMetadata(syncs.metadata, metadataPlan));
  }

  const serverQP = await qpSync.loadFromServer();
  serverCache.qualityProfiles = serverQP;

  logger.info(`Server objects: QualityProfiles ${serverQP.length}`);

  const { changedQPs, create, noChanges, changes: qpChanges } = await qpSync.calculateQualityProfilesDiff(mergedCFs, config, serverCache);

  collector.add(qualityProfilesToDiffEntries(create, changedQPs, qpChanges));

  if (getEnvs().DEBUG_CREATE_FILES) {
    create.concat(changedQPs).forEach((e, i) => {
      fs.writeFileSync(`debug/test${i}.json`, JSON.stringify(e, null, 2), "utf-8");
    });
  }

  logger.info(`QualityProfiles: Create: ${create.length}, Update: ${changedQPs.length}, Unchanged: ${noChanges.length}`);

  const writeQualityProfiles = !getEnvs().DRY_RUN;
  if (!writeQualityProfiles && (create.length > 0 || changedQPs.length > 0)) {
    logger.info("DryRun: Would create/update QualityProfiles.");
  }
  await qpSync.persist({ create, changedQPs, noChanges, changes: qpChanges }, writeQualityProfiles);

  if (writeQualityProfiles && (create.length > 0 || changedQPs.length > 0)) {
    // refresh cache: root-folder default-profile resolution (Lidarr/Readarr) needs profiles created this run
    serverCache.qualityProfiles = await qpSync.loadFromServer();
  }

  if (config.delete_unmanaged_quality_profiles?.enabled) {
    const unmanagedQPs = getUnmanagedQualityProfiles(serverCache.qualityProfiles, config.quality_profiles);

    const ignoreSet = new Set(config.delete_unmanaged_quality_profiles.ignore ?? []);

    const qpsToDelete = unmanagedQPs.filter((qp) => qp.name && !ignoreSet.has(qp.name));

    if (qpsToDelete.length > 0) {
      collector.add(qpsToDelete.map((e) => ({ resourceType: "QualityProfile", name: e.name!, action: "delete" as const })));

      if (getEnvs().DRY_RUN) {
        logger.info(`DryRun: Would delete QP: ${qpsToDelete.map((e) => e.name).join(", ")}`);
      } else {
        logger.info(`Deleting ${qpsToDelete.length} QualityProfiles ...`);
        logger.debug(
          qpsToDelete.map((e) => e.name),
          "This QualityProfile will be deleted:",
        );
        for (const element of qpsToDelete) {
          await qpSync.deleteOnServer(element);
          logger.info(`Deleted QP: '${element.name || element.id}'`);
        }
      }
    }
  }

  return { arrType, instanceName, client, config, serverCache, collector, syncs, qualityDefinitionDefaults, skipDeletions };
};

/**
 * Complete remaining synchronization steps for media *arr instances and prune unmanaged tags.
 * Returns the diff report of all applied and planned resource changes, plus the write failures
 * that did not stop the remaining stages.
 */
export const completeMediaSync = async <T extends MediaArrType>(ctx: MediaSyncContext<T>): Promise<InstanceRunResult> => {
  const { arrType, instanceName, client, config, serverCache, collector, syncs, skipDeletions } = ctx;
  const delaySync = syncs.delay;
  const errors: string[] = [];

  const rootFolderResult = !config.root_folders
    ? { added: 0, removed: 0, updated: 0, diffEntries: [] }
    : await syncs.root.syncRootFolders(config.root_folders, serverCache, { skipDeletions });
  collector.add(rootFolderResult.diffEntries);

  if (
    config.delay_profiles == null ||
    (config.delay_profiles.default == null && (config.delay_profiles.additional == null || config.delay_profiles.additional.length === 0))
  ) {
    logger.debug(`Config 'delay_profiles' not specified. Ignoring.`);
  } else {
    const delayProfilesDiff = await delaySync.calculateDiff(config.delay_profiles, serverCache.tags, { skipDeletions });

    if (delayProfilesDiff) {
      collector.add(delayProfilesToDiffEntries(delayProfilesDiff));
    }

    if (delayProfilesDiff?.defaultProfileChanged || delayProfilesDiff?.additionalProfilesChanged) {
      if (getEnvs().DRY_RUN) {
        logger.info("DryRun: Would update DelayProfiles.");
      } else {
        if (delayProfilesDiff.missingTags.length > 0) {
          try {
            await ensureTags(client, serverCache, delayProfilesDiff.missingTags);
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : String(err);
            logger.error(`Failed creating tags: ${message}`);
            throw err;
          }
        }

        if (delayProfilesDiff.defaultProfileChanged && delayProfilesDiff.defaultProfile) {
          if (delayProfilesDiff.defaultProfileId == null) {
            throw new Error("Default delay profile id missing from server; cannot update.");
          }
          logger.info(`Updating default DelayProfile`);
          await delaySync.updateDefaultFromConfig(delayProfilesDiff.defaultProfile, serverCache.tags, delayProfilesDiff.defaultProfileId);
        }

        if (delayProfilesDiff.additionalProfilesChanged && delayProfilesDiff.additionalProfiles) {
          logger.info(`Updating additional DelayProfiles (deleting old ones and recreate all) ...`);

          await delaySync.recreateAdditionalFromConfig(delayProfilesDiff.additionalProfiles, serverCache.tags, { skipDeletions });
        }

        logger.info(`Successfully synched delay profiles.`);
      }
    }
  }

  if (config.release_profiles === undefined) {
    logger.debug(`Config 'release_profiles' not specified. Ignoring.`);
  } else {
    const releaseProfilesResult = await syncs.releaseProfiles.sync(config.release_profiles, serverCache, { skipDeletions });
    collector.add(releaseProfilesResult.diffEntries);
  }

  let downloadClientsFailed = false;
  if (config.download_clients?.data || config.download_clients?.delete_unmanaged?.enabled) {
    try {
      const downloadClientsResult = await syncs.downloadClients.syncDownloadClients(config, serverCache);
      collector.add(downloadClientsResult.diffEntries);
      downloadClientsFailed = downloadClientsResult.failed > 0;
      errors.push(...downloadClientsResult.errors);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to sync download clients: ${message}`);
      throw err;
    }
  }

  if (config.download_clients?.config) {
    try {
      const downloadClientConfigResult = await syncDownloadClientConfig(client, arrType, config, serverCache);
      collector.add(downloadClientConfigDiffToDiffEntries(downloadClientConfigResult));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to sync download client config: ${message}`);
      throw err;
    }
  }

  if (
    config.download_clients?.remote_paths !== undefined &&
    (config.download_clients.remote_paths.length > 0 || config.download_clients.delete_unmanaged_remote_paths)
  ) {
    logger.debug(`[DEBUG] About to sync remote paths for ${arrType}. Count: ${config.download_clients.remote_paths.length}`);
    try {
      const remotePathsResult = await syncRemotePaths(client, arrType, config, { skipDeletions });
      collector.add(remotePathsResult.diffEntries);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to sync remote path mappings: ${message}`);
      throw err;
    }
  } else {
    // Keys only: `config.download_clients.data[].fields` holds plaintext secrets.
    logger.debug(
      `[DEBUG] No remote paths to sync for ${arrType}. download_clients keys: '${Object.keys(config.download_clients ?? {}).join(", ")}'`,
    );
  }

  if (config.import_lists && syncs.importLists) {
    collector.add(await syncs.importLists.sync(config.import_lists, serverCache, config, { skipDeletions }));
  }
  if (config.indexer_settings && syncs.indexerSettings)
    collector.add(await syncIndexerSettings(syncs.indexerSettings, config.indexer_settings, config));
  if (config.indexer_config && syncs.indexerConfig) {
    collector.add(await syncIndexerConfig(syncs.indexerConfig, config.indexer_config));
  }
  if (config.notifications) {
    collector.add(await syncNotifications(client, config.notifications, serverCache));
  }

  // Tag cleanup runs last, after every resource that can hold a tag has been synced.
  if (config.delete_unmanaged_tags?.enabled) {
    if (downloadClientsFailed) {
      logger.warn(
        `Skipping unmanaged tag cleanup: download client sync reported failures. A download client may still hold a tag this run would delete.`,
      );
    } else {
      try {
        const tagResult = await deleteUnmanagedInstanceTags(client, serverCache, {
          deleteConfig: config.delete_unmanaged_tags,
          instanceLabels: config.tags,
          referencedTagLists: [
            config.delay_profiles?.default?.tags,
            config.delay_profiles?.additional?.flatMap((profile) => profile.tags ?? []),
            config.release_profiles?.flatMap((profile) => profile.tags ?? []),
            // Only the object form of `root_folders` carries tags.
            config.root_folders?.filter((folder) => typeof folder !== "string").flatMap((folder) => folder.tags ?? []),
            config.download_clients?.data?.flatMap((downloadClient) => downloadClient.tags ?? []),
            config.import_lists?.data?.flatMap((item) => item.tags ?? []),
            config.import_lists?.config?.list_sync_tag != null ? [config.import_lists.config.list_sync_tag] : undefined,
            syncs.importLists?.getRetainedTagIds?.(),
            config.notifications?.data?.flatMap((item) => item.tags ?? []),
          ],
          onInUse: "skip",
        });
        collector.add(tagResult.diffEntries);
      } catch (err: unknown) {
        // Everything else is already applied, so keep the report instead of throwing.
        const message = err instanceof Error ? err.message : String(err);
        logger.error(`Failed to delete unmanaged tags: ${message}`);
        if (err instanceof ConfigValidationError) {
          throw err;
        }
        errors.push(`Failed to delete unmanaged tags: ${message}`);
        // Deletions before the failure really happened; still report them.
        if (err instanceof TagDeletionError) {
          collector.add(err.partial.diffEntries);
        }
      }
    }
  }

  if (config.host_config && syncs.hostConfig) {
    collector.add(await syncs.hostConfig.sync(config.host_config));
  }

  return { report: { arrType, instanceName, entries: collector.getEntries() }, errors };
};
