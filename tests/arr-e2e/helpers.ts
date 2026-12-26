import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { expect, inject } from "vitest";
import type { TestProject } from "vitest/node";
import { stringify } from "yaml";
import type { ChaptarrClient } from "../../src/clients/chaptarr-client";
import type { LidarrClient } from "../../src/clients/lidarr-client";
import { ProwlarrClient } from "../../src/clients/prowlarr-client";
import type { RadarrClient } from "../../src/clients/radarr-client";
import type { ReadarrClient } from "../../src/clients/readarr-client";
import { SeerrClient } from "../../src/clients/seerr-client";
import { SonarrClient } from "../../src/clients/sonarr-client";
import type { WhisparrClient } from "../../src/clients/whisparr-client";
import type { DelayProfileShared } from "../../src/delayProfiles/delayProfile.types";
import { type ArrType, ArrTypeConst, type MediaArrType } from "../../src/types/common.types";
import { arrConnection } from "./config";
import { buildConfigarrBundles, type ConfigarrRunResult, runConfigarrInWorker, runConfigarrProcess } from "./configarrRunner";

const PROWLARR_STATUS_PATH = "/api/v1/system/status";
const SEERR_STATUS_PATH = "/api/v1/status";
const SEERR_SETTINGS_PATH = "/api/v1/settings/main";
const FLARESOLVERR_DEFAULT_BASE_URL = "http://127.0.0.1:18191";

export type MediaArrClient = SonarrClient | RadarrClient | WhisparrClient | ReadarrClient | ChaptarrClient | LidarrClient;

/** Status endpoint per *arr, for the readiness wait in `globalSetup`. */
const STATUS_PATHS: Omit<Record<MediaArrType, string>, "SONARR"> = {
  RADARR: "/api/v3/system/status",
  WHISPARR: "/api/v3/system/status",
  READARR: "/api/v1/system/status",
  CHAPTARR: "/api/v1/system/status",
  LIDARR: "/api/v1/system/status",
};

