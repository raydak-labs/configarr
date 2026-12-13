import { isDeepStrictEqual } from "node:util";
import type { DiffEntry, FieldChange } from "../diffReport/diffReport.types";
import { isRecord } from "../validation";

/** What a Seerr feature sync reports: its diff, value errors that fail the instance, and warnings to log. */
export type SeerrFeatureResult = { entries: DiffEntry[]; errors: string[]; warnings?: string[] };

/** Field changes for the keys `desired` lists; nested objects compare by their listed leaves, arrays as a whole. */
export const diffListed = (current: unknown, desired: Record<string, unknown>, prefix = ""): FieldChange[] =>
  Object.entries(desired).flatMap(([key, to]) => {
    const field = `${prefix}${key}`;
    const from = isRecord(current) ? current[key] : undefined;
    if (isRecord(to)) return diffListed(from, to, `${field}.`);
    return isDeepStrictEqual(from, to) ? [] : [{ field, from, to }];
  });
