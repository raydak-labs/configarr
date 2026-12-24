import type { MappedMergedTemplates } from "../types/common.types";
import type { InputConfigArrInstance, InputConfigCustomFormat } from "../types/config.types";
import { cloneWithJSON } from "../util";
import { warnOrThrowConfig } from "../validation";

type CloneEntries = NonNullable<InputConfigArrInstance["cloneQualityProfiles"]>;

/** Unmerged profiles and score assignments. Later items win when they are merged. */
type ProfileLayers = Pick<MappedMergedTemplates, "quality_profiles" | "custom_formats">;

const assignmentsFor = (cf: InputConfigCustomFormat, profileName: string) =>
  [...(cf.quality_profiles ?? []), ...(cf.assign_scores_to ?? [])].filter((assignment) => assignment.name === profileName);

/** Everything configured for the profile `from`, addressed to `to`. */
const copyLayers = (config: ProfileLayers, from: string, to: string): ProfileLayers => ({
  quality_profiles: config.quality_profiles
    .filter((profile) => profile.name === from)
    .map((profile) => ({ ...cloneWithJSON(profile), name: to })),
  custom_formats: config.custom_formats.flatMap((cf) => {
    const assignments = assignmentsFor(cf, from);
    if (!cf.trash_ids?.length || assignments.length === 0) return [];
    return [{ trash_ids: cf.trash_ids, assign_scores_to: assignments.map((assignment) => ({ ...assignment, name: to })) }];
  }),
});

const joinLayers = (layers: ProfileLayers[]): ProfileLayers => ({
  quality_profiles: layers.flatMap((layer) => layer.quality_profiles),
  custom_formats: layers.flatMap((layer) => layer.custom_formats),
});

/** What `target` gets from its sources, including what those inherit themselves. `path` stops loops. */
const inheritedLayers = (config: ProfileLayers, clones: CloneEntries, target: string, path: string[] = [target]): ProfileLayers =>
  joinLayers(
    clones
      .filter((clone) => clone.to === target && !path.includes(clone.from))
      .map(({ from }) =>
        joinLayers([copyLayers(inheritedLayers(config, clones, from, [...path, from]), from, target), copyLayers(config, from, target)]),
      ),
  );

const inheritsFrom = (clones: CloneEntries, name: string, ancestor: string, path: string[] = []): boolean =>
  name === ancestor ||
  clones.some((clone) => clone.to === name && !path.includes(name) && inheritsFrom(clones, clone.from, ancestor, [...path, name]));

const reportUnusableClones = (config: ProfileLayers, clones: CloneEntries): void => {
  for (const { from, to } of clones) {
    if (inheritsFrom(clones, from, to)) {
      warnOrThrowConfig(`cloneQualityProfiles: '${from}' -> '${to}' is part of a loop. A profile cannot inherit from itself.`);
      continue;
    }
    const isCloneItself = clones.some((clone) => clone.to === from);
    const source = copyLayers(config, from, to);
    if (!isCloneItself && source.quality_profiles.length + source.custom_formats.length === 0) {
      warnOrThrowConfig(`cloneQualityProfiles: source profile '${from}' not found. Nothing is cloned to '${to}'.`);
    }
  }
};

/**
 * Apply `cloneQualityProfiles` before the profiles and scores of an instance are merged.
 *
 * A clone gets everything its source ends up with, and its own settings always win, wherever they stand in the config.
 * Later layers win in the merge, so everything a clone inherits is placed before its own layers.
 */
export const applyQualityProfileClones = (config: ProfileLayers, clones: CloneEntries): ProfileLayers => {
  reportUnusableClones(config, clones);

  const targets = [...new Set(clones.map((clone) => clone.to))];
  return targets.reduce<ProfileLayers>((result, target) => {
    const inherited = inheritedLayers(config, clones, target);
    const firstOwn = result.quality_profiles.findIndex((profile) => profile.name === target);
    return {
      quality_profiles: result.quality_profiles.toSpliced(
        firstOwn === -1 ? result.quality_profiles.length : firstOwn,
        0,
        ...inherited.quality_profiles,
      ),
      custom_formats: [...inherited.custom_formats, ...result.custom_formats],
    };
  }, config);
};
