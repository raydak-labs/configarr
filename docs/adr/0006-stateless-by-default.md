# Keep the sync engine stateless by default

Status: accepted (2026-12-27)

Configarr's sync engine stays stateless by default and does not adopt a shared state database (such as SQLite or a central JSON state file). Features reconcile YAML config against each app's live API rather than tracking managed resources, renames, or secret hashes locally.

Feature-local persistent state under `ROOT_PATH/state` (`getStateDir()` in `src/env.ts`) is allowed only as a last resort when all four conditions hold:

- **Unobservable API gap**: The target app's live API cannot report enough state to converge safely, and no stateless probe or idempotent retry solves it (for example, Seerr's `POST /settings/jellyfin` updates `serverId` while `GET /settings/jellyfin/library` does not record which server its cached libraries came from, handled in `src/seerr/pendingRefreshState.ts`).
- **Fail-safe on loss**: Losing or not persisting `ROOT_PATH/state` degrades safely without corrupting the target app or permanently orphaning resources. When `ROOT_PATH/state` is unwritable, a feature may fail closed and skip its state-dependent write rather than proceeding unsafely.
- **Isolated, lock-free flat files**: Each feature stores data in its own subdirectory (`<stateDir>/<feature>/<endpointHash>/`) using immutable markers (`flag: "wx"`) or atomic temp-and-rename writes, with no cross-feature coupling and no file locks.
- **No secrets on disk**: Never write API keys, passwords, or unsalted secret hashes to state files.

## Considered Options

- **Shared SQLite database (`node:sqlite` / `bun:sqlite`)**: Adds a schema-migration and runtime boundary across Node Docker images and Bun standalone CLI binaries (`.github/workflows/cli-release.yml`). SQLite locking (especially WAL mode) is also fragile on NFS and SMB shares common in homelab and Kubernetes setups.
- **State-tracked resource ownership and secret hashing**: Tracking which resources Configarr created (instead of declarative `delete_unmanaged` with explicit `ignore` lists) creates a second source of truth that silently orphans resources when container state is lost or Configarr runs from another host. Hashing masked secrets locally cannot detect out-of-band edits in the app UI, whereas stateless probes (`docs/adr/0002-probe-download-client-secrets-before-writes.md`) already detect credential rejection (though a changed credential that still authenticates appears unchanged).

## Consequences

- Ephemeral deployments (`docker compose run --rm`, Kubernetes `CronJob`) continue to work with only `/app/config` and `/app/repos` mounted; containers with a read-only root filesystem still need a writable mount (such as `emptyDir` or `tmpfs`) at `/app/state` (or `ROOT_PATH/state` when `ROOT_PATH` is overridden) for features that write a marker before mutating. Persisting `/app/state` (or `ROOT_PATH/state`) across runs is optional, but required for those features to recover after a failed library refresh as well as a crash.
- Disposable caches (such as cloned template repos in `/app/repos` or future HTTP template caches) stay separate from runtime state.
- Revisit this decision only if Configarr adds a long-running UI or watch daemon (which should own its own persistence outside the one-shot sync engine) or if three or more independent sync features hit proven unobservable-API gaps.
