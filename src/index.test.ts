import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { logger } from "./logger";

const run = vi.hoisted(() => vi.fn());
const envs = vi.hoisted(() => ({ LOG_STACKTRACE: false }));

vi.mock("dotenv/config", () => ({}));
vi.mock("./env", () => ({ initEnvs: vi.fn(), getEnvs: () => envs }));
vi.mock("./logger", () => ({ logger: { fatal: vi.fn() } }));
vi.mock("./run", () => ({ run }));

describe("CLI entrypoint", () => {
  const originalExitCode = process.exitCode;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();
    envs.LOG_STACKTRACE = false;
    process.exitCode = undefined;
  });

  afterEach(() => {
    process.exitCode = originalExitCode;
  });

  it("logs a stopped run through the logger and exits non-zero", async () => {
    run.mockRejectedValue(new Error("SONARR - main failed"));

    await import("./index");

    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(logger.fatal).toHaveBeenCalledOnce();
    expect(logger.fatal).toHaveBeenCalledWith({}, expect.stringContaining("SONARR - main failed"));
  });

  it("adds the error object when LOG_STACKTRACE is enabled", async () => {
    envs.LOG_STACKTRACE = true;
    const error = new Error("boom");
    run.mockRejectedValue(error);

    await import("./index");

    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(logger.fatal).toHaveBeenCalledExactlyOnceWith({ err: error }, expect.stringContaining("boom"));
  });

  it("leaves the exit code alone when the run succeeds", async () => {
    run.mockResolvedValue(undefined);

    await import("./index");
    await Promise.resolve();

    expect(process.exitCode).toBeUndefined();
    expect(logger.fatal).not.toHaveBeenCalled();
  });
});
