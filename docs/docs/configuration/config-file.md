---
sidebar_position: 2
title: Configuration File
description: "Learn how to configure Configarr using config.yml, environment variables, and optional secrets.yml"
keywords: [configarr configuration, yaml config, secrets management, custom formats]
---

import CodeBlock from "@theme/CodeBlock";
import ConfigFileSample from "!!raw-loader!./\_include/config-file-sample.yml";
import ExampleUnamanagedCustomFormats from "!!raw-loader!./\_include/unmanaged-customformats.yml";
import MermaidPanZoom from "@site/src/components/MermaidPanZoom";

# Configuration Files

Configarr uses one required configuration file and one optional file for secrets:

- `config.yml` - Required. Contains your main configuration.
- `secrets.yml` - Optional. Stores sensitive information when you use `!secret`.

## Usage

1. Create `config.yml`
2. Decide how you want to provide sensitive values:
   - Use `!env` and inject environment variables (recommended for containers/Kubernetes)
   - Or use `!secret` and provide a `secrets.yml` file
3. Place your configuration files in the Configarr configuration directory
4. For Docker/Kubernetes, pass secrets using environment variables or mounted secret files

Configarr will automatically load these configurations on startup and apply them to your Sonarr/Radarr instances.

### Radarr version compatibility

Radarr v5, v6 and [v7](https://github.com/Radarr/Radarr/releases/tag/v7.0.0.10815)
use the same `radarr:` configuration block and API v3 routes. Existing configurations
continue to work without a version selector. Quality size limits remain global and
are configured through `quality_definition`; `quality_sizes` is specific to Sonarr v5.
Configarr continues to authenticate with your API key, including when Radarr v7 uses
OIDC for browser login.

The [full example](https://github.com/raydak-labs/configarr/tree/main/examples/full)
runs Radarr v6 and v7 side by side.

V7 also changes import-time custom-format scoring to consider the renamed filename.
Existing `custom_formats` and `media_naming` / `media_naming_api` settings configure
those inputs.

## Configuration Structure

We try to be mostly compatible with Recyclarr, but with some small differences.
We started this fork since Recyclarr V7 and will not always support newer features.
Additionally we implement new features which recyclarr does not support at all like custom formats definitions directly in config or support local folders.

### Templates

Configarr supports multiple types of templates:

1. **Recyclarr Templates**: Used to define reusable configuration blocks
   - In Recyclarr also named: `Pre-Built Configuration Files`
   - Documentation: [Recyclarr Templates Wiki](https://recyclarr.dev/wiki/guide-configs/)
   - Location: Place template files in the directory specified by `localConfigTemplatesPath`

2. **TRaSH-Guides Templates**: Standard templates from TRaSH-Guides
   - These are automatically pulled from the TRaSH-Guides repository
   - `language` field support added with `1.7.0`
   - Can be overridden using `trashGuideUrl` in config.yml
   - See [TRaSH-Guides Radarr](https://github.com/TRaSH-Guides/Guides/tree/master/docs/json/radarr/quality-profiles) and [TRaSH-Guides Sonarr](https://github.com/TRaSH-Guides/Guides/tree/master/docs/json/sonarr/quality-profiles) for more information
   - You must also check all CF-Groups because they will be also included automatically (this is desired by the TRaSH-Guide)
     - [TRaSH-Guides Radarr CF Groups](https://github.com/TRaSH-Guides/Guides/tree/master/docs/json/radarr/cf-groups)
     - [TRaSH-Guides Sonarr CF Groups](https://github.com/TRaSH-Guides/Guides/tree/master/docs/json/sonarr/cf-groups)
     - Finer control over auto-loaded default CF-groups (`trash_cfgroup_*`, warning suppression, expanded `custom_format_groups` semantics) requires [**v1.28.0**](https://github.com/raydak-labs/configarr/releases/tag/v1.28.0) or newer — see [CustomFormatGroups](#custom-format-groups).
     - [Github PR/Explanation](https://github.com/TRaSH-Guides/Guides/pull/2455#discussion_r2297832409)
     - [Discord Discussion/Explanation](https://discord.com/channels/492590071455940612/1409911784386596894)

3. **URL Templates** <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.18.0</span> <span className="badge badge--warning">Experimental</span>: Load templates directly from HTTP/HTTPS URLs
   - Allows sharing configurations without copying files or forking repositories
   - Supports both Recyclarr format (YAML) and TRaSH-Guides format (JSON) templates
   - Simply provide a URL to a template file in the `include` section
   - The URL must be accessible via HTTP GET request

**Recyclarr Format (YAML):**

```yaml title="config.yml"
sonarr:
  instance1:
    # ...
    include:
      - template: https://gist.githubusercontent.com/user/abc123/raw/template.yml
      - template: https://example.com/path/to/template.yml
      - template: local-template-name # Still works with local/recyclarr templates
```

**TRaSH-Guides Format (JSON):**

```yaml title="config.yml"
sonarr:
  instance1:
    # ...
    include:
      - template: https://gist.githubusercontent.com/user/abc123/raw/trash-template.json
        source: TRASH
      - template: https://example.com/path/to/trash-profile.json
        source: TRASH
```

**Notes:**

- **Experimental**, available since `v1.18.0`
- URL templates are processed first, before local and Recyclarr templates
- Failed URL fetches are logged as warnings and the run continues without deleting anything, see [Includes that cannot be loaded](#missing-includes)
- Recyclarr format templates must be valid YAML files following the Recyclarr template format
- TRaSH-Guides format templates must be valid JSON files following the TRaSH-Guides quality profile format (must include `trash_id` field)
- When loading TRaSH-Guides templates from URLs, specify `source: TRASH` in the include entry
- Network requests have a 30-second timeout

### Includes that cannot be loaded <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.44.1</span> {#missing-includes}

An include can be missing for a run: a URL is not reachable or returns no valid template, or no TRaSH-Guides, Recyclarr or local template has that name. A URL which answers with something else, like an error page or a TRaSH-Guides template without `source: TRASH`, counts as missing too. So does a template whose `root_folders` or `customFormatDefinitions` is not a list, because that part is ignored. Everything the missing part defines would then look unmanaged.

Configarr therefore **deletes nothing on that instance** as long as one of its includes is missing, and logs a warning that names the include:

- every `delete_unmanaged_*` / `delete_unmanaged` setting is ignored for the run
- root folders, release profiles and remote path mappings which are not in the config stay on the server
- existing additional delay profiles stay unchanged, because changing them means deleting and recreating them
- a dry run reports no deletions either

Creates and updates continue with the rest of the config. For example, custom format scores that only the missing template assigns can be reset in a quality profile which your config still defines. The next run that loads all includes restores them and cleans up again.

To stop instead of continuing with an incomplete config, set [`CONFIGARR_ENFORCE_CONFIG_VALIDATION=true`](./environment-variables.md). A missing include, also a temporary download failure, then fails the instance before anything is written and stops the run.

:::note
An include that never resolves, like a template that was renamed or removed, turns off deletions permanently. Remove or fix it to get cleanups back.
:::

### Repository URL Configuration

You can override the default repository URLs for TRaSH-Guides and Recyclarr templates:

```yaml title="config.yml"
# Use a custom TRaSH-Guides fork
trashGuideUrl: https://github.com/your-org/fork-TRASH-Guides

# Use a custom Recyclarr templates fork
recyclarrConfigUrl: https://github.com/your-org/fork-recyclarr-configs

# Optional: Specify a custom branch/revision
# trashRevision defaults to 'master'
# recyclarrRevision defaults to a pinned SHA that still has legacy includes/
# (upstream master removed them in Recyclarr v8 — see issue #504)
trashRevision: main
recyclarrRevision: 4ae377bb704fc7fd69a544ad04e91357e0b09f62
```

**Repository URL Changes:**

When you change `trashGuideUrl` or `recyclarrConfigUrl` in your config:

- Configarr automatically detects existing cached repositories
- If the remote URL has changed, it deletes the old repository and re-clones from the new URL
- The new repository is cloned fresh, avoiding any divergent branch issues
- If the revision doesn't exist in the new repository, a clear error message is provided
- **No manual cache deletion is required** - changes take effect on the next run

If an update fails (revision missing in the new repository, URL not reachable), check the logs.

## Configuration Files Reference

If you want to deep dive into available values and parameters you can always check the direct source code reference for available configurations: [Source Code](https://github.com/raydak-labs/configarr/blob/main/src/types/config.types.ts)

### config.yml

The main configuration file that defines your Sonarr and Radarr instances, custom formats, and template includes.

<details>
  <summary>Config.yml</summary>
  <CodeBlock language="yml" title="config.yml">{ConfigFileSample}</CodeBlock>
</details>

### secrets.yml

Store sensitive information like API keys in this file when using `!secret`. Never commit this file to version control.

```yaml title="secrets.yml"
SONARR_API_KEY: your_sonarr_api_key_here
RADARR_API_KEY: your_radarr_api_key_here
```

**Multiple secrets and globs** <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.21.0</span>

`SECRETS_LOCATION` can be a comma-separated list of files and/or glob patterns. All matched files are loaded and merged; later files override earlier ones.

```bash
SECRETS_LOCATION=./config/secrets.yml,./config/overrides.yml
SECRETS_LOCATION=./config/secrets/*.yml
```

If a single non-glob path is provided and the file doesn't exist, Configarr fails on startup. If a glob has no matches, it continues with empty secrets and logs a warning.

### Value sources (`!secret`, `!env`, `!file`)

Configarr supports custom YAML tags to load values from different sources:

- `!secret`: Loads a key from `secrets.yml`
- `!env`: Loads an environment variable
- `!file`: Loads the contents of a file

```yaml title="config.yml"
sonarr:
  series:
    base_url: !env SONARR_URL
    api_key: !env SONARR_API_KEY

radarr:
  default:
    base_url: !secret RADARR_URL
    api_key: !secret RADARR_API_KEY
```

For Kubernetes, using `!env` is usually the easiest approach because values can come directly from Kubernetes Secrets via container environment variables.

### Enable/Disable

You can configure enabled `*Arr` instance with options in the `config.yml` file.
Default everything is `true`.

```yml
# true or false
sonarrEnabled: false
radarrEnabled: false
whisparrEnabled: false
readarrEnabled: false
chaptarrEnabled: false
lidarrEnabled: false
prowlarrEnabled: false
seerrEnabled: false

# You can also disable on per instance basis
sonarr:
  instance1:
    # ...
    enabled: false
```

### Telemetry <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.16.0</span> {#telemetry}

Configarr can optionally collect anonymous telemetry data to help improve the application. This includes information about which features are being used, but no personal data, API keys, or configuration details are collected.

To enable telemetry, add the following to your `config.yml`:

```yaml
telemetry: true
```

**Note:** Telemetry is disabled by default and is completely opt-in. See [Telemetry](./telemetry.md)

### TRaSH CustomFormat conflicts <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.26.0</span> {#trash-cf-conflicts}

Configarr parses `conflicts.json` from TRaSH-Guides and logs a warning when a Quality Profile
gives a non-zero score to two or more CustomFormats that TRaSH marks as mutually exclusive.
The check uses the final score after templates, `score_set`, and overrides. A CustomFormat
scored `0` does not affect the profile, so setting one of the conflicting CustomFormats to `0`
clears the warning. Sync behavior is **not** changed — the warning is informational only, so
you can review whether the combination is intentional.

The check runs automatically for Radarr and Sonarr instances whenever `conflicts.json` is
available in the TRaSH-Guides repository.

#### Silence conflict warnings <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.27.0</span> {#silence-trash-conflict-warnings}

If you intentionally configure conflicting CustomFormats (or simply want quieter logs), set
the top-level flag to skip the check:

```yaml
silenceTrashConflictWarnings: true
```

Default is `false`. Sync behavior is identical either way — only the warning log is suppressed.

### Sharing download client config with YAML anchors <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.23.0</span> {#yaml-anchors}

You can avoid repeating the same download client settings by using **YAML anchors** and **merge keys**:

- **Anchors** (`&name`): Define a block once and give it a name.
- **Aliases** (`*name`): Reuse that block by reference.
- **Merge key** (`<<: *name`): Merge the anchored block into the current mapping; any keys you add after it override the anchored values.

This works only when **merge keys are enabled**. Set the environment variable **`CONFIGARR_ENABLE_MERGE=true`** (see [Environment Variables](environment-variables.md)); otherwise `<<` is not interpreted as a merge key and your config may fail to parse or behave unexpectedly.

**Example: shared base with anchors and merge**

```yaml title="config.yml (requires CONFIGARR_ENABLE_MERGE=true)"
x-download-clients:
  # Define an anchor for shared instance
  qb_base: &qb_base
    name: "qBit"
    type: qbittorrent
    enable: true
    priority: 1
    remove_completed_downloads: true
    remove_failed_downloads: true
    # YAML does a shallow merge, thus we must declare another anchor for the nested dictionary if we plan to override values in it
    fields: &qb_fields
      host: qbittorrent
      port: 8080
      use_ssl: false
      username: admin
      password: changeme

sonarr:
  instance1:
    base_url: http://sonarr:8989
    api_key: !secret SONARR_API_KEY
    download_clients:
      data:
        - <<: *qb_base
          fields:
            <<: *qb_fields
            tv_category: series
          tags: ["sonarr"]
        # Reuse same base, override name and fields
        - <<: *qb_base
          name: "qBit 4K"
          fields:
            <<: *qb_fields
            tv_category: series-4k
          tags: ["4K"]
      update_password: false
      delete_unmanaged:
        enabled: true
        ignore: ["Manual Test Client"]
      config:
        enable_completed_download_handling: true
        auto_redownload_failed: false
```

The anchor (`qb_base: &qb_base`) can live at any level, inside a different key (as above), or at the top level. Each list item merges `*qb_base` with `<<:` and then overrides properties as needed. Without `CONFIGARR_ENABLE_MERGE=true`, use fully inline entries (no `<<`) as in the example at the start of this section.

## Quality Definition / Size

Quality definitions control the min/max/preferred file sizes for each quality level.
There are three ways to configure them:

### Method 1: Reference a TRaSH-Guides definition by type (classic)

The `type` value must match the filename (without `.json`) in the TRaSH-Guides
[`quality-size`](https://github.com/TRaSH-Guides/Guides/tree/master/docs/json) directory.

**Radarr** — available `type` values:

| `type`          | Description                               |
| --------------- | ----------------------------------------- |
| `movie`         | Standard movie sizes                      |
| `anime`         | Anime movie sizes                         |
| `sqp-streaming` | Streaming Preferred quality profile sizes |
| `sqp-uhd`       | UHD Streaming quality profile sizes       |

**Sonarr** — available `type` values:

| `type`   | Description              |
| -------- | ------------------------ |
| `series` | Standard TV series sizes |
| `anime`  | Anime series sizes       |

```yml
radarr:
  instance1:
    quality_definition:
      type: movie # matches radarr/quality-size/movie.json
      preferred_ratio: 0.5 # optional: 0.0 (min) to 1.0 (max), default uses TRaSH preferred

sonarr:
  instance1:
    quality_definition:
      type: series # matches sonarr/quality-size/series.json
```

> **Hint:** `type` (filename-based) may be deprecated in favor of `trash_id` in a future version.
> See [GitHub Issue #155](https://github.com/raydak-labs/configarr/issues/155).

### Method 2: Include a quality definition via `include` (auto-detected)

When you include a TRaSH JSON file with `source: TRASH`, Configarr automatically detects
whether it is a quality profile or a quality definition and routes it accordingly.
This works for both named trash_id references and URL templates.

**By trash_id:**

```yml
radarr:
  instance1:
    include:
      - template: aed34b9f60ee115dfa7918b742336277 # movie quality definition
        source: TRASH
        preferred_ratio: 0.5 # optional: only applies when include resolves to a QD

sonarr:
  instance1:
    include:
      - template: bef99584217af744e404ed44a33af589 # series quality definition
        source: TRASH
```

**By URL:**

```yml
radarr:
  instance1:
    include:
      - template: https://raw.githubusercontent.com/TRaSH-Guides/Guides/master/docs/json/radarr/quality-size/movie.json
        source: TRASH
        preferred_ratio: 0.5
```

**trash_id reference table:**

| Arr    | `type`          | `trash_id`                         |
| ------ | --------------- | ---------------------------------- |
| Radarr | `movie`         | `aed34b9f60ee115dfa7918b742336277` |
| Radarr | `anime`         | `c2aa9540a57d273a9e03a538efe0ca1b` |
| Radarr | `sqp-streaming` | `8f1391784833965c476bb6aee95fe328` |
| Radarr | `sqp-uhd`       | `da8c8c0268b2f304be588132831543d2` |
| Sonarr | `series`        | `bef99584217af744e404ed44a33af589` |
| Sonarr | `anime`         | `387e6278d8e06083d813358762e0ac63` |

### Method 3: Manual quality sizes

Override individual quality sizes directly — useful for fine-tuning without loading
a full TRaSH definition. Can be combined with either method above (manual entries are
applied last and take precedence for matching quality names).

```yml
sonarr:
  instance1:
    quality_definition:
      qualities:
        - quality: "HDTV-720p" # must match the name shown in the *arr UI
          title: AdjustedName # optional: rename in UI
          min: 17.1
          preferred: 500
          max: 1000

# Or in a template file:
quality_definition:
  qualities:
    - quality: "HDTV-1080p"
      min: 20
      preferred: 500
      max: 1000
```

**Notes:**

- `preferred_ratio` (0.0 – 1.0) interpolates between `min` and `max` to compute `preferred`.
  It applies to `type`-based and `include`-based loading; it has no effect on manual `qualities`.
- `preferred_ratio` on `include` items applies only to that specific include.
- Merge order: TRaSH/Recyclarr templates → local templates → config file (`quality_definition.qualities` last).
- `type` and include-based loading work only for Radarr and Sonarr. Manual `qualities` work on every media \*arr.
- Available since `v1.9.0`. Include-based QD detection available since `v1.25.0`.

## Media Naming

You can use the predefined naming configurations from TRaSH-Guide like in recyclarr with the `media_naming` key.

- [TRaSH-Guide Sonarr Naming](https://github.com/TRaSH-Guides/Guides/blob/master/docs/json/sonarr/naming/sonarr-naming.json)
- [TRaSH-Guide Radarr Naming](https://github.com/TRaSH-Guides/Guides/blob/master/docs/json/radarr/naming/radarr-naming.json)
- [Recyclarr Wiki](https://recyclarr.dev/wiki/yaml/config-reference/media-naming/)

The configuration values differs between Radarr and Sonarr.

**Radarr**

```yml
radarr:
  instance1:
    # Media Naming Configuration
    media_naming:
      folder: default
      movie:
        rename: true
        standard: standard
```

| **Property**     | **Description**                                                               | **Default** |
| ---------------- | ----------------------------------------------------------------------------- | ----------- |
| `folder`         | Key for "Movie Folder Format". Check debug logs or TRaSH-Guide for values.    | Not synced  |
| `movie.rename`   | If set to `true`, this enables the "Rename Movies" checkbox in the Radarr UI. | Not synced  |
| `movie.standard` | Key for "Standard Movie Format". Check debug logs or TRaSH-Guide for values.  | Not synced  |

All configurations above directly affect the "Movie Naming" settings under **Settings > Media Management** in the Radarr UI. If a property is _not specified_, Configarr will not sync that setting, allowing manual configuration.

---

**Sonarr**

```yml
sonarr:
  instance1:
    # Media Naming Configuration
    media_naming:
      series: default
      season: default
      episodes:
        rename: true
        standard: default
        daily: default
        anime: default
```

| **Property**        | **Description**                                                                 | **Default** |
| ------------------- | ------------------------------------------------------------------------------- | ----------- |
| `series`            | Key for "Series Folder Format". Check debug logs or TRaSH-Guide for values.     | Not synced  |
| `season`            | Key for "Season Folder Format". Check debug logs or TRaSH-Guide for values.     | Not synced  |
| `episodes.rename`   | If set to `true`, this enables the "Rename Episodes" checkbox in the Sonarr UI. | Not synced  |
| `episodes.standard` | Key for "Standard Episode Format". Check debug logs or TRaSH-Guide for values.  | Not synced  |
| `episodes.daily`    | Key for "Daily Episode Format". Check debug logs or TRaSH-Guide for values.     | Not synced  |
| `episodes.anime`    | Key for "Anime Episode Format". Check debug logs or TRaSH-Guide for values.     | Not synced  |

All configurations above directly affect the "Episode Naming" settings under **Settings > Media Management** in the Sonarr UI. If a property is _not specified_, Configarr will not sync that setting, allowing manual configuration.

## Quality Profile

This is general structure of a profile which can be directly in the config or in templates.
Some fields could differ between different \*arrs if some features between mismatch.
Mostly those should be the same.

```yml
# ...

sonarr:
  instance1:
    # ...

    quality_profiles:
      - name: ExampleInConfigProfile
        reset_unmatched_scores:
          enabled: true # enable to reset scores
        upgrade:
          allowed: true # enable to allow updates
          until_quality: WEB 2160p # update until quality
          until_score: 1000 # Upgrade until score
          min_format_score: 5 # Minimum increment for upgrade
        min_format_score: 0 # Minimum custom format needed to download
        quality_sort: top # where qualities missing on the server are placed: top or bottom
        qualities: # qualities enabled in the profile. Can be groups.
          - name: Remux-2160p
          - name: WEB 2160p # This a group
            qualities:
              - WEBDL-2160p
              - WEBRip-2160p
          - name: Remux-1080p
          - name: WEB 1080p
            qualities:
              - WEBDL-1080p
              - WEBRip-1080p
```

If a profile name is defined more than once, for example in a template and in your own `quality_profiles`, the definitions are merged and `reset_unmatched_scores` is enabled unless one of them sets it. Set `enabled: false` to keep scores you manage in the app.

Quality groups are named sets of qualities. The \*arr apps number groups from `1000` upwards,
and a cutoff (and `upgrade.until_quality`) refers to that number. Configarr keeps the number
stable: on update it reuses the id the server already uses for a group with the same name, and only
allocates a new one for a group that does not exist yet. Inserting, removing or reordering groups in
the config therefore no longer renumbers the remaining groups or silently moves `until_quality` to a
different group.

To pin a group id explicitly — for example to match a profile that is also edited outside Configarr —
set `id` on the group. Ids must be `>= 1000` and unique; setting `id` on a plain quality is an error.
Explicit ids are reserved first, so they win over a name match even if another group in the config
already used that server id; the displaced group gets a new id.

When `upgrade.allowed` is `false` and `until_quality` is omitted, Configarr leaves the server cutoff
and `cutoffFormatScore` untouched instead of replacing them with a fallback. If a group id is
remapped, the preserved cutoff follows the group by name. This keeps values set in the \*arr UI from
being overwritten on every sync.

```yml
qualities:
  - name: WEB 2160p
    id: 1003 # optional, pinned group id
    qualities:
      - WEBDL-2160p
      - WEBRip-2160p
```

The order of `qualities` is the preference ranking: the first entry is the highest priority (shown at
the top in the \*arr UI), and Configarr sends it last in the API array. When updating an existing
profile, qualities you do not list keep the position they already have on the server instead of being
moved to the top or bottom; only qualities the server does not have yet are placed according to
`quality_sort`. Declare the entries in the same order the \*arr UI shows them, otherwise Configarr
intentionally changes the preference order.

Sonarr v5 stores size limits on each quality-profile quality instead of globally. Keep
instance-level `quality_definition` for a shared default, then set `quality_definition`
and/or `quality_sizes` on a profile only where it needs different values.

- `quality_definition` on a profile accepts a TRaSH preset by `type` (e.g., `series`, `anime`)
  or `trash_id` (mutually exclusive), an optional `preferred_ratio` (`0.0` – `1.0`), and
  optional manual `qualities` overrides.
- `quality_sizes` accepts manual per-quality overrides (`quality`, plus at least one of `min`,
  `preferred`, `max`).
- Precedence is field-by-field: instance `quality_definition` < profile `quality_definition`
  preset < profile `quality_definition.qualities` < profile `quality_sizes`. Omitted fields
  keep Sonarr's current value when nothing configures them.
- Per-profile `quality_definition` and `quality_sizes` require Sonarr v5; Configarr reports an
  error before applying changes if either is used with Sonarr v4 or another \*arr app.

```yml
sonarr:
  instance1:
    quality_definition:
      type: series

    quality_profiles:
      - name: "[German] Anime HD Bluray + WEB"
        quality_definition:
          type: anime # or trash_id: 387e6278d8e06083d813358762e0ac63
          preferred_ratio: 0.5 # optional
          qualities: # optional manual overrides on top of the preset
            - quality: WEBDL-1080p
              max: 500

      - name: WEB-1080p
        quality_sizes:
          - quality: WEBDL-1080p
            min: 0
            preferred: 75
```

Quality selectors accept the quality name or display title shown in Sonarr. Only the
configured fields are changed; zero is a valid size value.

### Renaming or duplicating a profile: which option? {#quality-profile-names}

| You want to…                                                             | Use                                                      |
| ------------------------------------------------------------------------ | -------------------------------------------------------- |
| use a template under your own name                                       | [`rename` on the include](#include-rename)               |
| get several **independent** profiles from one template                   | [`rename` on the include](#include-rename), one per name |
| get a profile that is "the same as X, except …" and keeps following X    | [`cloneQualityProfiles`](#quality-profile-clone)         |
| rename one profile of a template that contains several                   | [`renameQualityProfiles`](#quality-profile-rename)       |

They are applied in this order: `rename` on includes → your instance config → `renameQualityProfiles` → `cloneQualityProfiles`.

### Rename on include <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.44.0</span> (Experimental) {#include-rename}

Give the quality profile of a template a new name while including it. Its Custom Format scores move along.
Include the same template several times to get independent profiles:

```yml
# ...

sonarr:
  instance1:
    # ...

    include:
      - template: 72dae194fc92bf828f32cde7744e51a1 # WEB-1080p
        source: TRASH
        rename: Main
      - template: 72dae194fc92bf828f32cde7744e51a1 # WEB-1080p
        source: TRASH
        rename: Kids

    custom_formats:
      - trash_ids:
          - 0d7824bb924701997f874e7ff7d4844a # TrueHD ATMOS
        assign_scores_to:
          - name: Main # Kids is not affected
            score: 25
```

Notes:

- works for TRaSH-Guides, Recyclarr, local and URL templates
- the template must refer to exactly one quality profile, counting its `quality_profiles` and its score assignments. Otherwise the instance fails with an error. TRaSH-Guides quality profiles always qualify, quality definitions never do
- use the new name everywhere in the instance config; the original name no longer exists
- other settings of a template that is included several times (e.g. download clients, root folders) are taken from the first include only. Root folders of the template follow the new name
- if a template keeps profile and scores in separate files (like the Recyclarr ones), set the same `rename` on both includes:

```yml
include:
  - template: sonarr-v4-quality-profile-web-1080p
    rename: Main
  - template: sonarr-v4-custom-formats-web-1080p
    rename: Main
```

### Quality Profile Rename {#quality-profile-rename}

Support has been added to allow renaming quality profiles.
This is useful if you use existing templates for example from TRaSH-Guides but want to adjust the naming to your liking.

We achieve the renaming by modifying all names in the quality_profiles fields and custom formats score mappings.

```yml
# ...

sonarr:
  instance1:
    # ...

    # Ability to rename profiles
    renameQualityProfiles:
      - from: ExampleProfile # must be the exact name of the existing profile
        to: RenamedExampleProfile # will be the new profile
```

Notes:

- not supported in templates and will therefore not be merged!
- renames run one after another; unknown profiles are logged as a warning, or stop the run with `CONFIGARR_ENFORCE_CONFIG_VALIDATION=true`
- rename order will be displayed in `DEBUG` log like: `DEBUG [16:37:09.377]: Will rename quality profiles in this order: 'ExampleProfile' -> 'RenamedExampleProfile','[German] HD Bluray + WEB' -> 'RenamedProfile'`
- **experimental**, available since `v1.10.0`

### Quality Profile Cloning {#quality-profile-clone}

Support has been added to allow cloning quality profiles.
This is useful if you use existing templates for example from TRaSH-Guides but want to duplicate and slightly adjust some Custom Format scores or mappings.

A clone gets everything its source profile ends up with: settings and Custom Format scores from templates **and** from your instance config.
Anything you set for the clone by name always wins, wherever you write it.

:::tip
`renameQualityProfiles` runs before `cloneQualityProfiles`. Use the new name in `from` if you rename the source.
:::

```yml
# ...

sonarr:
  instance1:
    # ...

    # Ability to clone profiles
    cloneQualityProfiles:
      - from: ExampleProfile # must be the exact name of the existing profile
        to: ClonedProfile1 # will be the new profile

    quality_profiles:
      - name: ClonedProfile1 # only list what differs from the source
        min_format_score: 200

    custom_formats:
      - trash_ids:
          - 0d7824bb924701997f874e7ff7d4844a # TrueHD ATMOS
        assign_scores_to:
          - name: ExampleProfile
            score: 25
          - name: ClonedProfile1
            score: 0 # without this line the clone also gets 25
```

Notes:

- not supported in templates and will therefore not be merged!
- a clone can be the source of another clone, in any order
- if several entries share the same `to`, the clone combines all sources and later entries win. An assignment without a `score` does not replace a score from an earlier source
- unknown sources and loops are logged as a warning, or stop the run with `CONFIGARR_ENFORCE_CONFIG_VALIDATION=true`
- clone order will be displayed in `DEBUG` log
- **experimental**, available since `v1.10.0`

## Custom Formats Definitions {#custom-format-definitions}

Custom formats can be defined in two ways:

1. **Direct in config.yml**: Define custom formats directly in your configuration file
2. **Separate files**: Store custom formats in separate files in the `localCustomFormatsPath` directory
3. **Local templates**: Store custom formats in local templates folder which can be included per instance (at the moment only for local templates and not recyclarr git templates)

Example custom format definition:

```yaml title="config.yml"
# Directly in the main config.yml
customFormatDefinitions:
  - trash_id: custom-de-only # Unique identifier
    trash_scores:
      default: -10000 # Default score for this format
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
# ...
```

```yaml title="local-templates/template1.yml"
# or in templates which can be included per instance
customFormatDefinitions:
  - trash_id: custom-de-only2 # Unique identifier
    trash_scores:
      default: -10000 # Default score for this format
    trash_description: "Language: German Only 2"
    name: "Language: Not German"
    includeCustomFormatWhenRenaming: false
    specifications:
      - name: Not German Language
        implementation: LanguageSpecification
        negate: true
        required: false
        fields:
          value: 4
# ...
```

## Custom Formats

- since `v1.13.0` CustomFormats can now also be assigned to Quality Profiles which only exist on the server and are not configured in the config file or included. This means you can only define the custom format mapping and do not have to provide `quality_profiles` if they already exist on the server.

  <details>
    <summary>CustomFormats with unmanaged QualityProfiles</summary>
    <CodeBlock language="yml" title="CustomFormats with unmanaged QualityProfiles">{ExampleUnamanagedCustomFormats}</CodeBlock>
  </details>

- <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.16.0</span> CustomFormats and CustomFormatGroups do not have to be assigned to a quality profile.
  If not assigned to a profile they will still be created on the \*arr instance.

## Cleanup / Deleting CustomFormats {#cleanup-custom-formats}

You can now enable the option to delete all custom formats which are not managed and used in the quality profiles.
Additionally you can provide exceptions which should be ignored from deletions.

```yml
# ...

sonarr:
  instance1:
    # ...

    # (experimental) since v1.12.0. Optional
    delete_unmanaged_custom_formats:
      enabled: true
      ignore: # optional
        - some-cf
```

Notes:

- **experimental**, available since `v1.12.0`
- skipped while an include [cannot be loaded](#missing-includes)

## Cleanup / Deleting QualityProfiles {#cleanup-quality-profiles}

You can now enable the option to delete all quality profiles which are not managed by configarr.
Additionally you can provide exceptions on which quality profile(s) should be ignored from deletion.

```yml
# ...
sonarr:
  instance1:
    # ...
    # (experimental) since v1.18.0. Optional
    delete_unmanaged_quality_profiles:
      enabled: true
      ignore: # optional
        - some-qp
```

Notes:

- **experimental**, available since `v1.18.0`
- skipped while an include [cannot be loaded](#missing-includes)

## Tags <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.34.0</span> {#tags}

Every instance can manage **Tags** directly. The `tags` block is a plain list of tag labels which are
created on the server when they do not exist yet, and `delete_unmanaged_tags` prunes the server tags
that are not managed by your config.

```yml
# ...
sonarr:
  instance1:
    # ...
    # since v1.34.0. Optional
    tags:
      - configarr
      - vip
    # since v1.34.0. Optional
    delete_unmanaged_tags:
      enabled: true
      ignore: # optional
        - some-tag
```

Notes:

- available since `v1.34.0` for Sonarr, Radarr, Lidarr, Readarr, Chaptarr and Whisparr. Prowlarr has the same block, see [Prowlarr](/docs/configuration/experimental-support#prowlarr-v1)
- Tag labels are matched **case-insensitively**: a label that only differs in casing resolves to the existing server tag instead of creating a second one
- `tags` is optional. The tags referenced by your managed features (`delay_profiles`, `release_profiles`, `root_folders`, `download_clients`, `import_lists`) are created as well, so listing them here is a declarative way to see and keep all your labels in one place
- `delete_unmanaged_tags` deletes every server tag which is neither listed under `tags`, nor listed under `ignore`, nor referenced by one of the managed features listed above. If it stops part-way (a server error after some tags were already deleted), the report still lists the deletions that went through and the instance counts as failed
- A tag that is still in use by something configarr does not manage (for example an import list, notification or indexer) cannot be deleted. On media \*arrs the tag is left alone and a warning is logged, so the rest of the instance still syncs. On Prowlarr every tag-bearing resource is managed, so this case fails the Prowlarr instance instead
- Prowlarr keeps its own set of referencing features: its tags are also read from `applications`, `indexers` and `indexer_proxies`
- A dry run (`DRY_RUN=true`) never creates or deletes tags; it only reports what it would do
- Both keys work the same way whether they come from your config or from a template: a Recyclarr, URL or local template that sets `delete_unmanaged_tags.enabled: true` switches tag pruning on for every instance including it. Review templates from third parties for this key before including them
- The instance-level `tags` list takes labels only. Inside the per-feature blocks (`download_clients`, Prowlarr `applications` / `indexers` / `indexer_proxies`) a raw server id is still accepted but is **deprecated** — it logs a warning and may be removed in a future release. Use labels everywhere

## CustomFormatGroups <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.12.0</span> {#custom-format-groups}

Support has been added to allow using the TRaSH-Guide custom format groups: [see here](https://github.com/TRaSH-Guides/Guides/tree/master/docs/json/sonarr/cf-groups).
Those are logically bundled together CustomFormats which will be applied together.
TRaSH-Guide describes optional CFs and defaults per [cf-groups](https://github.com/TRaSH-Guides/Guides/blob/master/CONTRIBUTING.md#cf-groups).

:::info Version notes

Listing TRaSH cf-groups under `custom_format_groups` has been supported since **`v1.12.0`** (experimental). The **expanded TRaSH cf-group handling** in this section—including additive `include`, default/`include_unrequired`/`exclude` behavior, `silenceRequiredCfGroupExclusionWarnings`, and `trash_cfgroup_*` auto-group overrides—requires [**v1.28.0**](https://github.com/raydak-labs/configarr/releases/tag/v1.28.0) or newer.

:::

**When you reference a group** (`custom_format_groups`), Configarr expands TRaSH IDs into CF assignments like this:

- **Default expansion** (no `include` key): includes each CF in the group where `required: true` **or** `default: true` / `"true"` (same idea as TRaSH default-checked optional CFs).
- **`include_unrequired: true`**: includes **every** CF listed in the group JSON for that group reference (full group contents).
- **`include`**: optional additive list of `{ id: <CF trash_id> }`. Listed IDs are added on top of the base selection (they must exist in the group). This is mainly useful to add non-default optional CFs without enabling full `include_unrequired`.
- **`exclude`**: optional list of `{ id: <CF trash_id> }` removed after selection. If the same `trash_id` appears in both `include` and `exclude`, **`exclude` wins**.
- Listing an **`exclude`** id that TRaSH marks as **`required: true`** logs a **warning** by default (you intentionally omit that CF). Set top-level `silenceRequiredCfGroupExclusionWarnings: true` to suppress that warning (sync behavior unchanged).

The **`quality_profiles`** block inside TRaSH cf-group JSON **does not apply** to `custom_format_groups` in config — it is only used when Configarr auto-applies **default** groups for included TRaSH quality profiles.
For that automatic path, you can configure defaults at the instance level and override per TRaSH include item.

### TRaSH Auto CF-Group Overrides <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.28.0</span> (Experimental) {#trash-auto-cf-group-overrides}

This feature is **experimental**, shipped in [**v1.28.0**](https://github.com/raydak-labs/configarr/releases/tag/v1.28.0), and may change in future releases.

When using `include` with `source: TRASH` (quality profile JSON), Configarr auto-loads CFs from TRaSH default CF-groups.
You can now influence this behavior:

- **Instance-level defaults** under `trash_cfgroup_config` (apply to all TRaSH profile includes in that instance)
- **Include-item overrides** (apply only to one include entry)

Precedence:

1. Base auto selection from TRaSH default groups (`required`, plus optional `default` CFs when enabled)
2. `trash_cfgroup_include_unrequired` (if true, start from all CFs in matched groups)
3. `trash_cfgroup_include_cfs` (if provided, additive merge on top of current selection)
4. `trash_cfgroup_exclude_cfs` (always last, wins over include)

If a required CF is excluded, Configarr logs a warning by default (same warning control via `silenceRequiredCfGroupExclusionWarnings`).

<MermaidPanZoom
id="trash-auto-cf-group-overrides"
chart={`flowchart LR
  A["TRaSH include"] --> B["Resolve defaults"]
  B --> C["Base selection\\nrequired + optional default"]
  C --> D{"include_unrequired?"}
  D -->|yes| E["All CFs from groups"]
  D -->|no| F{"include_cfs given?"}
  E --> F
  F -->|yes| G["Add include_cfs IDs"]
  F -->|no| H["Apply exclude_cfs\\n(exclude wins)"]
  G --> H
  H --> I{"Excluded CF required?"}
  I -->|yes| J["Warn or silence"]
  I -->|no| K["Final CF set"]
  J --> K`}
/>

```yaml
# Optional: suppress warnings when excluding required CFs from a group (see above)
silenceRequiredCfGroupExclusionWarnings: false

# ...

sonarr:
  instance1:
    # ...

    # Experimental instance-level defaults for TRaSH auto CF-group loading
    trash_cfgroup_config:
      # optional: true (default)
      include_optional: true
      # optional: false (default)
      include_unrequired: false
      # optional: [] (default)
      include_cfs:
        - id: example-cf-id
      # optional: [] (default)
      exclude_cfs:
        - id: example-cf-id

    # (experimental) custom_format_groups since v1.12.0; expanded cf-group options below since v1.28.0
    # allows using the cf-groups from TRaSH-Guide.
    custom_format_groups:
      - trash_guide:
          - id: c4735e1d02e8738044ad4ad1bf58670c
            # include_unrequired: true   # load every CF in this group
            # include:                   # add specific CF trash_ids
            #   - id: abc...
            # exclude:                   # drop CFs after selection (wins over include)
            #   - id: def...
        assign_scores_to:
          - name: MyProfile
            # score: 0 # optional score for all CFs from this group row; override per CF via custom_formats

    include:
      - template: 2b90e905c99490edc7c7a5787443748b
        source: TRASH
        # Experimental per-include overrides (override instance defaults)
        trash_cfgroup_include_optional: false
        trash_cfgroup_include_unrequired: false
        trash_cfgroup_include_cfs:
          - id: some-cf-id
        trash_cfgroup_exclude_cfs:
          - id: another-cf-id
```

Notes:

- **experimental** — `custom_format_groups` since `v1.12.0`; expanded TRaSH cf-group behavior and `trash_cfgroup_*` overrides in this section since **`v1.28.0`**.

### TRaSH-Guides Breaking Changes (Feb 2026) {#trash-guides-breaking-changes-2026-02}

:::warning Breaking Change
TRaSH-Guides made significant changes to their JSON structure in February 2026, affecting both CF group semantics and quality profile ordering.
:::

For detailed information about what changed, backward compatibility options, and version matrix, see the [TRaSH-Guides Breaking Changes FAQ](../faq.md#trash-guides-breaking-changes-2026-02).

With version `v1.22.0` the new format will be processed.

## RootFolders

With Configarr you can configure the root folders directly.
Just specify the list of your folders and Configarr will delete and create them as specified in the list.

```yml
# ...

sonarr:
  instance1:
    # ...
    # (experimental) since v1.14.0
    root_folders:
      - /mnt/media/series
```

Notes:

- **experimental**, available since `v1.14.0`
- once `root_folders` is set, folders which are not listed are removed from the server. This is skipped while an include [cannot be loaded](#missing-includes)

### Chaptarr media types

Chaptarr has its own `chaptarr:` section and API client.
Set `media_type` to tell Configarr which side of the fork the instance manages; when omitted it behaves as `ebook`. If an
existing `readarr:` instance points at Chaptarr, move it to the `chaptarr:` section; vanilla
Readarr rejects `media_type`.

```yml
chaptarr:
  ebook:
    base_url: http://chaptarr:8789
    api_key: !secret CHAPTARR_API_KEY
    media_type: ebook
    root_folders:
      - path: /books
        name: Books
        metadata_profile: Standard
        quality_profile: E-Book
    media_naming_api:
      standardBookFormat: "{Author}/{Title}"
      authorFolderFormat: "{Author}"
```

| Value       | Effect                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------- |
| `ebook`     | Root folders use folder type `2`; naming writes the `ebook*` keys.                            |
| `audiobook` | Root folders use folder type `1`; naming keeps the generic book keys.                         |
| `mixed`     | Root folders use folder type `0`; both profile pairs are sent.                               |

For `mixed`, set `ebook_quality_profile`, `ebook_metadata_profile`,
`audiobook_quality_profile` and `audiobook_metadata_profile` on the folder. Each side falls
back to `quality_profile` / `metadata_profile` when omitted. These four keys are rejected on any other
`media_type` and on every other app.

A quality profile only considers its own media side:
the qualities the existing server profile already contains plus the qualities the config
declares, so a configured quality can be added later. The other side is not appended as
disabled rows. A new profile is built from the qualities the config declares; when the
config declares none, the server's full quality list is used. `media_type` is available on
Chaptarr instances and rejected on every other app, including `readarr:`.

## Global Indexer Configuration

:::warning Experimental since v1.39.0
Global indexer configuration is experimental.
:::

Configarr can manage instance-wide indexer configuration via the `indexer_config` block. This setting applies to Sonarr (v4 and v5), Radarr (v5, v6, and v7), Lidarr, Readarr, Chaptarr, and Whisparr. It is not supported on Prowlarr.

```yaml
sonarr:
  series:
    # (experimental) since v1.39.0
    indexer_config:
      rss_sync_interval: 60 # minutes; 0 disables, otherwise between 10 and 120
      retention: 0 # days, nonnegative integer
      minimum_age: 0 # minutes, nonnegative integer
      maximum_size: 0 # MB, nonnegative integer
```

All fields are optional. When updating settings, Configarr preserves any extra application-specific server fields (such as Radarr availability delay or indexer flag preferences).

## Indexer settings

:::warning Experimental since v1.39.0
Indexer settings synchronization is experimental.
:::

Sonarr and Radarr can update selected settings on existing indexers, including indexers synchronized by Prowlarr.

```yaml
sonarr:
  series:
    indexer_settings:
      data:
        - name: Example (Prowlarr) # exact indexer name in Sonarr
          multi_languages: [Original, French]
          fail_downloads: [Executables, Potentially Dangerous]
          download_client: SABnzbd
```

Option names are matched case-insensitively against the connected indexer's available choices. `download_client` names an existing client, or one configured for creation in the same run; set it to `null` to use any client. Omitted settings are preserved, and empty option lists clear the selections. Missing indexers are warned about and skipped until a later run. Configarr runs Prowlarr after Sonarr and Radarr, so a newly synchronized indexer may only be updated on the next run. If Prowlarr recreates an indexer, a later Configarr run reapplies its settings. `DRY_RUN` reports changes without writing.

## Import Lists

:::warning Experimental since v1.39.0
Import-list synchronization is experimental.
:::

Radarr and Sonarr can synchronize import lists from the provider schemas exposed by the connected server. Provider types and fields depend on the application and version. Field names can use the server's camelCase names or snake_case.

```yaml
radarr:
  movies:
    # (experimental) since v1.39.0
    import_lists:
      config:
        list_sync_level: removeAndKeep # disabled | logOnly | keepAndUnmonitor | removeAndKeep | removeAndDelete
      data:
        - name: IMDb watchlist
          type: IMDbListImport
          enabled: false
          enable_auto: false
          search_on_add: false
          monitor: movieOnly # movieOnly | movieAndCollection | none
          minimum_availability: released # tba | announced | inCinemas | released
          quality_profile: HD Bluray + WEB
          root_folder: /movies
          tags: [watchlist]
          fields:
            list_id: ls123456789
      delete_unmanaged:
        enabled: false
        ignore: []

sonarr:
  series:
    # (experimental) since v1.39.0
    import_lists:
      config:
        list_sync_level: keepAndTag # disabled | logOnly | keepAndUnmonitor | keepAndTag
        list_sync_tag: removed-from-list # tag label, numeric ID, or null to clear
      data:
        - name: My series list
          type: CustomImport
          enable_auto: false
          search_on_add: true
          should_monitor: future # all | future | missing | existing | firstSeason | lastSeason | pilot | recent | monitorSpecials | unmonitorSpecials | none
          monitor_new_items: none # all | none
          series_type: standard # standard | daily | anime
          season_folder: true
          language: English # Sonarr v5 only
          quality_profile: WEB-1080p
          root_folder: /tv
          fields:
            base_url: https://example.com/list
```

Use the implementation name supplied by the server as `type`. New lists need a quality profile and root folder that already exist or are configured for creation in the same run; configured tags are created if needed. Configarr validates list providers, fields, references, per-app options, and Sonarr languages before making changes. Omitted settings and provider fields retain their existing values. When the server masks an existing provider secret, Configarr preserves it instead of replacing it with a configured value. Unmanaged lists are only deleted when `delete_unmanaged.enabled` is explicitly enabled; list names in `ignore` are retained.

Per-list options follow each app's API:

- **Shared:** `enable_auto`, `search_on_add` (maps to `searchForMissingEpisodes` on Sonarr), `quality_profile`, `root_folder`, `tags`, `fields`.
- **Radarr only:** `enabled`, `monitor` (`movieOnly`, `movieAndCollection`, `none`), `minimum_availability` (`tba`, `announced`, `inCinemas`, `released`). Rejected by Sonarr.
- **Sonarr only:** `should_monitor` (`all`, `future`, `missing`, `existing`, `firstSeason`, `lastSeason`, `pilot`, `recent`, `monitorSpecials`, `unmonitorSpecials`, `none`), `monitor_new_items` (`all`, `none`), `series_type` (`standard`, `daily`, `anime`), `season_folder` (`true` or `false`), and `language` (required on Sonarr v5 for new lists unless the provider supplies a default; rejected by Sonarr v4). Rejected by Radarr.

`import_lists.config` manages the app-wide clean-library setting (`/api/v3/config/importlist` on Radarr and Sonarr v4; `/api/v5/settings/importlist` on Sonarr v5) and works with or without `data`:

- **Radarr:** `list_sync_level` accepts `disabled`, `logOnly`, `keepAndUnmonitor`, `removeAndKeep`, or `removeAndDelete`. `list_sync_tag` is rejected.
- **Sonarr:** `list_sync_level` accepts `disabled`, `logOnly`, `keepAndUnmonitor`, or `keepAndTag`. `list_sync_tag` accepts a tag label (created if missing and kept by `delete_unmanaged_tags`), a numeric tag ID, or `null` to clear it. Setting `list_sync_level: keepAndTag` requires a `list_sync_tag` in config or already stored on the server.

For an already-authorized Trakt list, Configarr preserves the server's OAuth credentials and refreshed tokens. To create a list with existing credentials, supply `access_token`, `refresh_token`, and `expires` under `fields`; use `!secret` or `!env` for tokens. These fields are used on creation only, so a later run cannot replace refreshed server tokens with stale values. Obtain the credentials separately; Configarr does not perform interactive Trakt authorization. For Radarr v7 Smart Lists, use `type: TraktSmartListImport` and provide the list's slug in `smart_list_id`.

## Metadata generation

:::warning Experimental since v1.39.0
Metadata generation settings are experimental.
:::

Sonarr and Radarr can manage their existing metadata providers, such as Kodi/Emby metadata used by Jellyfin. Specify the provider's implementation name as `type` and configure only the fields you want to change.

```yaml
sonarr:
  series:
    metadata:
      data:
        - type: XbmcMetadata
          enable: true
          fields:
            series_metadata: true
            episode_metadata: true

radarr:
  movies:
    metadata:
      data:
        - type: XbmcMetadata
          enable: true
          fields:
            movie_metadata: true
```

Provider and field availability depends on the connected server. Field names accept camelCase or snake_case. Omitted fields and unlisted providers are left unchanged. Configarr updates existing providers; it does not create or delete them. If more than one provider has the same implementation, Configarr rejects the ambiguous configuration. When multiple templates supply `metadata`, the last one processed takes effect; an instance block overrides templates. `DRY_RUN` reports changes without writing them.

## Delay Profiles

You can configure and sync Delay Profiles directly in your config. This allows you to manage the download delay logic for Usenet and Torrent protocols, including protocol preference, delays, and tag-based rules.

A delay profile without any tags is considered the `default` profile. Any other profiles with tags are `additional` profiles.

```yaml
yourarr:
  instance1:
    # (experimental) since v1.14.0
    delay_profiles:
      default:
        enableUsenet: true
        enableTorrent: false
        preferredProtocol: usenet
        usenetDelay: 10
        torrentDelay: 0
        bypassIfHighestQuality: false
        bypassIfAboveCustomFormatScore: false
        minimumCustomFormatScore: 0
      additional:
        - enableUsenet: false
          enableTorrent: true
          preferredProtocol: torrent
          usenetDelay: 0
          torrentDelay: 20
          bypassIfHighestQuality: true
          bypassIfAboveCustomFormatScore: false
          minimumCustomFormatScore: 0
          order: 2
          tags:
            - mytag
```

### Protocol `items` (Lidarr nightly) <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.30.1</span>

Lidarr **nightly** (plugin support) replaced the legacy Usenet/Torrent flags with a protocol `items` list. Custom protocols from plugins (for example Tubifarry) appear as extra entries in that list.

```yaml
lidarr:
  instance1:
    delay_profiles:
      default:
        items:
          - name: Usenet
            protocol: UsenetDownloadProtocol
            allowed: true
            delay: 2
          - name: Torrent
            protocol: TorrentDownloadProtocol
            allowed: true
            delay: 0
          # Plugin protocols (example):
          # - name: Youtube
          #   protocol: YoutubeDownloadProtocol
          #   allowed: false
          #   delay: 0
        bypassIfHighestQuality: true
        bypassIfAboveCustomFormatScore: true
        minimumCustomFormatScore: 0
```

YAML key `Items` is accepted as an alias for `items`.

**Backward compatible:** existing configs that only set `enableUsenet` / `enableTorrent` / `preferredProtocol` / `usenetDelay` / `torrentDelay` keep working for Sonarr, Radarr, Whisparr, Readarr, and Lidarr stable. If `items` is set (non-empty), configarr sends the `items` payload and does **not** send the legacy protocol fields for that profile.

Notes:

- **experimental**, available since `v1.14.0`; protocol `items` since `v1.30.1`
- Supported for Sonarr, Radarr, Whisparr, Lidarr, Readarr, and Chaptarr (if the API supports it)
- If a delay profile exists on the server but not in your config, it will be deleted
- If a delay profile is in your config but not on the server, it will be created (if supported)
- If a delay profile differs, it will be updated

See example [Radarr API DelayProfile](https://radarr.video/docs/api/#/DelayProfile) for legacy fields. Lidarr nightly uses `items` instead.

## Release Profiles

Sync Servarr [Release Profiles](https://wiki.servarr.com/sonarr/settings#release-profiles) (`Must Contain` / `Must Not Contain`, indexer scope, tags). Preferred words inside release profiles were replaced by Custom Formats; this block covers the remaining required/ignored terms.

If `release_profiles` is omitted, Configarr does not touch them. If it is present, the list is the complete desired state: missing profiles are created, matching ones updated, and any server profile not in the list is deleted. An empty list (`[]`) deletes all of them.

```yaml
yourarr:
  instance1:
    release_profiles:
      - name: HEVC only # optional; ignored on Lidarr/Readarr
        enabled: true # default true
        required: # Must Contain
          - hevc
          - x265
          - /h\.?265/i
        ignored: # Must Not Contain
          - xvid
        indexer: MyIndexer # optional indexer name; omitted = any indexer
        # Sonarr v5 only: use `indexers` instead of `indexer` to select multiple by name.
        # An empty list, or omitting both selector fields, means any indexer.
        # indexers: [Usenet, Torrents]
        tags:
          - hevc # tag labels; created if missing. Empty = all series/movies
        # Sonarr v5 only; omitted policy fields keep their current server values on update.
        # excluded_tags: [anime] # overrides `tags` when a series has a matching tag
        # air_date_restriction: true
        # air_date_grace_period: 12 # hours
        # allow_season_pack_without_all_episodes_aired: true
```

Notes:

- **experimental**
- Supported for Sonarr, Radarr, Whisparr, Lidarr, Readarr, and Chaptarr
- Match by `name` when the *arr API has that field and you set one. Otherwise match by content (`enabled`, `required`, `ignored`, indexer, tags). A nameless config entry matches a named server profile with the same content and leaves the name in place.
- Lidarr, Readarr and Chaptarr have no name field, so a change to required/ignored/tags/indexer is treated as a new profile (delete + create).
- Duplicate names (or duplicate nameless content) in the list fail validation
- Unknown indexer names fail validation
- Sonarr v5 also supports multiple `indexers`, `excluded_tags`, and air-date/season-pack policies. `indexer` and `indexers` cannot be used together; `indexers: []` means any indexer, as on the Sonarr server.
- These added options require Sonarr v5. Configarr rejects them on Sonarr v4 rather than silently dropping them.
- `excluded_tags` takes precedence over `tags`; a label cannot be present in both lists. `air_date_grace_period` is measured in hours. Omitted v5 policy fields preserve the existing server value on update and use Sonarr's default on create.
- Preferred-word scoring still belongs in `custom_formats` / `quality_profiles`

## Download Clients <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.19.0</span>

Configarr can (experimentally) manage the **Download Clients** configured in your \*Arr
applications (for example qBittorrent, Transmission, SABnzbd, etc.).

- Create download clients that exist in the config but not in the \*Arr instance
- Optionally delete unmanaged download clients
- Manage global download client configuration settings since `v1.19.0`

```yaml title="config.yml (inline, no top-level)"
sonarr:
  instance1:
    base_url: http://sonarr:8989
    api_key: !secret SONARR_API_KEY

    # (experimental) Manage Sonarr download clients
    download_clients:
      data:
        - name: "qBit 4K"
          type: qbittorrent
          enable: true
          priority: 1
          remove_completed_downloads: true
          remove_failed_downloads: true
          tags:
            - "4K" # Tag name (auto-resolved to ID)
          # Optional: mask additional field values in diff reports (e.g. proxy paths containing tokens)
          # sensitive_fields:
          #   - url_base
          fields:
            host: qbittorrent
            port: 8080
            use_ssl: false
            url_base: /
            username: sonarr
            password: changeme
            tv_category: series-4k
      # Existing secrets can not be read back: update_password: true always sends them.
      update_password: false
      # (experimental) since v1.39.0. Sends configured secrets only when the connection test rejects the stored ones.
      update_password_on_test_fail: true
      # Delete unmanaged download clients
      delete_unmanaged:
        enabled: true
        ignore:
          - "Manual Test Client"
      # (since v1.19.0) Global download client configuration
      config:
        enable_completed_download_handling: true
        auto_redownload_failed: false
        auto_redownload_failed_from_interactive_search: false
        # Radarr only: Check interval for finished downloads (in minutes)
        # check_for_finished_download_interval: 1
```

### Secret field updates

`update_password` <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.19.0</span> overwrites stored secrets on every run when it is `true`.

`update_password_on_test_fail` <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.39.0</span>

:::warning Experimental since v1.39.0
`update_password_on_test_fail` is experimental.
:::

Because \*Arr servers return stored secrets (passwords, API keys, `secretToken`, `appToken`) masked as `********`, Configarr cannot read existing secrets from the server. Two settings control when secret fields in `fields` are sent to existing download clients:

| Setting                        | Default | Behavior                                                                                                                                                                                                             |
| ------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `update_password`              | `false` | When `true`, always overwrites secret fields with configured values on every run. Available since v1.19.0.                                                                                                           |
| `update_password_on_test_fail` | `false` | Experimental since v1.39.0. When `true`, a secret specified together with other changes is written with them; when only the secret changes, the stored secret is tested and replaced only on a credential rejection. |

`update_password: true` takes precedence over `update_password_on_test_fail`.

When `update_password_on_test_fail: true` is enabled (and `update_password` is false or unset):

- If a non-secret field differs, Configarr updates the client. When the configuration sets a secret field, the configured secret is included in that update; otherwise the stored secret is kept.
- If every non-secret setting matches and the configuration sets a secret field (including an empty value), Configarr tests the stored secret. A passing test leaves it; a credential rejection writes the configured secret, including an empty value; a down client, a timeout or an *arr 5xx leaves it in place. If both the configured and stored secrets are empty, there is nothing to write and the client stays unchanged. A client that is disabled on the server is not probed; if its other settings match, its stored secret stays unchanged. A non-secret difference still triggers an update, and a configured secret is included in that update.

A stored secret returned in plaintext is treated like the mask: it is not compared to the configured value. A secret field that is not in the configuration is never tested or written. `update_password: true` writes the configured secrets on every run and takes precedence; an omitted secret is left untouched. `update_password: false` writes secrets only on creation. Configarr does not force-save enabled clients: a write rejected by *arr fails and leaves the server unchanged. In `DRY_RUN` the stored-secret test still runs, but no write is attempted.

If the server reports a secret field as empty or `null` and the configuration sets a non-empty secret, the stored secret is tested like any other: a credential rejection writes the configured secret; a pass keeps the empty stored value.

An omitted secret field means Configarr does not manage that secret. An explicit empty string is a value like any other: with `update_password: true` it clears the stored secret, with `update_password_on_test_fail` it is written together with other changes or after a credential rejection (an empty configured value over an empty stored one is a no-op), and with `update_password: false` it is not written on update and produces no diff.

### Masking additional sensitive fields

Fields named like passwords, API keys, or tokens are redacted in diff reports automatically. If an integration embeds a credential in a normally non-sensitive field — such as a reverse-proxy bearer token in `url_base` — list those field names under `sensitive_fields` on the download client entry (either `snake_case` or `camelCase`, e.g., `url_base` or `urlBase`):

```yaml title="config.yml"
sonarr:
  instance1:
    download_clients:
      data:
        - name: "qBittorrent (proxy)"
          type: qbittorrent
          sensitive_fields:
            - url_base
          fields:
            host: qui
            port: 7476
            url_base: !env SONARR_QUI_PROXY_PATH
```

`sensitive_fields` only masks previous and proposed values as `********` in console and JSON diff reports (including when the previous server value was empty). Unlike server-masked secret fields, Configarr still compares and updates these fields normally even when `update_password` is `false`. A warning is logged if an entry in `sensitive_fields` does not match any field in the download client's schema.

### Download Client Configuration <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.19.0</span>

The `config` section allows you to manage global download client settings.
Please check the \*Arr-specific API for supported fields (in the REST APIs under `DownloadClientConfig`).

- convert the camelCase typed fields like `enableCompletedDownloadHandling` to snake_case: `enable_completed_download_handling`

**Note:** Instance-specific fields (like `check_for_finished_download_interval` for Radarr) are automatically filtered based on the \*Arr type. Unsupported fields are safely ignored.

### Remote Path Mappings <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.20.0</span>

Remote path mappings allow you to remap remote paths from your download clients to local paths that your \*Arr applications can access. This is useful when your download client is running on a different machine or in a container with different mount paths.

```yaml title="config.yml"
radarr:
  instance1:
    download_clients:
      remote_paths:
        - host: "transmission"
          remote_path: "/downloads/complete"
          local_path: "/data/media/downloads/complete"
        - host: "192.168.1.100"
          remote_path: "/torrents"
          local_path: "/mnt/torrents"
```

Windows download clients often report a path on a network share as a UNC path. Use single quotes so the
backslashes are not interpreted as YAML escapes:

```yaml title="config.yml"
sonarr:
  instance1:
    download_clients:
      remote_paths:
        - host: "download-client"
          remote_path: '\\server\share\downloads'
          local_path: "/data/downloads"
```

**Key Points:**

- `host`: The hostname or IP address of the download client
- `remote_path`: The path as seen by the download client (must be unique combined with host)
- `local_path`: The path as accessible by the \*Arr application
- Both paths must be absolute: POSIX (`/downloads`), a Windows drive path (`D:\Downloads` or `D:/Downloads`)
  or a UNC path with server and share (`\\server\share\…`). A bare `\\server` or `\\` is rejected
- Drive-relative Windows paths (`D:Downloads`) are accepted for backward compatibility but deprecated;
  Configarr logs a warning and they should be rewritten as absolute paths
- In YAML, backslashes are escapes inside double-quoted scalars (`"\f"` is a form feed). Write UNC paths with
  single quotes (`'\\server\share'`) or escape each backslash (`"\\\\server\\share"`)
- \*Arr apps append a trailing separator when storing a mapping, and Configarr compares paths with
  trailing separators stripped, so `\\server\share` and `\\server\share\` are the same mapping
- Mappings are matched by `host + remote_path` combination (must be unique)
- Existing mappings with matching host+remote_path will be updated with new local_path
- Mappings that exist on the server but not in config will be deleted

:::note
On Linux, `\` is a valid character in a file or directory name, not a path separator. Configarr only
treats `\` as a separator for Windows-style paths (drive-qualified and `\\` UNC). A POSIX path such as
`/data\` is therefore different from `/data`, and `//server/share` is different from `\\server\share`.
:::

For more details, check the \*Arr-specific API documentation under the `RemotePathMapping` resource endpoint.

## Notification Connections

:::warning Experimental since v1.39.0
Notification connections are experimental.
:::

Configarr can manage notification connections across Sonarr, Radarr, Lidarr, Readarr, Chaptarr, Whisparr, and Prowlarr via the `notifications` block.

```yaml title="config.yml"
sonarr:
  series:
    # (experimental) since v1.39.0
    notifications:
      update_password: false
      delete_unmanaged:
        enabled: false
        ignore: []
      data:
        - name: ops-webhook
          type: Webhook
          events:
            on_grab: true
            on_health_issue: true
          include_health_warnings: false
          fields:
            url: "https://ops.example.com/sonarr-events"
            method: 1
          tags:
            - ops
```

Changing the `type` of an existing notification is refused; rename the notification or remove the entry on the server first.

### Events

Event names are specified in `snake_case` (e.g. `on_grab`, `on_health_issue`, `on_download`) and mapped to the application's supported triggers.
Events not listed in the `events` map remain set to false when creating a notification, and remain unchanged when updating an existing notification.

### Secrets and Passwords

Sensitive fields such as passwords, API keys, and usernames (marked as secret by the server schema) are masked with asterisks by the server.
When `update_password` is `false` (default), Configarr treats masked remote values as unchanged and does not re-send or diff them. When `update_password` is set to `true`, secrets are always updated and sent. Values of secret fields are masked in diff reports and log output.

:::warning
Changed notification URLs mask sensitive path tokens, queries, fragments, and credentials in diff reports. For valid URLs with an authority, only the origin (`protocol//host`, including port) is kept, with any userinfo, path, query, or fragment replaced by `********`. Unparsable values and those without an authority are masked entirely. As a limit of this rule, credentials placed directly in the host name cannot be detected and will not be masked.
:::

### Delete Unmanaged

When `delete_unmanaged.enabled` is `true`, any notifications present on the server that are not defined in Configarr (and not listed under `ignore`) will be deleted.

### Templates

Notification templates apply to the media managers only (Sonarr, Radarr, Lidarr, Readarr, Chaptarr, Whisparr). A Prowlarr instance takes no `include`, so it defines its `notifications` directly.

When templates and the instance both define `notifications`, entries with the same name (case-insensitive) are replaced by the later definition, the instance last. `update_password` keeps the earlier value unless a later block sets it. `delete_unmanaged.ignore` lists are combined, and the last block that sets `delete_unmanaged` decides `enabled`. Two entries with the same name inside one block are refused.

## Prowlarr <span className="theme-doc-version-badge badge badge--secondary configarr-badge">1.31.0</span>

Prowlarr uses a dedicated top-level `prowlarr:` block (see
[Experimental support › Prowlarr](/docs/configuration/experimental-support#prowlarr-v1)).
Under each instance it can manage `tags`, `sync_profiles`, `indexer_proxies`, `indexers`,
`applications`, `download_clients` and `notifications` (synced in that order). Each list section takes an optional
`delete_unmanaged: { enabled, ignore }`. `notifications` is the same block as the media managers
([experimental since v1.39.0](/docs/configuration/config-file#notification-connections)). `indexer_config` is not supported.

`applications` manages the apps Prowlarr syncs its indexers to:

```yaml title="config.yml"
prowlarr:
  main:
    base_url: http://prowlarr:9696
    api_key: !secret PROWLARR_API_KEY

    applications:
      data:
        - name: Sonarr
          type: Sonarr # Prowlarr implementation name
          sync_level: fullSync # disabled | addOnly | fullSync
          fields:
            prowlarrUrl: http://prowlarr:9696
            baseUrl: http://sonarr:8989
            apiKey: !secret SONARR_API_KEY
            syncCategories: [5000, 5010, 5020, 5030, 5040]
          tags:
            - managed
      delete_unmanaged:
        enabled: false
        ignore:
          - "Manual App"
      sync_indexers: true # optional: run Prowlarr's "Sync App Indexers" command after syncing
```

- Applications are matched by `name` + `type` (implementation)
- `fields` are merged onto the Prowlarr schema for the implementation; keys are matched ignoring
  case and underscores, so snake_case and camelCase both work regardless of how the schema spells
  the field
- Secrets shown by the server as `********` are left untouched unless you change them
- `sync_indexers: true` triggers Prowlarr's global `ApplicationIndexerSync` command once per run

`sync_profiles` manages the profiles Prowlarr shows under Settings › Apps › Sync Profiles (its API
calls them app profiles). Each entry takes a `name` plus the optional `enable_rss`,
`enable_automatic_search`, `enable_interactive_search` and `minimum_seeders`:

```yaml title="config.yml"
prowlarr:
  main:
    base_url: http://prowlarr:9696
    api_key: !secret PROWLARR_API_KEY

    sync_profiles:
      data:
        - name: Standard
          enable_rss: true
          enable_automatic_search: true
          enable_interactive_search: true
          minimum_seeders: 1
      delete_unmanaged:
        enabled: false
```

- Profiles are matched by `name`, case-insensitively
- A prop you leave out keeps its current value on the server, or takes Prowlarr's own default when
  the profile is created
- Profiles are synced before indexers, so an indexer can reference one created in the same run

`indexers` entries are based on a schema `definition` (the Prowlarr `definitionName`, e.g. `1337x`)
and matched to the server by display `name`. Extra keys: `enable`, `priority`, `sync_profile`
(the name must exist in Prowlarr or be listed under `sync_profiles`, otherwise the sync fails).
On a new indexer without `sync_profile` the first profile on the server is used; on an update the
existing profile is kept. `indexer_proxies` are matched by
`name` + `type` (implementation: `FlareSolverr`, `Http`, `Socks4`, `Socks5`).

`tags` is a plain list of labels to ensure exist; `delete_unmanaged_tags: { enabled, ignore }`
prunes server tags that are neither listed nor referenced by a managed resource. See
[Tags](#tags) for the shared description of both blocks.

`delete_unmanaged` is off by default for every Prowlarr section and should stay that way unless
your config is the full source of truth. See the
[warning under Experimental support](/docs/configuration/experimental-support#prowlarr-v1).

Prowlarr download clients use the same `download_clients` block as the other \*Arrs, minus the
`config` and `remote_paths` sub-sections (Prowlarr has no equivalent endpoints).

## Seerr

Seerr uses a dedicated top-level `seerr:` block (see
[Experimental support › Seerr](/docs/configuration/experimental-support#seerr-v3)). Under each
instance it can manage `main_settings`, `radarr_servers`, `sonarr_servers`, `media_server` and
`notifications` (synced in that order). Templates do not apply. `seerrEnabled: false` disables
every Seerr instance; `enabled: false` disables one.

```yaml title="config.yml"
seerrEnabled: true
seerr:
  main:
    base_url: http://seerr:5055
    api_key: !secret SEERR_API_KEY # Seerr › Settings › General
    main_settings:
      application_title: Seerr
    radarr_servers:
      data:
        - name: Radarr
          url: http://radarr:7878
          api_key: !secret RADARR_API_KEY
          active_profile: HD-1080p
          active_directory: /movies
          default: true
```

## General settings

:::warning Experimental since v1.39.0
General settings synchronization is experimental.
:::

`host_config` manages the backup policy on every \*arr. Authentication and TLS fields
are additionally supported on Radarr v7 and Sonarr v5; older Radarr and Sonarr versions
accept backup settings but reject authentication settings before any sync changes.
Lidarr, Readarr and Prowlarr expose only the backup fields. Omitted fields retain their
current server values.

### Backup policy

| Field              | Type    | Meaning                                                                                                                           |
| ------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `backup_folder`    | string  | Folder for backups. Relative paths resolve against the app data directory (for example `Backups`); absolute paths are used as-is. |
| `backup_interval`  | integer | Days between automatic backups (minimum `1`; current versions accept up to `7`).                                                  |
| `backup_retention` | integer | Days to keep backups (minimum `1`; current versions accept up to `90`).                                                           |

```yaml
lidarr:
  music:
    base_url: http://lidarr:8686
    api_key: !secret LIDARR_API_KEY
    host_config:
      backup_folder: Backups
      backup_interval: 7
      backup_retention: 28
```

The same block works on Sonarr, Radarr, Whisparr, Readarr and Prowlarr, on any
supported API version. Relative folders stay under wherever the app data directory is
mounted; absolute folders point at a path on the *arr server. The server validates the
configured range, so limits may differ between apps and versions.

Versions that expose an `allowedHosts` host setting (for example Sonarr 4.0.20+ and v5,
Radarr v6/v7 and current Lidarr, Whisparr and Prowlarr builds) reject a host-settings write
when authentication is not `enabled` and that list is empty. Set a non-empty `allowedHosts`
on such an instance (or enable authentication) before managing the backup policy.
Older builds without the field (for example Sonarr 4.0.16 and earlier, Radarr v5 and
Readarr 0.4) do not require it.

Host-settings writes replace the whole resource. Changes made in the *arr UI between
configarr's read and its write are overwritten, so avoid editing host settings while a run
is applying them.

The `/api/v3/config/host` and `/api/v1/config/host` endpoints (Sonarr v4, Radarr,
Whisparr, Readarr, Lidarr and Prowlarr) do not return the stored `trustCgnatIpAddresses`
value, and their PUT binds that field as a boolean that defaults to `false`. Applying a
host-settings change on these apps therefore resets `trustCgnatIpAddresses` to `false`
when it was `true`; set it again afterwards if a reverse proxy depends on it. Sonarr v5
(`/api/v5/settings/general`) does not have this field and is not affected.

### Authentication and TLS

Radarr v7 and Sonarr v5 also accept the authentication and TLS fields below. The
version gate applies only to these fields; a backup-only block is accepted on older
versions.

```yaml
radarr:
  movies:
    base_url: http://radarr:7878
    api_key: !secret RADARR_API_KEY
    # (experimental) since v1.39.0
    host_config:
      authenticationMethod: oidc
      authenticationRequired: enabled
      oidcAuthority: https://identity.example.com
      oidcClientId: radarr
      oidcClientSecret: !secret RADARR_OIDC_SECRET
      oidcUserIdentifier: sub
      oidcScopes: "openid profile email"
      # enableSsl: true
      # sslCertPath: /config/tls/cert.pem
      # sslKeyPath: /config/tls/key.pem
      # allowedHosts: localhost,127.0.0.1
      # update_oidc_client_secret: true
```

Sonarr v5 uses the same block. Supported fields are `authenticationMethod`,
`authenticationRequired`, `allowedHosts`, `oidcAuthority`, `oidcClientId`,
`oidcClientSecret`, `oidcUserIdentifier`, `oidcScopes`, `enableSsl`, `sslCertPath`
and `sslKeyPath`. Certificate paths are on the *arr server. The server validates
authentication settings and certificates; some changes require a manual restart.
Configarr does not change API keys or restart the server.

The server masks an existing OIDC secret, so Configarr cannot compare it with your
configured value. It sets a secret when the server has none and otherwise preserves
the existing secret. Set `update_oidc_client_secret: true` to rotate it, then remove
the flag: while it remains enabled Configarr submits the secret on every run. Secrets
are redacted from the diff report. `DRY_RUN` reports changes without writing them.

Whisparr v3 supports the following separate allow-list in `host_config`, in addition to
the backup policy:

```yaml
whisparr:
  instance1:
    # (experimental) since v1.39.0
    host_config:
      whisparrAutoMatchOnDate: false
      whisparrCorruptFileDetection: true
      backup_interval: 7
```

Omitted fields retain their server values. Whisparr rejects authentication, credential, network and other host settings in this block. Configarr reads back the settings after an update and reports an error if the server did not save them. The server must expose the requested fields and accept its current General settings when validating the update.

## Experimental supported fields

- Experimental support for `media_management` and `media_naming_api` (since v1.5.0)
  With those you can configure different settings in the different tabs available per *arr.
  These fields are under experimental support.
  The supported elements are dependent on the *arr used.
  Check the following API documentation of available fields:

  Naming APIs:
  - https://radarr.video/docs/api/#/NamingConfig/get_api_v3_config_naming
  - https://sonarr.tv/docs/api/#/NamingConfig/get_api_v3_config_naming
  - https://whisparr.com/docs/api/#/NamingConfig/get_api_v3_config_naming
  - https://readarr.com/docs/api/#/NamingConfig/get_api_v1_config_naming
  - https://lidarr.audio/docs/api/#/NamingConfig/get_api_v1_config_naming

  MediaManagement APIs:
  - https://radarr.video/docs/api/#/MediaManagementConfig/get_api_v3_config_mediamanagement
  - https://sonarr.tv/docs/api/#/MediaManagementConfig/get_api_v3_config_mediamanagement
  - https://sonarr.tv/docs/api/
  - https://whisparr.com/docs/api/#/MediaManagementConfig/get_api_v3_config_mediamanagement
  - https://readarr.com/docs/api/#/MediaManagementConfig/get_api_v1_config_mediamanagement
  - https://lidarr.audio/docs/api/#/MediaManagementConfig/get_api_v1_config_mediamanagement

  Sonarr v5 additionally supports these `media_management` fields:
  - `skipFreeSpaceCheckWhenGrabbing`: skips the root-folder free-space check before grabbing a release. It is separate from `skipFreeSpaceCheckWhenImporting`.
  - `seasonPackUpgrade`: `all`, `threshold`, or `any`; selects how many existing episodes in a season pack must qualify as upgrades.
  - `seasonPackUpgradeThreshold`: percentage from `0` to `100`, used when `seasonPackUpgrade` is `threshold`.
  - `userRejectedExtensions`: comma-separated additional file extensions (with or without leading dots). Sonarr rejects valid media and archive extensions from this list. To fail a download for a configured extension, enable the separate **User Defined Extensions** fail-download option on the applicable indexers.

  These fields are Sonarr v5-only; Configarr rejects them on Sonarr v4 and other media managers before applying any sync changes.

- Experimental support for `ui_config` (since v1.21.0)
  Allows configuring UI settings like theme, language, calendar preferences, etc.
  The supported elements are dependent on the \*arr used.
  Check the following API documentation of available fields:

  UI Config APIs:
  - https://radarr.video/docs/api/#/UiConfig/put_api_v3_config_ui__id_
  - https://sonarr.tv/docs/api/#v3/tag/uiconfig/PUT/api/v3/config/ui/{id}
  - https://whisparr.com/docs/api/#/UiConfig/put_api_v3_config_ui__id_
  - https://readarr.com/docs/api/#/UiConfig/put_api_v1_config_ui__id_
  - https://lidarr.audio/docs/api/#/UiConfig/put_api_v1_config_ui__id_
