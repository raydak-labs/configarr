/**
 * Live Radarr e2e: every configarr feature, against the Radarr container only.
 *
 * One file per *arr, each with its own literal payloads - the YAML differs per app, and a
 * shared factory would hide that behind branches. Shared code stays in `helpers.ts`.
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from "vitest";
import { DownloadProtocol, MonitorTypes, MovieStatusType } from "../../src/__generated__/radarr/data-contracts";
import { RadarrClient } from "../../src/clients/radarr-client";
import { StandardDelayProfileSync } from "../../src/delayProfiles/delayProfileBase";
import { InputConfigDelayProfileSchema } from "../../src/types/config.types";
import {
  arrConnection,
  cfAssignBlock,
  downloadClientConfigBlock,
  E2E_ROOT_A,
  E2E_ROOT_B,
  E2E_TAG_LISTED,
  E2E_TAG_ORPHAN,
  E2E_TAG_REFERENCED,
  e2eCustomFormatDefinition,
  e2eMediaSettings,
  instanceTagBlock,
  mediaConfig,
} from "./config";
import {
  assertDiffUpToDate,
  assertNoErrorLogs,
  assertPipelineSucceeded,
  blackholeFromSchema,
  cfReleaseTitleValue,
  cleanupMediaE2e,
  cleanupMediaIndexerFixtures,
  defaultDelayProfile,
  expectRejectedDownloadClientUpdateFailsRun,
  findNamed,
  type MediaBaseline,
  nonE2eLabels,
  nonE2eNames,
  preservedRootFolderPaths,
  restoreMediaBaseline,
  snapshotMediaBaseline,
  stripVolatile,
  syncConfig,
  teardown,
  waitUntil,
} from "./helpers";
import { expectMissingIncludeDeletesNothing } from "./missingInclude";

const qualityProfile = (min_format_score = 0) => ({
  name: "e2e-qp",
  upgrade: { allowed: true, until_quality: "WEB 1080p", until_score: 100 },
  min_format_score,
  qualities: [{ name: "WEB 1080p", qualities: ["WEBDL-1080p", "WEBRip-1080p"] }],
});

const qualityDefinition = (min: number) => ({ qualities: [{ quality: "WEBDL-1080p", min, preferred: 50, max: 199.9 }] });

const delayDefault = (usenetDelay: number) => ({
  enableUsenet: true,
  enableTorrent: true,
  preferredProtocol: "usenet",
  usenetDelay,
  torrentDelay: 0,
  bypassIfHighestQuality: true,
  bypassIfAboveCustomFormatScore: false,
  minimumCustomFormatScore: 0,
});

const delayProfiles = (usenetDelay: number, additional: boolean) => ({
  default: delayDefault(usenetDelay),
  ...(additional ? { additional: [{ ...delayDefault(usenetDelay), order: 1, tags: ["e2e-delay"] }] } : {}),
});

describe("radarr (live)", () => {
  const { baseUrl, apiKey } = arrConnection("RADARR");
  const client = new RadarrClient(baseUrl, apiKey);
  let baseline: MediaBaseline;
  let setupComplete = false;
  let preexistingDelayProfileIds = new Set<number>();
  let preexistingTagIds = new Set<number>();

  beforeAll(async () => {
    const status = await client.getSystemStatus();
    if (process.env.RADARR_EXPECTED_MAJOR) {
      expect(status.version?.split(".")[0]).toBe(process.env.RADARR_EXPECTED_MAJOR);
    }
    await cleanupMediaIndexerFixtures(client, baseUrl, apiKey, "v3");
    await cleanupMediaE2e(client);
    const snapshot = await snapshotMediaBaseline(client);
    const [profiles, tags] = await Promise.all([client.getDelayProfiles(), client.getTags()]);
    preexistingDelayProfileIds = new Set(profiles.flatMap((profile) => (profile.id == null ? [] : [profile.id])));
    preexistingTagIds = new Set(tags.flatMap((tag) => (tag.id == null ? [] : [tag.id])));
    baseline = snapshot;
    setupComplete = true;
  }, 180_000);

  afterAll(async () => {
    if (!setupComplete) return;
    const snapshot = baseline;
    await teardown(
      () => restoreMediaBaseline(client, snapshot),
      () => cleanupMediaIndexerFixtures(client, baseUrl, apiKey, "v3"),
      () => cleanupMediaE2e(client),
      async () => {
        const tags = await client.getTags();
        const referenced = tags.find((tag) => tag.label === E2E_TAG_REFERENCED)?.id;
        for (const profile of await client.getDelayProfiles()) {
          if (
            profile.id != null &&
            !preexistingDelayProfileIds.has(profile.id) &&
            referenced != null &&
            profile.tags?.includes(referenced)
          ) {
            await client.deleteDelayProfile(String(profile.id));
          }
        }
        for (const tag of tags) {
          if (
            tag.id != null &&
            !preexistingTagIds.has(tag.id) &&
            [E2E_TAG_LISTED, E2E_TAG_REFERENCED, E2E_TAG_ORPHAN].includes(tag.label ?? "")
          ) {
            await client.deleteTag(String(tag.id));
          }
        }
      },
    );
  });

  test("instance tags preserve managed references and prune orphan labels", async () => {
    await client.createTag({ label: E2E_TAG_ORPHAN });
    const keepLabels = nonE2eLabels(await client.getTags());
    const config = mediaConfig("RADARR", instanceTagBlock(keepLabels));
    const first = await syncConfig(config);
    assertPipelineSucceeded(first.result, ["RADARR"]);

    const tags = await client.getTags();
    const labels = tags.map((tag) => tag.label);
    expect(labels).toContain(E2E_TAG_LISTED);
    expect(labels).toContain(E2E_TAG_REFERENCED);
    expect(labels).not.toContain(E2E_TAG_ORPHAN);
    for (const label of keepLabels) expect(labels).toContain(label);
    const referencedId = tags.find((tag) => tag.label === E2E_TAG_REFERENCED)?.id;
    if (referencedId == null) throw new Error("Referenced tag was not created");
    expect((await client.getDelayProfiles()).some((profile) => profile.tags?.includes(referencedId))).toBe(true);

    const second = await syncConfig(config, first.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);
  });

  test("host settings merge configured values and remain idempotent", async () => {
    const major = Number((await client.getSystemStatus()).version?.split(".")[0]);
    if (major < 7) return;
    const headers = { "X-Api-Key": apiKey, "Content-Type": "application/json" };
    const read = async (): Promise<Record<string, unknown>> => {
      const response = await fetch(`${baseUrl}/api/v3/config/host`, { headers });
      if (!response.ok) throw new Error(`Failed to load host settings: ${response.status}`);
      return response.json();
    };
    const original = await read();
    const scopes = original.oidcScopes === "openid profile" ? "openid email" : "openid profile";
    try {
      const config = mediaConfig("RADARR", { host_config: { oidcScopes: scopes } });
      const first = await syncConfig(config);
      assertPipelineSucceeded(first.result, ["RADARR"]);
      const updated = await read();
      expect(updated.oidcScopes).toBe(scopes);
      expect(updated.authenticationMethod).toBe(original.authenticationMethod);
      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["RADARR"]);
      assertDiffUpToDate(second.result, ["RADARR"]);
    } finally {
      const response = await fetch(`${baseUrl}/api/v3/config/host/${original.id}`, {
        method: "PUT",
        headers,
        body: JSON.stringify(original),
      });
      if (!response.ok) {
        // biome-ignore lint/correctness/noUnsafeFinally: restoring server state is mandatory; restoration failures must fail the test.
        throw new Error(`Failed to restore host settings: ${response.status}`);
      }
    }
  });

  test.each([
    { label: "invalid enum", host_config: { authenticationMethod: "invalid" } },
    { label: "unsupported field", host_config: { apiKey: "not-managed" } },
  ])("rejects $label in host settings before applying other changes", async ({ host_config }) => {
    const major = Number((await client.getSystemStatus()).version?.split(".")[0]);
    if (major < 7) return;
    const before = await client.getUiConfig();
    const changed = before.firstDayOfWeek === 6 ? 5 : 6;
    try {
      const run = await syncConfig(
        mediaConfig("RADARR", {
          host_config,
          ui_config: { firstDayOfWeek: changed },
        }),
      );
      expect(run.result.exitCode).not.toBe(0);
      expect((await client.getUiConfig()).firstDayOfWeek).toBe(before.firstDayOfWeek);
    } finally {
      await client.updateUiConfig(String(before.id), before);
    }
  });

  test("rejects v7 host settings on older Radarr before applying other changes", async () => {
    const major = Number((await client.getSystemStatus()).version?.split(".")[0]);
    if (major >= 7) return;
    const before = await client.getUiConfig();
    const config = mediaConfig("RADARR", { host_config: { oidcScopes: "openid" }, ui_config: { firstDayOfWeek: 6 } });
    const run = await syncConfig(config);
    expect(run.result.exitCode).not.toBe(0);
    expect(run.result.stdout + run.result.stderr).toContain("host_config requires Radarr v7 or Sonarr v5");
    expect((await client.getUiConfig()).firstDayOfWeek).toBe(before.firstDayOfWeek);
  });

  test("syncs the backup policy on every Radarr version", async () => {
    const original = await client.getHostConfig();
    const backup_interval = original.backupInterval === 7 ? 1 : 7;
    const backup_retention = original.backupRetention === 28 ? 7 : 28;
    const backup_folder = original.backupFolder === "Backups-e2e" ? "Backups" : "Backups-e2e";
    try {
      const config = mediaConfig("RADARR", { host_config: { backup_folder, backup_interval, backup_retention } });
      const first = await syncConfig(config);
      assertPipelineSucceeded(first.result, ["RADARR"]);
      const updated = await client.getHostConfig();
      expect(updated.backupInterval).toBe(backup_interval);
      expect(updated.backupRetention).toBe(backup_retention);
      expect(updated.backupFolder).toBe(backup_folder);
      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["RADARR"]);
      assertDiffUpToDate(second.result, ["RADARR"]);
    } finally {
      await client.updateHostConfig(String(original.id), original);
    }
  });

  test("syncs host settings, metadata, and an import list in one run", async () => {
    if (Number((await client.getSystemStatus()).version?.split(".")[0]) < 7) return;
    const original = await client.getHostConfig();
    const metadata = (await client.getMetadata()).find((item) => item.implementation === "XbmcMetadata");
    if (!metadata?.id) throw new Error("Metadata provider is required");
    const profile = (await client.getQualityProfiles()).find((item) => item.name);
    if (!original.id || !profile?.name) throw new Error("Host settings and a quality profile are required");
    const name = `e2e-import-${randomUUID()}`;
    const scopes = original.oidcScopes === "openid profile" ? "openid email" : "openid profile";
    try {
      const config = mediaConfig("RADARR", {
        host_config: { oidcScopes: scopes },
        metadata: { data: [{ type: "XbmcMetadata", enable: !metadata.enable }] },
        root_folders: [E2E_ROOT_A, ...(await preservedRootFolderPaths(client))],
        import_lists: {
          data: [
            {
              name,
              type: "IMDbListImport",
              enabled: false,
              quality_profile: profile.name,
              root_folder: E2E_ROOT_A,
              fields: { list_id: "ls123456789" },
            },
          ],
        },
      });
      const first = await syncConfig(config);
      assertPipelineSucceeded(first.result, ["RADARR"]);
      expect((await client.getHostConfig()).oidcScopes).toBe(scopes);
      expect((await client.getMetadata()).find((item) => item.id === metadata.id)?.enable).toBe(!metadata.enable);
      expect((await client.getImportLists()).some((item) => item.name === name)).toBe(true);
      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["RADARR"]);
      assertDiffUpToDate(second.result, ["RADARR"]);
    } finally {
      const list = (await client.getImportLists()).find((item) => item.name === name);
      if (list?.id != null) await client.deleteImportList(String(list.id));
      await client.updateMetadata(String(metadata.id), metadata);
      await client.updateHostConfig(String(original.id), original);
    }
  });

  test("preserves Trakt credentials when updating a smart list", async () => {
    const major = Number((await client.getSystemStatus()).version?.split(".")[0]);
    if (major < 7) return;
    const name = `e2e-trakt-${randomUUID()}`;
    const profile = (await client.getQualityProfiles()).find((item) => item.name);
    if (!profile?.name) throw new Error("A quality profile is required for the import-list fixture");
    const existingRoots = await preservedRootFolderPaths(client);
    const config = (slug: string, credentials: boolean) =>
      mediaConfig("RADARR", {
        root_folders: [E2E_ROOT_A, ...existingRoots],
        import_lists: {
          data: [
            {
              name,
              type: "TraktSmartListImport",
              enabled: false,
              enable_auto: false,
              quality_profile: profile.name,
              root_folder: E2E_ROOT_A,
              fields: {
                smart_list_id: slug,
                ...(credentials
                  ? { access_token: "fixture-access-token", refresh_token: "fixture-refresh-token", expires: "2099-01-01T00:00:00Z" }
                  : {}),
              },
            },
          ],
        },
      });
    try {
      const first = await syncConfig(config("first-list", true));
      assertPipelineSucceeded(first.result, ["RADARR"]);
      expect(first.result.stdout).not.toContain("fixture-access-token");
      expect(first.result.stdout).not.toContain("fixture-refresh-token");
      const updated = await syncConfig(config("second-list", false), first.workspace);
      assertPipelineSucceeded(updated.result, ["RADARR"]);
      const fields = findNamed(await client.getImportLists(), name)?.fields;
      expect(fields?.find((field) => field.name === "smartListId")?.value).toBe("second-list");
      expect(fields?.find((field) => field.name === "accessToken")?.value).toBe("fixture-access-token");
      expect(fields?.find((field) => field.name === "refreshToken")?.value).toBe("fixture-refresh-token");
      expect(updated.result.stdout).not.toContain("fixture-access-token");
      expect(updated.result.stdout).not.toContain("fixture-refresh-token");
      const stored = findNamed(await client.getImportLists(), name);
      if (stored?.id == null) throw new Error("Expected a stored Trakt list");
      await client.updateImportList(String(stored.id), {
        ...stored,
        fields: stored.fields?.map((field) => (field.name === "refreshToken" ? { ...field, value: "fixture-refreshed-token" } : field)),
      });
      const repeated = await syncConfig(config("second-list", true), first.workspace);
      assertPipelineSucceeded(repeated.result, ["RADARR"]);
      assertDiffUpToDate(repeated.result, ["RADARR"]);
      expect(findNamed(await client.getImportLists(), name)?.fields?.find((field) => field.name === "refreshToken")?.value).toBe(
        "fixture-refreshed-token",
      );
    } finally {
      const list = findNamed(await client.getImportLists(), name);
      if (list?.id != null) await client.deleteImportList(String(list.id));
    }
  });

  test("rejects an invalid list before writing any import lists", async () => {
    const name = `e2e-import-${randomUUID()}`;
    const profile = (await client.getQualityProfiles()).find((item) => item.name);
    if (!profile?.name) throw new Error("A quality profile is required for the import-list fixture");
    const config = mediaConfig(
      "RADARR",
      {
        custom_formats: cfAssignBlock(),
        root_folders: [E2E_ROOT_A, ...(await preservedRootFolderPaths(client))],
        import_lists: {
          data: [
            {
              name,
              type: "IMDbListImport",
              enabled: false,
              quality_profile: profile.name,
              root_folder: E2E_ROOT_A,
              fields: { list_id: "ls123456789" },
            },
            {
              name: `${name}-invalid`,
              type: "IMDbListImport",
              enabled: false,
              quality_profile: profile.name,
              root_folder: E2E_ROOT_A,
              fields: { unknown_field: "invalid" },
            },
          ],
        },
      },
      { customFormatDefinitions: [e2eCustomFormatDefinition()] },
    );
    try {
      const result = await syncConfig(config);
      expect(result.result.exitCode).not.toBe(0);
      expect(result.result.stderr).toContain("unknown field");
      expect(findNamed(await client.getImportLists(), name)).toBeUndefined();
      expect(findNamed(await client.getCustomFormats(), "e2e-rt")).toBeUndefined();
    } finally {
      const list = findNamed(await client.getImportLists(), name);
      if (list?.id != null) await client.deleteImportList(String(list.id));
    }
  });

  test("dry-runs an import list referencing a root folder created in the same run", async () => {
    const profile = (await client.getQualityProfiles()).find((item) => item.name);
    if (!profile?.name) throw new Error("A quality profile is required for the import-list fixture");
    const root = `/data/dry-run-${randomUUID()}`;
    const name = `e2e-import-${randomUUID()}`;
    const result = await syncConfig(
      mediaConfig("RADARR", {
        root_folders: [root, ...(await preservedRootFolderPaths(client))],
        import_lists: {
          data: [
            {
              name,
              type: "IMDbListImport",
              enabled: false,
              quality_profile: profile.name,
              root_folder: root,
              fields: { list_id: "ls123456789" },
            },
          ],
        },
      }),
      undefined,
      { dryRun: true },
    );
    assertPipelineSucceeded(result.result, ["RADARR"]);
    expect((await client.getImportLists()).some((list) => list.name === name)).toBe(false);
    expect((await client.getRootfolders()).some((folder) => folder.path === root)).toBe(false);
  });

  test("creates an import list using a profile and root folder from the same run", async () => {
    const name = `e2e-import-${randomUUID()}`;
    const profileName = `e2e-qp-${randomUUID()}`;
    try {
      const result = await syncConfig(
        mediaConfig("RADARR", {
          root_folders: [E2E_ROOT_A, ...(await preservedRootFolderPaths(client))],
          quality_profiles: [{ ...qualityProfile(), name: profileName }],
          import_lists: {
            data: [
              {
                name,
                type: "IMDbListImport",
                enabled: false,
                quality_profile: profileName,
                root_folder: E2E_ROOT_A,
                fields: { list_id: "ls123456789" },
              },
            ],
          },
        }),
      );
      assertPipelineSucceeded(result.result, ["RADARR"]);
      const profile = (await client.getQualityProfiles()).find((item) => item.name === profileName);
      expect(profile?.id).toBeDefined();
      expect((await client.getImportLists()).find((item) => item.name === name)?.qualityProfileId).toBe(profile?.id);
    } finally {
      const list = (await client.getImportLists()).find((item) => item.name === name);
      if (list?.id != null) await client.deleteImportList(String(list.id));
      const profile = (await client.getQualityProfiles()).find((item) => item.name === profileName);
      if (profile?.id != null) await client.deleteQualityProfile(String(profile.id));
    }
  });

  test("creates and updates a disabled schema-based import list", async () => {
    const name = `e2e-import-${randomUUID()}`;
    const tagName = `e2e-import-tag-${randomUUID()}`;
    const originalTags = await client.getTags();
    const profile = (await client.getQualityProfiles()).find((item) => item.id != null && item.name);
    if (!profile?.name) throw new Error("A quality profile is required for the import-list fixture");
    const headers = { "X-Api-Key": apiKey };
    const getLists = async (): Promise<
      Array<{
        id?: number;
        name?: string;
        qualityProfileId?: number;
        rootFolderPath?: string;
        tags?: number[];
        fields?: Array<{ name?: string; value?: unknown }>;
      }>
    > => {
      const response = await fetch(`${baseUrl}/api/v3/importlist`, { headers });
      if (!response.ok) throw new Error(`Failed to load import lists: ${response.status}`);
      return response.json();
    };
    try {
      const preserved = await preservedRootFolderPaths(client);
      const existingNames = nonE2eNames(await getLists());
      const config = (listId: string) =>
        mediaConfig("RADARR", {
          root_folders: [E2E_ROOT_A, ...preserved],
          delete_unmanaged_tags: { enabled: true, ignore: originalTags.flatMap((tag) => (tag.label ? [tag.label] : [])) },
          import_lists: {
            data: [
              {
                name,
                type: "IMDbListImport",
                enabled: false,
                enable_auto: false,
                quality_profile: profile.name,
                root_folder: E2E_ROOT_A,
                tags: [tagName],
                fields: { list_id: listId },
              },
            ],
          },
        });
      const first = await syncConfig(config("ls123456789"));
      assertPipelineSucceeded(first.result, ["RADARR"]);
      const created = findNamed(await getLists(), name);
      expect(created?.qualityProfileId).toBe(profile.id);
      expect(created?.rootFolderPath).toBe(E2E_ROOT_A);
      expect(created?.fields?.find((field) => field.name === "listId")?.value).toBe("ls123456789");
      const tag = (await client.getTags()).find((item) => item.label === tagName);
      expect(tag?.id).toBeDefined();
      expect(created?.tags).toContain(tag?.id);
      const second = await syncConfig(config("ls123456789"), first.workspace);
      assertPipelineSucceeded(second.result, ["RADARR"]);
      assertDiffUpToDate(second.result, ["RADARR"]);
      const changed = await syncConfig(config("ls987654321"), first.workspace);
      assertPipelineSucceeded(changed.result, ["RADARR"]);
      expect(findNamed(await getLists(), name)?.fields?.find((field) => field.name === "listId")?.value).toBe("ls987654321");
      const removed = await syncConfig(
        mediaConfig("RADARR", { import_lists: { data: [], delete_unmanaged: { enabled: true, ignore: existingNames } } }),
        first.workspace,
      );
      assertPipelineSucceeded(removed.result, ["RADARR"]);
      expect(findNamed(await getLists(), name)).toBeUndefined();
    } finally {
      const list = findNamed(await getLists(), name);
      if (list?.id != null) await fetch(`${baseUrl}/api/v3/importlist/${list.id}`, { method: "DELETE", headers });
      const tag = (await client.getTags()).find((item) => item.label === tagName);
      if (tag?.id != null) await client.deleteTag(String(tag.id));
    }
  });

  test("syncs Radarr import-list monitor, minimum availability, and list sync level", async () => {
    const name = `e2e-import-${randomUUID()}`;
    const profile = (await client.getQualityProfiles()).find((item) => item.id != null && item.name);
    if (!profile?.name) throw new Error("A quality profile is required for the import-list fixture");
    const originalConfig = await client.getImportListConfig();
    if (originalConfig.id == null) throw new Error("Import list config is required");
    const targetLevel = originalConfig.listSyncLevel === "removeAndKeep" ? "keepAndUnmonitor" : "removeAndKeep";
    const driftedLevel = targetLevel === "removeAndKeep" ? "logOnly" : "removeAndKeep";
    try {
      const preserved = await preservedRootFolderPaths(client);
      const config = mediaConfig("RADARR", {
        root_folders: [E2E_ROOT_A, ...preserved],
        import_lists: {
          config: { list_sync_level: targetLevel },
          data: [
            {
              name,
              type: "IMDbListImport",
              enabled: false,
              enable_auto: false,
              monitor: "movieOnly",
              minimum_availability: "released",
              quality_profile: profile.name,
              root_folder: E2E_ROOT_A,
              fields: { list_id: "ls123456789" },
            },
          ],
        },
      });
      const dryRun = await syncConfig(config, undefined, { dryRun: true });
      assertPipelineSucceeded(dryRun.result, ["RADARR"]);
      expect(findNamed(await client.getImportLists(), name)).toBeUndefined();
      expect((await client.getImportListConfig()).listSyncLevel).toBe(originalConfig.listSyncLevel);

      const first = await syncConfig(config, dryRun.workspace);
      assertPipelineSucceeded(first.result, ["RADARR"]);
      const created = findNamed(await client.getImportLists(), name);
      expect(created?.monitor).toBe(MonitorTypes.MovieOnly);
      expect(created?.minimumAvailability).toBe(MovieStatusType.Released);
      expect((await client.getImportListConfig()).listSyncLevel).toBe(targetLevel);

      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["RADARR"]);
      assertDiffUpToDate(second.result, ["RADARR"]);

      if (created?.id == null) throw new Error("Expected created import list to have an id");
      await client.updateImportList(String(created.id), {
        ...created,
        monitor: MonitorTypes.MovieAndCollection,
        minimumAvailability: MovieStatusType.Announced,
      });
      await client.updateImportListConfig(String(originalConfig.id), { ...originalConfig, listSyncLevel: driftedLevel });

      const repaired = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(repaired.result, ["RADARR"]);
      const afterRepair = findNamed(await client.getImportLists(), name);
      expect(afterRepair?.monitor).toBe(MonitorTypes.MovieOnly);
      expect(afterRepair?.minimumAvailability).toBe(MovieStatusType.Released);
      expect((await client.getImportListConfig()).listSyncLevel).toBe(targetLevel);

      const third = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(third.result, ["RADARR"]);
      assertDiffUpToDate(third.result, ["RADARR"]);
    } finally {
      await teardown(
        async () => {
          const list = findNamed(await client.getImportLists(), name);
          if (list?.id != null) await client.deleteImportList(String(list.id));
        },
        () => client.updateImportListConfig(String(originalConfig.id), originalConfig),
      );
    }
  });

  test("syncs metadata provider settings", async () => {
    const url = `${baseUrl}/api/v3/metadata`;
    const headers = { "X-Api-Key": apiKey, "Content-Type": "application/json" };
    const read = async (): Promise<
      Array<{ id?: number; implementation?: string; enable?: boolean; fields?: Array<{ name?: string; value?: unknown }> }>
    > => {
      const response = await fetch(url, { headers });
      if (!response.ok) throw new Error(`Failed to load metadata: ${response.status}`);
      return response.json();
    };
    const providers = await read();
    const original = providers.find((item) => item.implementation === "XbmcMetadata");
    if (!original?.id) throw new Error("Metadata provider not available");
    const existing = original.fields?.find((field) => field.name === "movieMetadata")?.value;
    if (typeof existing !== "boolean") throw new Error("Metadata field not available");
    try {
      const config = mediaConfig("RADARR", {
        metadata: { data: [{ type: "XbmcMetadata", enable: true, fields: { movie_metadata: !existing } }] },
      });
      const dryRun = await syncConfig(config, undefined, { dryRun: true });
      assertPipelineSucceeded(dryRun.result, ["RADARR"]);
      expect((await read()).find((item) => item.id === original.id)).toEqual(original);
      const invalid = await syncConfig(
        mediaConfig("RADARR", {
          metadata: {
            data: [
              { type: "XbmcMetadata", enable: true },
              { type: "missing-provider", enable: true },
            ],
          },
        }),
        dryRun.workspace,
      );
      expect(invalid.result.exitCode).not.toBe(0);
      expect((await read()).find((item) => item.id === original.id)).toEqual(original);
      const unknownField = await syncConfig(
        mediaConfig(
          "RADARR",
          { custom_formats: cfAssignBlock(), metadata: { data: [{ type: "XbmcMetadata", fields: { bad_field: true } }] } },
          { customFormatDefinitions: [e2eCustomFormatDefinition()] },
        ),
        dryRun.workspace,
      );
      expect(unknownField.result.exitCode).not.toBe(0);
      expect((await read()).find((item) => item.id === original.id)).toEqual(original);
      expect(findNamed(await client.getCustomFormats(), "e2e-rt")).toBeUndefined();
      const first = await syncConfig(config);
      assertPipelineSucceeded(first.result, ["RADARR"]);
      const current = (await read()).find((item) => item.id === original.id);
      expect(current?.enable).toBe(true);
      expect(current?.fields?.find((field) => field.name === "movieMetadata")?.value).toBe(!existing);
      expect(current?.fields?.filter((field) => field.name !== "movieMetadata")).toEqual(
        original.fields?.filter((field) => field.name !== "movieMetadata"),
      );
      expect((await read()).filter((item) => item.id !== original.id)).toEqual(providers.filter((item) => item.id !== original.id));
      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["RADARR"]);
      assertDiffUpToDate(second.result, ["RADARR"]);
      const disabled = await syncConfig(
        mediaConfig("RADARR", { metadata: { data: [{ type: "XbmcMetadata", enable: false }] } }),
        first.workspace,
      );
      assertPipelineSucceeded(disabled.result, ["RADARR"]);
      const disabledProvider = (await read()).find((item) => item.id === original.id);
      expect(disabledProvider?.enable).toBe(false);
      expect(disabledProvider?.fields?.find((field) => field.name === "movieMetadata")?.value).toBe(!existing);
    } finally {
      const response = await fetch(`${url}/${original.id}`, { method: "PUT", headers, body: JSON.stringify(original) });
      if (!response.ok) {
        // biome-ignore lint/correctness/noUnsafeFinally: restoring server state is mandatory; restoration failures must fail the test.
        throw new Error(`Failed to restore metadata: ${response.status}`);
      }
    }
  });

  test("updates existing indexer settings and preserves its credentials", async () => {
    const version = "v3";
    const url = `${baseUrl}/api/${version}/indexer`;
    const headers = { "X-Api-Key": apiKey, "Content-Type": "application/json" };
    const schemaResponse = await fetch(`${url}/schema`, { headers });
    expect(schemaResponse.ok).toBe(true);
    const schemas = await schemaResponse.json();
    const schema = schemas.find((item: { implementation?: string }) => item.implementation === "Newznab");
    if (!schema) throw new Error("Newznab indexer schema missing");
    const name = `e2e-indexer-${randomUUID()}`;
    const clientName = `e2e-download-${randomUUID()}`;
    const blackhole = blackholeFromSchema(await client.getDownloadClientSchema());
    if (!blackhole) throw new Error("Blackhole client schema missing");
    const payload = {
      ...schema,
      id: 0,
      name,
      enableRss: false,
      enableAutomaticSearch: false,
      enableInteractiveSearch: false,
      fields: schema.fields.map((field: { name: string; value: unknown }) => ({
        ...field,
        value: field.name === "baseUrl" ? "http://127.0.0.1:1" : field.name === "apiKey" ? "fixture-secret" : field.value,
      })),
    };
    const created = await fetch(`${url}?forceSave=true&skipTesting=true`, { method: "POST", headers, body: JSON.stringify(payload) });
    expect(created.ok).toBe(true);
    const saved = await created.json();
    onTestFinished(async () => {
      await teardown(
        async () => {
          const response = await fetch(`${url}/${saved.id}`, { method: "DELETE", headers });
          if (!response.ok) throw new Error(`Failed to delete test indexer: ${response.status}`);
        },
        async () => {
          const downloadClient = (await client.getDownloadClients()).find((item) => item.name === clientName);
          if (downloadClient?.id != null) await client.deleteDownloadClient(String(downloadClient.id));
        },
      );
    });
    const config = mediaConfig("RADARR", {
      download_clients: { data: [{ name: clientName, type: blackhole.type, enable: false, fields: blackhole.fields }] },
      indexer_settings: {
        data: [{ name, multi_languages: ["Hindi", "English"], fail_downloads: ["Executables"], download_client: clientName }],
      },
    });
    const dryRun = await syncConfig(config, undefined, { dryRun: true });
    assertPipelineSucceeded(dryRun.result, ["RADARR"]);
    expect((await client.getDownloadClients()).some((item) => item.name === clientName)).toBe(false);
    expect((await client.getIndexers()).find((item) => item.id === saved.id)?.downloadClientId).toBe(saved.downloadClientId);
    const first = await syncConfig(config);
    assertPipelineSucceeded(first.result, ["RADARR"]);
    const current = (await client.getIndexers()).find((item) => item.id === saved.id);
    const downloadClient = (await client.getDownloadClients()).find((item) => item.name === clientName);
    expect(downloadClient?.id).toBeDefined();
    expect(current?.downloadClientId).toBe(downloadClient?.id);
    const languages = current?.fields?.find((field) => field.name === "multiLanguages");
    const failures = current?.fields?.find((field) => field.name === "failDownloads");
    const hindi = languages?.selectOptions?.find((option) => option.name === "Hindi")?.value;
    expect(languages?.value).toEqual(expect.arrayContaining([1, hindi]));
    expect(failures?.value).toEqual([0]);
    expect(current?.fields?.find((field) => field.name === "apiKey")?.value).toBe("********");
    const second = await syncConfig(config, first.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);
  });

  test("custom formats", async () => {
    const preexisting = nonE2eNames(await client.getCustomFormats());
    const withValue = (value: string) =>
      mediaConfig("RADARR", { custom_formats: cfAssignBlock() }, { customFormatDefinitions: [e2eCustomFormatDefinition(value)] });

    const created = await syncConfig(withValue("e2e-release"));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    const afterCreate = findNamed(await client.getCustomFormats(), "e2e-rt");
    expect(afterCreate).toBeTruthy();
    expect(cfReleaseTitleValue(afterCreate)).toBe("e2e-release");
    const snap = stripVolatile(afterCreate);

    const second = await syncConfig(withValue("e2e-release"), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);
    expect(stripVolatile(findNamed(await client.getCustomFormats(), "e2e-rt"))).toEqual(snap);

    const updated = await syncConfig(withValue("e2e-release-2"), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    expect(cfReleaseTitleValue(findNamed(await client.getCustomFormats(), "e2e-rt"))).toBe("e2e-release-2");

    const deleted = await syncConfig(
      mediaConfig(
        "RADARR",
        { delete_unmanaged_custom_formats: { enabled: true, ignore: preexisting } },
        { customFormatDefinitions: [e2eCustomFormatDefinition()] },
      ),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["RADARR"]);
    expect(findNamed(await client.getCustomFormats(), "e2e-rt")).toBeUndefined();
  });

  test("quality profiles", async () => {
    const preexisting = nonE2eNames(await client.getQualityProfiles());
    const withScore = (min_format_score: number) =>
      mediaConfig(
        "RADARR",
        {
          custom_formats: [{ trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-qp", score: 10 }] }],
          quality_profiles: [qualityProfile(min_format_score)],
        },
        { customFormatDefinitions: [e2eCustomFormatDefinition()] },
      );

    const created = await syncConfig(withScore(0));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    const afterCreate = findNamed(await client.getQualityProfiles(), "e2e-qp");
    expect(afterCreate).toBeTruthy();
    expect(afterCreate?.minFormatScore ?? 0).toBe(0);
    const snap = stripVolatile(afterCreate);

    const second = await syncConfig(withScore(0), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);
    expect(stripVolatile(findNamed(await client.getQualityProfiles(), "e2e-qp"))).toEqual(snap);

    const updated = await syncConfig(withScore(5), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp")?.minFormatScore).toBe(5);

    const deleted = await syncConfig(
      mediaConfig("RADARR", {
        custom_formats: cfAssignBlock(),
        delete_unmanaged_quality_profiles: { enabled: true, ignore: preexisting },
      }),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["RADARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp")).toBeUndefined();
  });

  test("quality profile groups keep their server ids across config reorders", async () => {
    const preexisting = nonE2eNames(await client.getQualityProfiles());
    const groups = [
      { name: "HD", qualities: ["Bluray-1080p", "HDTV-1080p"] },
      { name: "Web", qualities: ["WEBDL-1080p", "WEBRip-1080p"] },
    ];
    const yaml = (reverse: boolean) =>
      mediaConfig("RADARR", {
        quality_profiles: [
          {
            name: "e2e-qp-groups",
            upgrade: { allowed: false, until_quality: "HD" },
            min_format_score: 0,
            qualities: reverse ? [...groups].reverse() : groups,
          },
        ],
      });
    const groupIds = async () => {
      const profile = findNamed(await client.getQualityProfiles(), "e2e-qp-groups");
      const ids = new Map<string, number | undefined>();

      for (const item of profile?.items ?? []) {
        if (item.name != null) {
          ids.set(item.name, item.id);
        }
      }

      return ids;
    };

    const created = await syncConfig(yaml(false));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    const initial = await groupIds();
    const hdId = initial.get("HD");
    const webId = initial.get("Web");
    expect(hdId).toBeDefined();
    expect(hdId!).toBeGreaterThanOrEqual(1000);
    expect(webId).toBeDefined();
    expect(webId).not.toBe(hdId);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")?.cutoff).toBe(hdId);

    const second = await syncConfig(yaml(false), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);

    // Reordering the groups must keep each id on its name instead of renumbering by config index.
    const reordered = await syncConfig(yaml(true), created.workspace);
    assertPipelineSucceeded(reordered.result, ["RADARR"]);
    const afterReorder = await groupIds();
    expect(afterReorder.get("HD")).toBe(hdId);
    expect(afterReorder.get("Web")).toBe(webId);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")?.cutoff).toBe(hdId);

    const third = await syncConfig(yaml(true), created.workspace);
    assertPipelineSucceeded(third.result, ["RADARR"]);
    assertDiffUpToDate(third.result, ["RADARR"]);

    const deleted = await syncConfig(
      mediaConfig("RADARR", { delete_unmanaged_quality_profiles: { enabled: true, ignore: preexisting } }),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["RADARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")).toBeUndefined();
  });

  test("quality definitions", async () => {
    const webdl = async () => (await client.getQualityDefinitions()).find((d) => d.quality?.name === "WEBDL-1080p");

    const created = await syncConfig(mediaConfig("RADARR", { quality_definition: qualityDefinition(2) }));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    // Radarr applies the bulk update asynchronously, so the first GET can still be stale.
    await waitUntil(async () => (await webdl())?.minSize === 2);
    expect((await webdl())?.maxSize).toBe(199.9);
    expect((await webdl())?.preferredSize).toBe(50);

    const second = await syncConfig(mediaConfig("RADARR", { quality_definition: qualityDefinition(2) }), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);

    const updated = await syncConfig(mediaConfig("RADARR", { quality_definition: qualityDefinition(3) }), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    await waitUntil(async () => (await webdl())?.minSize === 3);
  });

  test("media settings", async () => {
    const created = await syncConfig(mediaConfig("RADARR", e2eMediaSettings(1)));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    expect(((await client.getMediamanagement()) as { recycleBin?: string }).recycleBin).toBe("/tmp");
    expect(((await client.getNaming()) as { replaceIllegalCharacters?: boolean }).replaceIllegalCharacters).toBe(true);
    expect(((await client.getUiConfig()) as { firstDayOfWeek?: number }).firstDayOfWeek).toBe(1);

    const updated = await syncConfig(mediaConfig("RADARR", e2eMediaSettings(0)), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    expect(((await client.getUiConfig()) as { firstDayOfWeek?: number }).firstDayOfWeek).toBe(0);
    expect(((await client.getMediamanagement()) as { recycleBin?: string }).recycleBin).toBe("/tmp");

    const second = await syncConfig(mediaConfig("RADARR", e2eMediaSettings(0)), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);
  });

  test("delay profiles", async () => {
    const yaml = (usenetDelay: number, additional: boolean) =>
      mediaConfig("RADARR", { delay_profiles: delayProfiles(usenetDelay, additional) });
    const tagged = async () => (await client.getDelayProfiles()).filter((p) => Array.isArray(p.tags) && p.tags.length > 0);

    const created = await syncConfig(yaml(1, true));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    expect(defaultDelayProfile(await client.getDelayProfiles())).toBeTruthy();
    expect(await tagged()).toHaveLength(1);

    const second = await syncConfig(yaml(1, true), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);

    const updated = await syncConfig(yaml(9, true), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    expect(defaultDelayProfile(await client.getDelayProfiles())?.usenetDelay).toBe(9);
    expect((await tagged())[0]?.usenetDelay).toBe(9);

    const omitted = await syncConfig(yaml(9, false), created.workspace);
    assertPipelineSucceeded(omitted.result, ["RADARR"]);
    expect(await tagged()).toHaveLength(0);
  });

  test("release profiles", async () => {
    const yaml = (required: string[], include: boolean) =>
      mediaConfig("RADARR", {
        release_profiles: include ? [{ name: "e2e-hevc", required, ignored: ["xvid"], tags: ["e2e-release"] }] : [],
      });
    const managed = async () => (await client.getReleaseProfiles()).filter((p) => p.name === "e2e-hevc");

    const created = await syncConfig(yaml(["hevc"], true));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    expect(await managed()).toHaveLength(1);

    const second = await syncConfig(yaml(["hevc"], true), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);

    const updated = await syncConfig(yaml(["hevc", "x265"], true), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    expect((await managed())[0]?.required).toEqual(expect.arrayContaining(["hevc", "x265"]));

    const removed = await syncConfig(yaml(["hevc"], false), created.workspace);
    assertPipelineSucceeded(removed.result, ["RADARR"]);
    expect(await managed()).toHaveLength(0);
  });

  test("delay profile mapper writes the legacy payload", async () => {
    const parsed = InputConfigDelayProfileSchema.parse({
      enableUsenet: true,
      enableTorrent: true,
      preferredProtocol: "usenet",
      usenetDelay: 7,
      torrentDelay: 3,
      bypassIfHighestQuality: true,
      bypassIfAboveCustomFormatScore: false,
      minimumCustomFormatScore: 0,
    });
    const payload = new StandardDelayProfileSync(client, DownloadProtocol).mapToServer(parsed, []);
    expect(payload).not.toHaveProperty("items");

    // The default profile is not guaranteed to be id 1 on a server that already had one.
    const defaultId = defaultDelayProfile(await client.getDelayProfiles())?.id;
    expect(defaultId).toBeDefined();
    // The mapper returns the shared shape; the client wants this arr's generated resource.
    await client.updateDelayProfile(String(defaultId), payload as never);

    expect(defaultDelayProfile(await client.getDelayProfiles())).toMatchObject({
      usenetDelay: 7,
      torrentDelay: 3,
      bypassIfHighestQuality: true,
      preferredProtocol: "usenet",
    });
  });

  test("a rejected download client update fails the run", async () => {
    await expectRejectedDownloadClientUpdateFailsRun("RADARR", client, (download_clients) => mediaConfig("RADARR", { download_clients }));
  });

  test("download clients, their config and remote paths", async () => {
    const preexisting = nonE2eNames(await client.getDownloadClients());
    const preexistingPaths = (await client.getRemotePathMappings())
      .filter((p) => p.host !== "e2e-host" && p.host !== "e2e-unc")
      .map((p) => ({ host: p.host ?? "", remote_path: p.remotePath ?? "", local_path: p.localPath ?? "" }));
    const blackhole = blackholeFromSchema(await client.getDownloadClientSchema());
    expect(blackhole, "TorrentBlackhole/UsenetBlackhole schema").toBeTruthy();

    const original = !!(baseline.downloadClientConfig as { enableCompletedDownloadHandling?: boolean }).enableCompletedDownloadHandling;
    const yaml = (includeClient: boolean, includeRemote: boolean, priority: number, handling: boolean) =>
      mediaConfig("RADARR", {
        download_clients: {
          data: includeClient ? [{ name: "e2e-blackhole", type: blackhole!.type, enable: false, priority, fields: blackhole!.fields }] : [],
          delete_unmanaged: { enabled: !includeClient, ignore: preexisting },
          config: downloadClientConfigBlock(handling),
          remote_paths: includeRemote
            ? [
                ...preexistingPaths,
                { host: "e2e-host", remote_path: "/downloads", local_path: E2E_ROOT_A },
                { host: "e2e-unc", remote_path: "\\\\server\\share\\downloads", local_path: E2E_ROOT_A },
              ]
            : preexistingPaths,
          delete_unmanaged_remote_paths: true,
        },
      });
    const handlingNow = async () =>
      ((await client.getDownloadClientConfig()) as { enableCompletedDownloadHandling?: boolean }).enableCompletedDownloadHandling;

    const created = await syncConfig(yaml(true, true, 20, !original));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    const dc = findNamed(await client.getDownloadClients(), "e2e-blackhole");
    expect(dc, `e2e-blackhole did not persist\n${created.result.stdout}`).toBeTruthy();
    expect(dc?.enable).toBe(false);
    expect(dc?.priority).toBe(20);
    expect(await handlingNow()).toBe(!original);
    // *arr stores the local path with a trailing separator.
    const e2ePathMapped = async () =>
      (await client.getRemotePathMappings()).some((p) => p.host === "e2e-host" && (p.localPath ?? "").replace(/\/+$/, "") === E2E_ROOT_A);
    await waitUntil(e2ePathMapped);
    // A UNC remote path keeps a trailing `\` in *arr; the next run must still match it.
    const e2eUncPath = async () => (await client.getRemotePathMappings()).find((p) => p.host === "e2e-unc");
    await waitUntil(async () => (await e2eUncPath())?.remotePath === "\\\\server\\share\\downloads\\");
    expect((await e2eUncPath())?.remotePath).toBe("\\\\server\\share\\downloads\\");
    expect(((await e2eUncPath())?.localPath ?? "").replace(/\/+$/, "")).toBe(E2E_ROOT_A);

    const flipped = await syncConfig(yaml(true, true, 5, original), created.workspace);
    assertPipelineSucceeded(flipped.result, ["RADARR"]);
    expect(findNamed(await client.getDownloadClients(), "e2e-blackhole")?.priority).toBe(5);
    expect(await handlingNow()).toBe(original);

    const second = await syncConfig(yaml(true, true, 5, original), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);

    const droppedPath = await syncConfig(yaml(true, false, 5, original), created.workspace);
    assertPipelineSucceeded(droppedPath.result, ["RADARR"]);
    expect((await client.getRemotePathMappings()).some((p) => p.host === "e2e-host" || p.host === "e2e-unc")).toBe(false);

    const deleted = await syncConfig(yaml(false, false, 5, original), created.workspace);
    assertPipelineSucceeded(deleted.result, ["RADARR"]);
    expect(findNamed(await client.getDownloadClients(), "e2e-blackhole")).toBeUndefined();
  });

  test("update_password_on_test_fail writes a Deluge password with other changes and tests it alone", async () => {
    const delugeBaseUrl = process.env.DELUGE_BASE_URL ?? "http://127.0.0.1:18112";
    await waitUntil(async () => {
      try {
        return (await fetch(delugeBaseUrl, { signal: AbortSignal.timeout(3000) })).ok;
      } catch {
        return false;
      }
    }, 60_000);

    const schema = (await client.getDownloadClientSchema()).find((item) => item.implementation?.toLowerCase() === "deluge");
    expect(schema?.fields, "Deluge schema").toBeTruthy();
    const name = `e2e-deluge-${randomUUID()}`;
    const apiPath = "/api/v3/downloadclient";
    const query = "forceSave=true";
    const headers = { "X-Api-Key": apiKey, "Content-Type": "application/json" };
    const delugeHost = process.env.DELUGE_E2E_HOST ?? "deluge";
    const delugePassword = process.env.DELUGE_E2E_PASSWORD ?? "deluge";

    const payload = (password: string, priority: number) => ({
      ...schema,
      name,
      enable: false,
      priority,
      fields: schema!.fields!.map((field) => ({
        ...field,
        value:
          field.name === "host"
            ? delugeHost
            : field.name === "port"
              ? 8112
              : field.name === "useSsl"
                ? false
                : field.name === "urlBase"
                  ? ""
                  : field.name === "password"
                    ? password
                    : field.name === "movieCategory" || field.name === "movieImportedCategory"
                      ? ""
                      : field.value,
      })),
    });
    const create = async (password: string, priority: number) => {
      const response = await fetch(`${baseUrl}${apiPath}?${query}`, {
        method: "POST",
        headers,
        body: JSON.stringify(payload(password, priority)),
      });
      const body = await response.text();
      expect(response.ok, body).toBe(true);
      const created = JSON.parse(body) as { id: number };
      const enabled = await fetch(`${baseUrl}${apiPath}/${created.id}?${query}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ ...JSON.parse(body), enable: true }),
      });
      expect(enabled.ok, await enabled.text()).toBe(true);
      return created.id;
    };

    const id = await create("stale-password", 1);
    onTestFinished(async () => {
      const current = findNamed(await client.getDownloadClients(), name);
      if (current?.id != null) await client.deleteDownloadClient(String(current.id));
    });

    const yaml = (priority: number) =>
      mediaConfig("RADARR", {
        download_clients: {
          update_password_on_test_fail: true,
          data: [
            {
              name,
              type: schema!.implementation,
              enable: true,
              priority,
              fields: {
                host: delugeHost,
                port: 8112,
                use_ssl: false,
                url_base: "",
                password: delugePassword,
                movie_category: "",
              },
            },
          ],
        },
      });

    const withChange = await syncConfig(yaml(5));
    assertPipelineSucceeded(withChange.result, ["RADARR"]);
    expect(withChange.result.stdout).not.toContain("connection test rejected");
    const saved = findNamed(await client.getDownloadClients(), name);
    expect(saved?.priority).toBe(5);
    const tested = await fetch(`${baseUrl}${apiPath}/test`, {
      method: "POST",
      headers,
      body: JSON.stringify(saved),
    });
    expect(tested.ok, await tested.text()).toBe(true);
    const second = await syncConfig(yaml(5), withChange.workspace);
    assertDiffUpToDate(second.result, ["RADARR"]);

    // Reseed the stale password at the same priority so only the password can differ.
    const current = findNamed(await client.getDownloadClients(), name);
    expect(current).toBeDefined();
    const reseed = {
      ...current!,
      fields: current!.fields?.map((field) => (field.name === "password" ? { ...field, value: "stale-password" } : field)),
    };
    const reseeded = await fetch(`${baseUrl}${apiPath}/${id}?${query}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(reseed),
    });
    expect(reseeded.ok, await reseeded.text()).toBe(true);

    const passwordOnly = await syncConfig(yaml(5), withChange.workspace);
    assertPipelineSucceeded(passwordOnly.result, ["RADARR"]);
    expect(passwordOnly.result.stdout).toContain("connection test rejected the stored secret");
    const fixed = findNamed(await client.getDownloadClients(), name);
    const retested = await fetch(`${baseUrl}${apiPath}/test`, {
      method: "POST",
      headers,
      body: JSON.stringify(fixed),
    });
    expect(retested.ok, await retested.text()).toBe(true);
    const final = await syncConfig(yaml(5), passwordOnly.workspace);
    assertDiffUpToDate(final.result, ["RADARR"]);
  });

  test("update_password_on_test_fail clears and preserves an empty Deluge password", async () => {
    const delugeBaseUrl = process.env.DELUGE_EMPTY_BASE_URL ?? "http://127.0.0.1:18113";
    await waitUntil(async () => {
      try {
        return (await fetch(delugeBaseUrl, { signal: AbortSignal.timeout(3000) })).ok;
      } catch {
        return false;
      }
    }, 60_000);

    const schema = (await client.getDownloadClientSchema()).find((item) => item.implementation?.toLowerCase() === "deluge");
    expect(schema?.fields, "Deluge schema").toBeTruthy();
    const name = `e2e-deluge-empty-${randomUUID()}`;
    const apiPath = "/api/v3/downloadclient";
    const query = "forceSave=true";
    const headers = { "X-Api-Key": apiKey, "Content-Type": "application/json" };
    const delugeHost = process.env.DELUGE_EMPTY_E2E_HOST ?? "deluge-empty";

    const payload = (password: string) => ({
      ...schema,
      name,
      enable: false,
      priority: 1,
      fields: schema!.fields!.map((field) => ({
        ...field,
        value:
          field.name === "host"
            ? delugeHost
            : field.name === "port"
              ? 8112
              : field.name === "useSsl"
                ? false
                : field.name === "urlBase"
                  ? ""
                  : field.name === "password"
                    ? password
                    : field.name === "movieCategory" || field.name === "movieImportedCategory"
                      ? ""
                      : field.value,
      })),
    });
    const create = async (password: string) => {
      const response = await fetch(`${baseUrl}${apiPath}?${query}`, { method: "POST", headers, body: JSON.stringify(payload(password)) });
      const body = await response.text();
      expect(response.ok, body).toBe(true);
      const created = JSON.parse(body) as { id: number };
      const enabled = await fetch(`${baseUrl}${apiPath}/${created.id}?${query}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ ...JSON.parse(body), enable: true }),
      });
      expect(enabled.ok, await enabled.text()).toBe(true);
      return created.id;
    };

    const id = await create("stale-password");
    onTestFinished(async () => {
      const current = findNamed(await client.getDownloadClients(), name);
      if (current?.id != null) await client.deleteDownloadClient(String(current.id));
    });

    const yaml = (password: string) =>
      mediaConfig("RADARR", {
        download_clients: {
          update_password_on_test_fail: true,
          data: [
            {
              name,
              type: schema!.implementation,
              enable: true,
              priority: 1,
              fields: { host: delugeHost, port: 8112, use_ssl: false, url_base: "", password, movie_category: "" },
            },
          ],
        },
      });

    const cleared = await syncConfig(yaml(""));
    assertPipelineSucceeded(cleared.result, ["RADARR"]);
    expect(cleared.result.stdout).toContain("connection test rejected the stored secret");
    const saved = findNamed(await client.getDownloadClients(), name);
    expect(saved?.fields?.find((field) => field.name === "password")?.value).toBe("");
    const tested = await fetch(`${baseUrl}${apiPath}/test`, {
      method: "POST",
      headers,
      body: JSON.stringify(saved),
    });
    expect(tested.ok, await tested.text()).toBe(true);
    const second = await syncConfig(yaml(""), cleared.workspace);
    assertDiffUpToDate(second.result, ["RADARR"]);

    // Reseed the empty password and configure a non-empty one: the stored empty value works,
    // so the test passes and the configured value is not written.
    const current = findNamed(await client.getDownloadClients(), name);
    expect(current).toBeDefined();
    const reseed = {
      ...current!,
      fields: current!.fields?.map((field) => (field.name === "password" ? { ...field, value: "" } : field)),
    };
    const reseeded = await fetch(`${baseUrl}${apiPath}/${id}?${query}`, {
      method: "PUT",
      headers,
      body: JSON.stringify(reseed),
    });
    expect(reseeded.ok, await reseeded.text()).toBe(true);

    const kept = await syncConfig(yaml("ignored-non-empty"), cleared.workspace);
    assertPipelineSucceeded(kept.result, ["RADARR"]);
    expect(kept.result.stdout).not.toContain("connection test rejected");
    expect(findNamed(await client.getDownloadClients(), name)?.fields?.find((field) => field.name === "password")?.value).toBe("");
    const final = await syncConfig(yaml("ignored-non-empty"), kept.workspace);
    assertDiffUpToDate(final.result, ["RADARR"]);
  });

  test("root folders", async () => {
    const preserved = await preservedRootFolderPaths(client);
    const yaml = (paths: string[]) => mediaConfig("RADARR", { root_folders: [...paths, ...preserved] });
    const pathsOf = async () => (await client.getRootfolders()).map((f) => f.path ?? "");

    const created = await syncConfig(yaml([E2E_ROOT_A, E2E_ROOT_B]));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    expect(await pathsOf()).toEqual(expect.arrayContaining([E2E_ROOT_A, E2E_ROOT_B]));

    const second = await syncConfig(yaml([E2E_ROOT_A, E2E_ROOT_B]), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);

    const deleted = await syncConfig(yaml([E2E_ROOT_A]), created.workspace);
    assertPipelineSucceeded(deleted.result, ["RADARR"]);
    expect(await pathsOf()).toContain(E2E_ROOT_A);
    expect(await pathsOf()).not.toContain(E2E_ROOT_B);
  });

  test("renamed includes are independent and clones keep their own settings", async () => {
    const keepCfs = new Set(nonE2eNames(await client.getCustomFormats()));
    // The templates create formats without the e2e- prefix, which the suite cleanup keeps.
    onTestFinished(async () => {
      for (const qp of await client.getQualityProfiles()) {
        if (qp.id != null && ["e2e-main", "e2e-kids", "e2e-clone", "e2e-trash"].includes(qp.name ?? "")) {
          await client.deleteQualityProfile(String(qp.id));
        }
      }
      for (const cf of await client.getCustomFormats()) {
        if (cf.id != null && cf.name && !keepCfs.has(cf.name)) await client.deleteCustomFormat(String(cf.id));
      }
    });
    const config = mediaConfig(
      "RADARR",
      {
        include: [
          ...["e2e-main", "e2e-kids"].flatMap((rename) => [
            { template: "radarr-quality-profile-hd-bluray-web", rename },
            { template: "radarr-custom-formats-hd-bluray-web", rename },
          ]),
          { template: "d1d67249d3890e49bc12e275d989a7e9", source: "TRASH", rename: "e2e-trash" }, // HD Bluray + WEB
        ],
        cloneQualityProfiles: [{ from: "e2e-main", to: "e2e-clone" }],
        // The clone stands before its source on purpose: its settings must win regardless of the order.
        quality_profiles: [
          { name: "e2e-clone", min_format_score: 7 },
          { name: "e2e-main", min_format_score: 3 },
        ],
        custom_formats: [
          { trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-clone", score: 50 }] },
          { trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-main", score: 10 }] },
        ],
      },
      { customFormatDefinitions: [e2eCustomFormatDefinition()] },
    );

    const created = await syncConfig(config);
    assertPipelineSucceeded(created.result, ["RADARR"]);
    assertNoErrorLogs(created.result);

    const profiles = await client.getQualityProfiles();
    const summary = (name: string) => {
      const profile = findNamed(profiles, name);
      const scores = new Map(profile?.formatItems?.map((item) => [item.name, item.score]));
      const templateScores = [...scores].filter(([format, score]) => format !== "e2e-rt" && score !== 0);
      return { min: profile?.minFormatScore, own: scores.get("e2e-rt"), templateScores: Object.fromEntries(templateScores) };
    };
    const { templateScores } = summary("e2e-main");
    expect(Object.keys(templateScores)).not.toHaveLength(0);
    expect(summary("e2e-main")).toEqual({ min: 3, own: 10, templateScores });
    expect(summary("e2e-kids")).toEqual({ min: 0, own: 0, templateScores });
    expect(summary("e2e-clone")).toEqual({ min: 7, own: 50, templateScores });
    expect(summary("e2e-trash").own).toBe(0);
    expect(Object.keys(summary("e2e-trash").templateScores)).not.toHaveLength(0);

    const second = await syncConfig(config, created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);
  });

  test("recyclarr HD Bluray + WEB template include", async () => {
    const keepCfs = new Set(nonE2eNames(await client.getCustomFormats()));
    const keepQps = new Set(nonE2eNames(await client.getQualityProfiles()));

    const run = await syncConfig(
      mediaConfig("RADARR", {
        include: [{ template: "radarr-quality-profile-hd-bluray-web" }, { template: "radarr-custom-formats-hd-bluray-web" }],
      }),
    );
    assertPipelineSucceeded(run.result, ["RADARR"]);
    assertNoErrorLogs(run.result);
    expect(findNamed(await client.getQualityProfiles(), "HD Bluray + WEB")).toBeTruthy();

    for (const qp of await client.getQualityProfiles()) {
      if (qp.id != null && qp.name && qp.name !== "Any" && !keepQps.has(qp.name)) await client.deleteQualityProfile(String(qp.id));
    }
    for (const cf of await client.getCustomFormats()) {
      if (cf.id != null && cf.name && !keepCfs.has(cf.name)) await client.deleteCustomFormat(String(cf.id));
    }
  });

  test("global indexer config", async () => {
    const yaml = (rss: number, retention: number) =>
      mediaConfig("RADARR", {
        indexer_config: {
          rss_sync_interval: rss,
          retention,
        },
      });

    const created = await syncConfig(yaml(60, 30));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    let current = await client.getIndexerConfig();
    expect(current.rssSyncInterval).toBe(60);
    expect(current.retention).toBe(30);

    const updated = await syncConfig(yaml(120, 60), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    current = await client.getIndexerConfig();
    expect(current.rssSyncInterval).toBe(120);
    expect(current.retention).toBe(60);

    const second = await syncConfig(yaml(120, 60), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);
  });

  test("notification connections", async () => {
    const preexisting = nonE2eNames(await client.getNotifications());
    const yaml = (includeNotif: boolean, onHealthIssue = false, includeHealthWarnings = false, listHealthEvent = true) =>
      mediaConfig("RADARR", {
        notifications: {
          data: includeNotif
            ? [
                {
                  name: "e2e-notification",
                  type: "CustomScript",
                  events: listHealthEvent ? { on_grab: true, on_health_issue: onHealthIssue } : { on_grab: true },
                  include_health_warnings: includeHealthWarnings,
                  fields: { path: "/data/e2e/e2e-notification.sh" },
                  tags: ["e2e-notif-tag"],
                },
              ]
            : [],
          delete_unmanaged: { enabled: true, ignore: preexisting },
        },
      });

    const created = await syncConfig(yaml(true, false, false));
    assertPipelineSucceeded(created.result, ["RADARR"]);
    let notif = findNamed(await client.getNotifications(), "e2e-notification");
    expect(notif, "e2e-notification did not persist").toBeTruthy();
    expect(notif?.onGrab).toBe(true);
    expect(notif?.onHealthIssue).toBe(false);
    expect(notif?.includeHealthWarnings).toBe(false);
    const pathField = notif?.fields?.find((f: { name?: string | null }) => f.name === "path");
    expect(pathField?.value).toBe("/data/e2e/e2e-notification.sh");
    const tag = (await client.getTags()).find((item) => item.label === "e2e-notif-tag");
    expect(tag?.id).toBeTruthy();
    expect(notif?.tags).toContain(tag?.id);

    const updated = await syncConfig(yaml(true, true, true), created.workspace);
    assertPipelineSucceeded(updated.result, ["RADARR"]);
    notif = findNamed(await client.getNotifications(), "e2e-notification");
    expect(notif?.onGrab).toBe(true);
    expect(notif?.onHealthIssue).toBe(true);
    expect(notif?.includeHealthWarnings).toBe(true);

    const omitted = await syncConfig(yaml(true, true, true, false), created.workspace);
    assertPipelineSucceeded(omitted.result, ["RADARR"]);
    notif = findNamed(await client.getNotifications(), "e2e-notification");
    expect(notif?.onGrab).toBe(true);
    expect(notif?.onHealthIssue).toBe(true);
    expect(notif?.includeHealthWarnings).toBe(true);

    const second = await syncConfig(yaml(true, true, true, false), created.workspace);
    assertPipelineSucceeded(second.result, ["RADARR"]);
    assertDiffUpToDate(second.result, ["RADARR"]);

    const deleted = await syncConfig(yaml(false, false, false), created.workspace);
    assertPipelineSucceeded(deleted.result, ["RADARR"]);
    expect(findNamed(await client.getNotifications(), "e2e-notification")).toBeUndefined();
  });

  test("a missing include deletes nothing", async () => {
    const preserved = await preservedRootFolderPaths(client);
    await expectMissingIncludeDeletesNothing("RADARR", client, {
      template: {
        quality_profiles: [qualityProfile()],
        delay_profiles: { default: delayDefault(1), additional: [{ ...delayDefault(1), order: 1, tags: ["e2e-delay"] }] },
        root_folders: [E2E_ROOT_B],
      },
      instance: { root_folders: [E2E_ROOT_A, ...preserved] },
    });
  });
});
