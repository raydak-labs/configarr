import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  let stateFile: string;

  beforeEach(() => {
    vi.clearAllMocks();
    root = mkdtempSync(path.join(tmpdir(), "configarr-seerr-state-"));
    stateDir = path.join(root, "state");
    stateFile = path.join(stateDir, "seerr-media-server.json");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("returns false and creates nothing when the state file does not exist", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");

    expect(store.isPending()).toBe(false);
    expect(existsSync(stateDir)).toBe(false);
  });

  it("persists a pending flag across store instances and deletes the file when cleared", () => {
    const first = createPendingRefreshStore(stateDir, "http://seerr:5055/");
    first.markPending();

    expect(existsSync(stateFile)).toBe(true);
    expect(createPendingRefreshStore(stateDir, "http://seerr:5055").isPending()).toBe(true);

    first.clearPending();

    expect(existsSync(stateFile)).toBe(false);
    expect(createPendingRefreshStore(stateDir, "http://seerr:5055").isPending()).toBe(false);
  });

  it("tracks multiple Seerr instances independently", () => {
    const main = createPendingRefreshStore(stateDir, "http://seerr-a:5055");
    const secondary = createPendingRefreshStore(stateDir, "http://seerr-b:5055");

    main.markPending();
    secondary.markPending();

    expect(main.isPending()).toBe(true);
    expect(secondary.isPending()).toBe(true);

    main.clearPending();

    expect(main.isPending()).toBe(false);
    expect(secondary.isPending()).toBe(true);
    expect(existsSync(stateFile)).toBe(true);

    secondary.clearPending();
    expect(existsSync(stateFile)).toBe(false);
  });

  it("warns and treats corrupt or non-object state files as not pending, then recovers on write", () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(stateFile, "{not json", "utf8");
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");

    expect(store.isPending()).toBe(false);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("corrupt"));

    writeFileSync(stateFile, "[]", "utf8");
    expect(store.isPending()).toBe(false);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("invalid"));

    store.markPending();
    expect(store.isPending()).toBe(true);
    expect(JSON.parse(readFileSync(stateFile, "utf8"))).toEqual({ "http://seerr:5055": true });
  });

  it("removes a corrupt state file when clearPending runs", () => {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(stateFile, "{not json", "utf8");
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");

    store.clearPending();

    expect(existsSync(stateFile)).toBe(false);
  });

  it("warns instead of throwing when the state directory is not writable", () => {
    const blockedDir = path.join(root, "readonly");
    mkdirSync(blockedDir, { recursive: true });
    chmodSync(blockedDir, 0o555);
    try {
      const store = createPendingRefreshStore(path.join(blockedDir, "state"), "http://seerr:5055");
      expect(() => store.markPending()).not.toThrow();
      expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("Could not persist"));
    } finally {
      chmodSync(blockedDir, 0o755);
    }
  });
});
