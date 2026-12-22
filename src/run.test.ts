import { beforeEach, describe, expect, it, vi } from "vitest";
import { configureApi } from "./clients/client";
import { writeJsonDiffReport } from "./diffReport/formatters/jsonFormatter";
import { logger } from "./logger";
import { run } from "./run";

const sonarrRun = vi.hoisted(() => vi.fn());
const seerrRun = vi.hoisted(() => vi.fn());
const config = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const envs = vi.hoisted(() => ({
  CONFIGARR_VERSION: "test",
  DRY_RUN: false,
  STOP_ON_ERROR: false,
  CONFIGARR_DIFF_OUTPUT_FILE: undefined as string | undefined,
}));

vi.mock("./env", () => ({
  getBuildInfo: () => ({ buildTime: "", githubRunId: "", githubSha: "" }),
  getEnvs: () => envs,
}));
vi.mock("./config", () => ({ getConfig: () => config.current }));
vi.mock("./recyclarr-importer", () => ({ cloneRecyclarrTemplateRepo: vi.fn() }));
vi.mock("./trash-guide", () => ({ cloneTrashRepo: vi.fn() }));
vi.mock("./clients/client", () => ({ configureApi: vi.fn(), unsetApi: vi.fn() }));
vi.mock("./diffReport/formatters/consoleFormatter", () => ({
  ConsoleDiffFormatter: class {
    format = vi.fn();
  },
}));
vi.mock("./diffReport/formatters/jsonFormatter", () => ({ writeJsonDiffReport: vi.fn() }));
vi.mock("./logger", () => ({
  logger: { debug: vi.fn(), error: vi.fn(), info: vi.fn() },
  logBlankLine: vi.fn(),
  logHeading: vi.fn(),
  logInstanceHeading: vi.fn(),
}));
vi.mock("./telemetry", () => ({
  getTelemetryInstance: vi.fn(),
  Telemetry: { isEnabled: vi.fn().mockReturnValue(false) },
}));
vi.mock("./arr/sonarrSyncer", () => ({
  SonarrSyncer: class {
    run = sonarrRun;
  },
}));
vi.mock("./arr/radarrSyncer", () => ({
  RadarrSyncer: class {
    run = vi.fn();
  },
}));
vi.mock("./arr/whisparrSyncer", () => ({
  WhisparrSyncer: class {
    run = vi.fn();
  },
}));
vi.mock("./arr/readarrSyncer", () => ({
  ReadarrSyncer: class {
    run = vi.fn();
  },
}));
vi.mock("./arr/chaptarrSyncer", () => ({
  ChaptarrSyncer: class {
    run = vi.fn();
  },
}));
vi.mock("./arr/lidarrSyncer", () => ({
  LidarrSyncer: class {
    run = vi.fn();
  },
}));
vi.mock("./arr/prowlarrSyncer", () => ({
  ProwlarrSyncer: class {
    run = vi.fn();
  },
}));

vi.mock("./seerr/seerrSyncer", () => ({
  SeerrSyncer: class {
    run = seerrRun;
  },
}));

const seerrConfig = { seerr: { main: { base_url: "http://seerr:5055", api_key: "key" } } };

describe("run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.current = { sonarrEnabled: 0 };
    envs.STOP_ON_ERROR = false;
    envs.CONFIGARR_DIFF_OUTPUT_FILE = undefined;
  });

  it("does not run Sonarr when sonarrEnabled is falsy zero", async () => {
    await run();

    expect(logger.debug).toHaveBeenCalledWith("SONARR disabled in config");
    expect(sonarrRun).not.toHaveBeenCalled();
    expect(configureApi).not.toHaveBeenCalled();
  });

  it("skips Seerr when seerrEnabled is false", async () => {
    config.current = { ...seerrConfig, seerrEnabled: false };

    await run();

    expect(logger.debug).toHaveBeenCalledWith("SEERR disabled in config");
    expect(seerrRun).not.toHaveBeenCalled();
  });

  it("counts a Seerr instance with value errors as failed and logs each error", async () => {
    config.current = seerrConfig;
    seerrRun.mockResolvedValue({
      report: { arrType: "SEERR", instanceName: "main", entries: [] },
      errors: ["Seerr must be set up before configarr can manage it"],
    });

    await run();

    expect(configureApi).toHaveBeenCalledWith("SEERR", "http://seerr:5055", "key");
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("SEERR - main"));
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("Seerr must be set up before configarr can manage it"));
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("SEERR: (0/1/0)"));
  });

  it("counts a Seerr instance without errors as successful", async () => {
    config.current = seerrConfig;
    seerrRun.mockResolvedValue({ report: { arrType: "SEERR", instanceName: "main", entries: [] }, errors: [] });

    await run();

    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("SEERR: (1/0/0)"));
  });

  it("stops on Seerr value errors without double-logging when STOP_ON_ERROR is enabled", async () => {
    envs.STOP_ON_ERROR = true;
    config.current = seerrConfig;
    seerrRun.mockResolvedValue({
      report: { arrType: "SEERR", instanceName: "main", entries: [] },
      errors: ["media_server: failed"],
    });

    await expect(run()).rejects.toThrow("SEERR - main failed: media_server: failed");
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("writes the diff file with the reports collected before a stop", async () => {
    envs.STOP_ON_ERROR = true;
    envs.CONFIGARR_DIFF_OUTPUT_FILE = "/tmp/diff.json";
    config.current = {
      seerr: {
        first: { base_url: "http://seerr:5055", api_key: "key" },
        second: { base_url: "http://seerr:5056", api_key: "key" },
        third: { base_url: "http://seerr:5057", api_key: "key" },
      },
    };
    const first = { arrType: "SEERR", instanceName: "first", entries: [] };
    seerrRun.mockResolvedValueOnce({ report: first, errors: [] }).mockRejectedValueOnce(new Error("boom"));

    await expect(run()).rejects.toThrow("boom");

    expect(seerrRun).toHaveBeenCalledTimes(2);
    expect(writeJsonDiffReport).toHaveBeenCalledExactlyOnceWith("/tmp/diff.json", [first], false);
  });

  describe("a Sonarr download client write that was rejected", () => {
    beforeEach(() => {
      config.current = { sonarr: { main: { base_url: "http://sonarr:8989", api_key: "key" } } };
      sonarrRun.mockResolvedValue({
        report: { arrType: "SONARR", instanceName: "main", entries: [] },
        errors: ["Update download client 'qBittorrent' failed: HTTP 400"],
      });
    });

    it("counts the instance as failed", async () => {
      await run();

      expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("SONARR: (0/1/0)"));
    });

    it("rejects the run when STOP_ON_ERROR is enabled", async () => {
      envs.STOP_ON_ERROR = true;

      await expect(run()).rejects.toThrow("SONARR - main failed: Update download client 'qBittorrent' failed: HTTP 400");
    });
  });
});
