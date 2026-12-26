# *arr live e2e tests

Opt-in Vitest suite against real *arr containers. **Not** part of `pnpm test`. Stack lives in `tests/arr-e2e/` (not `examples/full`).

Covers: **Sonarr**, **Radarr**, **Whisparr**, **Readarr**, **Lidarr** (nightly), **Prowlarr**, **Seerr** (experimental), plus a **Deluge** download client for the secret e2e.

## Local

```bash
cd tests/arr-e2e
PUID=$(id -u) PGID=$(id -g) docker compose up -d
```

Wait until APIs respond (first boot ~30–90s), then from repo root:

```bash
pnpm test:e2e:arr
```

The suite only runs through its own config (`vitest.arr-e2e.config.ts`); `pnpm test` covers `src/**` and never picks it up, so there is no env flag to remember. If no container answers, the run fails immediately telling you to start the stack. Named volumes hold the DBs. Sonarr, Radarr, Readarr, Lidarr and Prowlarr get their API key from `<APP>__AUTH__APIKEY` env vars. Whisparr's eros base ignores those, so its container copies `fixtures/whisparr-config/config.xml` into the volume before starting. `/data/e2e` and `/data/e2e-b` are bind-mounted, so `PUID`/`PGID` must be your own user or *arr refuses the root folders.

## Layout and run order

One file per *arr, each owning its container end to end. `pnpm test:e2e:arr` runs everything in one vitest invocation (~30s locally) through the projects in `vitest.arr-e2e.config.ts`:

- One project per app and version, named as in `docker-compose.yml`: `sonarr-v4`, `sonarr-v5`, `radarr-v5`, `radarr-v6`, `radarr-v7`, `whisparr-v3`, `readarr-v0`, `lidarr-nightly`, `prowlarr-v2`. The Sonarr and Radarr feature files run once per version. Radarr projects assert the connected major (`radarr-v6` skips it when `RADARR_BASE_URL` is overridden).
- `pipeline` — `pipeline.e2e.test.ts`, which drives every default container from one config.yml. It has `sequence.groupOrder: 1`, so it starts after the other projects finish.
- `seerr-v3` — `seerr.e2e.test.ts` against the Seerr container. It has `sequence.groupOrder: 2`, after `pipeline`, so Seerr features that connect to the default `sonarr` (v4) and `radarr` (v6) containers see arr apps nobody else is changing. It takes about a second. No Seerr version matrix.

All other projects own disjoint containers and run concurrently. `ARR_E2E_SEQUENTIAL=true` runs one file at a time (~230s). Run a subset with `pnpm test:e2e:arr --project <name>` (repeatable), e.g. `--project radarr-v5 --project radarr-v7`. Projects on default containers and `pipeline` wait for every default container, so keep the whole stack up.

Each project's global setup waits for its containers, warms a shared Recyclarr/TRaSH cache in the OS temp dir under a cross-process lock (the only git network access), snapshots it into a per-invocation run directory, and pins `trashRevision` to the snapshot's commit, so configarr runs never `git pull`. Each project then copies that snapshot into a project-specific clone, because configarr checks out its revision on every run and concurrent projects sharing one clone would race on `.git/index.lock`. The run directory, including every config workspace, is deleted in teardown. configarr runs with an empty `HOME` so the user's git config stays out (simple-git drops `GIT_CONFIG_*`).

Each project's global setup also bundles `src/index.ts` (the Docker image's CLI) and `configarrWorker.ts` with esbuild. The warm-up runs the CLI as a fresh process. Tests run configarr in one long-lived worker per test file (`configarrRunner.ts`): it resets env, config, TRaSH cache, telemetry and the API client before each job, and returns stdout, stderr and the exit code like a process would. Per-run process startup was about 60% of CI time.

Each file cleans its *arr in `beforeAll`, snapshots the server-wide settings it overwrites (UI, media management, naming, default delay profile, quality definitions, download-client config), and restores plus cleans again in `afterAll` — regardless of which test failed.