async function sonarrStatusPath(baseUrl: string, apiKey: string): Promise<string> {
  const response = await fetch(`${baseUrl}/api`, {
    headers: { "X-Api-Key": apiKey },
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error(`GET ${baseUrl}/api returned ${response.status}`);

  const apiInfo: unknown = await response.json();
  if (apiInfo === null || typeof apiInfo !== "object" || !("current" in apiInfo)) {
    throw new Error(`GET ${baseUrl}/api returned an invalid API version document`);
  }
  const version = apiInfo.current;
  if (version !== "v3" && version !== "v5") {
    throw new Error(`Unsupported Sonarr API version '${String(version)}'`);
  }
  return `/api/${version}/system/status`;
}

export async function waitForSonarrApi(baseUrl: string, apiKey: string, timeoutMs = 180_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;
  while (Date.now() < deadline) {
    let authFailure: Error | undefined;
    try {
      const statusPath = await sonarrStatusPath(baseUrl, apiKey);
      const response = await fetch(`${baseUrl}${statusPath}`, {
        headers: { "X-Api-Key": apiKey },
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) return;
      if (response.status === 401 || response.status === 403) {
        authFailure = new Error(`${baseUrl}${statusPath} returned ${response.status} (API key / auth env vars)`);
      } else {
        lastError = new Error(`HTTP ${response.status}`);
      }
    } catch (error) {
      lastError = error;
    }
    if (authFailure) throw authFailure;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(`Timed out waiting for ${baseUrl} Sonarr API: ${String(lastError)}`);
}

/**
 * `/status` is public, so it only shows Seerr is up. `/settings/main` answers 403 until
 * seed-seerr.sh has inserted the admin user, so that is the readiness check.
 */
async function waitForSeerrApi(baseUrl: string, apiKey: string, timeoutMs: number): Promise<void> {
  await waitForArrApi(baseUrl, "", SEERR_STATUS_PATH, timeoutMs);
  let lastStatus = 0;
  await waitUntil(async () => {
    const res = await fetch(`${baseUrl}${SEERR_SETTINGS_PATH}`, { headers: { "X-Api-Key": apiKey } });
    lastStatus = res.status;
    return res.ok;
  }, 60_000).catch(() => {
    throw new Error(`${baseUrl}${SEERR_SETTINGS_PATH} returned ${lastStatus}: admin user not seeded (seed-seerr.sh) or wrong API key`);
  });
}

export function createSeerrClient(): SeerrClient {
  const { baseUrl, apiKey } = arrConnection("SEERR");
  return new SeerrClient(baseUrl, apiKey);
}

/**
 * The Jellyfin stub (jellyfin-stub.mjs): `baseUrl` is how the tests reach it, `seerrUrl` how
 * Seerr does, `token` the API key it accepts.
 */
export function jellyfinStubConnection(env: Record<string, string | undefined> = process.env): {
  baseUrl: string;
  seerrUrl: string;
  token: string;
} {
  return {
    baseUrl: env.JELLYFIN_STUB_BASE_URL ?? "http://127.0.0.1:18096",
    seerrUrl: env.JELLYFIN_STUB_SEERR_URL ?? "http://jellyfin-stub:8096",
    token: env.JELLYFIN_STUB_TOKEN ?? "e2ejellyfinstubtoken",
  };
}

export type JellyfinStubRequest = { method: string; path: string; authorized: boolean };

/** Requests the stub received since the last call; each call clears its log. */
export async function takeJellyfinStubRequests(): Promise<JellyfinStubRequest[]> {
  const res = await fetch(`${jellyfinStubConnection().baseUrl}/__requests`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Jellyfin stub request log returned ${res.status}`);
  return (await res.json()) as JellyfinStubRequest[];
}

export type JellyfinStubConfig = {
  token?: string;
  systemInfo?: { Id: string; ServerName: string; Version: string };
  mediaFolders?: {
    Items: Array<{ Id: string; Name: string; Type: string; CollectionType: string }>;
    TotalRecordCount: number;
  };
  failMediaFolders?: boolean;
};

export async function configureJellyfinStub(config: JellyfinStubConfig): Promise<void> {
  const res = await fetch(`${jellyfinStubConnection().baseUrl}/__config`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(`Jellyfin stub config update returned ${res.status}`);
}

export async function resetJellyfinStub(): Promise<void> {
  const res = await fetch(`${jellyfinStubConnection().baseUrl}/__config`, { method: "DELETE" });
  if (!res.ok) throw new Error(`Jellyfin stub config reset returned ${res.status}`);
}

export function createProwlarrClient(): ProwlarrClient {
  const { baseUrl, apiKey } = arrConnection("PROWLARR");
  return new ProwlarrClient(baseUrl, apiKey);
}

export const LEGACY_DELAY_PROFILE = {
  enableUsenet: true,
  enableTorrent: true,
  preferredProtocol: "usenet" as const,
  usenetDelay: 7,
  torrentDelay: 3,
  bypassIfHighestQuality: true,
  bypassIfAboveCustomFormatScore: false,
  minimumCustomFormatScore: 0,
  tags: [] as number[],
};

export function defaultDelayProfile<T extends DelayProfileShared>(profiles: T[]): T | undefined {
  return profiles.find((p) => !p.tags?.length) ?? profiles[0];
}

export async function waitUntil(predicate: () => Promise<boolean>, timeoutMs = 15_000, intervalMs = 250): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

export async function waitForArrApi(baseUrl: string, apiKey: string, statusPath: string, timeoutMs = 180_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown;

  while (Date.now() < deadline) {
    let authFailure: Error | undefined;
    try {
      const res = await fetch(`${baseUrl}${statusPath}`, { headers: { "X-Api-Key": apiKey } });
      if (res.ok) return;
      lastError = new Error(`HTTP ${res.status}`);
      // A wrong API key never fixes itself, so fail now instead of after the full timeout.
      if (res.status === 401 || res.status === 403) {
        authFailure = new Error(`${baseUrl}${statusPath} returned ${res.status} (API key / auth env vars)`);
      }
    } catch (err) {
      lastError = err;
    }
    if (authFailure) throw authFailure;
    await new Promise((r) => setTimeout(r, 2000));
  }

  throw new Error(`Timed out waiting for ${baseUrl}${statusPath}: ${String(lastError)}`);
}

/** True as soon as one status endpoint answers, i.e. the stack exists and is booting. */
async function anyArrReachable(): Promise<boolean> {
  const probes = Object.entries(STATUS_PATHS).map(async ([kind, statusPath]) => {
    const { baseUrl, apiKey } = arrConnection(kind as MediaArrType);
    const res = await fetch(`${baseUrl}${statusPath}`, { headers: { "X-Api-Key": apiKey }, signal: AbortSignal.timeout(3000) });
    if (!res.ok && res.status !== 401 && res.status !== 403) throw new Error(`HTTP ${res.status}`);
    return true;
  });
  const sonarr = arrConnection("SONARR");
  probes.push(
    fetch(`${sonarr.baseUrl}/api`, { headers: { "X-Api-Key": sonarr.apiKey }, signal: AbortSignal.timeout(3000) }).then((res) => {
      if (!res.ok && res.status !== 401 && res.status !== 403) throw new Error(`HTTP ${res.status}`);
      return true;
    }),
  );
  const results = await Promise.allSettled(probes);
  return results.some((r) => r.status === "fulfilled");
}

export async function waitForAllArrApis(timeoutMs = 180_000): Promise<void> {
  if (!(await anyArrReachable())) {
    throw new Error(
      "No *arr container answered. Start the stack first:\n" + "  cd tests/arr-e2e && PUID=$(id -u) PGID=$(id -g) docker compose up -d",
    );
  }

  const prowlarr = arrConnection("PROWLARR");
  const flaresolverr = process.env.FLARESOLVERR_BASE_URL ?? FLARESOLVERR_DEFAULT_BASE_URL;
  await Promise.all([
    (async () => {
      const { baseUrl, apiKey } = arrConnection("SONARR");
      await waitForSonarrApi(baseUrl, apiKey, timeoutMs);
    })(),
    ...Object.entries(STATUS_PATHS).map(async ([kind, statusPath]) => {
      const { baseUrl, apiKey } = arrConnection(kind as MediaArrType);
      await waitForArrApi(baseUrl, apiKey, statusPath, timeoutMs);
    }),
    waitForArrApi(prowlarr.baseUrl, prowlarr.apiKey, PROWLARR_STATUS_PATH, timeoutMs),
    waitForArrApi(flaresolverr, "", "/", timeoutMs),
  ]);
}

/**
 * Wait for the container a vitest project owns. The project name starts with the app
 * (`chaptarr`, `radarr-v7`, ...), so only that service's URL and key select the check;
 * shared projects such as `pipeline` fall back to the whole stack.
 */
export async function waitForProjectArrApis(
  projectName: string | undefined,
  projectEnv: Record<string, string | undefined>,
  timeoutMs = 180_000,
): Promise<void> {
  const prefix = projectName?.split("-")[0]?.toUpperCase();
  const kind = ArrTypeConst.find((candidate) => candidate === prefix);
  if (kind === undefined) {
    await waitForAllArrApis(timeoutMs);
    return;
  }

  // Project env wins over the shell, so one project's exported URL never selects another's check.
  const env = { ...process.env, ...projectEnv };
  const { baseUrl, apiKey } = arrConnection(kind, env);
  if (kind === "SONARR") {
    await waitForSonarrApi(baseUrl, apiKey, timeoutMs);
    return;
  }
  if (kind === "PROWLARR") {
    // Prowlarr's fixtures depend on FlareSolverr, so its project keeps waiting for both.
    const flaresolverr = env.FLARESOLVERR_BASE_URL ?? FLARESOLVERR_DEFAULT_BASE_URL;
    await Promise.all([waitForArrApi(baseUrl, apiKey, PROWLARR_STATUS_PATH, timeoutMs), waitForArrApi(flaresolverr, "", "/", timeoutMs)]);
    return;
  }
  if (kind === "SEERR") {
    // Seerr's arr servers point at the default sonarr/radarr containers, its media server at the Jellyfin stub.
    const radarr = arrConnection("RADARR", env);
    const sonarr = arrConnection("SONARR", env);
    await Promise.all([
      waitForSeerrApi(baseUrl, apiKey, timeoutMs),
      waitForArrApi(radarr.baseUrl, radarr.apiKey, STATUS_PATHS.RADARR, timeoutMs),
      waitForSonarrApi(sonarr.baseUrl, sonarr.apiKey, timeoutMs),
      waitForArrApi(jellyfinStubConnection(env).baseUrl, "", "/__requests", timeoutMs),
    ]);
    return;
  }
  const statusPath = STATUS_PATHS[kind];
  await waitForArrApi(baseUrl, apiKey, statusPath, timeoutMs);
}

export type ConfigWorkspace = { rootPath: string; configLocation: string; repoPath: string };

declare module "vitest" {
  export interface ProvidedContext {
    /** Per-invocation temp dir holding the repo snapshot, per-project clones and config workspaces. */
    arrE2eRunRoot: string;
    /** TRaSH commit of the snapshot; pinned so configarr runs detached and never pulls. */
    arrE2eTrashRevision: string;
  }
}

/** Recyclarr + TRaSH clone kept across invocations, so only its first warm-up clones. */
const SHARED_REPO_CACHE = join(tmpdir(), "configarr-arr-e2e-repo-template");
const SHARED_REPO_LOCK = `${SHARED_REPO_CACHE}.lock`;

function runRepoSnapshot(runRoot: string): string {
  return join(runRoot, "repo-template");
}

/** Cross-process lock: parallel stages are separate vitest invocations sharing one cache. */
async function withSharedRepoLock<T>(fn: () => Promise<T>, timeoutMs = 300_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    try {
      mkdirSync(SHARED_REPO_LOCK);
      break;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${SHARED_REPO_LOCK}; remove it if no e2e run is active`);
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  try {
    return await fn();
  } finally {
    rmSync(SHARED_REPO_LOCK, { recursive: true, force: true });
  }
}

/**
 * globalSetup step. Warms the shared cache (the only git network access of the invocation), then
 * snapshots it into a per-invocation run root so a concurrent invocation's warm-up cannot change
 * files under this run. Returns the teardown that deletes the run root.
 */
export async function setupRunRepos(project: TestProject): Promise<() => void> {
  const runRoot = mkdtempSync(join(tmpdir(), "configarr-arr-e2e-run-"));
  const removeRunRoot = () => rmSync(runRoot, { recursive: true, force: true });
  try {
    await buildConfigarrBundles(runRoot);
    await withSharedRepoLock(async () => {
      const rootPath = join(runRoot, "warmup");
      mkdirSync(join(rootPath, "config"), { recursive: true });
      const configLocation = join(rootPath, "config", "config.yml");
      writeFileSync(configLocation, stringify({ telemetry: false }), "utf8");

      const result = await runConfigarrProcess(configarrEnv({ rootPath, configLocation, repoPath: SHARED_REPO_CACHE }, runRoot), runRoot);
      if (result.exitCode !== 0) {
        throw new Error(`Warming the template repos failed (${result.exitCode})\n${result.stdout}\n${result.stderr}`);
      }
      cpSync(SHARED_REPO_CACHE, runRepoSnapshot(runRoot), { recursive: true });
    });
    const trashRevision = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: join(runRepoSnapshot(runRoot), "trash-guides"),
      encoding: "utf8",
    }).trim();
    project.provide("arrE2eRunRoot", runRoot);
    project.provide("arrE2eTrashRevision", trashRevision);
  } catch (err) {
    // Vitest only calls the returned teardown, so a failed setup removes its own run root.
    removeRunRoot();
    throw err;
  }
  return removeRunRoot;
}

/** Give each project an isolated clone because checkout uses `.git/index.lock`. */
function repoRootForCurrentProject(runRoot: string): string {
  const testPath = expect.getState().testPath ?? "shared";
  const key = basename(testPath).replace(/\.e2e\.test\.ts$/, "");
  const projectName = process.env.ARR_E2E_PROJECT_NAME ?? "shared";
  const repoPath = join(runRoot, `repo-${projectName}-${key}`);
  if (!existsSync(repoPath)) {
    cpSync(runRepoSnapshot(runRoot), repoPath, { recursive: true });
  }
  return repoPath;
}

export function writeConfigWorkspace(config: unknown, reuse?: ConfigWorkspace): ConfigWorkspace {
  const runRoot = inject("arrE2eRunRoot");
  const rootPath = reuse?.rootPath ?? mkdtempSync(join(runRoot, "ws-"));
  const configDir = join(rootPath, "config");
  const repoPath = reuse?.repoPath ?? repoRootForCurrentProject(runRoot);
  mkdirSync(configDir, { recursive: true });
  const configLocation = reuse?.configLocation ?? join(configDir, "config.yml");
  writeFileSync(configLocation, stringify(withPinnedTrashRevision(config)), "utf8");
  return { rootPath, configLocation, repoPath };
}

/** A branch revision makes every configarr run `git pull`; a commit leaves HEAD detached. */
function withPinnedTrashRevision(config: unknown): unknown {
  if (config === null || typeof config !== "object" || Array.isArray(config) || "trashRevision" in config) return config;
  return { trashRevision: inject("arrE2eTrashRevision"), ...config };
}

function configarrEnv(workspace: ConfigWorkspace, runRoot = inject("arrE2eRunRoot")): Record<string, string> {
  const home = join(runRoot, "home");
  mkdirSync(home, { recursive: true });
  return {
    CONFIG_LOCATION: workspace.configLocation,
    ROOT_PATH: workspace.rootPath,
    CUSTOM_REPO_ROOT: workspace.repoPath,
    DRY_RUN: "false",
    STOP_ON_ERROR: "true",
    LOG_LEVEL: "info",
    TELEMETRY_ENABLED: "false",
    // simple-git strips GIT_CONFIG_*; an empty HOME keeps the user's git config (url rewrites,
    // credential helpers) out of the runs.
    HOME: home,
    XDG_CONFIG_HOME: home,
  };
}

export async function syncConfig(
  config: unknown,
  reuse?: ConfigWorkspace,
  options?: { dryRun?: boolean },
): Promise<{ workspace: ConfigWorkspace; result: ConfigarrRunResult }> {
  const workspace = writeConfigWorkspace(config, reuse);
  const result = await runConfigarrInWorker(
    { ...configarrEnv(workspace), ...(options?.dryRun ? { DRY_RUN: "true" } : {}) },
    inject("arrE2eRunRoot"),
  );
  return { workspace, result };
}

/** Exit code 0 plus a `(1/0/0)` summary for each instance the run was supposed to configure. */
export function assertPipelineSucceeded(result: ConfigarrRunResult, kinds: readonly ArrType[]): void {
  if (result.exitCode !== 0) {
    throw new Error(`configarr exited ${result.exitCode}\n--- stdout ---\n${result.stdout}\n--- stderr ---\n${result.stderr}`);
  }

  for (const kind of kinds) {
    const upper = kind.toUpperCase();
    const re = new RegExp(`${upper}: \\(1/0/0\\)`);
    if (!re.test(result.stdout)) {
      throw new Error(`Missing success summary for ${upper} in:\n${result.stdout}`);
    }
  }

  if (/Stopping further execution because 'STOP_ON_ERROR'/.test(result.stdout + result.stderr)) {
    throw new Error("STOP_ON_ERROR triggered during pipeline");
  }
}

export function assertNoErrorLogs(result: ConfigarrRunResult): void {
  const text = `${result.stdout}\n${result.stderr}`;
  if (/ERROR\s+\[/.test(text)) {
    throw new Error(`configarr logged ERROR\n${text}`);
  }
}

export function assertDiffUpToDate(result: ConfigarrRunResult, instanceKinds: string[]): void {
  if (result.exitCode !== 0) {
    throw new Error(`configarr exited ${result.exitCode}\n--- stdout ---\n${result.stdout}\n--- stderr ---\n${result.stderr}`);
  }

  for (const kind of instanceKinds) {
    const header = `=== Diff Report: ${kind.toUpperCase()} / e2e`;
    const start = result.stdout.indexOf(header);
    if (start < 0) {
      throw new Error(`Missing Diff Report for ${kind}\n${result.stdout}`);
    }
    const end = result.stdout.indexOf("==========================================", start);
    const section = result.stdout.slice(start, end < 0 ? undefined : end);
    if (!section.includes("(up to date - no changes)")) {
      throw new Error(`${kind} Diff Report listed changes:\n${section}\n--- stdout ---\n${result.stdout}`);
    }
  }
}

export function stripVolatile(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripVolatile);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (key === "id" || key === "added" || /timestamp/i.test(key)) continue;
      out[key] = stripVolatile(nested);
    }
    return out;
  }
  return value;
}

