import { validateConfig } from "./config";
import {
  expandAndAppendCustomFormatGroups,
  filterConfigarrReleaseProfiles,
  includeTemplateOrderDefault,
  warnOnBooleanDeleteUnmanaged,
} from "./configTemplates";
import { loadLocalRecyclarrTemplate } from "./local-importer";
import { logger } from "./logger";
import type { MediaNamingMapper } from "./mediaManagement/mediaManagement";
import { mergeNotifications } from "./notifications/mergeNotifications";
import { resolveQualityName } from "./qualityDefinitions/qualityDefinition";
import type { QualityDefinitionShared } from "./qualityDefinitions/qualityDefinition.types";
import { filterInvalidQualityProfiles } from "./qualityProfiles/qualityProfileBase";
import { loadRecyclarrTemplates } from "./recyclarr-importer";
import {
  loadAllQDsFromTrash,
  loadQPFromTrash,
  loadTrashCustomFormatGroups,
  type TransformTrashCFGroupsOptions,
  type TransformTrashQPCFGroupsOptions,
  transformTrashQDs,
} from "./trash-guide";
import type { ArrType, MappedMergedTemplates, MappedTemplates } from "./types/common.types";
import {
  type ConfigQualityProfile,
  type InputConfigArrInstance,
  type InputConfigCustomFormat,
  type InputConfigMetadataProfile,
  type InputConfigProfileQualityDefinition,
  InputConfigProfileQualityDefinitionSchema,
  type InputConfigQualitySize,
  type InputConfigSchema,
  type MergedConfigInstance,
} from "./types/config.types";
import type { TrashCFGroupMapping, TrashQP, TrashQualityDefinition } from "./types/trashguide.types";
import { cloneWithJSON } from "./util";
import { ConfigValidationError } from "./validation";

type MergedScoreInfo = {
  score?: number;
  use_default_score?: boolean;
};

const mergeAndReduceCustomFormats = (cfs: InputConfigCustomFormat[]) => {
  const idToQualityProfileToScore = new Map<string, Map<string, MergedScoreInfo>>();

  cfs.forEach((cf) => {
    if (!cf.trash_ids || cf.trash_ids.length === 0) {
      logger.info(
        `Custom format entry does not have trash_ids defined (empty trash_ids or not defined at all. Cleanup your config to remove this log). Entry: ${JSON.stringify(cf)}`,
      );
      return;
    }

    cf.trash_ids.forEach((id) => {
      if (!idToQualityProfileToScore.has(id)) {
        idToQualityProfileToScore.set(id, new Map());
      }

      const existing = idToQualityProfileToScore.get(id)!;

      [...(cf.quality_profiles || []), ...(cf.assign_scores_to || [])].forEach((qp) => {
        const hasUseDefaultScore = qp.use_default_score === true;

        if (!existing.has(qp.name)) {
          // Undefined score selects the TRaSH default during resolution.
          existing.set(qp.name, {
            score: hasUseDefaultScore ? undefined : qp.score,
            use_default_score: hasUseDefaultScore,
          });
        } else {
          const current = existing.get(qp.name)!;

          // Explicit default overrides earlier scores.
          if (hasUseDefaultScore) {
            existing.set(qp.name, { score: undefined, use_default_score: true });
          } else if (qp.score != null && qp.score !== current.score) {
            // A new explicit score replaces the current score.
            existing.set(qp.name, { score: qp.score, use_default_score: false });
          }
          // Keep the current score otherwise.
        }
      });
    });
  });

  return Array.from(idToQualityProfileToScore.entries()).map(([trashId, qualityProfiles]) => {
    const assign_scores_to = Array.from(qualityProfiles.entries()).map(([name, info]) => ({
      name,
      score: info.score,
      use_default_score: info.use_default_score,
    }));

    const result: InputConfigCustomFormat = {
      trash_ids: [trashId],
      assign_scores_to,
    };

    return result;
  });
};

type QualityIdentityResolver = (configuredName: string) => string;

function createQualityIdentityResolver(definitions?: QualityDefinitionShared[]): QualityIdentityResolver {
  if (!definitions?.length) {
    return (configuredName) => configuredName;
  }
  return (configuredName) => resolveQualityName(configuredName, definitions) ?? configuredName;
}

