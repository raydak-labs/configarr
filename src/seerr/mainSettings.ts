import { isDeepStrictEqual } from "node:util";
import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";

export type MainSettingsClient = {
  updateMainSettings(data: Record<string, unknown>): Promise<unknown>;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Field changes for the keys `desired` lists; nested objects compare by their listed leaves, arrays as a whole. */
export const diffListed = (current: unknown, desired: Record<string, unknown>, prefix = ""): FieldChange[] =>
  Object.entries(desired).flatMap(([key, to]) => {
    const field = `${prefix}${key}`;
    const from = isPlainObject(current) ? current[key] : undefined;
    if (isPlainObject(to)) return diffListed(from, to, `${field}.`);
    return isDeepStrictEqual(from, to) ? [] : [{ field, from, to }];
  });

/**
 * Seerr's POST /settings/main deep-merges the body into its settings, so posting only the
 * listed keys leaves every other setting as it is.
 */
export async function syncMainSettings(
  client: MainSettingsClient,
  current: object,
  desired: Record<string, unknown>,
  dryRun: boolean,
): Promise<DiffEntry[]> {
  const fieldChanges = diffListed(current, desired);
  if (fieldChanges.length === 0) return [];
  if (!dryRun) await client.updateMainSettings(desired);
  return [{ resourceType: "SeerrMainSettings", name: "main", action: "update", fieldChanges }];
}
