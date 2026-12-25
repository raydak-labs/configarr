import { logger } from "./logger";
import { mergeNotifications } from "./notifications/mergeNotifications";
import { renameTemplateProfile } from "./qualityProfiles/qualityProfileRename";
import {
  type TransformTrashCFGroupsOptions,
  type TransformTrashQPCFGroupsOptions,
  transformTrashCFGroups,
  transformTrashQDs,
  transformTrashQPCFGroups,
  transformTrashQPCFs,
  transformTrashQPToTemplate,
} from "./trash-guide";
import type { ArrType, MappedMergedTemplates, MappedTemplates } from "./types/common.types";
import type {
  InputConfigCustomFormatGroup,
  InputConfigIncludeItem,
  InputConfigProfileQualityDefinition,
  InputConfigRecyclarrReleaseProfile,
  InputConfigReleaseProfile,
} from "./types/config.types";
import {
  type TrashCFGroupMapping,
  type TrashQP,
  type TrashQualityDefinition,
  type TrashQualityDefinitionQuality,
  TrashQualityDefinitionSchema,
} from "./types/trashguide.types";
import { isUrl, loadTemplateFromUrl, TEMPLATE_SECTIONS } from "./url-template-importer";
import { ConfigValidationError, warnOrThrowConfig } from "./validation";

export const expandAndAppendCustomFormatGroups = (
  customFormatGroups: InputConfigCustomFormatGroup[] | undefined,
  trashCFGroupMapping: TrashCFGroupMapping,
  mergedTemplates: MappedMergedTemplates,
  cfGroupOptions?: TransformTrashCFGroupsOptions,
) => {
  if (!customFormatGroups || customFormatGroups.length === 0) return;
  const expanded = transformTrashCFGroups(trashCFGroupMapping, customFormatGroups, cfGroupOptions);
  if (expanded.length > 0) {
    logger.debug(`Expanded and appended ${expanded.length} custom formats from customFormatGroups`);
    mergedTemplates.custom_formats.push(...expanded);
  }
};

function isRecyclarrReleaseProfile(
  profile: InputConfigReleaseProfile | InputConfigRecyclarrReleaseProfile,
): profile is InputConfigRecyclarrReleaseProfile {
  return "trash_ids" in profile;
}

export function filterConfigarrReleaseProfiles(
  profiles: (InputConfigReleaseProfile | InputConfigRecyclarrReleaseProfile)[],
): InputConfigReleaseProfile[] | undefined {
  const ours = profiles.filter((profile): profile is InputConfigReleaseProfile => !isRecyclarrReleaseProfile(profile));
  const skipped = profiles.length - ours.length;
  if (skipped > 0) {
    logger.warn(`Ignoring ${skipped} Recyclarr-style release_profiles (trash_ids). Use custom_formats instead.`);
  }
  if (ours.length === 0 && skipped > 0) {
    return undefined;
  }
  return ours;
}

const DELETE_UNMANAGED_KEYS = [
  "delete_unmanaged_custom_formats",
  "delete_unmanaged_quality_profiles",
  "delete_unmanaged_metadata_profiles",
  "delete_unmanaged_tags",
] as const;

/** Read from the instance only; the template merge does not take these over, in any form. */
const INSTANCE_ONLY_DELETE_KEYS: readonly string[] = ["delete_unmanaged_custom_formats", "delete_unmanaged_quality_profiles"];

/**
 * Lenient validation passes `delete_unmanaged_*: true` through, where it never enables cleanup. Only warn:
 * starting to delete would remove data for configs that have run like this without deletions.
 */
export const warnOnBooleanDeleteUnmanaged = (source: object, from: "instance" | "template") => {
  for (const key of DELETE_UNMANAGED_KEYS) {
    const value = (source as Record<string, unknown>)[key];
    if (typeof value === "boolean") {
      const where = from === "template" && INSTANCE_ONLY_DELETE_KEYS.includes(key) ? " on the instance" : "";
      logger.warn(
        `'${key}: ${value}' in the ${from} is not supported and does not enable cleanup. Use '${key}: { enabled: ${value} }'${where} instead.`,
      );
    }
  }
};

const renameIncluded = (template: MappedTemplates, include: InputConfigIncludeItem): MappedTemplates =>
  include.rename == null ? template : renameTemplateProfile(template, include.rename, include.template);

/** Only the first include brings settings like download clients; merging them per name would duplicate them. */
const profilePartsOnly = ({ quality_profiles, custom_formats, custom_format_groups }: MappedTemplates): MappedTemplates => ({
  quality_profiles,
  custom_formats,
  custom_format_groups,
});

