/**
 * Live Lidarr e2e: every configarr feature, against the Lidarr container only.
 *
 * One file per *arr, each with its own literal payloads - the YAML differs per app, and a
 * shared factory would hide that behind branches. Shared code stays in `helpers.ts`.
 */
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from "vitest";
import { LidarrClient } from "../../src/clients/lidarr-client";
import { DelayProfileLidarrSync, type LidarrDelayProfile } from "../../src/delayProfiles/delayProfileLidarr";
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
  cleanupMetadataProfilesE2e,
  defaultDelayProfile,
  expectRejectedDownloadClientUpdateFailsRun,
  findNamed,
  LEGACY_DELAY_PROFILE,
  type MediaBaseline,
  nonE2eNames,
  preservedRootFolderObjects,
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
  upgrade: { allowed: true, until_quality: "FLAC", until_score: 100 },
  min_format_score,
  qualities: [{ name: "FLAC" }],
});

const qualityDefinition = (min: number) => ({ qualities: [{ quality: "FLAC", min, preferred: 50, max: 199.9 }] });

const metadataProfile = (primary_types: string[] = ["Album"]) => ({
  name: "e2e-meta",
  primary_types,
  secondary_types: ["Studio"],
  release_statuses: ["Official"],
});

/** Lidarr replaced the enableUsenet/enableTorrent fields with protocol items (#481). */
const delayDefault = (usenetDelay: number) => ({
  items: [
    { name: "Usenet", protocol: "UsenetDownloadProtocol", allowed: true, delay: usenetDelay },
    { name: "Torrent", protocol: "TorrentDownloadProtocol", allowed: true, delay: 0 },
  ],
  bypassIfHighestQuality: true,
  bypassIfAboveCustomFormatScore: false,
  minimumCustomFormatScore: 0,
});

const delayProfiles = (usenetDelay: number, additional: boolean) => ({
  default: delayDefault(usenetDelay),
  ...(additional ? { additional: [{ ...delayDefault(usenetDelay), order: 1, tags: ["e2e-delay"] }] } : {}),
});

/** Readarr root folders are objects and need both profiles by name. */
const rootFolder = (path: string, name: string) => ({ path, name, metadata_profile: "e2e-meta", quality_profile: "e2e-qp" });