Every *arr that exposes `allowedHosts` rejects a host-settings write when authentication is not `enabled` and the list is empty, and Host Filtering reads the list once at process start. `seed-arr-config.sh` is the compose entrypoint for Sonarr (v4/v5), Radarr (v6/v7), Lidarr, Prowlarr and Chaptarr: before the image's own start command (`/init`, or Chaptarr's `/entrypoint.sh`) it merges `localhost,127.0.0.1,<service>` into `config.xml`, so the list is non-empty and container-to-container calls pass after any restart on retained volumes. Radarr v5 and Readarr have no `allowedHosts` field; Whisparr ships it in its `config.xml`.

Seerr takes its API key from the `API_KEY` env var, but answers `/settings/*` with 403 until its setup wizard has created admin user id 1, and configarr does not run the wizard. `seed-seerr.sh` is its compose entrypoint: it starts Seerr, waits until `/api/v1/status` answers (migrations have created the `user` table by then), runs `insert or ignore` of admin user id 1 (`permissions=2`, `userType=2`) through `node:sqlite`, and then waits on the Seerr process. On a kept volume the row exists and nothing changes. The Seerr project's global setup waits for `/api/v1/settings/main` to return 200, so tests never see the unseeded instance. Test code never shells out to `docker`, so `SEERR_BASE_URL` / `SEERR_API_KEY` can point the suite at any set-up Seerr. `seerr.e2e.test.ts` snapshots main settings in `beforeAll` and posts the snapshot back (minus the read-only `apiKey`) in `afterAll`; Seerr deep-merges that POST, so every key the tests touched returns to its old value. The notifications block snapshots every agent the same way; agent POSTs replace the whole agent, so posting each snapshot back restores it.

The `jellyfin-stub` service is the media server Seerr's `media_server` tests point at (`http://jellyfin-stub:8096` from Seerr, `http://127.0.0.1:18096` from the tests; override with `JELLYFIN_STUB_SEERR_URL` / `JELLYFIN_STUB_BASE_URL` / `JELLYFIN_STUB_TOKEN`). It answers 401 unless the MediaBrowser `Token` matches, and logs every request; `DELETE /__requests` returns and clears that log, which is how the tests check whether Seerr contacted the media server. `PUT /__config` overrides the stub's token, server info, libraries, or failure mode for failed-sync tests, and `DELETE /__config` resets it. The Seerr project's global setup also waits for it. The media-server tests set `mediaServerType` to Jellyfin through `/settings/main` (configarr only asserts it) and put the old value back in `afterAll`. `beforeAll` also snapshots the Jellyfin block and seeds a stub connection that differs from the create config, so a rerun after an interrupted test still writes. `afterAll` posts a configured snapshot back, libraries included; Seerr re-tests every POST, so an unconfigured block cannot be written back and the stub stays.

## Ports / API key

Override with `SONARR_BASE_URL`, `SONARR_API_KEY`, …, `PROWLARR_BASE_URL`, `PROWLARR_API_KEY`, `SEERR_BASE_URL`, `SEERR_API_KEY`. The normal suite tests Sonarr v4 and v5. The `sonarr-v5` project defaults to port `18990` and the test API key; override it independently with `SONARR_V5_BASE_URL` and `SONARR_V5_API_KEY`.

Radarr v5 and v7 run as the `radarr-v5` / `radarr-v7` projects; `radarr-v6` uses the default container.
Override their connections with `RADARR_V5_BASE_URL` / `RADARR_V5_API_KEY`
(and `V7`). v6 is the default container and uses `RADARR_BASE_URL`.
V7 is pinned to `develop-7.0.0.10815-ls275` (Radarr 7.0.0.10815). Refresh the tag, digest, and
the API specification in `generate-api.ts` together. Sonarr v5 is `develop-5.0.0.2941-ls207` (`v5-nightly`). The full Radarr coverage column below
runs on each major, including templates, settings and CRUD/idempotency.

The Radarr versions and the two Sonarr containers use separate config/database volumes. Do not share their volumes or use `docker compose down -v` if the local test databases should be retained.

