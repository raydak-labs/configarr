import type { DiffEntry } from "../diffReport/diffReport.types";
import { diffListed } from "./seerrDiff";

export type MainSettingsClient = {
  updateMainSettings(data: Record<string, unknown>): Promise<unknown>;
};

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
