---
sidebar_position: 4
title: Experimental Support
description: "Experimental and testing support for other *Arr tools"
keywords: [configarr configuration, yaml config, custom formats, expermintal, whisparr, readarr, lidarr, prowlarr, seerr]
---

# Experimental support

This section describes experimental support for other \*Arr tools.
This means that some features of configarr are working as expected but not every feature must be supported.

:::warning
This is experimental and testing support. Support could be dropped in the future.
:::

## Whisparr v3

Experimental support for Whisparr was added with [v1.4.0](https://github.com/raydak-labs/configarr/releases/tag/v1.4.0).

Configuration is mostly equal to the Sonarr or Radarr.

Following things are currently not supported or tested:

- quality definition preset is not evaluated
  ```yaml
  quality_definition:
    type: movie # not checked yet
  ```
- initial language of quality profiles is not correct -> `0`
- no available presets because nothings provided in TRaSH-Guides or recyclarr -> needs to be done manually with local templates and custom formats

### Configuration File

Check [configuration file reference](/docs/configuration/config-file#custom-format-definitions) for more information.

```yaml title="config.yml"
localCustomFormatsPath: /app/cfs
localConfigTemplatesPath: /app/templates

customFormatDefinitions:
  - trash_id: example-in-config-cf
    trash_scores:
      default: -10000
    trash_description: "Language: German Only"
    name: "Language: Not German"
    includeCustomFormatWhenRenaming: false
    specifications:
      - name: Not German Language
        implementation: LanguageSpecification
        negate: true
        required: false
        fields:
          value: 4

# experimental support: check https://configarr.rayak.de/docs/configuration/experimental-support
whisparr:
  instance1: # Instance name (can be any unique identifier)
    base_url: http://whisparr:6969 # instance URL
    api_key: !secret WHISPARR_API_KEY # Reference to API key in secrets.yml

    quality_definition:
      type: movie # TODO: not checked yet

    include:
      # only custom defined templates available
      - template: whisparr

    custom_formats: # Custom format assignments
      - trash_ids:
          - example-in-config-cf
        assign_scores_to:
          - name: ExampleProfile
            score: 1000

    quality_profiles:
      # TODO: language not correctly mapped
      - name: ExampleProfile
        upgrade:
          until_score: 200
          # Not supported in whisparr
          #min_format_score: 200
```

## Readarr v1

Experimental support for Readarr was added with [v1.4.0](https://github.com/raydak-labs/configarr/releases/tag/v1.4.0).

Metadata profiles support was added with [v1.19.0](https://github.com/raydak-labs/configarr/releases/tag/v1.19.0).

Configuration is mostly equal to the Sonarr or Radarr.

Following things are currently not supported or tested:

- quality definition preset is not evaluated
  ```yaml
  quality_definition:
    type: movie # not checked yet
  ```
- no available presets because nothings provided in TRaSH-Guides or recyclarr -> needs to be done manually with local templates and custom formats

### Configuration File

Check [configuration file reference](/docs/configuration/config-file#custom-format-definitions) for more information.

```yaml title="config.yml"
localCustomFormatsPath: /app/cfs
localConfigTemplatesPath: /app/templates

customFormatDefinitions:
  - trash_id: example-release-title-cf
    trash_scores:
      default: 0
    name: ExampleReleaseTitleCF
    includeCustomFormatWhenRenaming: false
    specifications:
      - name: Preferred Words
        implementation: ReleaseTitleSpecification
        negate: false
        required: false
        fields:
          value: "\\b(SPARKS|Framestor)\\b"

# experimental support: check https://configarr.rayak.de/docs/configuration/experimental-support
readarr:
  instance1: # Instance name (can be any unique identifier)
    base_url: http://readarr:8787 # instance URL
    api_key: !secret READARR_API_KEY # Reference to API key in secrets.yml

    # not supported
    # quality_definition:
    #   type: movie # Quality definition type

    include:
      # only custom defined templates available
      - template: readarr

    custom_formats: # Custom format assignments
      - trash_ids:
          - example-release-title-cf
        assign_scores_to:
          - name: ExampleProfile
            score: 1000

    quality_profiles:
      - name: ExampleProfile
        upgrade:
          until_score: 200

    # Metadata Profiles (since v1.19.0)
    metadata_profiles:
      - name: Standard
        min_popularity: 10
        skip_missing_date: true
        skip_missing_isbn: false
        skip_parts_and_sets: false
        skip_secondary_series: false
        allowed_languages:
          - eng # ISO 639-3 language codes
          - deu
          - null # Allow books with no language
        min_pages: 50
        must_not_contain:
          - "Abridged"
          - "Large Print"

    # Delete unmanaged metadata profiles (since v1.19.0)
    delete_unmanaged_metadata_profiles:
      enabled: true
      ignore:
        - Default
```

:::tip Language Codes
Readarr metadata profiles use **ISO 639-3** language codes (3-letter codes like `eng`, `deu`, `fra`).
:::

## Chaptarr

Chaptarr is a Readarr fork with separate ebook and audiobook sides. It has its own `chaptarr:`
section and its own API client, generated from Chaptarr's OpenAPI spec. It covers metadata
profiles, release profiles, download clients and notifications like `readarr:`. Root folders ignore
`monitor` and `monitor_new_items` with a warning, and quality profiles do not take `language`.

```yaml title="config.yml"
chaptarr:
  books:
    base_url: http://chaptarr:8789
    api_key: !secret CHAPTARR_API_KEY
    media_type: ebook # ebook | audiobook | mixed
    root_folders:
      - path: /books
        name: Books
        metadata_profile: Standard
        quality_profile: E-Book
    quality_profiles:
      - name: E-Book
        upgrade:
          until_score: 200
```

See [Chaptarr media types](/docs/configuration/config-file#chaptarr-media-types) for the
root-folder and naming rules.

## Lidarr v2

Experimental support for Lidarr was added with [v1.8.0](https://github.com/raydak-labs/configarr/releases/tag/v1.8.0).

Configuration is mostly equal to the Sonarr or Radarr.

Following things are currently not supported or tested:

- quality definition preset is not evaluated
  ```yaml
  quality_definition:
    type: movie # not checked yet
  ```
- no available presets because nothings provided in TRaSH-Guides or recyclarr -> needs to be done manually with local templates and custom formats

### Configuration File

Check [configuration file reference](/docs/configuration/config-file#custom-format-definitions) for more information.

```yaml title="config.yml"
localCustomFormatsPath: /app/cfs
localConfigTemplatesPath: /app/templates

customFormatDefinitions:
  - trash_id: example-release-title-cf
    trash_scores:
      default: 0
    name: ExampleReleaseTitleCF
    includeCustomFormatWhenRenaming: false
    specifications:
      - name: Preferred Words
        implementation: ReleaseTitleSpecification
        negate: false
        required: false
        fields:
          value: "\\b(SPARKS|Framestor)\\b"

# experimental support: check https://configarr.rayak.de/docs/configuration/experimental-support
lidarr:
  instance1:
    # Set the URL/API Key to your actual instance
    base_url: http://lidarr:8686
    api_key: !secret LIDARR_API_KEY

    # not supported
    # quality_definition:
    #   type: movie # Quality definition type

    include:
      # only custom defined templates available
      - template: lidarr

    custom_formats: # Custom format assignments
      - trash_ids:
          - example-release-title-cf
        assign_scores_to:
          - name: ExampleProfile
            score: 1000

    quality_profiles:
      # TODO: language not correctly mapped
      - name: ExampleProfile
        upgrade:
          until_score: 200
          # Not supported
          #min_format_score: 200

    # Metadata Profiles (since v1.19.0)
    metadata_profiles:
      - name: Standard
        # at least one required
        primary_types:
          - Album
          - EP
          - Single
        # at least one required
        secondary_types:
          - Studio
          - Compilation
          - Soundtrack
        # at least one required
        release_statuses:
          - Official

    # Delete unmanaged metadata profiles (since v1.19.0)
    delete_unmanaged_metadata_profiles:
      enabled: true
      ignore:
        - SomeProfile
```

### Lidarr Metadata Profile Fields

| Field              | Type         | Description                                                                           |
| ------------------ | ------------ | ------------------------------------------------------------------------------------- |
| `name`             | string       | **Required.** Profile name (must be unique)                                           |
| `primary_types`    | string array | **Required.** List of enabled primary album types (Album, EP, Single, Broadcast)      |
| `secondary_types`  | string array | **Required.** List of enabled secondary album types (Studio, Live, Compilation, etc.) |
| `release_statuses` | string array | **Required.** List of enabled release statuses (Official, Promotion, Bootleg, etc.)   |

**How it works:**

- Only types/statuses listed in the arrays will be **enabled** (allowed)
- All other types/statuses will be **disabled**

**Example:**

```yaml
metadata_profiles:
  - name: Standard
    primary_types: [Album, EP] # Only Album and EP enabled
    secondary_types: [Studio, Compilation] # Only Studio and Compilation enabled
    release_statuses: [Official] # Only Official enabled
```

## Prowlarr v1

Experimental support for Prowlarr was added with [v1.31.0](https://github.com/raydak-labs/configarr/releases/tag/v1.31.0).

Prowlarr is an indexer manager, not a media manager, so it uses a dedicated `prowlarr:` block
instead of the usual `*arr` instance shape. The following are managed:

- **Tags** – ensure a set of tag labels exists (and optionally prune the rest). Same
  `tags:` / `delete_unmanaged_tags:` block as the media \*Arrs — see
  [Tags](/docs/configuration/config-file#tags) for the shared description.
- **Sync Profiles** – the RSS/search rules indexers are bound to (`appprofile` in Prowlarr's API)
- **Applications** – the Sonarr/Radarr/... sync targets Prowlarr pushes its indexers to
- **Indexers** – created from a Prowlarr schema `definition` (e.g. `1337x`), matched by `name`
- **Indexer Proxies** – FlareSolverr / HTTP / SOCKS4 / SOCKS5
- **Download Clients** – reuses the same engine as the other `*arr` download clients
- **Notifications** – same `notifications` block as the media managers (experimental since v1.39.0). Templates do not apply; define the block on the instance. `indexer_config` is not supported.
- an optional **"sync indexers to apps"** trigger (`applications.sync_indexers`)

Each managed section (`sync_profiles`, `applications`, `indexers`, `indexer_proxies`,
`download_clients`, `notifications`) supports a `delete_unmanaged: { enabled, ignore }` block, and tags use the
instance-level `delete_unmanaged_tags: { enabled, ignore }` block. Resources are synced in
dependency order: tags → sync profiles → indexer proxies → indexers → applications → download
clients → notifications, so an indexer can reference a sync profile created in the same run.

:::warning Be careful with `delete_unmanaged` on Prowlarr

Prowlarr is the hub that links your stack together, so deleting the wrong resource has a wider
blast radius than on a media manager:

- deleting an unmanaged **application** unlinks that Sonarr/Radarr/... instance from Prowlarr
- deleting an unmanaged **indexer** removes it from every connected app on the next app sync
- deleting an unmanaged **tag** silently untags every resource that used it
- deleting an unmanaged **sync profile** fails the run while an indexer still uses it, and Prowlarr
  needs at least one profile to exist

It is disabled by default everywhere, which is the recommended setting. Only enable it per section
once your config lists everything that should exist on the server, use `ignore` for entries you
manage by hand, and do a `DRY_RUN=true` run first to see exactly what would be removed.

:::

Not supported (out of scope for now): indexer definitions/proxies beyond CRUD, `indexer_config`,
DNS/host config.

Any failure while syncing tags, sync profiles, indexer proxies, indexers, applications (including
the `sync_indexers` command), download clients or notifications fails that Prowlarr instance and is honoured by `STOP_ON_ERROR`.

Enable/disable all Prowlarr instances with the top-level `prowlarrEnabled` flag (defaults to enabled).

### Configuration File

```yaml title="config.yml"
prowlarrEnabled: true
prowlarr:
  main: # Instance name (can be any unique identifier)
    base_url: http://prowlarr:9696
    api_key: !secret PROWLARR_API_KEY

    # Ensure these tag labels exist (created if missing)
    # Same block as the media *Arrs: /docs/configuration/config-file#tags
    tags:
      - managed
      - vip
    delete_unmanaged_tags:
      enabled: false
      ignore:
        - keep-me

    # Sync profiles ("Sync Profiles" in the UI). Props left out keep their value on the
    # server, or take Prowlarr's own default when the profile is created.
    sync_profiles:
      data:
        - name: Standard
          enable_rss: true
          enable_automatic_search: true
          enable_interactive_search: true
          minimum_seeders: 1
      delete_unmanaged:
        enabled: false

    # Indexer proxies (FlareSolverr, Http, Socks4, Socks5)
    indexer_proxies:
      data:
        - name: flaresolverr
          type: FlareSolverr
          fields:
            host: http://flaresolverr:8191/
            requestTimeout: 60
          tags:
            - managed
      delete_unmanaged:
        enabled: false

    # Indexers - `definition` is the Prowlarr schema definitionName; matched on the server by `name`
    indexers:
      data:
        - name: 1337x
          definition: 1337x
          enable: true
          sync_profile: Standard # must exist in Prowlarr or be listed under `sync_profiles`
          priority: 25
          fields:
            torrentBaseSettings.seedRatio: 1.0
          tags:
            - managed
      delete_unmanaged:
        enabled: false
        ignore:
          - "Manual Indexer"

    applications:
      data:
        - name: Sonarr
          type: Sonarr # Prowlarr implementation name (Sonarr, Radarr, Lidarr, Readarr, Whisparr, ...)
          sync_level: fullSync # disabled | addOnly | fullSync (default: fullSync)
          fields:
            prowlarrUrl: http://prowlarr:9696
            baseUrl: http://sonarr:8989
            apiKey: !secret SONARR_API_KEY
            syncCategories: [5000, 5010, 5020, 5030, 5040, 5045, 5050]
          tags:
            - managed # tag name (auto-resolved / created)
      delete_unmanaged:
        enabled: false
        ignore:
          - "Manual App"
      # After the apps are synced, run Prowlarr's global "Sync App Indexers" command
      sync_indexers: true

    # Same shape as the other *arr download_clients (no `config` / `remote_paths` for Prowlarr)
    download_clients:
      data:
        - name: qbittorrent
          type: QBittorrent
          fields:
            host: qbittorrent
            port: 8080
      update_password: false
      # (experimental) since v1.39.0. Send configured secrets only when the connection test rejects the stored ones.
      update_password_on_test_fail: false
      delete_unmanaged:
        enabled: false

    # (experimental) since v1.39.0. Same shape as the media managers. No templates.
    # notifications:
    #   update_password: false
    #   delete_unmanaged:
    #     enabled: false
    #     ignore: []
    #   data:
    #     - name: ops-webhook
    #       type: Webhook
    #       events:
    #         on_grab: true
    #       fields:
    #         url: "https://ops.example.com/prowlarr-events"
    #         method: 1
```

## Seerr v3

Experimental support for [Seerr](https://docs.seerr.dev) v3 (tested with v3.5.2), the request
manager that succeeded Jellyseerr and Overseerr. Overseerr itself is not supported.

Seerr is not an \*Arr, so it uses a dedicated top-level `seerr:` block. The following are managed:

- **Main settings** – any key of Seerr's main settings (Settings › General)
- **Radarr and Sonarr servers** – the connections Seerr sends requests to (Settings › Services)
- **Media server** – the Jellyfin or Emby connection and which libraries are enabled
- **Notifications** – Seerr's notification agents (Discord, Email, Webhook, ...)

Features run in that order. Templates (`include`) do not apply to Seerr; define every block on the instance.

Configarr manages an **already set-up** Seerr instance. Finish Seerr's setup wizard first (it
creates the admin user and connects the media server), then copy the API key from Settings › General.
Until then Seerr refuses the API key and configarr reports
"Seerr must be set up before configarr can manage it" for that instance.

Enable/disable all Seerr instances with the top-level `seerrEnabled` flag (defaults to enabled).
Seerr runs after every other app.

### Curated and passthrough keys

A few keys are **curated**: written in snake_case, configarr resolves or interprets their value
(`url`, `api_key`, profile/directory/tag names, `is_4k`, `default`, `events`, `type`, `libraries`).

Every other key is **passthrough** and goes to Seerr's API under its API name: at the top level of
an arr server and of `media_server`, under `main_settings` for main settings and under `options`
for notifications. Passthrough keys may be written in snake_case or camelCase
(`minimum_availability` and `minimumAvailability` are the same key) and are converted to camelCase
recursively; setting both spellings of one key is an error. Configarr does not validate passthrough
values; Seerr rejects what it does not accept.

A passthrough key that a curated key owns is rejected, and the error names the curated key to use:
for example `hostname`, `port`, `useSsl` and `baseUrl` on an arr server (use `url`), `apiKey`
(use `api_key`) or `activeProfileId` (use `active_profile`). `main_settings` rejects `apiKey` and
`mediaServerType`.

### Main settings

`main_settings` is compared key by key against Seerr's current settings and only sent when a
listed key differs. Unlisted settings are left as they are; nested objects compare by the keys you
list. `default_permissions` is Seerr's raw permission bitmask.

```yaml title="config.yml"
seerr:
  main:
    base_url: http://seerr:5055
    api_key: !secret SEERR_API_KEY
    main_settings:
      application_title: Seerr
      default_permissions: 32 # raw bitmask (32 = request)
      locale: en
```

### Radarr and Sonarr servers

`radarr_servers` and `sonarr_servers` are **self-contained**: each server carries its own `url` and
`api_key` and is not linked to a configarr `radarr:`/`sonarr:` instance.

- Servers are matched to Seerr's by `name`. A new name is created; a changed server is updated (the
  whole server is replaced, unlisted keys keep Seerr's values). `api_key` is compared in plain text,
  so a rotated key triggers an update, and is masked in the diff report.
- Before writing, configarr runs Seerr's connection test for each server and resolves
  `active_profile`, `active_directory`, `tags` (and Sonarr's `anime_profile`, `anime_directory`,
  `anime_tags`) by name against what the arr reports. Raw IDs are not accepted, and tags must
  already exist in the arr; configarr never creates them.
- A server whose test fails, whose names do not resolve, or whose name matches several Seerr servers
  is reported as an error and left untouched; the other servers still sync and the instance is
  marked failed at the end. A dry run does the same.
- `is_4k` (default `false`) and `default` (default `false`) map to Seerr's 4K and default flags. Only
  one server per app and `is_4k` can be the `default`. Configarr never picks a default itself: if a
  run leaves an app/4K pair that had a default without one, it logs a warning, because Seerr sends no
  requests there.
- Radarr's `minimum_availability` passthrough must be `announced`, `inCinemas` or `released`
  (`released` on create when omitted). Sonarr's `enable_season_folders` is `false` on create when omitted.

```yaml title="config.yml"
seerr:
  main:
    base_url: http://seerr:5055
    api_key: !secret SEERR_API_KEY

    radarr_servers:
      data:
        - name: Radarr # identity, unique per list
          url: http://radarr:7878 # split into hostname/port/useSsl/baseUrl
          external_url: https://radarr.example.com
          api_key: !secret RADARR_API_KEY
          active_profile: HD-1080p # quality profile name
          active_directory: /movies # root folder path
          tags: [seerr] # tag labels, must exist in Radarr
          is_4k: false
          default: true
          minimum_availability: released # passthrough
      delete_unmanaged:
        enabled: false
        ignore: []

    sonarr_servers:
      data:
        - name: Sonarr
          url: http://sonarr:8989
          api_key: !secret SONARR_API_KEY
          active_profile: WEB-1080p
          active_directory: /tv
          anime_profile: WEB-1080p
          anime_directory: /anime
          anime_tags: [anime]
          default: true
          enable_season_folders: true # passthrough
      delete_unmanaged:
        enabled: false
```

`delete_unmanaged.enabled` deletes every server of that list whose name is in neither `data` nor
`ignore`; 4K and non-4K servers share one list. Configured servers are never deleted, even when
their connection test failed.

:::warning Be careful with `delete_unmanaged` on Seerr servers

Deleting a Radarr or Sonarr server removes it from Seerr immediately, and deleting a default server
leaves that app without a target for new requests. It is disabled by default, which is the
recommended setting. Only enable it once `data` lists every server that should exist, use `ignore`
for servers you manage by hand, and do a `DRY_RUN=true` run first to see exactly what would be removed.

:::

### Media server

`media_server` manages the Jellyfin or Emby connection Seerr was set up with. Plex is not supported.
Omit the block to leave the media server untouched.

- `type` (`jellyfin` or `emby`) must match the media server chosen in Seerr's setup; configarr never
  changes it. On a mismatch the block is skipped with an error and nothing is written.
- `url` is split into Seerr's host, port, SSL and base URL fields. `external_url` sets the external
  hostname. `api_key` is optional; when omitted, the current key is kept. Other keys (for example
  `jellyfin_forgot_password_url`) pass through.
- Settings are compared field by field and only sent when something differs. Seerr tests the
  connection on every write. If that test fails (a 401 is reported as a rejected `api_key`),
  `media_server` is reported as an error, `libraries` is skipped, and the other features still run.
- `libraries` is the full set of enabled libraries: listed libraries are enabled, every other library
  is disabled. Configarr refreshes Seerr's library list first when a listed name is unknown or the
  connection changed. If a listed name is still unknown afterwards, no library is changed and the
  error lists the known names. A library Seerr refuses to enable or disable is reported as an error;
  the other libraries still change. Omit `libraries` to leave them as they are.
- A dry run reads the current settings and Seerr's stored library list and reports the differences;
  it writes nothing and does not refresh the library list, so a library Seerr does not know yet is
  not in the report.

```yaml title="config.yml"
seerr:
  main:
    base_url: http://seerr:5055
    api_key: !secret SEERR_API_KEY
    media_server:
      type: jellyfin
      url: http://jellyfin:8096
      external_url: https://jellyfin.example.com
      api_key: !secret JELLYFIN_API_KEY
      libraries: [Movies, Shows]
      jellyfin_forgot_password_url: https://jellyfin.example.com/forgot # passthrough
```

### Notifications

`notifications` configures Seerr's built-in notification agents: `discord`, `email`, `gotify`,
`ntfy`, `pushbullet`, `pushover`, `slack`, `telegram`, `webhook` and `webpush`. Each agent appears
at most once.

- Only what you set is compared: `enabled`, `embed_poster`, `events` and the keys listed under `options`.
- `events` is the full set of events the agent fires for; unlisted events are turned off. Omit it to
  leave the agent's events as they are. Events: `media_pending`, `media_approved`, `media_available`,
  `media_failed`, `media_declined`, `media_auto_approved`, `media_auto_requested`, `issue_created`,
  `issue_comment`, `issue_resolved`, `issue_reopened`.
- `options` are the agent's settings under Seerr's API names (snake_case or camelCase). Configarr
  does not validate them. The webhook's `json_payload` is a plain JSON string, compared as JSON.
- Secrets such as webhook URLs and tokens are masked in the diff report.
- If Seerr rejects one agent, the others still sync and the instance is marked failed at the end.

```yaml title="config.yml"
seerr:
  main:
    base_url: http://seerr:5055
    api_key: !secret SEERR_API_KEY
    notifications:
      data:
        - type: discord
          enabled: true
          embed_poster: true
          events: [media_pending, media_approved, media_available]
          options:
            webhook_url: !secret DISCORD_WEBHOOK
        - type: webhook
          enabled: true
          events: [media_available]
          options:
            webhook_url: https://example.com/seerr
            json_payload: '{"subject": "{{subject}}"}'
      delete_unmanaged:
        enabled: false
        ignore: [email]
```

Seerr's agents cannot be deleted, so `delete_unmanaged` **disables** instead: every enabled agent
whose type is in neither `data` nor `ignore` is set to `enabled: false`. Its options and events are kept.

## Metadata Profiles - Common Configuration

Both Readarr and Lidarr support metadata profiles to control what content is accepted.

### Delete Unmanaged Profiles

You can automatically delete metadata profiles that exist on the server but are not defined in your configuration.

**Simple form:**

```yaml
delete_unmanaged_metadata_profiles: true
```

**Full form with ignore list:**

```yaml
delete_unmanaged_metadata_profiles:
  enabled: true
  ignore:
    - LegacyProfile
    - CustomProfile
```

:::warning Built-in Protection
The `None` profile (Lidarr/Readarr) is **always** protected from deletion, even if not in the ignore list.
:::

### Templates and Metadata Profiles

Metadata profiles can be defined in templates and merged with instance configurations.

**Template:**

```yaml title="templates/readarr.yml"
metadata_profiles:
  - name: Standard
    min_popularity: 10

delete_unmanaged_metadata_profiles:
  enabled: true
  ignore: []
```

**Instance:**

```yaml title="config.yml"
readarr:
  instance1:
    include:
      - template: readarr
    metadata_profiles:
      - name: Audiobooks
        min_popularity: 5
```

**Result:** Instance has both "Standard" (from template) and "Audiobooks" (from instance).

### Best Practices

1. **Test with dry run first:**

   ```bash
   DRY_RUN=true npm start
   ```

2. **Use ISO 639-3 language codes** for Readarr (e.g., `eng`, `deu`, not `en`, `de`)

3. **Be explicit about deletion** - always specify ignore list:

   ```yaml
   delete_unmanaged_metadata_profiles:
     enabled: true
     ignore:
       - Legacy
   ```

4. **Use templates** for shared profiles across instances