| App          | URL                    | API key                               |
| ------------ | ---------------------- | ------------------------------------- |
| Sonarr v4    | http://127.0.0.1:18989 | `e2etestapikey0123456789abcdef012`    |
| Sonarr v5    | http://127.0.0.1:18990 | same                                  |
| Radarr v6    | http://127.0.0.1:17878 | same                                  |
| Radarr v5    | http://127.0.0.1:17879 | same                                  |
| Radarr v7    | http://127.0.0.1:17880 | same                                  |
| Whisparr     | http://127.0.0.1:16969 | same                                  |
| Readarr      | http://127.0.0.1:18787 | same                                  |
| Lidarr       | http://127.0.0.1:18686 | same                                  |
| Prowlarr     | http://127.0.0.1:19696 | same                                  |
| Deluge       | http://127.0.0.1:18112 | web UI password `deluge` (secret e2e) |
| Deluge empty | http://127.0.0.1:18113 | empty password (secret e2e)           |
| FlareSolverr | http://127.0.0.1:18191 | — (Prowlarr proxy only)               |
| Seerr        | http://127.0.0.1:15055 | same                                  |

The download-client secret tests seed Deluge clients in Sonarr, so the *arr container must be able to reach `deluge:8112` and `deluge-empty:8112`. Override the host and password with `DELUGE_E2E_HOST` / `DELUGE_E2E_PASSWORD`; the host-side readiness check uses `DELUGE_BASE_URL` (default `http://127.0.0.1:18112`). The empty-password test uses `DELUGE_EMPTY_E2E_HOST` and `DELUGE_EMPTY_BASE_URL` (default `http://127.0.0.1:18113`); its `web.json` fixture is mounted as `web.conf` and sets an empty password.

## File map

