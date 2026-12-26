import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { logger } from "../logger";

export type PendingRefreshStore = {
  getPending(): string | undefined;
  markPending(connectionHash: string): void;
  clearPending(connectionHash: string, previousPending?: string): void;
};

export const NOOP_PENDING_REFRESH_STORE: PendingRefreshStore = {
  getPending: () => undefined,
  markPending: () => undefined,
  clearPending: () => undefined,
};

const STATE_SUBDIR = "seerr-media-server";
const LOCK_RETRY_MS = 10;
const LOCK_TIMEOUT_MS = 2_000;
const STALE_LOCK_MS = 30_000;
const SLEEP_BUFFER = new Int32Array(new SharedArrayBuffer(4));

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

function withEndpointLock<T>(lockPath: string, fn: () => T): T {
  mkdirSync(path.dirname(lockPath), { recursive: true });
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let fd: number | undefined;
  while (fd === undefined) {
    try {
      fd = openSync(lockPath, "wx");
    } catch (error: unknown) {
      if (!isErrno(error, "EEXIST")) throw error;
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > STALE_LOCK_MS) {
          rmSync(lockPath, { force: true });
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() >= deadline) {
        throw new Error(`Timed out waiting for lock ${lockPath}`);
      }
      Atomics.wait(SLEEP_BUFFER, 0, 0, LOCK_RETRY_MS);
    }
  }
  try {
    return fn();
  } finally {
    closeSync(fd);
    rmSync(lockPath, { force: true });
  }
}

function readMarker(filePath: string): { connection?: string; corrupt: boolean } {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf8");
  } catch (error: unknown) {
    if (isErrno(error, "ENOENT")) return { corrupt: false };
    logger.warn(`Could not read Seerr pending-refresh state at ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    return { corrupt: false };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed === null ||
      typeof parsed !== "object" ||
      Array.isArray(parsed) ||
      !("connection" in parsed) ||
      typeof parsed.connection !== "string" ||
      parsed.connection.length === 0
    ) {
      logger.warn(`Ignoring invalid Seerr pending-refresh state at ${filePath}.`);
      return { corrupt: true };
    }
    return { connection: parsed.connection, corrupt: false };
  } catch {
    logger.warn(`Ignoring corrupt Seerr pending-refresh state at ${filePath}.`);
    return { corrupt: true };
  }
}

function writeMarkerAtomic(filePath: string, connection: string): void {
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tempPath, `${JSON.stringify({ connection }, null, 2)}\n`, "utf8");
    renameSync(tempPath, filePath);
  } catch (error: unknown) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

export function createPendingRefreshStore(stateDir: string, baseUrl: string): PendingRefreshStore {
  const endpointHash = createHash("sha256").update(normalizeSeerrKey(baseUrl)).digest("hex");
  const filePath = path.join(stateDir, STATE_SUBDIR, `${endpointHash}.json`);
  const lockPath = `${filePath}.lock`;

  return {
    getPending(): string | undefined {
      return readMarker(filePath).connection;
    },

    markPending(connectionHash: string): void {
      try {
        withEndpointLock(lockPath, () => {
          if (readMarker(filePath).connection === connectionHash) return;
          writeMarkerAtomic(filePath, connectionHash);
        });
      } catch (error: unknown) {
        logger.warn(
          `Could not persist Seerr pending-refresh state at ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },

    clearPending(connectionHash: string, previousPending?: string): void {
      if (!existsSync(filePath)) return;
      try {
        withEndpointLock(lockPath, () => {
          const { connection, corrupt } = readMarker(filePath);
          if (!corrupt && connection === undefined) return;
          if (!corrupt && connection !== connectionHash && (previousPending === undefined || connection !== previousPending)) return;
          rmSync(filePath, { force: true });
        });
      } catch (error: unknown) {
        logger.warn(
          `Could not clear Seerr pending-refresh state at ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },
  };
}