function indexQualitySizes(
  sizes: InputConfigQualitySize[] | undefined,
  resolveIdentity: QualityIdentityResolver,
  profileName: string,
  fieldLabel: string,
): Map<string, InputConfigQualitySize> {
  const indexed = new Map<string, InputConfigQualitySize>();
  for (const size of sizes ?? []) {
    const identity = resolveIdentity(size.quality);
    if (indexed.has(identity)) {
      throw new ConfigValidationError(`QualityProfile '${profileName}': quality '${identity}' is listed more than once in ${fieldLabel}.`);
    }
    indexed.set(identity, { ...size, quality: identity });
  }
  return indexed;
}

function mergeQualitySizes(
  previous: ConfigQualityProfile["quality_sizes"],
  current: ConfigQualityProfile["quality_sizes"],
  resolveIdentity: QualityIdentityResolver,
  profileName: string,
  fieldLabel: string = "quality_sizes",
): ConfigQualityProfile["quality_sizes"] {
  if (previous == null && current == null) {
    return undefined;
  }
  const merged = indexQualitySizes(previous, resolveIdentity, profileName, fieldLabel);
  for (const [identity, size] of indexQualitySizes(current, resolveIdentity, profileName, fieldLabel)) {
    merged.set(identity, { ...merged.get(identity), ...size, quality: identity });
  }
  return [...merged.values()];
}

function mergeProfileQualityDefinition(
  previous: InputConfigProfileQualityDefinition | undefined,
  current: InputConfigProfileQualityDefinition | undefined,
  resolveIdentity: QualityIdentityResolver,
  profileName: string,
): InputConfigProfileQualityDefinition | undefined {
  if (previous == null && current == null) {
    return undefined;
  }
  if (previous == null) {
    return current;
  }
  if (current == null) {
    return previous;
  }
  const overridesSource = current.type !== undefined || current.trash_id !== undefined;
  const mergedQualities = mergeQualitySizes(
    previous.qualities,
    current.qualities,
    resolveIdentity,
    profileName,
    "quality_definition.qualities",
  );
  return {
    ...(overridesSource ? {} : { type: previous.type, trash_id: previous.trash_id }),
    ...(current.type !== undefined ? { type: current.type } : {}),
    ...(current.trash_id !== undefined ? { trash_id: current.trash_id } : {}),
    ...(current.preferred_ratio !== undefined
      ? { preferred_ratio: current.preferred_ratio }
      : previous.preferred_ratio !== undefined
        ? { preferred_ratio: previous.preferred_ratio }
        : {}),
    ...(mergedQualities !== undefined ? { qualities: mergedQualities } : {}),
  };
}

function findTrashQualityDefinition(
  qd: InputConfigProfileQualityDefinition,
  profileName: string,
  trashQDTemplates: Map<string, TrashQualityDefinition>,
): TrashQualityDefinition | undefined {
  if (qd.trash_id !== undefined) {
    const trashId = qd.trash_id.trim().toLowerCase();
    const definition = trashQDTemplates.get(trashId);
    if (definition == null) {
      throw new ConfigValidationError(`QualityProfile '${profileName}': unknown quality_definition trash_id '${qd.trash_id}'.`);
    }
    return definition;
  }
  if (qd.type !== undefined) {
    const targetType = qd.type.trim().toLowerCase();
    for (const candidate of trashQDTemplates.values()) {
      if (candidate.type.toLowerCase() === targetType) {
        return candidate;
      }
    }
    throw new ConfigValidationError(`QualityProfile '${profileName}': unknown quality_definition type '${qd.type}'.`);
  }
  return undefined;
}