describe("lidarr (live)", () => {
  const { baseUrl, apiKey } = arrConnection("LIDARR");
  const client = new LidarrClient(baseUrl, apiKey);
  let baseline: MediaBaseline;

  beforeAll(async () => {
    await cleanupMediaE2e(client);
    await cleanupMetadataProfilesE2e(client);
    baseline = await snapshotMediaBaseline(client);
  }, 180_000);

  afterAll(async () => {
    await teardown(
      () => restoreMediaBaseline(client, baseline),
      () => cleanupMediaE2e(client),
      () => cleanupMetadataProfilesE2e(client),
    );
  });

  test("custom formats", async () => {
    const preexisting = nonE2eNames(await client.getCustomFormats());
    const withValue = (value: string) =>
      mediaConfig("LIDARR", { custom_formats: cfAssignBlock() }, { customFormatDefinitions: [e2eCustomFormatDefinition(value)] });

    const created = await syncConfig(withValue("e2e-release"));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    const afterCreate = findNamed(await client.getCustomFormats(), "e2e-rt");
    expect(afterCreate).toBeTruthy();
    expect(cfReleaseTitleValue(afterCreate)).toBe("e2e-release");
    const snap = stripVolatile(afterCreate);

    const second = await syncConfig(withValue("e2e-release"), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);
    expect(stripVolatile(findNamed(await client.getCustomFormats(), "e2e-rt"))).toEqual(snap);

    const updated = await syncConfig(withValue("e2e-release-2"), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    expect(cfReleaseTitleValue(findNamed(await client.getCustomFormats(), "e2e-rt"))).toBe("e2e-release-2");

    const deleted = await syncConfig(
      mediaConfig(
        "LIDARR",
        { delete_unmanaged_custom_formats: { enabled: true, ignore: preexisting } },
        { customFormatDefinitions: [e2eCustomFormatDefinition()] },
      ),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["LIDARR"]);
    expect(findNamed(await client.getCustomFormats(), "e2e-rt")).toBeUndefined();
  });

  test("quality profiles", async () => {
    const preexisting = nonE2eNames(await client.getQualityProfiles());
    const withScore = (min_format_score: number) =>
      mediaConfig(
        "LIDARR",
        {
          custom_formats: [{ trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-qp", score: 10 }] }],
          quality_profiles: [qualityProfile(min_format_score)],
        },
        { customFormatDefinitions: [e2eCustomFormatDefinition()] },
      );

    const created = await syncConfig(withScore(0));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    const afterCreate = findNamed(await client.getQualityProfiles(), "e2e-qp");
    expect(afterCreate).toBeTruthy();
    expect(afterCreate?.minFormatScore ?? 0).toBe(0);
    const snap = stripVolatile(afterCreate);

    const second = await syncConfig(withScore(0), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);
    expect(stripVolatile(findNamed(await client.getQualityProfiles(), "e2e-qp"))).toEqual(snap);

    const updated = await syncConfig(withScore(5), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp")?.minFormatScore).toBe(5);

    const deleted = await syncConfig(
      mediaConfig("LIDARR", {
        custom_formats: cfAssignBlock(),
        delete_unmanaged_quality_profiles: { enabled: true, ignore: preexisting },
      }),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["LIDARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp")).toBeUndefined();
  });

  test("a cloned quality profile keeps its own settings", async () => {
    const config = mediaConfig(
      "LIDARR",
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
    assertPipelineSucceeded(created.result, ["LIDARR"]);

    const profiles = await client.getQualityProfiles();
    const summary = (name: string) => {
      const profile = findNamed(profiles, name);
      return { min: profile?.minFormatScore, score: profile?.formatItems?.find((item) => item.name === "e2e-rt")?.score };
    };
    expect(summary("e2e-qp")).toEqual({ min: 3, score: 10 });
    expect(summary("e2e-clone")).toEqual({ min: 7, score: 50 });

    const second = await syncConfig(config, created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);
  });

  test("quality profile groups keep their server ids across config reorders", async () => {
    const preexisting = nonE2eNames(await client.getQualityProfiles());
    const groups = [
      { name: "Lossless", qualities: ["FLAC", "ALAC"] },
      { name: "Lossy", qualities: ["MP3-320", "MP3-256"] },
    ];
    const yaml = (reverse: boolean) =>
      mediaConfig("LIDARR", {
        quality_profiles: [
          {
            name: "e2e-qp-groups",
            upgrade: { allowed: false, until_quality: "Lossless" },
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
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    const initial = await groupIds();
    const losslessId = initial.get("Lossless");
    const lossyId = initial.get("Lossy");
    expect(losslessId).toBeDefined();
    expect(losslessId!).toBeGreaterThanOrEqual(1000);
    expect(lossyId).toBeDefined();
    expect(lossyId).not.toBe(losslessId);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")?.cutoff).toBe(losslessId);

    const second = await syncConfig(yaml(false), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    // Reordering the groups must keep each id on its name instead of renumbering by config index.
    const reordered = await syncConfig(yaml(true), created.workspace);
    assertPipelineSucceeded(reordered.result, ["LIDARR"]);
    const afterReorder = await groupIds();
    expect(afterReorder.get("Lossless")).toBe(losslessId);
    expect(afterReorder.get("Lossy")).toBe(lossyId);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")?.cutoff).toBe(losslessId);

    const third = await syncConfig(yaml(true), created.workspace);
    assertPipelineSucceeded(third.result, ["LIDARR"]);
    assertDiffUpToDate(third.result, ["LIDARR"]);

    const deleted = await syncConfig(
      mediaConfig("LIDARR", { delete_unmanaged_quality_profiles: { enabled: true, ignore: preexisting } }),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["LIDARR"]);
    expect(findNamed(await client.getQualityProfiles(), "e2e-qp-groups")).toBeUndefined();
  });

  test("quality definitions", async () => {
    const flac = async () => (await client.getQualityDefinitions()).find((d) => d.quality?.name === "FLAC");

    const created = await syncConfig(mediaConfig("LIDARR", { quality_definition: qualityDefinition(2) }));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    // Lidarr applies the bulk update asynchronously, so the first GET can still be stale.
    await waitUntil(async () => (await flac())?.minSize === 2);
    expect((await flac())?.maxSize).toBe(199.9);
    expect((await flac())?.preferredSize).toBe(50);

    const second = await syncConfig(mediaConfig("LIDARR", { quality_definition: qualityDefinition(2) }), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    const updated = await syncConfig(mediaConfig("LIDARR", { quality_definition: qualityDefinition(3) }), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    await waitUntil(async () => (await flac())?.minSize === 3);
  });

  test("media settings", async () => {
    const created = await syncConfig(mediaConfig("LIDARR", e2eMediaSettings(1)));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    expect(((await client.getMediamanagement()) as { recycleBin?: string }).recycleBin).toBe("/tmp");
    expect(((await client.getNaming()) as { replaceIllegalCharacters?: boolean }).replaceIllegalCharacters).toBe(true);
    expect(((await client.getUiConfig()) as { firstDayOfWeek?: number }).firstDayOfWeek).toBe(1);

    const updated = await syncConfig(mediaConfig("LIDARR", e2eMediaSettings(0)), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    expect(((await client.getUiConfig()) as { firstDayOfWeek?: number }).firstDayOfWeek).toBe(0);
    expect(((await client.getMediamanagement()) as { recycleBin?: string }).recycleBin).toBe("/tmp");

    const second = await syncConfig(mediaConfig("LIDARR", e2eMediaSettings(0)), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);
  });

  test("delay profiles", async () => {
    const yaml = (usenetDelay: number, additional: boolean) =>
      mediaConfig("LIDARR", { delay_profiles: delayProfiles(usenetDelay, additional) });
    const tagged = async () => (await client.getDelayProfiles()).filter((p) => Array.isArray(p.tags) && p.tags.length > 0);

    const created = await syncConfig(yaml(1, true));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    expect(defaultDelayProfile(await client.getDelayProfiles())).toBeTruthy();
    expect(await tagged()).toHaveLength(1);

    const second = await syncConfig(yaml(1, true), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    const updated = await syncConfig(yaml(9, true), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    const usenetDelayOf = (profile: LidarrDelayProfile | undefined) => profile?.items?.find((i) => i.name === "Usenet")?.delay;
    const profiles = (await client.getDelayProfiles()) as LidarrDelayProfile[];
    expect(usenetDelayOf(defaultDelayProfile(profiles))).toBe(9);
    expect(usenetDelayOf(profiles.find((p) => Array.isArray(p.tags) && p.tags.length > 0))).toBe(9);

    const omitted = await syncConfig(yaml(9, false), created.workspace);
    assertPipelineSucceeded(omitted.result, ["LIDARR"]);
    expect(await tagged()).toHaveLength(0);
  });

  test("release profiles", async () => {
    const yaml = (required: string[], include: boolean) =>
      mediaConfig("LIDARR", {
        release_profiles: include ? [{ required, ignored: ["xvid"], tags: ["e2e-release"] }] : [],
      });
    const managed = async () => {
      const tag = (await client.getTags()).find((t) => t.label === "e2e-release");
      return (await client.getReleaseProfiles()).filter((p) => tag?.id != null && p.tags?.includes(tag.id));
    };

    const created = await syncConfig(yaml(["hevc"], true));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    expect(await managed()).toHaveLength(1);

    const second = await syncConfig(yaml(["hevc"], true), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    const updated = await syncConfig(yaml(["hevc", "x265"], true), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    expect((await managed())[0]?.required).toEqual(expect.arrayContaining(["hevc", "x265"]));

    const removed = await syncConfig(yaml(["hevc"], false), created.workspace);
    assertPipelineSucceeded(removed.result, ["LIDARR"]);
    expect(await managed()).toHaveLength(0);
  });

  test("delay profile mapper writes items[] and Lidarr rejects the legacy payload (#481)", async () => {
    // The default profile is not guaranteed to be id 1 on a server that already had one.
    const defaultId = defaultDelayProfile(await client.getDelayProfiles())?.id;
    expect(defaultId).toBeDefined();
    // Since #549 the thrown message is the *arr error body, no longer the HTTP status line.
    await expect(client.updateDelayProfile(String(defaultId), LEGACY_DELAY_PROFILE as never)).rejects.toThrow(/Items/);

    const parsed = InputConfigDelayProfileSchema.parse({
      Items: [
        { name: "Usenet", protocol: "UsenetDownloadProtocol", allowed: true, delay: 2 },
        { name: "Torrent", protocol: "TorrentDownloadProtocol", allowed: true, delay: 0 },
      ],
      bypassIfHighestQuality: true,
      bypassIfAboveCustomFormatScore: true,
      minimumCustomFormatScore: 0,
    });
    const payload = new DelayProfileLidarrSync(client).mapToServer(parsed, []);
    expect(payload).not.toHaveProperty("enableUsenet");

    await client.updateDelayProfile(String(defaultId), payload);

    const def = defaultDelayProfile((await client.getDelayProfiles()) as LidarrDelayProfile[]);
    expect(def?.items).toEqual([
      { name: "Usenet", protocol: "UsenetDownloadProtocol", allowed: true, delay: 2 },
      { name: "Torrent", protocol: "TorrentDownloadProtocol", allowed: true, delay: 0 },
    ]);
    expect(def?.bypassIfAboveCustomFormatScore).toBe(true);
  });

  test("a rejected download client update fails the run", async () => {
    await expectRejectedDownloadClientUpdateFailsRun("LIDARR", client, (download_clients) => mediaConfig("LIDARR", { download_clients }));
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
      mediaConfig("LIDARR", {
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
    assertPipelineSucceeded(created.result, ["LIDARR"]);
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
    assertPipelineSucceeded(flipped.result, ["LIDARR"]);
    expect(findNamed(await client.getDownloadClients(), "e2e-blackhole")?.priority).toBe(5);
    expect(await handlingNow()).toBe(original);

    const second = await syncConfig(yaml(true, true, 5, original), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    const droppedPath = await syncConfig(yaml(true, false, 5, original), created.workspace);
    assertPipelineSucceeded(droppedPath.result, ["LIDARR"]);
    expect((await client.getRemotePathMappings()).some((p) => p.host === "e2e-host" || p.host === "e2e-unc")).toBe(false);

    const deleted = await syncConfig(yaml(false, false, 5, original), created.workspace);
    assertPipelineSucceeded(deleted.result, ["LIDARR"]);
    expect(findNamed(await client.getDownloadClients(), "e2e-blackhole")).toBeUndefined();
  });

  // Ahead of the root-folder test: a root folder referencing e2e-meta would block its delete.
  test("metadata profiles", async () => {
    const ignore = [...new Set([...nonE2eNames(await client.getMetadataProfiles()), "None"])];

    const created = await syncConfig(mediaConfig("LIDARR", { metadata_profiles: [metadataProfile()] }));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    expect(findNamed(await client.getMetadataProfiles(), "e2e-meta")).toBeTruthy();

    const second = await syncConfig(mediaConfig("LIDARR", { metadata_profiles: [metadataProfile()] }), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    const updated = await syncConfig(mediaConfig("LIDARR", { metadata_profiles: [metadataProfile(["Album", "EP"])] }), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    const primaryTypes = findNamed(await client.getMetadataProfiles(), "e2e-meta")?.primaryAlbumTypes ?? [];
    const allowed = (name: string) => primaryTypes.some((item) => item.albumType?.name === name && item.allowed);
    expect(allowed("Album")).toBe(true);
    expect(allowed("EP")).toBe(true);

    const deleted = await syncConfig(
      mediaConfig("LIDARR", { delete_unmanaged_metadata_profiles: { enabled: true, ignore } }),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["LIDARR"]);
    expect(findNamed(await client.getMetadataProfiles(), "e2e-meta")).toBeUndefined();
  });

  test("root folders", async () => {
    const preserved = await preservedRootFolderObjects(client);
    const yaml = (folders: Record<string, unknown>[]) =>
      mediaConfig("LIDARR", {
        quality_profiles: [qualityProfile()],
        metadata_profiles: [metadataProfile()],
        root_folders: [...folders, ...preserved],
      });
    const pathsOf = async () => (await client.getRootfolders()).map((f) => f.path ?? "");

    const created = await syncConfig(
      yaml([{ ...rootFolder(E2E_ROOT_A, "e2e-root"), tags: ["e2e-release"] }, rootFolder(E2E_ROOT_B, "e2e-root-b")]),
    );
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    expect(await pathsOf()).toEqual(expect.arrayContaining([E2E_ROOT_A, E2E_ROOT_B]));

    const second = await syncConfig(
      yaml([{ ...rootFolder(E2E_ROOT_A, "e2e-root"), tags: ["e2e-release"] }, rootFolder(E2E_ROOT_B, "e2e-root-b")]),
      created.workspace,
    );
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    const tagChanged = await syncConfig(
      yaml([{ ...rootFolder(E2E_ROOT_A, "e2e-root"), tags: ["e2e-release-excluded"] }, rootFolder(E2E_ROOT_B, "e2e-root-b")]),
      created.workspace,
    );
    assertPipelineSucceeded(tagChanged.result, ["LIDARR"]);
    const newTag = (await client.getTags()).find((tag) => tag.label === "e2e-release-excluded");
    expect((await client.getRootfolders()).find((folder) => folder.path === E2E_ROOT_A)?.defaultTags).toEqual([newTag?.id]);

    const renamed = await syncConfig(
      yaml([{ ...rootFolder(E2E_ROOT_A, "e2e-root-renamed"), tags: ["e2e-release-excluded"] }, rootFolder(E2E_ROOT_B, "e2e-root-b")]),
      created.workspace,
    );
    assertPipelineSucceeded(renamed.result, ["LIDARR"]);
    expect((await client.getRootfolders()).find((f) => f.path === E2E_ROOT_A)?.name).toBe("e2e-root-renamed");

    const deleted = await syncConfig(
      yaml([{ ...rootFolder(E2E_ROOT_A, "e2e-root-renamed"), tags: ["e2e-release-excluded"] }]),
      created.workspace,
    );
    assertPipelineSucceeded(deleted.result, ["LIDARR"]);
    expect(await pathsOf()).toContain(E2E_ROOT_A);
    expect(await pathsOf()).not.toContain(E2E_ROOT_B);
  });

  test("global indexer config", async () => {
    const yaml = (rss: number, retention: number) =>
      mediaConfig("LIDARR", {
        indexer_config: {
          rss_sync_interval: rss,
          retention,
        },
      });

    const created = await syncConfig(yaml(60, 30));
    assertPipelineSucceeded(created.result, ["LIDARR"]);
    let current = await client.getIndexerConfig();
    expect(current.rssSyncInterval).toBe(60);
    expect(current.retention).toBe(30);

    const updated = await syncConfig(yaml(120, 60), created.workspace);
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    current = await client.getIndexerConfig();
    expect(current.rssSyncInterval).toBe(120);
    expect(current.retention).toBe(60);

    const second = await syncConfig(yaml(120, 60), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);
  });

  test("notification connections", async () => {
    const preexisting = nonE2eNames(await client.getNotifications());
    const yaml = (includeNotif: boolean, onHealthIssue = false, includeHealthWarnings = false, listHealthEvent = true) =>
      mediaConfig("LIDARR", {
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
    assertPipelineSucceeded(created.result, ["LIDARR"]);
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
    assertPipelineSucceeded(updated.result, ["LIDARR"]);
    notif = findNamed(await client.getNotifications(), "e2e-notification");
    expect(notif?.onGrab).toBe(true);
    expect(notif?.onHealthIssue).toBe(true);
    expect(notif?.includeHealthWarnings).toBe(true);

    const omitted = await syncConfig(yaml(true, true, true, false), created.workspace);
    assertPipelineSucceeded(omitted.result, ["LIDARR"]);
    notif = findNamed(await client.getNotifications(), "e2e-notification");
    expect(notif?.onGrab).toBe(true);
    expect(notif?.onHealthIssue).toBe(true);
    expect(notif?.includeHealthWarnings).toBe(true);

    const second = await syncConfig(yaml(true, true, true, false), created.workspace);
    assertPipelineSucceeded(second.result, ["LIDARR"]);
    assertDiffUpToDate(second.result, ["LIDARR"]);

    const deleted = await syncConfig(yaml(false, false, false), created.workspace);
    assertPipelineSucceeded(deleted.result, ["LIDARR"]);
    expect(findNamed(await client.getNotifications(), "e2e-notification")).toBeUndefined();
  });

  test("syncs the backup policy and stays idempotent", async () => {
    const original = await client.getHostConfig();
    const backup_interval = original.backupInterval === 7 ? 1 : 7;
    const backup_retention = original.backupRetention === 28 ? 7 : 28;
    const backup_folder = original.backupFolder === "Backups-e2e" ? "Backups" : "Backups-e2e";
    try {
      const config = mediaConfig("LIDARR", { host_config: { backup_folder, backup_interval, backup_retention } });
      const first = await syncConfig(config);
      assertPipelineSucceeded(first.result, ["LIDARR"]);
      const updated = await client.getHostConfig();
      expect(updated.backupInterval).toBe(backup_interval);
      expect(updated.backupRetention).toBe(backup_retention);
      expect(updated.backupFolder).toBe(backup_folder);
      const second = await syncConfig(config, first.workspace);
      assertPipelineSucceeded(second.result, ["LIDARR"]);
      assertDiffUpToDate(second.result, ["LIDARR"]);
    } finally {
      await client.updateHostConfig(String(original.id), original);
    }
  });

  test("a missing include deletes nothing", async () => {
    const preserved = await preservedRootFolderObjects(client);
    const ignore = [...new Set([...nonE2eNames(await client.getMetadataProfiles()), "None"])];
    await expectMissingIncludeDeletesNothing("LIDARR", client, {
      template: {
        quality_profiles: [qualityProfile()],
        metadata_profiles: [metadataProfile()],
        delay_profiles: { default: delayDefault(1), additional: [{ ...delayDefault(1), order: 1, tags: ["e2e-delay"] }] },
        root_folders: [rootFolder(E2E_ROOT_B, "e2e-root-b")],
      },
      instance: {
        root_folders: [rootFolder(E2E_ROOT_A, "e2e-root"), ...preserved],
        delete_unmanaged_metadata_profiles: { enabled: true, ignore },
      },
      extraNames: async () => (await client.getMetadataProfiles()).map((profile) => profile.name ?? ""),
    });
  });
});