export function findNamed<T extends { name?: string | null }>(items: T[], name: string): T | undefined {
  return items.find((item) => item.name === name);
}

export function cfReleaseTitleValue(cf: { specifications?: Array<{ fields?: unknown }> | null } | undefined): unknown {
  const fields = cf?.specifications?.[0]?.fields;
  if (Array.isArray(fields)) {
    const field = fields.find((f) => typeof f === "object" && f !== null && "name" in f && (f as { name?: string }).name === "value") as
      | { value?: unknown }
      | undefined;
    return field?.value;
  }
  if (fields && typeof fields === "object" && "value" in fields) {
    return (fields as { value?: unknown }).value;
  }
  return undefined;
}

/** All e2e-managed resources are prefixed so cleanup never touches server defaults. */
function isE2eName(name: string | null | undefined): boolean {
  return !!name && name.startsWith("e2e-");
}

/**
 * Names a `delete_unmanaged_*` run must not touch. e2e-managed names are filtered out: a
 * leftover from an earlier test in the same file would otherwise end up on the ignore list
 * and survive the delete the test is asserting.
 */
export function nonE2eNames<T extends { name?: string | null }>(items: T[]): string[] {
  return items.map((item) => item.name).filter((name): name is string => !!name && !isE2eName(name));
}

/** `nonE2eNames` for tags, which are keyed by `label` rather than `name`. */
export function nonE2eLabels<T extends { label?: string | null }>(items: T[]): string[] {
  return items.map((item) => item.label).filter((label): label is string => !!label && !isE2eName(label));
}

