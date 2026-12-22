import { ChaptarrSyncer } from "./arr/chaptarrSyncer";
import { LidarrSyncer } from "./arr/lidarrSyncer";
import { ProwlarrSyncer } from "./arr/prowlarrSyncer";
import { RadarrSyncer } from "./arr/radarrSyncer";
import { ReadarrSyncer } from "./arr/readarrSyncer";
import { SonarrSyncer } from "./arr/sonarrSyncer";
import { WhisparrSyncer } from "./arr/whisparrSyncer";
import { configureApi, unsetApi } from "./clients/client";
import { getConfig } from "./config";
import type { InstanceDiffReport, InstanceRunResult } from "./diffReport/diffReport.types";
import { ConsoleDiffFormatter } from "./diffReport/formatters/consoleFormatter";
import { writeJsonDiffReport } from "./diffReport/formatters/jsonFormatter";
import { getBuildInfo, getEnvs } from "./env";
import { logBlankLine, logger, logHeading, logInstanceHeading } from "./logger";
import { cloneRecyclarrTemplateRepo } from "./recyclarr-importer";
import { SeerrSyncer } from "./seerr/seerrSyncer";
import { getTelemetryInstance, Telemetry } from "./telemetry";
import { cloneTrashRepo } from "./trash-guide";
import type { ArrType } from "./types/common.types";
import type { InputConfigArrInstance } from "./types/config.types";
import { ConfigValidationError } from "./validation";

/** Syncers that only throw have no value errors to report. */
const withoutErrors = async (report: Promise<InstanceDiffReport>): Promise<InstanceRunResult> => ({ report: await report, errors: [] });

/** Write the reports to CONFIGARR_DIFF_OUTPUT_FILE when it is set. A failed write is only logged. */
const writeDiffOutputFile = (reports: InstanceDiffReport[]) => {
  const diffOutputFile = getEnvs().CONFIGARR_DIFF_OUTPUT_FILE;
  if (diffOutputFile) {
    try {
      writeJsonDiffReport(diffOutputFile, reports, getEnvs().DRY_RUN);
      logger.info(`Diff report written to ${diffOutputFile}`);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.error(`Failed to write diff report to ${diffOutputFile}: ${errorMessage}`);
    }
  }
};

