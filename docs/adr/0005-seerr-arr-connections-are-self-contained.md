# Seerr arr connections are self-contained

Status: accepted (2026-12-13)

A `seerr:` instance declares each Sonarr/Radarr server with its own `url` and `api_key` instead of referencing a configarr `sonarr:`/`radarr:` instance. Quality profiles, root folders and tags are given by name or path and resolved to IDs through Seerr's own `POST /settings/{sonarr|radarr}/test`, which reports the arr's choices as Seerr sees them. This matches Prowlarr applications, which also carry their own connection fields. It keeps instances independent, so Seerr needs no run ordering after the arrs and works with arrs configarr does not manage. It also handles the common case where Seerr reaches an arr through a different hostname than configarr does.

## Considered Options

- **Reference a configarr arr instance by key**: less duplication, but it couples instances, forces Seerr to sync after the arrs, and reuses a `base_url` that is often wrong from Seerr's network. YAML anchors and secrets already remove most of the duplication.
- **Optional `instance:` reference that fills in url/key**: not needed now. It can be added later without breaking existing config.

## Consequences

If the `/test` call fails (the arr is unreachable from Seerr), that server is skipped and reported, and its existing Seerr entry is left alone, even with unmanaged cleanup on.