/** The merge would skip a section like `quality_profiles: false` silently. A blank key (null) means no entries and stays. */
const withoutBrokenSections = (template: MappedTemplates, failInclude: (message: string) => void): MappedTemplates => {
  const usable = { ...template };
  for (const key of TEMPLATE_SECTIONS) {
    const value: unknown = usable[key];
    if (value != null && typeof value !== "object") {
      failInclude(`'${key}' in template must be a list or a mapping. Ignoring.`);
      delete usable[key];
    }
  }
  return usable;
};

/** Merge one Recyclarr-shaped template into accumulated config. */
const includeRecyclarrTemplate = (
  content: MappedTemplates,
  {
    mergedTemplates,
    trashCFGroupMapping,
    cfGroupOptions,
    failInclude,
  }: {
    mergedTemplates: MappedMergedTemplates;
    trashCFGroupMapping: TrashCFGroupMapping;
    cfGroupOptions?: TransformTrashCFGroupsOptions;
    failInclude: (message: string) => void;
  },
) => {
  const template = withoutBrokenSections(content, failInclude);
  warnOnBooleanDeleteUnmanaged(template, "template");
  if (template.custom_format_groups) {
    expandAndAppendCustomFormatGroups(template.custom_format_groups, trashCFGroupMapping, mergedTemplates, cfGroupOptions);
  }
  // Direct custom formats override group-expanded entries.
  if (template.custom_formats) {
    mergedTemplates.custom_formats.push(...template.custom_formats);
  }

  if (template.quality_definition) {
    mergedTemplates.quality_definition = {
      ...mergedTemplates.quality_definition,
      ...template.quality_definition,
      qualities: [...(mergedTemplates.quality_definition?.qualities || []), ...(template.quality_definition.qualities || [])],
    };
  }

  if (template.quality_profiles) {
    for (const qp of template.quality_profiles) {
      mergedTemplates.quality_profiles.push(qp);
    }
  }

  if (template.metadata_profiles) {
    mergedTemplates.metadata_profiles = [...(mergedTemplates.metadata_profiles || []), ...template.metadata_profiles];
  }

  if (template.metadata !== undefined) mergedTemplates.metadata = template.metadata;
  if (template.indexer_settings !== undefined) mergedTemplates.indexer_settings = template.indexer_settings;
  if (template.indexer_config !== undefined) {
    mergedTemplates.indexer_config = { ...mergedTemplates.indexer_config, ...template.indexer_config };
  }
  if (template.notifications) {
    mergedTemplates.notifications = mergeNotifications(mergedTemplates.notifications, template.notifications);
  }

  if (template.delete_unmanaged_metadata_profiles) {
    mergedTemplates.delete_unmanaged_metadata_profiles = template.delete_unmanaged_metadata_profiles;
  }

  // Accumulate collective settings; instance config overrides them last.
  if (template.tags) {
    mergedTemplates.tags = [...new Set([...(mergedTemplates.tags ?? []), ...template.tags])];
  }

  if (template.delete_unmanaged_tags) {
    mergedTemplates.delete_unmanaged_tags = {
      enabled: template.delete_unmanaged_tags.enabled,
      ignore: [...new Set([...(mergedTemplates.delete_unmanaged_tags?.ignore ?? []), ...(template.delete_unmanaged_tags.ignore ?? [])])],
    };
  }

  if (template.media_type !== undefined) mergedTemplates.media_type = template.media_type;

  if (template.media_management) {
    mergedTemplates.media_management = { ...mergedTemplates.media_management, ...template.media_management };
  }

  if (template.media_naming) {
    mergedTemplates.media_naming = { ...mergedTemplates.media_naming, ...template.media_naming };
  }

  if (template.media_naming_api) {
    mergedTemplates.media_naming_api = { ...mergedTemplates.media_naming_api, ...template.media_naming_api };
  }

  if (template.customFormatDefinitions != null) {
    if (Array.isArray(template.customFormatDefinitions)) {
      mergedTemplates.customFormatDefinitions = [...(mergedTemplates.customFormatDefinitions || []), ...template.customFormatDefinitions];
    } else {
      failInclude(`CustomFormatDefinitions in template must be an array. Ignoring.`);
    }
  }

  if (template.root_folders != null) {
    if (Array.isArray(template.root_folders)) {
      mergedTemplates.root_folders = [...(mergedTemplates.root_folders || []), ...template.root_folders];
    } else {
      failInclude(`Root folders in template must be an array. Ignoring.`);
    }
  }

  if (template.delay_profiles) {
    mergedTemplates.delay_profiles = template.delay_profiles;
  }

  if (template.release_profiles) {
    const filtered = filterConfigarrReleaseProfiles(template.release_profiles);
    if (filtered !== undefined) {
      mergedTemplates.release_profiles = filtered;
    }
  }

  if (template.download_clients) {
    const existing = mergedTemplates.download_clients;
    mergedTemplates.download_clients = {
      ...existing,
      ...template.download_clients,
      data: [...(existing?.data ?? []), ...(template.download_clients.data ?? [])],
      remote_paths: [...(existing?.remote_paths ?? []), ...(template.download_clients.remote_paths ?? [])],
      update_password: template.download_clients.update_password ?? existing?.update_password,
      update_password_on_test_fail: template.download_clients.update_password_on_test_fail ?? existing?.update_password_on_test_fail,
      delete_unmanaged: template.download_clients.delete_unmanaged ?? existing?.delete_unmanaged,
    };
  }

  if (template.include) {
    logger.warn(`Recursive includes not supported at the moment. Ignoring.`);
  }
};

