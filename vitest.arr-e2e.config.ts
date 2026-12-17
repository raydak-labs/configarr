import { defineConfig } from "vitest/config";

const API_KEY = "e2etestapikey0123456789abcdef012";
const TESTS = "tests/arr-e2e";

/** One feature file against one container. The name is the app and version shown in vitest output. */
function project(name: string, file: string, env: Record<string, string> = {}, groupOrder = 0) {
  return {
    extends: true as const,
    test: { name, include: [`${TESTS}/${file}`], env: { ARR_E2E_PROJECT_NAME: name, ...env }, sequence: { groupOrder } },
  };
}

const env = process.env;
// The default Radarr container is v6; skip the assertion when the URL is overridden to an unknown major.
const defaultRadarrMajor = env.RADARR_EXPECTED_MAJOR ?? (env.RADARR_BASE_URL ? undefined : "6");

// Projects with groupOrder 0 own disjoint containers and run concurrently; the pipeline drives every
// default container, so it waits for group 0 to finish. Each project runs its own globalSetup.
// Versions follow tests/arr-e2e/docker-compose.yml.
export default defineConfig({
  test: {
    testTimeout: 600_000,
    hookTimeout: 180_000,
    globalSetup: [`${TESTS}/globalSetup.ts`],
    // ARR_E2E_SEQUENTIAL=true runs one file at a time, for debugging or slow hosts.
    maxWorkers: env.ARR_E2E_SEQUENTIAL === "true" ? 1 : 10,
    projects: [
      project("sonarr-v4", "sonarr.e2e.test.ts"),
      project("sonarr-v5", "sonarr.e2e.test.ts", {
        SONARR_BASE_URL: env.SONARR_V5_BASE_URL ?? "http://127.0.0.1:18990",
        SONARR_API_KEY: env.SONARR_V5_API_KEY ?? API_KEY,
      }),
      project("radarr-v5", "radarr.e2e.test.ts", {
        RADARR_BASE_URL: env.RADARR_V5_BASE_URL ?? "http://127.0.0.1:17879",
        RADARR_API_KEY: env.RADARR_V5_API_KEY ?? API_KEY,
        RADARR_EXPECTED_MAJOR: "5",
      }),
      project("radarr-v6", "radarr.e2e.test.ts", defaultRadarrMajor ? { RADARR_EXPECTED_MAJOR: defaultRadarrMajor } : {}),
      project("radarr-v7", "radarr.e2e.test.ts", {
        RADARR_BASE_URL: env.RADARR_V7_BASE_URL ?? "http://127.0.0.1:17880",
        RADARR_API_KEY: env.RADARR_V7_API_KEY ?? API_KEY,
        RADARR_EXPECTED_MAJOR: "7",
      }),
      project("whisparr-v3", "whisparr.e2e.test.ts"),
      project("readarr-v0", "readarr.e2e.test.ts"),
      project("chaptarr", "chaptarr.e2e.test.ts", {
        CHAPTARR_BASE_URL: env.CHAPTARR_BASE_URL ?? "http://127.0.0.1:18788",
        CHAPTARR_API_KEY: env.CHAPTARR_API_KEY ?? API_KEY,
      }),
      project("lidarr-nightly", "lidarr.e2e.test.ts"),
      project("prowlarr-v2", "prowlarr.e2e.test.ts"),
      project("pipeline", "pipeline.e2e.test.ts", {}, 1),
      // Seerr resolves names against the default sonarr/radarr containers, so it waits until nothing else changes them.
      // It reaches them as radarr:7878/sonarr:8989; setup must use the same containers, not an overridden *_BASE_URL.
      project(
        "seerr-v3",
        "seerr.e2e.test.ts",
        {
          RADARR_BASE_URL: "http://127.0.0.1:17878",
          RADARR_API_KEY: API_KEY,
          SONARR_BASE_URL: "http://127.0.0.1:18989",
          SONARR_API_KEY: API_KEY,
        },
        2,
      ),
    ],
  },
});
