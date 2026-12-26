import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { logger } from "../logger";

export type PendingRefreshStore = {
  isPending(): boolean;
  markPending(): void;
  clearPending(): void;
};

export const NOOP_PENDING_REFRESH_STORE: PendingRefreshStore = {
  isPending: () => false,
  markPending: () => undefined,
  clearPending: () => undefined,
};

const STATE_FILE_NAME = "seerr-media-server.json";

/** Normalize a Seerr base URL into a state key, stripping credentials, query, hash, and trailing slashes. */
export function normalizeSeerrKey(baseUrl: string): string {
  try {
    const parsed = new URL(baseUrl);
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return baseUrl.replace(/\/+$/, "");
  }
}

type StateFile = Record<string, true>;

const isErrno = (error: unknown, code: string): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === code;

function readState(filePath: string): { state: StateFile; corrupt: boolean } {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf8");
  } catch (error: unknown) {
    if (isErrno(error, "ENOENT")) return { state: {}, corrupt: false };
    logger.warn(`Could not read Seerr pending-refresh state at ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    return { state: {}, corrupt: false };
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      logger.warn(`Ignoring invalid Seerr pending-refresh state at ${filePath}.`);
      return { state: {}, corrupt: true };
    }
    const state: StateFile = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (value === true) state[key] = true;
    }
    return { state, corrupt: false };
  } catch {
    logger.warn(`Ignoring corrupt Seerr pending-refresh state at ${filePath}.`);
    return { state: {}, corrupt: true };
  }
}

function writeStateAtomic(filePath: string, state: StateFile): void {
  const dir = path.dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tempPath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
    renameSync(tempPath, filePath);
  } catch (error: unknown) {
    rmSync(tempPath, { force: true });
    throw error;
  }
}

export function createPendingRefreshStore(stateDir: string, baseUrl: string): PendingRefreshStore {
  const filePath = path.join(stateDir, STATE_FILE_NAME);
  const key = normalizeSeerrKey(baseUrl);

  return {
    isPending(): boolean {
      return readState(filePath).state[key] === true;
    },

    markPending(): void {
      const { state } = readState(filePath);
      if (state[key] === true) return;
      state[key] = true;
      try {
        writeStateAtomic(filePath, state);
      } catch (error: unknown) {
        logger.warn(
          `Could not persist Seerr pending-refresh state at ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },

    clearPending(): void {
      const { state, corrupt } = readState(filePath);
      if (!corrupt && state[key] !== true) return;
      delete state[key];
      try {
        if (Object.keys(state).length === 0) {
          rmSync(filePath, { force: true });
        } else {
          writeStateAtomic(filePath, state);
        }
      } catch (error: unknown) {
        logger.warn(
          `Could not clear Seerr pending-refresh state at ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },
  };
}