// Local TRaSH quality-profile templates are unsupported.
const includeTrashTemplate = (
  template: TrashQP,
  include: InputConfigIncludeItem,
  {
    mergedTemplates,
    trashQD,
    arrType,
    supportsProfileQualitySizes,
    trashCFGroupMapping,
    useExcludeSemantics,
    autoTrashCfGroupOptions,
  }: {
    mergedTemplates: MappedMergedTemplates;
    trashQD: Map<string, TrashQualityDefinition>;
    arrType: ArrType;
    supportsProfileQualitySizes: boolean;
    trashCFGroupMapping: TrashCFGroupMapping;
    useExcludeSemantics: boolean;
    autoTrashCfGroupOptions: TransformTrashQPCFGroupsOptions;
  },
) => {
  let qualityDefinition: InputConfigProfileQualityDefinition | undefined;
  if (arrType === "SONARR" && template.trash_quality_definition) {
    if (supportsProfileQualitySizes) {
      const references = Object.entries(template.trash_quality_definition);
      if (references.length !== 1 || !/^[a-f\d]{32}$/i.test(references[0]?.[1] ?? "")) {
        throw new ConfigValidationError(
          `TRaSH quality profile '${template.name}' must contain exactly one valid trash_id in trash_quality_definition.`,
        );
      }
      const [, trashId] = references[0]!;
      const definition = trashQD.get(trashId.toLowerCase());
      if (definition == null) {
        throw new ConfigValidationError(`TRaSH quality profile '${template.name}' references unknown quality definition '${trashId}'.`);
      }
      qualityDefinition = { trash_id: trashId };
    } else {
      logger.warn(
        `TRaSH quality profile '${template.name}' references '${Object.keys(template.trash_quality_definition)[0]}' quality sizes, which are only supported by Sonarr v5. Ignoring for this Sonarr instance.`,
      );
    }
  }

  const requiredCFsFromCFGroups = transformTrashQPCFGroups(template, trashCFGroupMapping, useExcludeSemantics, autoTrashCfGroupOptions);

  // CF groups match on the TRaSH profile name, so rename only after they are resolved.
  const { quality_profiles = [], custom_formats = [] } = renameIncluded(
    {
      // Legacy exclude semantics affect CF groups and quality ordering.
      quality_profiles: [transformTrashQPToTemplate(template, useExcludeSemantics, qualityDefinition)],
      custom_formats: [transformTrashQPCFs(template), ...requiredCFsFromCFGroups],
    },
    include,
  );
  mergedTemplates.quality_profiles.push(...quality_profiles);
  mergedTemplates.custom_formats.push(...custom_formats);

  const numberOfCfsLoaded = requiredCFsFromCFGroups.reduce((p, c) => {
    for (const id of c.trash_ids || []) {
      p.add(id);
    }
    return p;
  }, new Set<string>());

  logger.info(`Loaded ${numberOfCfsLoaded.size} default CFs from CF-Groups for TRaSH-Guide profile '${template.name}'`);
};

export const isTrashQualityDefinition = (json: unknown): json is TrashQualityDefinition => {
  const result = TrashQualityDefinitionSchema.safeParse(json);
  if (!result.success) return false;
  if (Array.isArray((json as Record<string, unknown>).items)) return false;
  return true;
};

