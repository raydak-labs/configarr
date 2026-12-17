import { errorMessage } from "../clients/connection";
import type { DiffEntry } from "../diffReport/diffReport.types";
import { diffListed, type SeerrFeatureResult } from "./seerrDiff";

export type MainSettingsClient = {
  updateMainSettings(data: Record<string, unknown>): Promise<unknown>;
};

/**
 * Seerr's POST /settings/main deep-merges the body into its settings, so posting only the
 * listed keys leaves every other setting as it is. A failed write keeps its planned entry.
 */
export async function syncMainSettings(
  client: MainSettingsClient,
  current: object,
  desired: Record<string, unknown>,
  dryRun: boolean,
): Promise<SeerrFeatureResult> {
  const fieldChanges = diffListed(current, desired);
  if (fieldChanges.length === 0) return { entries: [], errors: [] };
  const entries: DiffEntry[] = [{ resourceType: "SeerrMainSettings", name: "main", action: "update", fieldChanges }];
  if (dryRun) return { entries, errors: [] };
  try {
    await client.updateMainSettings(desired);
  } catch (error: unknown) {
    return { entries, errors: [`main_settings: Seerr rejected the update (${errorMessage(error)})`] };
  }
  return { entries, errors: [] };
}
