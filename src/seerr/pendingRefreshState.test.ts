import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

  beforeEach(() => {
    vi.clearAllMocks();
    root = mkdtempSync(path.join(tmpdir(), "configarr-seerr-state-"));
    stateDir = path.join(root, "state");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("returns an empty list and creates nothing when no marker exists", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");

    expect(store.listPending()).toEqual({ ok: true, ids: [] });
    expect(existsSync(stateDir)).toBe(false);
  });

  it("persists a pending marker across store instances and removes it when cleared", () => {
    const first = createPendingRefreshStore(stateDir, "http://seerr:5055/");
    const marked = first.markPending();
    expect(marked.ok).toBe(true);
    if (!marked.ok) return;

    expect(createPendingRefreshStore(stateDir, "http://seerr:5055").listPending()).toEqual({ ok: true, ids: [marked.id] });

    first.clearPending([marked.id]);

    expect(createPendingRefreshStore(stateDir, "http://seerr:5055").listPending()).toEqual({ ok: true, ids: [] });
  });

  it("isolates markers across different Seerr endpoints", () => {
    const main = createPendingRefreshStore(stateDir, "http://seerr-a:5055");
    const secondary = createPendingRefreshStore(stateDir, "http://seerr-b:5055");

    const a = main.markPending();
    const b = secondary.markPending();
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;

    main.clearPending([a.id]);

    expect(main.listPending()).toEqual({ ok: true, ids: [] });
    expect(secondary.listPending()).toEqual({ ok: true, ids: [b.id] });
  });

  it("clears only the specified attempt IDs, preserving concurrent attempts for the same endpoint", () => {
    const store = createPendingRefreshStore(stateDir, "http://seerr:5055");
    const attemptA = store.markPending();
    const attemptB = store.markPending();
    expect(attemptA.ok && attemptB.ok).toBe(true);
    if (!attemptA.ok || !attemptB.ok) return;

    store.clearPending([attemptA.id]);

    expect(store.listPending()).toEqual({ ok: true, ids: [attemptB.id] });

    store.clearPending([attemptB.id]);
    expect(store.listPending()).toEqual({ ok: true, ids: [] });
  });

  it("returns ok: false and warns when a parent path blocks reading or writing state", () => {
    const blockingFile = path.join(root, "blocked");
    mkdirSync(root, { recursive: true });
    writeFileSync(blockingFile, "not a directory", "utf8");

    const store = createPendingRefreshStore(path.join(blockingFile, "state"), "http://seerr:5055");
    const listed = store.listPending();
    expect(listed.ok).toBe(false);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("Could not read"));

    const marked = store.markPending();
    expect(marked.ok).toBe(false);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("Could not persist"));
  });
});
