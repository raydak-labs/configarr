{
  lib,
  pkgs,
  src,
  version ? "1.45.0",
  # pnpmDeps.hash is only valid for one pnpm major. The NixOS module builds with
  # the host's nixpkgs, where the unversioned pnpm can be a different major.
  # Bump before nixpkgs drops this major (pnpm EOL). In the same change, update
  # flake.lock to a nixpkgs that has the new major, and set the hash printed by
  # scripts/prefetch-nix-pnpm-deps.sh.
  pnpm ? pkgs.pnpm_12,
  ...
}:
pkgs.stdenvNoCC.mkDerivation (finalAttrs: {
  buildPhase = ''
    runHook preBuild
    CONFIGARR_VERSION=${lib.escapeShellArg finalAttrs.version} pnpm build
    runHook postBuild
  '';

  checkPhase = ''
    runHook preCheck
    pnpm test
    runHook postCheck
  '';

  CI = "true";

  installPhase = ''
    runHook preInstall
    install -Dm644 -t $out/share bundle.cjs
    makeWrapper ${lib.getExe pkgs.nodejs_24} $out/bin/configarr \
      --add-flags "$out/share/bundle.cjs"
    runHook postInstall
  '';

  meta = {
    changelog = "https://github.com/raydak-labs/configarr/blob/v${finalAttrs.version}/CHANGELOG.md";
    description = "Sync TRaSH Guides + custom configs with Sonarr/Radarr";
    homepage = "https://github.com/raydak-labs/configarr";
    license = lib.licenses.agpl3Only;
    mainProgram = "configarr";
    maintainers = with lib.maintainers; [lord-valen];
    platforms = lib.platforms.all;
  };

  nativeBuildInputs = [
    pkgs.makeBinaryWrapper
    pkgs.nodejs_24
    pnpm
    pkgs.pnpmConfigHook
  ];

  pname = "configarr";

  pnpmDeps = pkgs.fetchPnpmDeps {
    fetcherVersion = 4;
    hash = "sha256-Up4YQoasD9hoa+syKy9SidZKsz4aVhLnqarOVuZ1plg=";
    inherit pnpm;
    inherit (finalAttrs) pname src version;
  };

  inherit src version;
})
