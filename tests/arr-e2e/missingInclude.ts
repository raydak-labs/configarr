import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, onTestFinished } from "vitest";
import { stringify } from "yaml";
import type { MediaArrType } from "../../src/types/common.types";
import { E2E_ROOT_A, e2eCustomFormatDefinition, mediaConfig } from "./config";
import {
  assertDiffUpToDate,
  assertPipelineSucceeded,
  blackholeFromSchema,
  cleanupMediaE2e,
  type MediaArrClient,
  nonE2eLabels,
  nonE2eNames,
  syncConfig,
  waitUntil,
} from "./helpers";

const BASE_RELEASE = "e2e-include-base";
const EXTRA_RELEASE = "e2e-include-extra";

/** Serves YAML templates on a local port. While `down`, `/extra.yml` answers 503 like an unavailable host. */
async function startTemplateServer(templates: Record<string, unknown>): Promise<{ url: string; setDown: (down: boolean) => void }> {
  let down = false;
  const server = createServer((request, response) => {
    const path = request.url ?? "";
    if (down && path === "/extra.yml") {
      // Retry at once: the retries themselves are not under test.
      response.writeHead(503, { "Retry-After": "0" }).end();
    } else {
      response.end(stringify(templates[path]));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    setDown: (value) => {
      down = value;
    },
  };
}

/**
 * `/extra.yml` supplies one resource per cleanup, then becomes unavailable. Nothing may disappear, while the
 * release profile of the still available `/base.yml` gets created. The next complete run cleans up again.
 */
export async function expectMissingIncludeDeletesNothing(
  kind: MediaArrType,
  client: MediaArrClient,
  app: {
    /** Template content that differs per *arr: `quality_profiles` with `e2e-qp`, `delay_profiles`, `root_folders`, ... */
    template: Record<string, unknown> & { delay_profiles: { default: unknown; additional: unknown[] } };
    /** Instance settings that differ per *arr. `root_folders` has to list the folders that must stay. */
    instance: Record<string, unknown> & { root_folders: unknown[] };
    /** Names of resources only this *arr has. */
    extraNames?: () => Promise<string[]>;
  },
): Promise<void> {
  // Leftovers of earlier tests would be deleted by the first run, or block it while in use.
  await cleanupMediaE2e(client);
  onTestFinished(() => cleanupMediaE2e(client));

  const blackhole = blackholeFromSchema(await client.getDownloadClientSchema());
  expect(blackhole, "TorrentBlackhole/UsenetBlackhole schema").toBeTruthy();
  // A mapping of its own: a non-empty list deletes unlisted mappings without an opt-in.
  const ownPath = { host: "e2e-own-host", remote_path: "/downloads", local_path: E2E_ROOT_A };
  const serverPaths = (await client.getRemotePathMappings()).map((mapping) => ({
    host: mapping.host ?? "",
    remote_path: mapping.remotePath ?? "",
    local_path: mapping.localPath ?? "",
  }));

  const templates = await startTemplateServer({
    "/base.yml": {
      delay_profiles: { default: app.template.delay_profiles.default },
      release_profiles: [{ required: [BASE_RELEASE], tags: ["e2e-release"] }],
    },
    "/extra.yml": {
      customFormatDefinitions: [e2eCustomFormatDefinition()],
      custom_formats: [{ trash_ids: ["e2e-rt"], assign_scores_to: [{ name: "e2e-qp", score: 10 }] }],
      release_profiles: [{ required: [EXTRA_RELEASE], tags: ["e2e-release"] }],
      tags: ["e2e-include-tag"],
      download_clients: {
        data: [{ name: "e2e-blackhole", type: blackhole!.type, enable: false, fields: blackhole!.fields }],
        remote_paths: [{ host: "e2e-host", remote_path: "/downloads", local_path: E2E_ROOT_A }],
      },
      notifications: {
        data: [
          { name: "e2e-notification", type: "CustomScript", events: { on_grab: true }, fields: { path: "/data/e2e/e2e-notification.sh" } },
        ],
      },
      ...app.template,
    },
  });

  const cleanup = (ignore: string[]) => ({ enabled: true, ignore });
  const config = mediaConfig(kind, {
    include: [{ template: `${templates.url}/base.yml` }, { template: `${templates.url}/extra.yml` }],
    delete_unmanaged_custom_formats: cleanup(nonE2eNames(await client.getCustomFormats())),
    delete_unmanaged_quality_profiles: cleanup(nonE2eNames(await client.getQualityProfiles())),
    delete_unmanaged_tags: cleanup(nonE2eLabels(await client.getTags())),
    download_clients: {
      delete_unmanaged: cleanup(nonE2eNames(await client.getDownloadClients())),
      remote_paths: [...serverPaths, ownPath],
      delete_unmanaged_remote_paths: true,
    },
    notifications: { delete_unmanaged: cleanup(nonE2eNames(await client.getNotifications())) },
    ...app.instance,
  });

  const releases = async () => (await client.getReleaseProfiles()).map((profile) => String(profile.required)).sort();
  const others = async () => ({
    customFormats: (await client.getCustomFormats()).map((item) => item.name).sort(),
    qualityProfiles: (await client.getQualityProfiles()).map((item) => item.name).sort(),
    rootFolders: (await client.getRootfolders()).map((item) => item.path).sort(),
    delayProfiles: (await client.getDelayProfiles()).map((item) => item.id).sort(),
    tags: (await client.getTags()).map((item) => item.label).sort(),
    downloadClients: (await client.getDownloadClients()).map((item) => item.name).sort(),
    remotePaths: (await client.getRemotePathMappings()).map((item) => item.host).sort(),
    notifications: (await client.getNotifications()).map((item) => item.name).sort(),
    extra: (await app.extraNames?.())?.sort(),
  });

  const complete = await syncConfig(config);
  assertPipelineSucceeded(complete.result, [kind]);
  const isMapped = async (host: string) => (await client.getRemotePathMappings()).some((mapping) => mapping.host === host);
  await waitUntil(async () => (await isMapped("e2e-host")) && (await isMapped(ownPath.host)));
  const before = await others();
  expect(before).toMatchObject({
    customFormats: expect.arrayContaining(["e2e-rt"]),
    qualityProfiles: expect.arrayContaining(["e2e-qp"]),
    tags: expect.arrayContaining(["e2e-include-tag"]),
    downloadClients: expect.arrayContaining(["e2e-blackhole"]),
    remotePaths: expect.arrayContaining(["e2e-host", ownPath.host]),
    notifications: expect.arrayContaining(["e2e-notification"]),
  });
  expect(before.delayProfiles.length).toBeGreaterThan(1);
  expect(await releases()).toEqual([EXTRA_RELEASE]);

  templates.setDown(true);
  const incomplete = await syncConfig(config, complete.workspace);
  assertPipelineSucceeded(incomplete.result, [kind]);
  expect(await others()).toEqual(before);
  expect(await releases()).toEqual([BASE_RELEASE, EXTRA_RELEASE]);
  expect(incomplete.result.stdout).toContain(`Skipping all deletions for ${kind} - e2e`);

  const second = await syncConfig(config, complete.workspace);
  assertPipelineSucceeded(second.result, [kind]);
  assertDiffUpToDate(second.result, [kind]);
  expect(await others()).toEqual(before);

  templates.setDown(false);
  const recovered = await syncConfig(config, complete.workspace);
  assertPipelineSucceeded(recovered.result, [kind]);
  expect(await others()).toEqual(before);
  expect(await releases()).toEqual([EXTRA_RELEASE]);
}