| File                       | Role                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `docker-compose.yml`       | Media *arr + Sonarr/Radarr version fixtures + Prowlarr + Deluge + FlareSolverr + Seerr                               |
| `seed-arr-config.sh`       | *arr entrypoint: seeds `AllowedHosts` in `config.xml` before the app starts                                          |
| `seed-seerr.sh`            | Seerr entrypoint: seeds admin user id 1 once migrations ran                                                          |
| `jellyfin-stub.mjs`        | Jellyfin stand-in for Seerr's `media_server`: `/System/Info`, two libraries, token check, request log               |
| `fixtures/deluge/web.json` | Empty-password Deluge web config for the empty-secret e2e                                                            |
| `globalSetup.ts`           | Per project: wait for its APIs, warm and snapshot the template repos                                                 |
| `helpers.ts`               | Clients, config workspaces, assertions, cleanup, snapshot/restore                                                    |
| `missingInclude.ts`        | Shared test: a URL include that becomes unavailable deletes nothing                                                  |
| `configarrRunner.ts`       | Bundles configarr; runs it as a process (warm-up) or in the per-file worker (tests)                                  |
| `configarrWorker.ts`       | Worker entry: one configarr run per stdin job, state reset in between                                                |
| `config.ts`                | Only the config fragments that are identical for every *arr                                                          |
| `sonarr.e2e.test.ts`       | All Sonarr features + Recyclarr `WEB-1080p` include                                                                  |
| `radarr.e2e.test.ts`       | All Radarr features + Recyclarr `HD Bluray + WEB` include                                                            |
| `whisparr.e2e.test.ts`     | All Whisparr features                                                                                                |
| `readarr.e2e.test.ts`      | All Readarr features + metadata profiles, object root folders                                                        |
| `lidarr.e2e.test.ts`       | All Lidarr features + metadata profiles, `items[]` delay profiles (#481)                                             |
| `prowlarr.e2e.test.ts`     | Tags, sync profiles, proxies, indexers, applications, download clients                                               |
| `pipeline.e2e.test.ts`     | All six instances in one config.yml, twice, plus the cross-cutting instance `tags:` / `delete_unmanaged_tags:` block |
| `seerr.e2e.test.ts`        | Seerr (experimental): main settings, Radarr/Sonarr servers + cleanup, media server, notifications                    |

Per-*arr files are deliberately duplicated instead of generated from a shared factory: the payloads differ per app, and `if (kind === …)` in a test hides which app is actually being asserted. Only *arr-agnostic code is shared (`helpers.ts`, `config.ts`).

## Coverage

Host settings run on Sonarr v5 and Radarr v7; v4/v5/v6 reject the v7/v5-only authentication block before other writes.
The backup policy (`backup_folder`, `backup_interval`, `backup_retention`) is a separate part of `host_config` and runs on every app and version.
Chaptarr runs the same suite as Readarr in `chaptarr.e2e.test.ts`; the compose stack exposes it as `CHAPTARR` on `18788`.
Seerr has its own features and no column below: main settings are CUI (listed keys land in GET `/settings/main`, unlisted keys stay as they were, a dry run writes nothing). Notification agents are CUI plus cleanup: listed keys land in GET `/settings/notifications/<agent>`, a reformatted webhook `jsonPayload` is no change, and `delete_unmanaged` disables a seeded enabled agent while `options`/`types` and ignored agents stay. Radarr/Sonarr servers are CUI plus cleanup against the default `radarr`/`sonarr` containers: servers are created and a rotated `api_key` updates (masked in the report), profile/directory/tag names resolve through Seerr's connection test, a name two Seerr servers share and an unknown profile are errors that change nothing, and `delete_unmanaged` deletes unlisted servers while ignored ones stay, each with an idempotent second run. The media server is CUI against the Jellyfin stub: settings and the enabled `libraries` set land in GET `/settings/jellyfin` and `/settings/jellyfin/library`, the idempotent run leaves the stub's request log empty (no live test), a wrong `api_key` fails the instance and writes nothing, and a failed library sync after a connection change is retried on the next identical run before returning to a read-only idempotent run.

Feature × arr × create / update / delete / idempotent (second run Diff Report `(up to date - no changes)` + GET). `C` create, `U` update, `D` delete, `I` idempotent. `—` not applicable.

| Feature                        | Sonarr   | Radarr   | Whisparr | Readarr  | Lidarr   | Prowlarr |
| ------------------------------ | -------- | -------- | -------- | -------- | -------- | -------- |
| Custom formats                 | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     | —        |
| Quality profiles               | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     | —        |
| Quality profile clones         | CI       | CI       | CI       | CI       | CI       | —        |
| Quality definitions            | CUI      | CUI      | CUI      | CUI      | CUI      | —        |
| Root folders                   | CDI      | CDI      | CDI      | CUDI     | CUDI     | —        |
| Media settings (MM/naming/UI)  | CUI      | CUI      | CUI      | CUI      | CUI      | —        |
| General auth/TLS settings      | CUI      | CUI      | —        | —        | —        | —        |
| Backup policy (`host_config`)  | CUI      | CUI      | CUI      | CUI      | CUI      | CUI      |
| Delay profiles                 | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     | —        |
| Release profiles               | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     | —        |
| Download clients (blackhole)   | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     |
| Existing indexer settings      | UI       | UI       | —        | —        | —        | —        |
| Global indexer config          | CUI      | CUI      | CUI      | CUI      | CUI      | —        |
| Notifications                  | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     | CUDI     |
| DC config / remote paths       | CUI / CD | CUI / CD | CUI / CD | CUI / CD | CUI / CD | —        |
| Metadata profiles              | —        | —        | —        | CUDI     | CUDI     | —        |
| Metadata generation            | UI       | UI       | —        | —        | —        | —        |
| Tags                           | CDI      | CDI      | —        | —        | —        | CDI      |
| Sync profiles                  | —        | —        | —        | —        | —        | CUDI     |
| Applications                   | —        | —        | —        | —        | —        | CUDI     |
| Indexer proxies (FlareSolverr) | —        | —        | —        | —        | —        | CUDI     |
| Indexers                       | —        | —        | —        | —        | —        | CUDI     |
| TRaSH/Recyclarr templates      | C        | C        | —        | —        | —        | —        |
| Include `rename`               | CI       | CI       | —        | —        | —        | —        |
| Missing include                | CI       | CI       | CI       | CI       | CI       | —        |

Missing include (`missingInclude.ts`, Chaptarr too) serves a URL template from a local server that then answers 503: with every cleanup enabled nothing the template supplied is deleted, creates still happen, and the first complete run cleans up again.

Letters = asserted GET after a configarr write/omit. Root-folder **update** for Sonarr/Radarr/Whisparr is N/A (path identity). Lidarr/Readarr update the folder `name` via YAML. Tags have no update API. Media-arr **CD** is the instance `tags:` / `delete_unmanaged_tags:` block, asserted on Sonarr in `pipeline.e2e.test.ts` and on each Radarr major in `radarr.e2e.test.ts`: it drops a seeded orphan tag while keeping a label listed in `tags` and a label referenced only by a managed delay profile. It is the same schema on all five, so Whisparr, Readarr and Lidarr are not re-asserted. Download clients and indexers stay `enable: false` (configuration only; no live download/search), except the Sonarr, Radarr and Prowlarr Deluge cases that exercise `update_password_on_test_fail` (password-only probe, credential replacement, empty secret) and the Sonarr qBittorrent case that checks an unreachable client keeps its stored secret. Prowlarr indexer fields are matched ignoring case and underscores: `prowlarr.e2e.test.ts` writes `single_file_release_use_filename` on a live schema that spells it that way, then updates it through the camelCase alias. DC **U** is `priority`. The delay-profile mapper is additionally exercised directly per *arr (legacy payload, or `items[]` for Lidarr).

## Rules for new sync features

- Extend every `tests/arr-e2e/<arr>.e2e.test.ts` the feature applies to. Copy the block and adjust the payload; do not add an `if` on the *arr type.
- Prefix managed names `e2e-`. Ignore lists for `delete_unmanaged_*` come from `nonE2eNames(...)`, never from the raw server list. Never `root_folders: []` — keep the pre-existing folders in the YAML.
- Assert GET + second-run diff up to date. Do not regex stdout for `Created`/`Updated`/`Deleted`.
- Poll with `waitUntil` where the *arr applies a write asynchronously (quality definitions, remote paths).
- Snapshot anything server-wide you overwrite and restore it in `afterAll`. Host settings carry the boot-time `allowedHosts` seed as fixture state, so snapshot and restore them normally.
- Construct clients with `new SonarrClient(...)` (etc.). Do not call `configureApi`.
- See this README as the coverage source of truth.

## Known gaps

- **No qBittorrent / usenet backend.** Download-client e2e uses TorrentBlackhole with `enable: false`. Disabled clients are saved with `forceSave` so *arr does not connection-test a downloader.
- **Indexers** are created `enable: false` (config only). FlareSolverr is in compose for the Prowlarr proxy, same image as `examples/full`.
- **TRaSH/Recyclarr templates** are a Sonarr/Radarr create-only smoke (`WEB-1080p` / `HD Bluray + WEB`). No CUDI.
- **Whisparr 3.5.0 rejects its own default naming config** (`movieFolderFormat` / `sceneFolderFormat` must start with a literal subfolder, `sceneImportFolderFormat` must not be empty). A `PUT /config/naming` that carries those defaults 400s, so `media_naming_api` on Whisparr needs valid folder formats in the YAML. `restoreMediaBaseline` therefore skips writes that would not change anything.
- **Prowlarr applications** point at the Sonarr and Radarr containers. Prowlarr may create indexers there; the media-manager tests only update their own named fixtures.
- **Seerr seeding couples to Seerr's internal `user` table.** `seed-seerr.sh` inserts the admin row directly, because Seerr has no API to create the first admin without a Plex/Jellyfin/Emby login. A Seerr release that changes that table's required columns breaks the seed, not configarr; fix the `insert` in `seed-seerr.sh`.
- **Seerr media server runs against a stub, not a real Jellyfin.** `jellyfin-stub.mjs` (on the Seerr image's Node, so no extra pull) answers only `/System/Info` and `/Library/MediaFolders`. A real Jellyfin costs about 250 MB plus a wizard bootstrap, and an unfinished wizard accepts any key, which would hide wrong-key failures. The stub can drift from Jellyfin's responses.
- **Plex is not supported** as a Seerr media server (`type: plex` is a schema error): its token is bound to plex.tv and cannot be set headlessly.
- **Emby is unit-tested only.** Seerr drives Emby through the same `/settings/jellyfin` code path; no Emby container or stub runs.
- **In-use tags are never asserted against a live server.** A `delete_unmanaged_tags` run that hits a 409 needs a tag held by a resource configarr does not manage (import list, indexer), and no client in this repo exposes those endpoints. The `onInUse: "skip"` and `onInUse: "throw"` policies are covered in `src/tags/tags.test.ts` instead.