function isNotFoundError(err: unknown): boolean {
  const status = (err as { response?: { status?: number } }).response?.status;
  if (status === 404) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /\b404\b/.test(msg) || /not found/i.test(msg);
}

async function tryDelete(errors: string[], label: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
  } catch (err) {
    if (isNotFoundError(err)) return;
    errors.push(`${label}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

function throwCleanupErrors(errors: string[]): void {
  if (errors.length > 0) {
    throw new Error(`e2e cleanup errors:\n${errors.join("\n")}`);
  }
}

/**
 * Runs every teardown step even when an earlier one throws, then reports all failures.
 * A restore that fails must not stop the cleanup behind it, or the next run starts dirty.
 */
export async function teardown(...steps: Array<() => Promise<unknown>>): Promise<void> {
  const errors: string[] = [];
  for (const step of steps) {
    try {
      await step();
    } catch (err) {
      errors.push(err instanceof Error ? (err.stack ?? err.message) : String(err));
    }
  }
  if (errors.length > 0) {
    throw new Error(`e2e teardown errors (${errors.length}):\n${errors.join("\n\n")}`);
  }
}

export async function cleanupMediaIndexerFixtures(
  client: { getIndexers(): Promise<Array<{ id?: number; name?: string | null }>> },
  baseUrl: string,
  apiKey: string,
  version: "v3" | "v5",
): Promise<void> {
  const indexers = (await client.getIndexers()).filter((item) => item.id != null && item.name?.startsWith("e2e-indexer-"));
  await teardown(
    ...indexers.map((item) => async () => {
      const response = await fetch(`${baseUrl}/api/${version}/indexer/${item.id}`, { method: "DELETE", headers: { "X-Api-Key": apiKey } });
      if (!response.ok) throw new Error(`Failed to delete test indexer '${item.name}': HTTP ${response.status}`);
    }),
  );
}

const E2E_CLEANUP_TAGS = ["e2e-release", "e2e-release-excluded", "e2e-notif-tag", "e2e-include-tag"];

/** Deletes every `e2e-` resource this suite can create on a media *arr. Safe to call twice. */
export async function cleanupMediaE2e(client: MediaArrClient): Promise<void> {
  const errors: string[] = [];

  const cfs = await client.getCustomFormats();
  for (const cf of cfs) {
    if (cf.id != null && isE2eName(cf.name)) await tryDelete(errors, "cf", () => client.deleteCustomFormat(String(cf.id)));
  }

  const dcs = await client.getDownloadClients();
  for (const dc of dcs) {
    if (dc.id != null && isE2eName(dc.name)) await tryDelete(errors, "dc", () => client.deleteDownloadClient(String(dc.id)));
  }

  const notifications = await client.getNotifications();
  for (const n of notifications) {
    if (n.id != null && isE2eName(n.name)) await tryDelete(errors, "notification", () => client.deleteNotification(String(n.id)));
  }

  const paths = await client.getRemotePathMappings();
  for (const mapping of paths) {
    const host = "host" in mapping ? String((mapping as { host?: string }).host ?? "") : "";
    const local = "localPath" in mapping ? String((mapping as { localPath?: string }).localPath ?? "") : "";
    if (mapping.id != null && (host === "e2e-host" || local.includes("/data/e2e"))) {
      await tryDelete(errors, "rpath", () => client.deleteRemotePathMapping(String(mapping.id)));
    }
  }

  const tags = await client.getTags();
  const delayTag = tags.find((t) => t.label === "e2e-delay");
  if (delayTag?.id != null) {
    const delays = await client.getDelayProfiles();
    for (const profile of delays) {
      if (profile.id != null && Array.isArray(profile.tags) && profile.tags.includes(delayTag.id)) {
        await tryDelete(errors, "delay", () => client.deleteDelayProfile(String(profile.id)));
      }
    }
  }

  const releaseTag = tags.find((t) => t.label === "e2e-release");
  const releases = await client.getReleaseProfiles();
  for (const profile of releases) {
    const tagged = releaseTag?.id != null && Array.isArray(profile.tags) && profile.tags.includes(releaseTag.id);
    const named = "name" in profile && isE2eName((profile as { name?: string | null }).name);
    if (profile.id != null && (tagged || named)) {
      await tryDelete(errors, "release", () => client.deleteReleaseProfile(String(profile.id)));
    }
  }
  const folders = await client.getRootfolders();
  for (const folder of folders) {
    if (folder.id != null && folder.path?.includes("/data/e2e")) {
      await tryDelete(errors, "root", () => client.deleteRootFolder(String(folder.id)));
    }
  }

  for (const tag of tags) {
    if (tag.id != null && E2E_CLEANUP_TAGS.includes(tag.label ?? "")) {
      await tryDelete(errors, "release tag", () => client.deleteTag(String(tag.id)));
    }
  }

  const qps = await client.getQualityProfiles();
  for (const qp of qps) {
    if (qp.id != null && isE2eName(qp.name) && qp.name !== "Any") {
      await tryDelete(errors, "qp", () => client.deleteQualityProfile(String(qp.id)));
    }
  }

  throwCleanupErrors(errors);
}

/** Lidarr, Readarr and Chaptarr only. Call after `cleanupMediaE2e`, which drops the root folders using them. */
export async function cleanupMetadataProfilesE2e(client: LidarrClient | ReadarrClient | ChaptarrClient): Promise<void> {
  const errors: string[] = [];
  for (const meta of await client.getMetadataProfiles()) {
    if (meta.id != null && isE2eName(meta.name)) {
      await tryDelete(errors, "meta", () => client.deleteMetadataProfile(String(meta.id)));
    }
  }
  throwCleanupErrors(errors);
}

/** Deletes every `e2e-` resource this suite can create on Prowlarr, keeping the `Standard` sync profile. Safe to call twice. */
export async function cleanupProwlarrE2e(client: ProwlarrClient): Promise<void> {
  const errors: string[] = [];
  for (const app of await client.getApplications()) {
    if (app.id != null && isE2eName(app.name)) await tryDelete(errors, "app", () => client.deleteApplication(String(app.id)));
  }
  for (const indexer of await client.getIndexers()) {
    if (indexer.id != null && isE2eName(indexer.name)) await tryDelete(errors, "idx", () => client.deleteIndexer(String(indexer.id)));
  }
  for (const proxy of await client.getIndexerProxies()) {
    if (proxy.id != null && isE2eName(proxy.name)) await tryDelete(errors, "proxy", () => client.deleteIndexerProxy(String(proxy.id)));
  }
  for (const dc of await client.getDownloadClients()) {
    if (dc.id != null && isE2eName(dc.name)) await tryDelete(errors, "pdc", () => client.deleteDownloadClient(String(dc.id)));
  }
  for (const n of await client.getNotifications()) {
    if (n.id != null && isE2eName(n.name)) await tryDelete(errors, "pnotif", () => client.deleteNotification(String(n.id)));
  }
  for (const profile of await client.getAppProfiles()) {
    if (profile.id != null && isE2eName(profile.name) && profile.name !== "Standard") {
      await tryDelete(errors, "sync", () => client.deleteAppProfile(String(profile.id)));
    }
  }
  for (const tag of await client.getTags()) {
    if (tag.id != null && isE2eName(tag.label)) await tryDelete(errors, "tag", () => client.deleteTag(String(tag.id)));
  }
  throwCleanupErrors(errors);
}

type SchemaClient = {
  implementation?: string | null;
  fields?: Array<{ name?: string | null }> | null;
};

export function blackholeFromSchema(schema: SchemaClient[]): { type: string; fields: Record<string, string> } | undefined {
  const match = (name: string) => schema.find((s) => (s.implementation ?? "").toLowerCase() === name.toLowerCase());
  const torrent = match("TorrentBlackhole");
  const usenet = match("UsenetBlackhole");
  const picked = torrent ?? usenet;
  if (!picked?.implementation) return undefined;
  const fields: Record<string, string> = {};
  for (const field of picked.fields ?? []) {
    const name = field.name;
    if (!name) continue;
    if (/watch/i.test(name)) fields[name] = "/data/e2e/watch";
    else if (/torrent/i.test(name)) fields[name] = "/data/e2e/torrent";
    else if (/nzb/i.test(name)) fields[name] = "/data/e2e/nzb";
  }
  return { type: picked.implementation, fields };
}

/**
 * An enabled qBittorrent on a dead port makes the *arr's own connection test reject the update with HTTP 400.
 * `configFor` wraps the `download_clients` block in the app's config.
 */
export async function expectRejectedDownloadClientUpdateFailsRun(
  kind: ArrType,
  client: { getDownloadClients(): Promise<Array<{ name?: string | null; enable?: boolean }>> },
  configFor: (downloadClients: Record<string, unknown>) => Record<string, unknown>,
): Promise<void> {
  const name = "e2e-rejected-qbit";
  const yaml = (enable: boolean) => configFor({ data: [{ name, type: "QBittorrent", enable, fields: { host: "127.0.0.1", port: 9 } }] });
  const isEnabled = async () => findNamed(await client.getDownloadClients(), name)?.enable;

  // Disabled clients are saved without a connection test.
  const created = await syncConfig(yaml(false));
  assertPipelineSucceeded(created.result, [kind]);
  expect(await isEnabled()).toBe(false);

  const rejected = await syncConfig(yaml(true), created.workspace);
  expect(rejected.result.exitCode, rejected.result.stdout).not.toBe(0);
  expect(rejected.result.stderr).toContain(`Update download client '${name}' failed`);
  expect(await isEnabled()).toBe(false);

  // Nothing is written in a dry run, so the still-pending change is reported without failing.
  const dryRun = await syncConfig(yaml(true), created.workspace, { dryRun: true });
  assertPipelineSucceeded(dryRun.result, [kind]);
  expect(dryRun.result.stdout).toContain(name);

  const second = await syncConfig(yaml(false), created.workspace);
  assertPipelineSucceeded(second.result, [kind]);
  assertDiffUpToDate(second.result, [kind]);
}

export type MediaBaseline = {
  ui: unknown;
  mm: unknown;
  naming: unknown;
  delayDefault: unknown;
  qualityDefinitions: unknown;
  profileQualitySizes: Awaited<ReturnType<SonarrClient["getProfileQualitySizes"]>> | undefined;
  downloadClientConfig: unknown;
  indexerConfig: unknown;
};

/** Server-wide settings a feature run overwrites in place. Restored in each file's `afterAll`. */
export async function snapshotMediaBaseline(client: MediaArrClient): Promise<MediaBaseline> {
  const delays = await client.getDelayProfiles();
  return {
    ui: await client.getUiConfig(),
    mm: await client.getMediamanagement(),
    naming: await client.getNaming(),
    delayDefault: defaultDelayProfile(delays),
    qualityDefinitions: await client.getQualityDefinitions(),
    profileQualitySizes:
      client instanceof SonarrClient && (await client.supportsProfileQualitySizes()) ? await client.getProfileQualitySizes() : undefined,
    downloadClientConfig: await client.getDownloadClientConfig(),
    indexerConfig: await client.getIndexerConfig(),
  };
}

/** Writes back each baseline setting a test changed; settings equal to the snapshot are not written. */
export async function restoreMediaBaseline(client: MediaArrClient, snap: MediaBaseline): Promise<void> {
  // Only write back what a test actually changed. Whisparr 3.5.0 rejects its own default naming
  // config (folder formats must start with a literal subfolder), so a no-op PUT would 400.
  const restore = async (snapshot: unknown, current: unknown, update: (id: string, body: never) => Promise<unknown>) => {
    const id = (snapshot as { id?: number } | undefined)?.id;
    if (id == null || JSON.stringify(snapshot) === JSON.stringify(current)) return;
    await update(String(id), snapshot as never);
  };

  await restore(snap.ui, await client.getUiConfig(), (id, body) => client.updateUiConfig(id, body));
  await restore(snap.mm, await client.getMediamanagement(), (id, body) => client.updateMediamanagement(id, body));
  await restore(snap.naming, await client.getNaming(), (id, body) => client.updateNaming(id, body));
  await restore(snap.delayDefault, defaultDelayProfile(await client.getDelayProfiles()), (id, body) => client.updateDelayProfile(id, body));
  await restore(snap.downloadClientConfig, await client.getDownloadClientConfig(), (id, body) =>
    client.updateDownloadClientConfig(id, body),
  );
  await restore(snap.indexerConfig, await client.getIndexerConfig(), (id, body) => client.updateIndexerConfig(id, body));

  const definitions = snap.qualityDefinitions;
  if (Array.isArray(definitions) && JSON.stringify(definitions) !== JSON.stringify(await client.getQualityDefinitions())) {
    await client.updateQualityDefinitions(definitions as never);
  }

  if (client instanceof SonarrClient && snap.profileQualitySizes) {
    const currentProfiles = new Set((await client.getProfileQualitySizes()).map((profile) => profile.id));
    for (const profile of snap.profileQualitySizes) {
      if (!currentProfiles.has(profile.id)) continue;
      await client.updateProfileQualitySizes(
        String(profile.id),
        profile.items.map((item) => ({
          quality: item.quality,
          minSize: item.minSize ?? null,
          preferredSize: item.preferredSize ?? null,
          maxSize: item.maxSize ?? null,
        })),
      );
    }
  }
}

/**
 * Root folders configarr must keep: omitting one from the YAML deletes it, so every non-e2e
 * folder has to stay in the list. Sonarr, Radarr and Whisparr take plain paths.
 */
export async function preservedRootFolderPaths(client: MediaArrClient): Promise<string[]> {
  const folders = await client.getRootfolders();
  return folders.filter((f) => f.path && !f.path.includes("/data/e2e")).map((f) => f.path!);
}

type PreservedObjectFolder = Record<string, unknown>;

const profileNameOf = (profiles: { id?: number; name?: string | null }[], id: number | null | undefined): string | undefined =>
  id == null ? undefined : (profiles.find((profile) => profile.id === id)?.name ?? undefined);

/** Same, for Lidarr and Readarr, whose root folders are objects with profiles by name. */
export async function preservedRootFolderObjects(client: LidarrClient | ReadarrClient): Promise<PreservedObjectFolder[]> {
  const folders = (await client.getRootfolders()).filter((f) => f.path && !f.path.includes("/data/e2e"));
  const [qualityProfiles, metadataProfiles] = await Promise.all([client.getQualityProfiles(), client.getMetadataProfiles()]);

  return folders.map((folder) => {
    const quality_profile = profileNameOf(qualityProfiles, folder.defaultQualityProfileId);
    const metadata_profile = profileNameOf(metadataProfiles, folder.defaultMetadataProfileId);
    if (!quality_profile || !metadata_profile) {
      throw new Error(`Cannot preserve root folder '${folder.path}': unresolved default profiles`);
    }
    return { path: folder.path, name: folder.name, metadata_profile, quality_profile };
  });
}

/** Chaptarr types each folder and keeps its profile references per media side. */
export async function preservedChaptarrRootFolders(client: ChaptarrClient): Promise<PreservedObjectFolder[]> {
  const folders = (await client.getRootfolders()).filter((f) => f.path && !f.path.includes("/data/e2e"));
  const [qualityProfiles, metadataProfiles] = await Promise.all([client.getQualityProfiles(), client.getMetadataProfiles()]);

  return folders.map((folder) => {
    const ebookQuality = profileNameOf(qualityProfiles, folder.ebookQualityProfileId);
    const ebookMetadata = profileNameOf(metadataProfiles, folder.ebookMetadataProfileId);
    const audiobookQuality = profileNameOf(qualityProfiles, folder.audiobookQualityProfileId);
    const audiobookMetadata = profileNameOf(metadataProfiles, folder.audiobookMetadataProfileId);

    // 0 = mixed, 1 = audiobook, 2 = ebook.
    const quality_profile = folder.folderType === 1 ? audiobookQuality : (ebookQuality ?? audiobookQuality);
    const metadata_profile = folder.folderType === 1 ? audiobookMetadata : (ebookMetadata ?? audiobookMetadata);
    if (!quality_profile || !metadata_profile) {
      throw new Error(`Cannot preserve root folder '${folder.path}': unresolved typed profiles`);
    }
    const preserved: PreservedObjectFolder = { path: folder.path, name: folder.name, metadata_profile, quality_profile };
    if (folder.folderType === 0) {
      // Each media side falls back to the primary profile, so only add explicit side overrides.
      if (ebookQuality) preserved.ebook_quality_profile = ebookQuality;
      if (ebookMetadata) preserved.ebook_metadata_profile = ebookMetadata;
      if (audiobookQuality) preserved.audiobook_quality_profile = audiobookQuality;
      if (audiobookMetadata) preserved.audiobook_metadata_profile = audiobookMetadata;
    }
    return preserved;
  });
}