/** Run each enabled instance and tally results, honoring STOP_ON_ERROR. Reports go into `reports` so they survive a stop. */
const runInstances = async <TInstance extends { base_url: string; api_key: string; enabled?: boolean }>(
  arrType: ArrType,
  entries: Record<string, TInstance> | undefined,
  runInstance: (instance: TInstance, instanceName: string) => Promise<InstanceRunResult>,
  reports: InstanceDiffReport[],
) => {
  const status = {
    success: 0,
    failure: 0,
    skipped: 0,
  };

  if (!entries || typeof entries !== "object" || Object.keys(entries).length === 0) {
    logHeading(`No ${arrType} instances defined.`);
    return status;
  }

  logHeading(`Processing ${arrType} ...`);

  for (const [instanceName, instance] of Object.entries(entries)) {
    logInstanceHeading(`Processing ${arrType} Instance: ${instanceName} ...`);

    if (instance.enabled === false) {
      logger.info(`Instance ${arrType} - ${instanceName} is disabled!`);
      status.skipped++;
      continue;
    }

    let stopError: Error | undefined;
    try {
      await configureApi(arrType, instance.base_url, instance.api_key);
      const { report, errors } = await runInstance(instance, instanceName);
      new ConsoleDiffFormatter().format(report);
      reports.push(report);
      if (errors.length === 0) {
        status.success++;
      } else {
        for (const error of errors) {
          logger.error(`Failure during configuring: ${arrType} - ${instanceName}. Error: ${error}`);
        }
        status.failure++;
        if (getEnvs().STOP_ON_ERROR) {
          stopError = new Error(`${arrType} - ${instanceName} failed: ${errors.join("; ")}`);
        }
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.error(
        `Failure during configuring: ${arrType} - ${instanceName} (Detailed logs with env var: LOG_STACKTRACE=true). Error: ${errorMessage}`,
      );
      status.failure++;
      if (getEnvs().LOG_STACKTRACE) {
        logger.error(err);
      }
      if (getEnvs().STOP_ON_ERROR || (err instanceof ConfigValidationError && getEnvs().CONFIGARR_ENFORCE_CONFIG_VALIDATION)) {
        throw err;
      }
    } finally {
      unsetApi();
    }

    if (stopError) throw stopError;

    logBlankLine();
  }

  return status;
};

export const run = async () => {
  logger.info(`Support the project: https://ko-fi.com/blackdark93 - Star on Github! https://github.com/raydak-labs/configarr`);
  logger.info(`Configarr Version: ${getEnvs().CONFIGARR_VERSION}`);

  const buildInfo = getBuildInfo();
  const shaDisplay = buildInfo.githubSha ? buildInfo.githubSha.slice(0, 7) : "unknown";
  logger.debug(`Build Info: ${buildInfo.buildTime || "unknown"} | ${shaDisplay} | (run id) ${buildInfo.githubRunId || "unknown"}`);

  if (getEnvs().DRY_RUN) {
    logger.info("DryRun: Running in dry-run mode!");
  }

  const globalConfig = getConfig();

  await cloneRecyclarrTemplateRepo();
  await cloneTrashRepo();

  const totalStatus: string[] = [];

  const disabledArrs: string[] = [];

  const allReports: InstanceDiffReport[] = [];

  const runEnabled = async <TInstance extends { base_url: string; api_key: string; enabled?: boolean }>(
    arrType: ArrType,
    enabled: boolean | undefined,
    entries: Record<string, TInstance> | undefined,
    runInstance: (instance: TInstance, instanceName: string) => Promise<InstanceRunResult>,
  ) => {
    if (enabled == null || enabled) {
      try {
        const status = await runInstances(arrType, entries, runInstance, allReports);
        totalStatus.push(`${arrType}: (${status.success}/${status.failure}/${status.skipped})`);
      } catch (err: unknown) {
        // Changes made before the stop are already applied, so the file must still list them.
        writeDiffOutputFile(allReports);
        throw err;
      }
    } else {
      logger.debug(`${arrType} disabled in config`);
      disabledArrs.push(arrType);
    }
  };

  if (Telemetry.isEnabled({ enabled: globalConfig.telemetry })) {
    const allInstances: Record<string, InputConfigArrInstance[]> = {};
    const telemetryArrs: { type: ArrType; config: Record<string, InputConfigArrInstance> | undefined }[] = [
      { type: "SONARR", config: globalConfig.sonarr },
      { type: "RADARR", config: globalConfig.radarr },
      { type: "WHISPARR", config: globalConfig.whisparr },
      { type: "READARR", config: globalConfig.readarr },
      { type: "CHAPTARR", config: globalConfig.chaptarr },
      { type: "LIDARR", config: globalConfig.lidarr },
    ];
    for (const { type, config } of telemetryArrs) {
      allInstances[type] = config ? Object.values(config) : [];
    }

    getTelemetryInstance().trackFeatureUsage(globalConfig, allInstances);
  }

  await runEnabled("SONARR", globalConfig.sonarrEnabled, globalConfig.sonarr, (instance, name) =>
    withoutErrors(new SonarrSyncer().run(globalConfig, instance, name)),
  );
  await runEnabled("RADARR", globalConfig.radarrEnabled, globalConfig.radarr, (instance, name) =>
    withoutErrors(new RadarrSyncer().run(globalConfig, instance, name)),
  );
  await runEnabled("WHISPARR", globalConfig.whisparrEnabled, globalConfig.whisparr, (instance, name) =>
    withoutErrors(new WhisparrSyncer().run(globalConfig, instance, name)),
  );
  await runEnabled("READARR", globalConfig.readarrEnabled, globalConfig.readarr, (instance, name) =>
    withoutErrors(new ReadarrSyncer().run(globalConfig, instance, name)),
  );
  await runEnabled("CHAPTARR", globalConfig.chaptarrEnabled, globalConfig.chaptarr, (instance, name) =>
    withoutErrors(new ChaptarrSyncer().run(globalConfig, instance, name)),
  );
  await runEnabled("LIDARR", globalConfig.lidarrEnabled, globalConfig.lidarr, (instance, name) =>
    withoutErrors(new LidarrSyncer().run(globalConfig, instance, name)),
  );
  await runEnabled("PROWLARR", globalConfig.prowlarrEnabled, globalConfig.prowlarr, (instance, name) =>
    withoutErrors(new ProwlarrSyncer().run(instance, name)),
  );
  await runEnabled("SEERR", globalConfig.seerrEnabled, globalConfig.seerr, (instance, name) => new SeerrSyncer().run(instance, name));

  logBlankLine();
  if (disabledArrs.length > 0) {
    logger.info(`Disabled Arrs: ${disabledArrs.join(", ")}`);
  }
  logger.info(`Execution Summary (success/failure/skipped) instances: ${totalStatus.join(" - ")}`);

  writeDiffOutputFile(allReports);

  if (Telemetry.isEnabled()) {
    await getTelemetryInstance().finalizeTracking();
  }
};
