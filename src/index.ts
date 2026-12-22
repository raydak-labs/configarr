// those must be run first!
import "dotenv/config";
import { getEnvs, initEnvs } from "./env";

initEnvs();

import { logger } from "./logger";
import { run } from "./run";

run().catch((err: unknown) => {
  const errorMessage = err instanceof Error ? err.message : String(err);
  // Logged as fatal so no LOG_LEVEL can hide why the run stopped.
  logger.fatal(`Configarr stopped (Detailed logs with env var: LOG_STACKTRACE=true). Error: ${errorMessage}`);
  if (getEnvs().LOG_STACKTRACE) {
    logger.fatal(err);
  }
  process.exitCode = 1;
});
