# Contributing

Install dependencies with `pnpm install --frozen-lockfile`. `mise run check` then runs the build, Biome, TypeScript and Vitest. End-to-end tests: [tests/arr-e2e/README.md](tests/arr-e2e/README.md). Binary build notes: [DEV.md](DEV.md).

## Local setup

1. Optionally start local instances from the [full example](examples/full/README.md): `docker compose -f examples/full/docker-compose.yml up -d sonarr radarr`
   - Sonarr runs at http://localhost:6500, Radarr at http://localhost:6501. Their API keys are set in the compose file and the ports listen on all interfaces, so run it only on a trusted network.
2. Create the config files from the templates
   1. `mkdir -p config`
   2. `cp secrets.yml.template config/secrets.yml` and insert your Sonarr API key
   3. `cp config.yml.template config/config.yml`
3. In `config/config.yml`, set the Sonarr `base_url` (`http://localhost:6500` for the local stack), and configure or remove the `radarr` placeholder
4. Run the app with `pnpm start` or with the vscode task

Tip: Beside from those steps you can also always test and work with the `full example` and utilizing the docker container with mounted `src` directory.