const applyQualityDefinitionFromInclude = (
  qd: TrashQualityDefinition,
  include: InputConfigIncludeItem,
  mergedTemplates: MappedMergedTemplates,
): void => {
  renameIncluded({}, include); // Rejects 'rename': quality definitions have no profile.
  const preferredRatio = include.preferred_ratio;
  const qualities: TrashQualityDefinitionQuality[] =
    preferredRatio != null && preferredRatio >= 0 && preferredRatio <= 1 ? transformTrashQDs(qd, preferredRatio) : qd.qualities;

  mergedTemplates.quality_definition = {
    ...mergedTemplates.quality_definition,
    qualities: [...(mergedTemplates.quality_definition?.qualities || []), ...qualities],
  };
  logger.info(`QualityDefinition: Applied '${qd.type}' from include (${qualities.length} qualities).`);
};

export const includeTemplateOrderDefault = async (
  include: InputConfigIncludeItem[],
  {
    recyclarr,
    local,
    trash,
    trashQD,
    arrType,
    supportsProfileQualitySizes,
    trashCFGroupMapping,
    useExcludeSemantics,
    cfGroupOptions,
    autoTrashCfGroupDefaults,
  }: {
    recyclarr: Map<string, MappedTemplates>;
    local: Map<string, MappedTemplates>;
    trash: Map<string, TrashQP>;
    trashQD: Map<string, TrashQualityDefinition>;
    arrType: ArrType;
    supportsProfileQualitySizes: boolean;
    trashCFGroupMapping: TrashCFGroupMapping;
    useExcludeSemantics: boolean;
    cfGroupOptions?: TransformTrashCFGroupsOptions;
    autoTrashCfGroupDefaults: TransformTrashQPCFGroupsOptions;
  },
  { mergedTemplates }: { mergedTemplates: MappedMergedTemplates },
): Promise<{ failedIncludes: string[] }> => {
  const failedIncludes = new Set<string>();
  const failInclude = (item: InputConfigIncludeItem, message: string) => {
    warnOrThrowConfig(message);
    failedIncludes.add(item.template);
  };

  const resolveAutoTrashCfGroupOptions = (includeItem: InputConfigIncludeItem): TransformTrashQPCFGroupsOptions => ({
    includeDefaultOptionalCfs: includeItem.trash_cfgroup_include_optional ?? autoTrashCfGroupDefaults.includeDefaultOptionalCfs ?? true,
    includeUnrequired: includeItem.trash_cfgroup_include_unrequired ?? autoTrashCfGroupDefaults.includeUnrequired ?? false,
    includeCfs: includeItem.trash_cfgroup_include_cfs ?? autoTrashCfGroupDefaults.includeCfs,
    excludeCfs: includeItem.trash_cfgroup_exclude_cfs ?? autoTrashCfGroupDefaults.excludeCfs,
    silenceRequiredExclusionWarnings: autoTrashCfGroupDefaults.silenceRequiredExclusionWarnings,
  });

  const usesRename = new Set(include.filter((item) => item.rename != null).map((item) => item.template));
  const alreadyMerged = new Set<string>();
  const prepareTemplate = (template: MappedTemplates, item: InputConfigIncludeItem): MappedTemplates => {
    const renamed = renameIncluded(template, item);
    // Templates repeated without any rename keep their last-wins behavior.
    const isRepeated = alreadyMerged.has(item.template) && usesRename.has(item.template);
    alreadyMerged.add(item.template);
    return isRepeated ? profilePartsOnly(renamed) : renamed;
  };

  const includeRecyclarr = (template: MappedTemplates, item: InputConfigIncludeItem) =>
    includeRecyclarrTemplate(prepareTemplate(template, item), {
      mergedTemplates,
      trashCFGroupMapping,
      cfGroupOptions,
      failInclude: (message) => failInclude(item, `Include '${item.template}': ${message}`),
    });

  const mappedIncludes = include.reduce<{
    local: InputConfigIncludeItem[];
    recyclarr: InputConfigIncludeItem[];
    trash: InputConfigIncludeItem[];
    url: InputConfigIncludeItem[];
  }>(
    (previous, current) => {
      if (isUrl(current.template)) {
        previous.url.push(current);
        return previous;
      }

      switch (current.source) {
        case "TRASH":
          if (trash.has(current.template) || trashQD.has(current.template.toLowerCase())) {
            previous.trash.push(current);
          } else {
            failInclude(current, `Included 'TRASH' template: ${current.template} not found.`);
          }
          break;
        case "RECYCLARR":
        // RECYCLARR shares LOCAL fallback matching for backward compatibility.
        case undefined: {
          let recyclarrFound = false;
          let localFound = false;

          if (recyclarr.has(current.template)) {
            recyclarrFound = true;
          }

          if (local.has(current.template)) {
            localFound = true;
          }

          if (recyclarrFound === true && localFound === true) {
            logger.warn(`Found matching 'RECYCLARR' and 'LOCAL' template for '${current.template}'. Using 'LOCAL'.`);
            previous.local.push(current);
          } else if (recyclarrFound === true) {
            previous.recyclarr.push(current);
          } else if (localFound === true) {
            previous.local.push(current);
          } else {
            failInclude(current, `No matching 'RECYCLARR' or 'LOCAL' template for '${current.template}'`);
          }

          break;
        }
        // Lenient validation passes unknown sources through.
        default:
          failInclude(current, `Include '${current.template}' has the unknown source '${current.source}'. Use 'TRASH' or 'RECYCLARR'.`);
      }

      return previous;
    },
    { recyclarr: [], trash: [], local: [], url: [] },
  );

  logger.info(
    `Found ${include.length} templates to include. Mapped to [recyclarr]=${mappedIncludes.recyclarr.length}, [local]=${mappedIncludes.local.length}, [trash]=${mappedIncludes.trash.length}, [url]=${mappedIncludes.url.length} ...`,
  );

  // Load URLs first so quality definitions resolve in any include order.
  const urlTemplates: { include: InputConfigIncludeItem; template: MappedTemplates | TrashQP | TrashQualityDefinition }[] = [];
  // All includes of a URL share one download, so they never see different versions or only partly fail.
  const downloadKey = (item: InputConfigIncludeItem) => `${item.source === "TRASH"} ${item.template}`;
  const downloads = new Map<string, Awaited<ReturnType<typeof loadTemplateFromUrl>>>();
  for (const e of mappedIncludes.url) {
    if (downloads.get(downloadKey(e)) == null) {
      downloads.set(downloadKey(e), await loadTemplateFromUrl(e.template, e.source));
    }
  }
  for (const e of mappedIncludes.url) {
    const resolvedTemplate = downloads.get(downloadKey(e));
    if (resolvedTemplate == null) {
      failInclude(e, `Failed to load template from URL: '${e.template}'`);
      continue;
    }

    if (e.source === "TRASH" && isTrashQualityDefinition(resolvedTemplate)) {
      trashQD.set(resolvedTemplate.trash_id.toLowerCase(), resolvedTemplate);
    }
    urlTemplates.push({ include: e, template: resolvedTemplate });
  }

  for (const { include: e, template: resolvedTemplate } of urlTemplates) {
    if (e.source === "TRASH") {
      if (isTrashQualityDefinition(resolvedTemplate)) {
        applyQualityDefinitionFromInclude(resolvedTemplate, e, mergedTemplates);
      } else {
        includeTrashTemplate(resolvedTemplate as TrashQP, e, {
          mergedTemplates,
          trashQD,
          arrType,
          supportsProfileQualitySizes,
          trashCFGroupMapping,
          useExcludeSemantics,
          autoTrashCfGroupOptions: resolveAutoTrashCfGroupOptions(e),
        });
      }
    } else {
      includeRecyclarr(resolvedTemplate as MappedTemplates, e);
    }
  }

  mappedIncludes.trash.forEach((e) => {
    // Quality definitions and profiles use different handlers.
    const qdTemplate = trashQD.get(e.template.toLowerCase());
    if (qdTemplate) {
      applyQualityDefinitionFromInclude(qdTemplate, e, mergedTemplates);
      return;
    }

    const resolvedTemplate = trash.get(e.template);
    if (resolvedTemplate == null) {
      return;
    }
    includeTrashTemplate(resolvedTemplate, e, {
      mergedTemplates,
      trashQD,
      arrType,
      supportsProfileQualitySizes,
      trashCFGroupMapping,
      useExcludeSemantics,
      autoTrashCfGroupOptions: resolveAutoTrashCfGroupOptions(e),
    });
  });
  mappedIncludes.recyclarr.forEach((e) => {
    const resolvedTemplate = recyclarr.get(e.template);
    if (resolvedTemplate == null) {
      return;
    }
    includeRecyclarr(resolvedTemplate, e);
  });
  mappedIncludes.local.forEach((e) => {
    const resolvedTemplate = local.get(e.template);
    if (resolvedTemplate == null) {
      return;
    }
    includeRecyclarr(resolvedTemplate, e);
  });

  return { failedIncludes: [...failedIncludes] };
};
