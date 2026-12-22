<div align="center">

<img width="150" src="./docs/static/img/logo.webp" alt="Logo of configarr">

# Configarr

**Sync TRaSH-Guides custom formats and quality profiles to Sonarr, Radarr and other \*arr apps.**<br>
One YAML file describes your setup; Configarr applies it, together with your own custom formats.

[![CI](https://github.com/raydak-labs/configarr/actions/workflows/ci.yml/badge.svg)](https://github.com/raydak-labs/configarr/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/raydak-labs/configarr)](https://github.com/raydak-labs/configarr/releases/latest)
[![License](https://img.shields.io/github/license/raydak-labs/configarr)](LICENSE)
[![Docker Pulls](https://img.shields.io/docker/pulls/configarr/configarr?label=pulls)](https://hub.docker.com/r/configarr/configarr)

[Docs](https://configarr.de) · [Install](https://configarr.de/docs/installation/docker) · [FAQ](https://configarr.de/docs/faq) · [Changelog](CHANGELOG.md)

</div>

## Why

Keeping quality profiles and custom formats current by hand, across several apps, is slow and drifts.

- **Stays current**: pulls TRaSH-Guides formats and works with recyclarr templates.
- **Your own formats too**: from local files or directly in the config, including German-language ones.
- **Secrets stay out**: load values with `!secret`, `!env` or `!file`.
- **Runs where you do**: Docker, Kubernetes or a binary.

## Install

Save as `compose.yml`, put `config.yml` and `secrets.yml` in `./config` (start from [the template](config.yml.template) and point the Sonarr `base_url` at an address the container can reach, and configure or remove its `radarr` placeholder), then run `docker compose run --rm configarr`.

```yaml
services:
  configarr:
    image: ghcr.io/raydak-labs/configarr:latest
    volumes:
      - ./config:/app/config
      - ./repos:/app/repos
```

Also on Docker Hub as `configarr/configarr`. Other ways to install: [documentation](https://configarr.de/docs/installation/docker).

## Features

### Sync

- **Custom formats** from TRaSH-Guides, local files or the config, merged in that order.
- **Quality profiles** and other settings, from recyclarr-compatible templates.
- **All custom format specifications** supported.

### Supported apps

- **Radarr** v5, v6 and v7.
- **Sonarr** v4 and the v5 beta (v5-only settings need v5).
- **Experimental**: Whisparr, Readarr, Chaptarr, Lidarr and Seerr v3.

Details: [configuration](https://configarr.de/docs/configuration/config-file) and [comparison with other tools](https://configarr.de/docs/comparison).

## More

- [Examples](examples/) and [additional custom formats](custom/cfs/), mostly from [@PCJones](https://github.com/PCJones/radarr-sonarr-german-dual-language) (see also the [German guide](https://github.com/PCJones/usenet-guide))
- Related: [Recyclarr](https://github.com/recyclarr/recyclarr), [Notifiarr](https://notifiarr.wiki/), [Profilarr](https://github.com/Dictionarry-Hub/profilarr)
- [Contributing](CONTRIBUTING.md): local setup and `mise run check`. Issues and PRs are welcome.

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=raydak-labs/configarr&type=Date)](https://www.star-history.com/#raydak-labs/configarr&Date)

---

<p align="center">
<a href="https://github.com/raydak-labs/configarr/issues/new">Report a bug</a> · License: <a href="LICENSE">AGPL-3.0</a><br>
<sub>Configarr is not affiliated with Sonarr, Radarr, TRaSH-Guides or Recyclarr.</sub>
</p>