function resolveProfileQualityDefinitions(
  profiles: ConfigQualityProfile[],
  trashQDTemplates: Map<string, TrashQualityDefinition>,
  qualityDefinitions?: QualityDefinitionShared[],
): ConfigQualityProfile[] {
  return profiles.map((profile) => {
    if (profile.quality_definition == null) {
      return profile;
    }

    const parsed = InputConfigProfileQualityDefinitionSchema.safeParse(profile.quality_definition);
    if (!parsed.success) {
      throw new ConfigValidationError(
        `QualityProfile '${profile.name}': invalid quality_definition: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
      );
    }

    const qd = parsed.data;
    const definition = findTrashQualityDefinition(qd, profile.name, trashQDTemplates);
    let presetSizes: InputConfigQualitySize[] | undefined;

    if (definition != null) {
      const qualities = qd.preferred_ratio != null ? transformTrashQDs(definition, qd.preferred_ratio) : definition.qualities;
      presetSizes = qualities.map(({ quality, min, preferred, max }) => ({ quality, min, preferred, max }));
    } else if (qd.preferred_ratio != null) {
      logger.warn(`QualityProfile '${profile.name}': quality_definition.preferred_ratio has no effect without 'type' or 'trash_id'.`);
    }

    const effectiveDefinitions: QualityDefinitionShared[] | undefined = qualityDefinitions?.length
      ? qualityDefinitions
      : definition?.qualities.map((item) => ({ title: item.title, quality: { name: item.quality } }));
    const resolveIdentity = createQualityIdentityResolver(effectiveDefinitions);

    const presetWithQualities = mergeQualitySizes(presetSizes, qd.qualities, resolveIdentity, profile.name, "quality_definition.qualities");
    const resolvedSizes = mergeQualitySizes(presetWithQualities, profile.quality_sizes, resolveIdentity, profile.name, "quality_sizes");
    const { quality_definition: _resolved, ...rest } = profile;
    return resolvedSizes == null ? rest : { ...rest, quality_sizes: resolvedSizes };
  });
}

/** Merge global, template, and instance config into one validated instance. */
export const mergeConfigsAndTemplates = async (
  globalConfig: InputConfigSchema,
  instanceConfig: InputConfigArrInstance,
  arrType: ArrType,
  options: {
    supportsProfileQualitySizes?: boolean;
    mediaManagement?: MediaNamingMapper;
    qualityDefinitions?: QualityDefinitionShared[];
  } = {},
): Promise<{ config: MergedConfigInstance }> => {
  const localTemplateMap = loadLocalRecyclarrTemplate(arrType);
  let recyclarrTemplateMap: Map<string, MappedTemplates> = new Map();
  let trashTemplates: Map<string, TrashQP> = new Map();
  let trashQDTemplates: Map<string, TrashQualityDefinition> = new Map();
  let trashCFGroupMapping: TrashCFGroupMapping = new Map();
  if (arrType === "RADARR" || arrType === "SONARR") {
    recyclarrTemplateMap = loadRecyclarrTemplates(arrType);
    trashTemplates = await loadQPFromTrash(arrType);
    trashQDTemplates = await loadAllQDsFromTrash(arrType);
    trashCFGroupMapping = await loadTrashCustomFormatGroups(arrType);
  }
  logger.debug(
    `Loaded ${recyclarrTemplateMap.size} Recyclarr templates, ${localTemplateMap.size} local templates and ${trashTemplates.size} trash templates.`,
  );
  const mergedTemplates: MappedMergedTemplates = {
    custom_formats: [],
    quality_profiles: [],
  };
  // Legacy flag selects exclude semantics; default is include semantics.
  const useExcludeSemantics = globalConfig.compatibilityTrashGuide20260219Enabled === true;
  const supportsProfileQualitySizes = arrType === "SONARR" && options.supportsProfileQualitySizes === true;
  const autoTrashCfGroupDefaults: TransformTrashQPCFGroupsOptions = {
    includeDefaultOptionalCfs: instanceConfig.trash_cfgroup_config?.include_optional ?? true,
    includeUnrequired: instanceConfig.trash_cfgroup_config?.include_unrequired ?? false,
    includeCfs: instanceConfig.trash_cfgroup_config?.include_cfs,
    excludeCfs: instanceConfig.trash_cfgroup_config?.exclude_cfs,
    silenceRequiredExclusionWarnings: globalConfig.silenceRequiredCfGroupExclusionWarnings === true,
  };
  const cfGroupOptions: TransformTrashCFGroupsOptions = {
    silenceRequiredCfGroupExclusionWarnings: globalConfig.silenceRequiredCfGroupExclusionWarnings === true,
  };
  warnOnBooleanDeleteUnmanaged(instanceConfig, "instance");
  if (instanceConfig.include) {
    await includeTemplateOrderDefault(
      instanceConfig.include,
      {
        recyclarr: recyclarrTemplateMap,
        local: localTemplateMap,
        trash: trashTemplates,
        trashQD: trashQDTemplates,
        arrType,
        supportsProfileQualitySizes,
        trashCFGroupMapping,
        useExcludeSemantics,
        cfGroupOptions,
        autoTrashCfGroupDefaults,
      },
      {
        mergedTemplates,
      },
    );
  }

  // Expand groups before direct custom formats.
  if (instanceConfig.custom_format_groups) {
    expandAndAppendCustomFormatGroups(instanceConfig.custom_format_groups, trashCFGroupMapping, mergedTemplates, cfGroupOptions);
  }
  if (instanceConfig.custom_formats) {
    mergedTemplates.custom_formats.push(...instanceConfig.custom_formats);
  }

  if (instanceConfig.delete_unmanaged_custom_formats) {
    mergedTemplates.delete_unmanaged_custom_formats = instanceConfig.delete_unmanaged_custom_formats;
  }

  if (instanceConfig.delete_unmanaged_quality_profiles) {
    mergedTemplates.delete_unmanaged_quality_profiles = instanceConfig.delete_unmanaged_quality_profiles;
  }

  // Instance tags override template tags.
  if (instanceConfig.tags) {
    mergedTemplates.tags = instanceConfig.tags;
  }

  // Keep template-protected tags when merging instance ignores.
  if (instanceConfig.delete_unmanaged_tags) {
    mergedTemplates.delete_unmanaged_tags = {
      enabled: instanceConfig.delete_unmanaged_tags.enabled,
      ignore: [
        ...new Set([...(mergedTemplates.delete_unmanaged_tags?.ignore ?? []), ...(instanceConfig.delete_unmanaged_tags.ignore ?? [])]),
      ],
    };
  }

  if (instanceConfig.quality_profiles) {
    // User profiles must be complete; templates are completed during merging.
    mergedTemplates.quality_profiles.push(...(instanceConfig.quality_profiles as ConfigQualityProfile[]));
  }

  if (instanceConfig.media_management && Object.keys(instanceConfig.media_management).length > 0) {
    mergedTemplates.media_management = { ...mergedTemplates.media_management, ...instanceConfig.media_management };
  }

  if (instanceConfig.host_config !== undefined) mergedTemplates.host_config = instanceConfig.host_config;
  if (instanceConfig.media_type !== undefined) mergedTemplates.media_type = instanceConfig.media_type;
  if (instanceConfig.import_lists !== undefined) mergedTemplates.import_lists = instanceConfig.import_lists;

  if (instanceConfig.ui_config && Object.keys(instanceConfig.ui_config).length > 0) {
    mergedTemplates.ui_config = { ...mergedTemplates.ui_config, ...instanceConfig.ui_config };
  }
  if (instanceConfig.metadata !== undefined) mergedTemplates.metadata = instanceConfig.metadata;
  if (instanceConfig.indexer_settings !== undefined) mergedTemplates.indexer_settings = instanceConfig.indexer_settings;
  if (instanceConfig.indexer_config !== undefined) {
    mergedTemplates.indexer_config = { ...mergedTemplates.indexer_config, ...instanceConfig.indexer_config };
  }

  if (instanceConfig.media_naming && Object.keys(instanceConfig.media_naming).length > 0) {
    const mappedNaming = options.mediaManagement ? await options.mediaManagement.mapNaming(instanceConfig.media_naming) : undefined;
    if (mappedNaming === undefined) {
      logger.warn(`MediaNaming not supported for ${arrType}`);
    } else {
      mergedTemplates.media_naming_api = { ...mergedTemplates.media_naming_api, ...mappedNaming };
    }
  }

  if (instanceConfig.media_naming_api && Object.keys(instanceConfig.media_naming_api).length > 0) {
    mergedTemplates.media_naming_api = { ...mergedTemplates.media_naming_api, ...instanceConfig.media_naming_api };
  }

  if (instanceConfig.quality_definition) {
    mergedTemplates.quality_definition = {
      ...mergedTemplates.quality_definition,
      ...instanceConfig.quality_definition,
      qualities: [...(mergedTemplates.quality_definition?.qualities || []), ...(instanceConfig.quality_definition.qualities || [])],
    };
  }

  if (globalConfig.customFormatDefinitions) {
    if (Array.isArray(globalConfig.customFormatDefinitions)) {
      mergedTemplates.customFormatDefinitions = [
        ...(mergedTemplates.customFormatDefinitions || []),
        ...globalConfig.customFormatDefinitions,
      ];
    } else {
      logger.warn(`CustomFormatDefinitions in global config file must be an array. Ignoring.`);
    }
  }

  if (instanceConfig.customFormatDefinitions) {
    if (Array.isArray(instanceConfig.customFormatDefinitions)) {
      mergedTemplates.customFormatDefinitions = [
        ...(mergedTemplates.customFormatDefinitions || []),
        ...instanceConfig.customFormatDefinitions,
      ];
    } else {
      logger.warn(`CustomFormatDefinitions in instance config file must be an array. Ignoring.`);
    }
  }

  if (instanceConfig.renameQualityProfiles && instanceConfig.renameQualityProfiles.length > 0) {
    const renameOrder: string[] = [];

    instanceConfig.renameQualityProfiles.forEach((e) => {
      const renameFrom = e.from;
      const renameTo = e.to;

      renameOrder.push(`'${renameFrom}' -> '${renameTo}'`);

      let renamedQPReferences = 0;
      let renamedCFAssignments = 0;

      mergedTemplates.quality_profiles.forEach((p) => {
        if (p.name === renameFrom) {
          p.name = renameTo;
          renamedQPReferences += 1;
        }
      });

      mergedTemplates.custom_formats.forEach((p) => {
        p.assign_scores_to?.some((cf) => {
          if (cf.name === renameFrom) {
            cf.name = renameTo;
            renamedCFAssignments += 1;
            return true;
          }
          return false;
        });
      });

      if (renamedQPReferences + renamedCFAssignments > 0) {
        logger.debug(
          `Renamed profile from '${renameFrom}' to '${renameTo}'. Found QP references ${renamedQPReferences}, CF references ${renamedCFAssignments}`,
        );
      }
    });

    if (renameOrder.length > 0) {
      logger.debug(`Will rename quality profiles in this order: ${renameOrder}`);
    }
  }

  if (instanceConfig.cloneQualityProfiles && instanceConfig.cloneQualityProfiles.length > 0) {
    const cloneOrder: string[] = [];

    const clonedReorderedProfiles: ConfigQualityProfile[] = [];
    const inheritedAssignments = new Set<object>();

    instanceConfig.cloneQualityProfiles.forEach((e) => {
      const cloneSource = e.from;
      const cloneTarget = e.to;

      cloneOrder.push(`'${cloneSource}' -> '${cloneTarget}'`);

      let cloneQPReferences = 0;
      let cloneCFAssignments = 0;

      mergedTemplates.quality_profiles.forEach((p) => {
        clonedReorderedProfiles.push(p);

        if (p.name === cloneSource) {
          const clonedQP = cloneWithJSON(p);
          clonedQP.name = cloneTarget;
          clonedReorderedProfiles.push(clonedQP);
          cloneQPReferences++;
        }
      });

      mergedTemplates.custom_formats.forEach((p) => {
        const assignments = p.assign_scores_to ?? [];
        const inherited = assignments
          .filter((assignment) => assignment.name === cloneSource)
          .map((assignment) => ({ ...assignment, name: cloneTarget }));

        if (inherited.length > 0) {
          // Later assignments win, so inherited scores go before the clone's own and after those of earlier clone entries.
          const firstOwn = assignments.findIndex((assignment) => assignment.name === cloneTarget && !inheritedAssignments.has(assignment));
          p.assign_scores_to = assignments.toSpliced(firstOwn === -1 ? assignments.length : firstOwn, 0, ...inherited);
          inherited.forEach((assignment) => {
            inheritedAssignments.add(assignment);
          });
          cloneCFAssignments += inherited.length;
        }
      });

      if (cloneQPReferences + cloneCFAssignments > 0) {
        logger.debug(
          `Cloning profile: source '${cloneSource}' - target '${cloneTarget}'. Found QP references ${cloneQPReferences}, CF references ${cloneCFAssignments}`,
        );
      }
    });

    mergedTemplates.quality_profiles = clonedReorderedProfiles;

    if (cloneOrder.length > 0) {
      logger.debug(`Will clone quality profiles in this order: ${cloneOrder}`);
    }
  }

  const resolveProfileQualityIdentity = createQualityIdentityResolver(options.qualityDefinitions);

  const recyclarrProfilesMerged = mergedTemplates.quality_profiles.reduce<Map<string, ConfigQualityProfile>>((p, c) => {
    const profile = p.get(c.name);

    if (profile == null) {
      p.set(c.name, c);
    } else {
      p.set(c.name, {
        ...profile,
        ...c,
        quality_definition: mergeProfileQualityDefinition(
          profile.quality_definition,
          c.quality_definition,
          resolveProfileQualityIdentity,
          c.name,
        ),
        quality_sizes: mergeQualitySizes(profile.quality_sizes, c.quality_sizes, resolveProfileQualityIdentity, c.name),
        reset_unmatched_scores: {
          enabled: c.reset_unmatched_scores?.enabled ?? profile.reset_unmatched_scores?.enabled ?? true,
          except: c.reset_unmatched_scores?.except ?? profile.reset_unmatched_scores?.except,
        },
        upgrade: {
          ...profile.upgrade,
          ...c.upgrade,
        },
      });
    }

    return p;
  }, new Map());

  mergedTemplates.quality_profiles = Array.from(recyclarrProfilesMerged.values());

  mergedTemplates.quality_profiles = filterInvalidQualityProfiles(mergedTemplates.quality_profiles);

  if (supportsProfileQualitySizes) {
    mergedTemplates.quality_profiles = resolveProfileQualityDefinitions(
      mergedTemplates.quality_profiles,
      trashQDTemplates,
      options.qualityDefinitions,
    );
  }

  if (instanceConfig.metadata_profiles) {
    mergedTemplates.metadata_profiles = [...(mergedTemplates.metadata_profiles || []), ...instanceConfig.metadata_profiles];

    // Instance metadata profiles override same-named template profiles.
    const metadataProfilesByName = new Map<string, InputConfigMetadataProfile>();

    for (const profile of mergedTemplates.metadata_profiles) {
      metadataProfilesByName.set(profile.name, profile);
    }

    mergedTemplates.metadata_profiles = Array.from(metadataProfilesByName.values());
  }

  if (instanceConfig.delete_unmanaged_metadata_profiles) {
    const templateIgnore = mergedTemplates.delete_unmanaged_metadata_profiles?.ignore ?? [];
    const instanceIgnore = instanceConfig.delete_unmanaged_metadata_profiles.ignore ?? [];
    const mergedIgnore = [...new Set([...templateIgnore, ...instanceIgnore])];

    mergedTemplates.delete_unmanaged_metadata_profiles = {
      enabled: instanceConfig.delete_unmanaged_metadata_profiles.enabled,
      ignore: mergedIgnore,
    };
  }

  if (instanceConfig.root_folders) {
    mergedTemplates.root_folders = [...(mergedTemplates.root_folders || []), ...instanceConfig.root_folders];
  }

  if (mergedTemplates.root_folders) {
    // Keep the first root folder for each path.
    const seenPaths = new Set<string>();
    mergedTemplates.root_folders = mergedTemplates.root_folders.filter((folder) => {
      const path = typeof folder === "string" ? folder : folder.path;
      if (seenPaths.has(path)) {
        return false;
      }
      seenPaths.add(path);
      return true;
    });
  }

  if (instanceConfig.delay_profiles) {
    mergedTemplates.delay_profiles = instanceConfig.delay_profiles;
  }

  if (instanceConfig.release_profiles) {
    const filtered = filterConfigarrReleaseProfiles(instanceConfig.release_profiles);
    if (filtered !== undefined) {
      mergedTemplates.release_profiles = filtered;
    }
  }

  if (instanceConfig.download_clients) {
    const existingData = mergedTemplates.download_clients?.data || [];
    const instanceData = instanceConfig.download_clients.data || [];
    const existingDeleteManaged = mergedTemplates.download_clients?.delete_unmanaged;
    const instanceDeleteManaged = instanceConfig.download_clients.delete_unmanaged;
    const existingConfig = mergedTemplates.download_clients?.config;
    const instanceConfig_ = instanceConfig.download_clients.config;
    const existingRemotePaths = mergedTemplates.download_clients?.remote_paths || [];
    const instanceRemotePaths = instanceConfig.download_clients.remote_paths || [];

    mergedTemplates.download_clients = {
      data: [...existingData, ...instanceData],
      update_password: instanceConfig.download_clients.update_password ?? mergedTemplates.download_clients?.update_password,
      update_password_on_test_fail:
        instanceConfig.download_clients.update_password_on_test_fail ?? mergedTemplates.download_clients?.update_password_on_test_fail,
      delete_unmanaged: instanceDeleteManaged ? instanceDeleteManaged : existingDeleteManaged,
      config: instanceConfig_ ? { ...existingConfig, ...instanceConfig_ } : existingConfig,
      remote_paths: [...existingRemotePaths, ...instanceRemotePaths],
      delete_unmanaged_remote_paths: instanceConfig.download_clients.delete_unmanaged_remote_paths,
    };
  }

  if (instanceConfig.notifications) {
    mergedTemplates.notifications = mergeNotifications(mergedTemplates.notifications, instanceConfig.notifications);
  }

  if (mergedTemplates.custom_formats && mergedTemplates.custom_formats.length > 0) {
    mergedTemplates.custom_formats = mergeAndReduceCustomFormats(mergedTemplates.custom_formats);
  }

  const validatedConfig = validateConfig(mergedTemplates);
  // Log section names only; download-client fields contain secrets.
  logger.debug(`Merged config sections: '${Object.keys(validatedConfig).join(", ")}'`);

  return { config: validatedConfig };
};
