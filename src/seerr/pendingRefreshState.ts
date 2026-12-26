import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { logger } from "../logger";

export type ListPendingResult = { ok: true; ids: string[] } | { ok: false; error: string };
export type MarkPendingResult = { ok: true; id: string } | { ok: false; error: string };

export type PendingRefreshStore = {
  listPending(): ListPendingResult;
  markPending(): MarkPendingResult;
  clearPending(ids: readonly string[]): void;
};

export const NOOP_PENDING_REFRESH_STORE: PendingRefreshStore = {
  listPending: () => ({ ok: true, ids: [] }),
  markPending: () => ({ ok: true, id: "noop" }),
  clearPending: () => undefined,
};

const STATE_SUBDIR = "seerr-media-server";
const MARKER_EXT = ".pending";

/** Normalize a Seerr base URL into a state key, stripping credentials, query, hash, and trailing slashes. */
export function normalizeSeerrKey(baseUrl: string): string {
  try {
    const parsed = new URL(baseUrl);
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return baseUrl.replace(/\/+$/, "");
  }
}

const isErrno = (error: unknown, code: string): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === code;

/**
 * Each pending refresh is an immutable, uniquely named marker file inside a per-endpoint directory
 * (`<stateDir>/seerr-media-server/<endpointHash>/<attemptId>.pending`). Because attempts never share
 * or overwrite a file, concurrent endpoints and overlapping runs cannot clobber each other's markers.
 */
export function createPendingRefreshStore(stateDir: string, baseUrl: string): PendingRefreshStore {
  const endpointHash = createHash("sha256").update(normalizeSeerrKey(baseUrl)).digest("hex");
  const endpointDir = path.join(stateDir, STATE_SUBDIR, endpointHash);

  return {
    listPending(): ListPendingResult {
      try {
        const ids = readdirSync(endpointDir)
          .filter((name) => name.endsWith(MARKER_EXT))
          .map((name) => name.slice(0, -MARKER_EXT.length));
        return { ok: true, ids };
      } catch (error: unknown) {
        if (isErrno(error, "ENOENT")) return { ok: true, ids: [] };
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(`Could not read Seerr pending-refresh state at ${endpointDir}: ${message}`);
        return { ok: false, error: message };
      }
    },

    markPending(): MarkPendingResult {
      const id = randomUUID();
      const markerPath = path.join(endpointDir, `${id}${MARKER_EXT}`);
      try {
        mkdirSync(endpointDir, { recursive: true });
        writeFileSync(markerPath, "", { flag: "wx" });
        return { ok: true, id };
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.warn(`Could not persist Seerr pending-refresh state at ${markerPath}: ${message}`);
        return { ok: false, error: message };
      }
    },

    clearPending(ids: readonly string[]): void {
      if (ids.length === 0) return;
      for (const id of ids) {
        const markerPath = path.join(endpointDir, `${id}${MARKER_EXT}`);
        try {
          rmSync(markerPath, { force: true });
        } catch (error: unknown) {
          logger.warn(
            `Could not clear Seerr pending-refresh state at ${markerPath}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    },
  };
}
