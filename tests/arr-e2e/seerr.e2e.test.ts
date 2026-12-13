/**
 * Live Seerr e2e (experimental), against the Seerr container. seed-seerr.sh has created the
 * admin user, so the API key reaches /settings/*.
 */
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { SeerrMainSettings } from "../../src/clients/seerr-client";
import { seerrConnection } from "./config";
import { assertDiffUpToDate, assertNoErrorLogs, assertPipelineSucceeded, createSeerrClient, syncConfig } from "./helpers";

const seerrConfig = (instance: Record<string, unknown>) => ({ telemetry: false, seerr: { e2e: { ...seerrConnection(), ...instance } } });

describe("seerr main settings", () => {
  const client = createSeerrClient();
  let original: SeerrMainSettings;

  beforeAll(async () => {
    original = await client.getMainSettings();
  });

  afterAll(async () => {
    // POST deep-merges, so posting the snapshot puts every key the tests touched back. apiKey is read-only.
    const { apiKey: _apiKey, ...restorable } = original;
    await client.updateMainSettings(restorable);
  });

  const mainSettings = (applicationTitle: string) => ({
    application_title: applicationTitle,
    hide_available: !original.hideAvailable,
    defaultPermissions: 32 + 2048,
  });

  test("create, update, then an idempotent second run", async () => {
    const created = await syncConfig(seerrConfig({ main_settings: mainSettings("e2e-seerr") }));
    assertPipelineSucceeded(created.result, ["SEERR"]);
    assertNoErrorLogs(created.result);
    expect(created.result.stdout).toContain("SeerrMainSettings");
    expect(await client.getMainSettings()).toMatchObject({
      applicationTitle: "e2e-seerr",
      hideAvailable: !original.hideAvailable,
      defaultPermissions: 32 + 2048,
    });

    const updated = await syncConfig(seerrConfig({ main_settings: mainSettings("e2e-seerr-updated") }), created.workspace);
    assertPipelineSucceeded(updated.result, ["SEERR"]);
    // Unlisted keys are left as they were.
    expect(await client.getMainSettings()).toEqual({
      ...original,
      applicationTitle: "e2e-seerr-updated",
      hideAvailable: !original.hideAvailable,
      defaultPermissions: 32 + 2048,
    });

    const second = await syncConfig(seerrConfig({ main_settings: mainSettings("e2e-seerr-updated") }), created.workspace);
    assertDiffUpToDate(second.result, ["SEERR"]);
  });

  test("a dry run reports the change and writes nothing", async () => {
    const before = await client.getMainSettings();

    const { result } = await syncConfig(seerrConfig({ main_settings: { application_title: "e2e-seerr-dry" } }), undefined, {
      dryRun: true,
    });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("SeerrMainSettings");
    expect((await client.getMainSettings()).applicationTitle).toBe(before.applicationTitle);
  });
});
