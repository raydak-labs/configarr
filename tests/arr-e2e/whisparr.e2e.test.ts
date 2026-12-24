/**
 * Live Whisparr e2e: every configarr feature, against the Whisparr container only.
 *
 * One file per *arr, each with its own literal payloads - the YAML differs per app, and a
 * shared factory would hide that behind branches. Shared code stays in `helpers.ts`.
 */
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from "vitest";
import { DownloadProtocol } from "../../src/__generated__/whisparr/data-contracts";
import { WhisparrClient } from "../../src/clients/whisparr-client";
import { StandardDelayProfileSync } from "../../src/delayProfiles/delayProfileBase";
import { InputConfigDelayProfileSchema } from "../../src/types/config.types";
import {
  arrConnection,
  cfAssignBlock,
  downloadClientConfigBlock,
  E2E_ROOT_A,
  E2E_ROOT_B,
  e2eCustomFormatDefinition,
  e2eMediaSettings,
  mediaConfig,
} from "./config";
import {
  assertDiffUpToDate,
  assertPipelineSucceeded,
  blackholeFromSchema,
  cfReleaseTitleValue,
  cleanupMediaE2e,
  defaultDelayProfile,
  expectRejectedDownloadClientUpdateFailsRun,
  findNamed,
  type MediaBaseline,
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
  upgrade: { allowed: true, until_quality: "WEBDL-1080p", until_score: 100 },
  min_format_score,
  qualities: [{ name: "WEBDL-1080p" }],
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

describe("whisparr (live)", () => {
  const { baseUrl, apiKey } = arrConnection("WHISPARR");
  const client = new WhisparrClient(baseUrl, apiKey);
  let baseline: MediaBaseline;

  beforeAll(async () => {
    await cleanupMediaE2e(client);
    baseline = await snapshotMediaBaseline(client);
  }, 180_000);

  afterAll(async () => {
    await teardown(
      () => restoreMediaBaseline(client, baseline),
      () => cleanupMediaE2e(client),
    );
  });

  test("syncs allow-listed Whisparr host settings and preserves other settings", async () => {
    const url = `${baseUrl}/api/v3/config/host`;
    const headers = { "X-Api-Key": apiKey, "Content-Type": "application/json" };
    const getHost = async (): Promise<Record<string, unknown>> => {
      const response = await fetch(url, { headers });
      if (!response.ok) throw new Error(`Failed to load host settings: ${response.status}`);
      return response.json();
    };
    const original = await getHost();
    expect(typeof original.whisparrAutoMatchOnDate).toBe("boolean");
    expect(typeof original.whisparrCorruptFileDetection).toBe("boolean");
    const desired = {
      whisparrAutoMatchOnDate: !original.whisparrAutoMatchOnDate,
      whisparrCorruptFileDetection: !original.whisparrCorruptFileDetection,
    };
    const config = mediaConfig("WHISPARR", { host_config: desired });
    try {
      const dryRun = await syncConfig(config, undefined, { dryRun: true });
      assertPipelineSucceeded(dryRun.result, ["WHISPARR"]);
      expect(await getHost()).toEqual(original);
      const first = await syncConfig(config, dryRun.workspace);
      assertPipelineSucceeded(first.result, ["WHISPARR"]);
      expect(await getHost()).toEqual({ ...original, ...desired });
      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["WHISPARR"]);
      assertDiffUpToDate(second.result, ["WHISPARR"]);
      const partial = await syncConfig(
        mediaConfig("WHISPARR", { host_config: { whisparrAutoMatchOnDate: original.whisparrAutoMatchOnDate } }),
        first.workspace,
      );
      assertPipelineSucceeded(partial.result, ["WHISPARR"]);
      const expected = { ...original, whisparrCorruptFileDetection: desired.whisparrCorruptFileDetection };
      expect(await getHost()).toEqual(expected);
      const beforeUi = await client.getUiConfig();
      const invalid = await syncConfig(
        mediaConfig("WHISPARR", {
          host_config: { authenticationMethod: "none" },
          ui_config: { firstDayOfWeek: beforeUi.firstDayOfWeek === 6 ? 5 : 6 },
        }),
        first.workspace,
      );
      expect(invalid.result.exitCode).not.toBe(0);
      expect(await getHost()).toEqual(expected);
      expect(await client.getUiConfig()).toEqual(beforeUi);
    } finally {
      const response = await fetch(`${url}/${original.id}`, { method: "PUT", headers, body: JSON.stringify(original) });
      if (!response.ok) {
        // biome-ignore lint/correctness/noUnsafeFinally: restoring server state is mandatory; restoration failures must fail the test.
        throw new Error(`Failed to restore host settings: ${response.status}`);
      }
    }
  });

  test("custom formats", async () => {
    const preexisting = nonE2eNames(await client.getCustomFormats());
    const withValue = (value: string) =>
      mediaConfig("WHISPARR", { custom_formats: cfAssignBlock() }, { customFormatDefinitions: [e2eCustomFormatDefinition(value)] });

    const created = await syncConfig(withValue("e2e-release"));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    const afterCreate = findNamed(await client.getCustomFormats(), "e2e-rt");
    expect(afterCreate).toBeTruthy();
    expect(cfReleaseTitleValue(afterCreate)).toBe("e2e-release");
    const snap = stripVolatile(afterCreate);

    const second = await syncConfig(withValue("e2e-release"), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);
    expect(stripVolatile(findNamed(await client.getCustomFormats(), "e2e-rt"))).toEqual(snap);

    const updated = await syncConfig(withValue("e2e-release-2"), created.workspace);
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    expect(cfReleaseTitleValue(findNamed(await client.getCustomFormats(), "e2e-rt"))).toBe("e2e-release-2");

    const deleted = await syncConfig(
      mediaConfig(
        "WHISPARR",
        { delete_unmanaged_custom_formats: { enabled: true, ignore: preexisting } },
        { customFormatDefinitions: [e2eCustomFormatDefinition()] },
      ),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["WHISPARR"]);
    expect(findNamed(await client.getCustomFormats(), "e2e-rt")).toBeUndefined();
  });

  test("quality profiles", async () => {
    const preexisting = nonE2eNames(await client.getQualityProfiles());
    const withScore = (min_format_score: number) =>
      mediaConfig(
        "WHISPARR",
        {
          custom_formats: [{ trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-qp", score: 10 }] }],
          quality_profiles: [qualityProfile(min_format_score)],
        },
        { customFormatDefinitions: [e2eCustomFormatDefinition()] },
      );

    const created = await syncConfig(withScore(0));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    const afterCreate = findNamed(await client.getQualityProfiles(), "e2e-qp");
    expect(afterCreate).toBeTruthy();
    expect(afterCreate?.minFormatScore ?? 0).toBe(0);
    const snap = stripVolatile(afterCreate);

    const second = await syncConfig(withScore(0), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);
    expect(stripVolatile(findNamed(await client.getQualityProfiles(), "e2e-qp"))).toEqual(snap);

    const updated = await syncConfig(withScore(5), created.workspace);
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp")?.minFormatScore).toBe(5);

    const deleted = await syncConfig(
      mediaConfig("WHISPARR", {
        custom_formats: cfAssignBlock(),
        delete_unmanaged_quality_profiles: { enabled: true, ignore: preexisting },
      }),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["WHISPARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp")).toBeUndefined();
  });

  test("a cloned quality profile keeps its own settings", async () => {
    const config = mediaConfig(
      "WHISPARR",
      {
        cloneQualityProfiles: [{ from: "e2e-qp", to: "e2e-clone" }],
        // The clone stands before its source on purpose: its settings must win regardless of the order.
        quality_profiles: [{ name: "e2e-clone", min_format_score: 7 }, qualityProfile(3)],
        custom_formats: [
          { trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-clone", score: 50 }] },
          { trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-qp", score: 10 }] },
        ],
      },
      { customFormatDefinitions: [e2eCustomFormatDefinition()] },
    );
    onTestFinished(async () => {
      for (const qp of await client.getQualityProfiles()) {
        if (qp.id != null && ["e2e-qp", "e2e-clone"].includes(qp.name ?? "")) await client.deleteQualityProfile(String(qp.id));
      }
    });

    const created = await syncConfig(config);
    assertPipelineSucceeded(created.result, ["WHISPARR"]);

    const profiles = await client.getQualityProfiles();
    const summary = (name: string) => {
      const profile = findNamed(profiles, name);
      return { min: profile?.minFormatScore, score: profile?.formatItems?.find((item) => item.name === "e2e-rt")?.score };
    };
    expect(summary("e2e-qp")).toEqual({ min: 3, score: 10 });
    expect(summary("e2e-clone")).toEqual({ min: 7, score: 50 });

    const second = await syncConfig(config, created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);
  });

  test("quality profile groups keep their server ids across config reorders", async () => {
    const preexisting = nonE2eNames(await client.getQualityProfiles());
    const groups = [
      { name: "HD", qualities: ["Bluray-1080p", "HDTV-1080p"] },
      { name: "Web", qualities: ["WEBDL-1080p", "WEBRip-1080p"] },
    ];
    const yaml = (reverse: boolean) =>
      mediaConfig("WHISPARR", {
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
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    const initial = await groupIds();
    const hdId = initial.get("HD");
    const webId = initial.get("Web");
    expect(hdId).toBeDefined();
    expect(hdId!).toBeGreaterThanOrEqual(1000);
    expect(webId).toBeDefined();
    expect(webId).not.toBe(hdId);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")?.cutoff).toBe(hdId);

    const second = await syncConfig(yaml(false), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);

    // Reordering the groups must keep each id on its name instead of renumbering by config index.
    const reordered = await syncConfig(yaml(true), created.workspace);
    assertPipelineSucceeded(reordered.result, ["WHISPARR"]);
    const afterReorder = await groupIds();
    expect(afterReorder.get("HD")).toBe(hdId);
    expect(afterReorder.get("Web")).toBe(webId);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")?.cutoff).toBe(hdId);

    const third = await syncConfig(yaml(true), created.workspace);
    assertPipelineSucceeded(third.result, ["WHISPARR"]);
    assertDiffUpToDate(third.result, ["WHISPARR"]);

    const deleted = await syncConfig(
      mediaConfig("WHISPARR", { delete_unmanaged_quality_profiles: { enabled: true, ignore: preexisting } }),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["WHISPARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")).toBeUndefined();
  });

  test("quality definitions", async () => {
    const webdl = async () => (await client.getQualityDefinitions()).find((d) => d.quality?.name === "WEBDL-1080p");

    const created = await syncConfig(mediaConfig("WHISPARR", { quality_definition: qualityDefinition(2) }));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    // Whisparr applies the bulk update asynchronously, so the first GET can still be stale.
    await waitUntil(async () => (await webdl())?.minSize === 2);
    expect((await webdl())?.maxSize).toBe(199.9);
    expect((await webdl())?.preferredSize).toBe(50);

    const second = await syncConfig(mediaConfig("WHISPARR", { quality_definition: qualityDefinition(2) }), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);

    const updated = await syncConfig(mediaConfig("WHISPARR", { quality_definition: qualityDefinition(3) }), created.workspace);
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    await waitUntil(async () => (await webdl())?.minSize === 3);
  });

  test("media settings", async () => {
    const created = await syncConfig(mediaConfig("WHISPARR", e2eMediaSettings(1)));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    expect(((await client.getMediamanagement()) as { recycleBin?: string }).recycleBin).toBe("/tmp");
    expect(((await client.getNaming()) as { replaceIllegalCharacters?: boolean }).replaceIllegalCharacters).toBe(true);
    expect(((await client.getUiConfig()) as { firstDayOfWeek?: number }).firstDayOfWeek).toBe(1);

    const updated = await syncConfig(mediaConfig("WHISPARR", e2eMediaSettings(0)), created.workspace);
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    expect(((await client.getUiConfig()) as { firstDayOfWeek?: number }).firstDayOfWeek).toBe(0);
    expect(((await client.getMediamanagement()) as { recycleBin?: string }).recycleBin).toBe("/tmp");

    const second = await syncConfig(mediaConfig("WHISPARR", e2eMediaSettings(0)), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);
  });

  test("delay profiles", async () => {
    const yaml = (usenetDelay: number, additional: boolean) =>
      mediaConfig("WHISPARR", { delay_profiles: delayProfiles(usenetDelay, additional) });
    const tagged = async () => (await client.getDelayProfiles()).filter((p) => Array.isArray(p.tags) && p.tags.length > 0);

    const created = await syncConfig(yaml(1, true));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    expect(defaultDelayProfile(await client.getDelayProfiles())).toBeTruthy();
    expect(await tagged()).toHaveLength(1);

    const second = await syncConfig(yaml(1, true), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);

    const updated = await syncConfig(yaml(9, true), created.workspace);
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    expect(defaultDelayProfile(await client.getDelayProfiles())?.usenetDelay).toBe(9);
    expect((await tagged())[0]?.usenetDelay).toBe(9);

    const omitted = await syncConfig(yaml(9, false), created.workspace);
    assertPipelineSucceeded(omitted.result, ["WHISPARR"]);
    expect(await tagged()).toHaveLength(0);
  });

  test("release profiles", async () => {
    const yaml = (required: string[], include: boolean) =>
      mediaConfig("WHISPARR", {
        release_profiles: include ? [{ name: "e2e-hevc", required, ignored: ["xvid"], tags: ["e2e-release"] }] : [],
      });
    const managed = async () => (await client.getReleaseProfiles()).filter((p) => p.name === "e2e-hevc");

    const created = await syncConfig(yaml(["hevc"], true));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    expect(await managed()).toHaveLength(1);

    const second = await syncConfig(yaml(["hevc"], true), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);

    const updated = await syncConfig(yaml(["hevc", "x265"], true), created.workspace);
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    expect((await managed())[0]?.required).toEqual(expect.arrayContaining(["hevc", "x265"]));

    const removed = await syncConfig(yaml(["hevc"], false), created.workspace);
    assertPipelineSucceeded(removed.result, ["WHISPARR"]);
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
    await expectRejectedDownloadClientUpdateFailsRun("WHISPARR", client, (download_clients) =>
      mediaConfig("WHISPARR", { download_clients }),
    );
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
      mediaConfig("WHISPARR", {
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
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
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
    assertPipelineSucceeded(flipped.result, ["WHISPARR"]);
    expect(findNamed(await client.getDownloadClients(), "e2e-blackhole")?.priority).toBe(5);
    expect(await handlingNow()).toBe(original);

    const second = await syncConfig(yaml(true, true, 5, original), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);

    const droppedPath = await syncConfig(yaml(true, false, 5, original), created.workspace);
    assertPipelineSucceeded(droppedPath.result, ["WHISPARR"]);
    expect((await client.getRemotePathMappings()).some((p) => p.host === "e2e-host" || p.host === "e2e-unc")).toBe(false);

    const deleted = await syncConfig(yaml(false, false, 5, original), created.workspace);
    assertPipelineSucceeded(deleted.result, ["WHISPARR"]);
    expect(findNamed(await client.getDownloadClients(), "e2e-blackhole")).toBeUndefined();
  });

  test("root folders", async () => {
    const preserved = await preservedRootFolderPaths(client);
    const yaml = (paths: string[]) => mediaConfig("WHISPARR", { root_folders: [...paths, ...preserved] });
    const pathsOf = async () => (await client.getRootfolders()).map((f) => f.path ?? "");

    const created = await syncConfig(yaml([E2E_ROOT_A, E2E_ROOT_B]));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    expect(await pathsOf()).toEqual(expect.arrayContaining([E2E_ROOT_A, E2E_ROOT_B]));

    const second = await syncConfig(yaml([E2E_ROOT_A, E2E_ROOT_B]), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);

    const deleted = await syncConfig(yaml([E2E_ROOT_A]), created.workspace);
    assertPipelineSucceeded(deleted.result, ["WHISPARR"]);
    expect(await pathsOf()).toContain(E2E_ROOT_A);
    expect(await pathsOf()).not.toContain(E2E_ROOT_B);
  });

  test("global indexer config", async () => {
    const yaml = (rss: number, retention: number) =>
      mediaConfig("WHISPARR", {
        indexer_config: {
          rss_sync_interval: rss,
          retention,
        },
      });

    const created = await syncConfig(yaml(60, 30));
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
    let current = await client.getIndexerConfig();
    expect(current.rssSyncInterval).toBe(60);
    expect(current.retention).toBe(30);

    const updated = await syncConfig(yaml(120, 60), created.workspace);
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    current = await client.getIndexerConfig();
    expect(current.rssSyncInterval).toBe(120);
    expect(current.retention).toBe(60);

    const second = await syncConfig(yaml(120, 60), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);
  });

  test("notification connections", async () => {
    const preexisting = nonE2eNames(await client.getNotifications());
    const yaml = (includeNotif: boolean, onHealthIssue = false, includeHealthWarnings = false, listHealthEvent = true) =>
      mediaConfig("WHISPARR", {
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
    assertPipelineSucceeded(created.result, ["WHISPARR"]);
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
    assertPipelineSucceeded(updated.result, ["WHISPARR"]);
    notif = findNamed(await client.getNotifications(), "e2e-notification");
    expect(notif?.onGrab).toBe(true);
    expect(notif?.onHealthIssue).toBe(true);
    expect(notif?.includeHealthWarnings).toBe(true);

    const omitted = await syncConfig(yaml(true, true, true, false), created.workspace);
    assertPipelineSucceeded(omitted.result, ["WHISPARR"]);
    notif = findNamed(await client.getNotifications(), "e2e-notification");
    expect(notif?.onGrab).toBe(true);
    expect(notif?.onHealthIssue).toBe(true);
    expect(notif?.includeHealthWarnings).toBe(true);

    const second = await syncConfig(yaml(true, true, true, false), created.workspace);
    assertPipelineSucceeded(second.result, ["WHISPARR"]);
    assertDiffUpToDate(second.result, ["WHISPARR"]);

    const deleted = await syncConfig(yaml(false, false, false), created.workspace);
    assertPipelineSucceeded(deleted.result, ["WHISPARR"]);
    expect(findNamed(await client.getNotifications(), "e2e-notification")).toBeUndefined();
  });

  test("syncs the backup policy and stays idempotent", async () => {
    const original = await client.getHostConfig();
    const backup_interval = original.backupInterval === 7 ? 1 : 7;
    const backup_retention = original.backupRetention === 28 ? 7 : 28;
    const backup_folder = original.backupFolder === "Backups-e2e" ? "Backups" : "Backups-e2e";
    try {
      const config = mediaConfig("WHISPARR", { host_config: { backup_folder, backup_interval, backup_retention } });
      const first = await syncConfig(config);
      assertPipelineSucceeded(first.result, ["WHISPARR"]);
      const updated = await client.getHostConfig();
      expect(updated.backupInterval).toBe(backup_interval);
      expect(updated.backupRetention).toBe(backup_retention);
      expect(updated.backupFolder).toBe(backup_folder);
      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["WHISPARR"]);
      assertDiffUpToDate(second.result, ["WHISPARR"]);
    } finally {
      await client.updateHostConfig(String(original.id), original);
    }
  });

  test("a missing include deletes nothing", async () => {
    const preserved = await preservedRootFolderPaths(client);
    await expectMissingIncludeDeletesNothing("WHISPARR", client, {
      template: {
        quality_profiles: [qualityProfile()],
        delay_profiles: { default: delayDefault(1), additional: [{ ...delayDefault(1), order: 1, tags: ["e2e-delay"] }] },
        root_folders: [E2E_ROOT_B],
      },
      instance: { root_folders: [E2E_ROOT_A, ...preserved] },
    });
  });
});
