import type { MappedMergedTemplates } from "../types/common.types";
import type { InputConfigArrInstance, InputConfigCustomFormat } from "../types/config.types";
import { warnOrThrowConfig } from "../validation";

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
