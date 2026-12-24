import type { MappedMergedTemplates, MappedTemplates } from "../types/common.types";
import type { InputConfigArrInstance, InputConfigCustomFormat } from "../types/config.types";
import { ConfigValidationError, warnOrThrowConfig } from "../validation";

type RenameEntries = NonNullable<InputConfigArrInstance["renameQualityProfiles"]>;
type ProfileLayers = Pick<MappedMergedTemplates, "quality_profiles" | "custom_formats">;

const renameItems = <T extends { name: string }>(items: T[], from: string, to: string): T[] =>
  items.map((item) => (item.name === from ? { ...item, name: to } : item));

const renameInCustomFormat = (cf: InputConfigCustomFormat, from: string, to: string): InputConfigCustomFormat => ({
  ...cf,
  ...(cf.quality_profiles && { quality_profiles: renameItems(cf.quality_profiles, from, to) }),
  ...(cf.assign_scores_to && { assign_scores_to: renameItems(cf.assign_scores_to, from, to) }),
});

/** Copies instead of changing in place: YAML anchors let several instances share the same objects. */
const renameProfile = (config: ProfileLayers, from: string, to: string): ProfileLayers => ({
  quality_profiles: renameItems(config.quality_profiles, from, to),
  custom_formats: config.custom_formats.map((cf) => renameInCustomFormat(cf, from, to)),
});

const refersTo = (config: ProfileLayers, name: string): boolean =>
  config.quality_profiles.some((profile) => profile.name === name) ||
  config.custom_formats.some((cf) => [...(cf.quality_profiles ?? []), ...(cf.assign_scores_to ?? [])].some((e) => e.name === name));

/** Apply `renameQualityProfiles` one after another, so a later entry can pick up an earlier one. */
export const applyQualityProfileRenames = (config: ProfileLayers, renames: RenameEntries): ProfileLayers =>
  renames.reduce<ProfileLayers>((result, { from, to }) => {
    if (!refersTo(result, from)) {
      warnOrThrowConfig(`renameQualityProfiles: profile '${from}' not found. Nothing is renamed to '${to}'.`);
      return result;
    }
    return renameProfile(result, from, to);
  }, config);

const ROOT_FOLDER_PROFILE_KEYS = ["quality_profile", "ebook_quality_profile", "audiobook_quality_profile"] as const;
type RootFolder = NonNullable<MappedTemplates["root_folders"]>[number];

const renameInRootFolder = (folder: RootFolder, from: string, to: string): RootFolder => {
  if (typeof folder === "string") return folder;
  const renamed = ROOT_FOLDER_PROFILE_KEYS.filter((key) => (folder as Record<string, unknown>)[key] === from).map((key) => [key, to]);
  return { ...folder, ...Object.fromEntries(renamed) };
};

const profileNamesOf = ({ quality_profiles, custom_formats, custom_format_groups }: MappedTemplates): Set<string> =>
  new Set(
    [
      ...(quality_profiles ?? []),
      ...(custom_formats ?? []).flatMap((cf) => [...(cf.quality_profiles ?? []), ...(cf.assign_scores_to ?? [])]),
      ...(custom_format_groups ?? []).flatMap((group) => group.assign_scores_to ?? []),
    ]
      .map((entry) => entry.name)
      .filter((name) => name != null),
  );

/**
 * Apply `rename` of an include to the template it loads.
 *
 * The new name is only unambiguous if the template is about a single profile. Its scores count too, because templates
 * may keep them in a separate file. Any other template is an error: guessing would put scores on the wrong profile.
 */
export const renameTemplateProfile = (template: MappedTemplates, to: string, templateName: string): MappedTemplates => {
  // Lenient validation only warns about a wrong type, but the name would end up in the app.
  if (typeof to !== "string" || to.trim() === "") {
    throw new ConfigValidationError(`Include '${templateName}': 'rename' must be a non-empty text. Put numbers in quotes.`);
  }

  const names = [...profileNamesOf(template)];
  const [from] = names;
  if (from == null || names.length > 1) {
    const found = from == null ? "none" : names.map((name) => `'${name}'`).join(", ");
    throw new ConfigValidationError(
      `Include '${templateName}' cannot be renamed to '${to}': the template must refer to exactly one quality profile, found ${found}.`,
    );
  }

  return {
    ...template,
    ...(template.quality_profiles && { quality_profiles: renameItems(template.quality_profiles, from, to) }),
    ...(template.custom_formats && { custom_formats: template.custom_formats.map((cf) => renameInCustomFormat(cf, from, to)) }),
    ...(template.custom_format_groups && {
      custom_format_groups: template.custom_format_groups.map((group) => ({
        ...group,
        ...(group.assign_scores_to && { assign_scores_to: renameItems(group.assign_scores_to, from, to) }),
      })),
    }),
    ...(Array.isArray(template.root_folders) && {
      root_folders: template.root_folders.map((folder) => renameInRootFolder(folder, from, to)),
    }),
  };
};
