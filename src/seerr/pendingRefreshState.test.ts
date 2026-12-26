import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "../logger";
import { createPendingRefreshStore, normalizeSeerrKey } from "./pendingRefreshState";

vi.mock("../logger", () => ({ logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

describe("normalizeSeerrKey", () => {
  it("strips trailing slashes, query, hash, credentials, and default ports", () => {
    expect(normalizeSeerrKey("http://seerr:80/")).toBe("http://seerr");
    expect(normalizeSeerrKey("https://user:pass@Seerr.Example.com:443/sub/?a=1#b")).toBe("https://seerr.example.com/sub");
    expect(normalizeSeerrKey("http://seerr:5055///")).toBe("http://seerr:5055");
  });

  it("falls back to trimming trailing slashes for non-URL input", () => {
    expect(normalizeSeerrKey("not-a-url///")).toBe("not-a-url");
  });
});

describe("createPendingRefreshStore", () => {
  let root: string;
  let stateDir: string;
  let markerDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    root = mkdtempSync(path.join(tmpdir(), "configarr-seerr-state-"));
    stateDir = path.join(root, "state");
    markerDir = path.join(stateDir, "seerr-media-server");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const markerFiles = () => (existsSync(markerDir) ? readdirSync(markerDir) : []);

  it("returns undefined and creates nothing when no marker exists", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");

    expect(store.getPending()).toBeUndefined();
    expect(existsSync(stateDir)).toBe(false);
  });

  it("persists a pending connection hash across store instances and deletes the file when cleared", () => {
    const first = createPendingRefreshStore(stateDir, "http://seerr:5055/");
    first.markPending("conn-a");

    expect(markerFiles()).toHaveLength(1);
    expect(createPendingRefreshStore(stateDir, "http://seerr:5055").getPending()).toBe("conn-a");

    first.clearPending("conn-a");

    expect(markerFiles()).toEqual([]);
    expect(createPendingRefreshStore(stateDir, "http://seerr:5055").getPending()).toBeUndefined();
  });

  it("stores independent marker files per Seerr endpoint", () => {
    const main = createPendingRefreshStore(stateDir, "http://seerr-a:5055");
    const secondary = createPendingRefreshStore(stateDir, "http://seerr-b:5055");

    main.markPending("conn-a");
    secondary.markPending("conn-b");

    expect(markerFiles()).toHaveLength(2);
    expect(main.getPending()).toBe("conn-a");
    expect(secondary.getPending()).toBe("conn-b");

    main.clearPending("conn-a");

    expect(main.getPending()).toBeUndefined();
    expect(secondary.getPending()).toBe("conn-b");
    expect(markerFiles()).toHaveLength(1);

    secondary.clearPending("conn-b");
    expect(markerFiles()).toEqual([]);
  });

  it("does not clear a newer connection's pending marker when an earlier refresh finishes", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");
    store.markPending("conn-b");

    store.clearPending("conn-a");
    expect(store.getPending()).toBe("conn-b");

    // Sequential upgrade from conn-b to conn-c clears conn-b when previousPending is passed.
    store.clearPending("conn-c", "conn-b");
    expect(store.getPending()).toBeUndefined();
  });

  it("warns and treats corrupt or invalid marker files as not pending, then recovers on write", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");
    store.markPending("conn-a");
    const [markerName] = markerFiles();
    expect(markerName).toBeDefined();
    const markerFile = path.join(markerDir, String(markerName));

    writeFileSync(markerFile, "{not json", "utf8");
    expect(store.getPending()).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("corrupt"));

    writeFileSync(markerFile, "[]", "utf8");
    expect(store.getPending()).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("invalid"));

    store.markPending("conn-b");
    expect(store.getPending()).toBe("conn-b");
    expect(JSON.parse(readFileSync(markerFile, "utf8"))).toEqual({ connection: "conn-b" });
  });

  it("removes a corrupt marker file when clearPending runs", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");
    store.markPending("conn-a");
    const [markerName] = markerFiles();
    expect(markerName).toBeDefined();
    writeFileSync(path.join(markerDir, String(markerName)), "{not json", "utf8");

    store.clearPending("conn-a");

    expect(markerFiles()).toEqual([]);
  });

  it("warns instead of throwing when a parent path blocks state directory creation", () => {
    const blockingFile = path.join(root, "blocked");
    mkdirSync(root, { recursive: true });
    writeFileSync(blockingFile, "not a directory", "utf8");

    const store = createPendingRefreshStore(path.join(blockingFile, "state"), "http://seerr:5055");
    expect(() => store.markPending("conn-a")).not.toThrow();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("Could not persist"));
  });

  it("reclaims a stale lock file and leaves no lock files behind", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");
    store.markPending("conn-a");
    const [markerName] = markerFiles();
    expect(markerName).toBeDefined();
    const lockFile = path.join(markerDir, `${String(markerName)}.lock`);
    writeFileSync(lockFile, "", "utf8");
    const past = new Date(Date.now() - 60_000);
    utimesSync(lockFile, past, past);

    store.clearPending("conn-a");

    expect(markerFiles()).toEqual([]);
  });
});
