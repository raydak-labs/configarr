# Changelog

All notable changes to this project will be documented in this file.

## [1.45.1](https://github.com/raydak-labs/configarr/compare/v1.45.0...v1.45.1) (2026-12-29)


### Bug Fixes

* **client:** refuse redirects to keep API keys on-origin ([#703](https://github.com/raydak-labs/configarr/issues/703)) (@BlackDark) ([fb75999](https://github.com/raydak-labs/configarr/commit/fb75999ea01cda49441cb1cdb5d2b87df47b54da))

## [1.45.0](https://github.com/raydak-labs/configarr/compare/v1.44.3...v1.45.0) (2026-12-27)


### Features

* **import-lists:** add monitor, availability, and list sync config ([#702](https://github.com/raydak-labs/configarr/issues/702)) (@BlackDark) ([0ac0f2b](https://github.com/raydak-labs/configarr/commit/0ac0f2bc431560c13653a9307ef49eb40b54015e))


### Bug Fixes

* **seerr:** retry media server library refresh after failed sync ([#699](https://github.com/raydak-labs/configarr/issues/699)) (@BlackDark) ([e9a1ccd](https://github.com/raydak-labs/configarr/commit/e9a1ccd3742bc4f4c331f849900d6afc20c1e62a))

## [1.44.3](https://github.com/raydak-labs/configarr/compare/v1.44.2...v1.44.3) (2026-12-25)


### Bug Fixes

* show all planned changes and the cause of load errors ([#697](https://github.com/raydak-labs/configarr/issues/697)) (@BlackDark) ([75969a1](https://github.com/raydak-labs/configarr/commit/75969a15ca6b6fe509bc5c6b1612934e4fb37713))


### (internal) Refactorings

* remove dead code, duplicated branches and redundant tests ([#695](https://github.com/raydak-labs/configarr/issues/695)) (@BlackDark) ([cee582f](https://github.com/raydak-labs/configarr/commit/cee582fe01c8ecb90208f66545d21d4a85045ccd))

## [1.44.2](https://github.com/raydak-labs/configarr/compare/v1.44.1...v1.44.2) (2026-12-24)


### Bug Fixes

* **nix:** build with a fixed pnpm major to stop hash mismatches ([#692](https://github.com/raydak-labs/configarr/issues/692)) (@BlackDark) ([a1a3e0e](https://github.com/raydak-labs/configarr/commit/a1a3e0eb72acd0144440c17575e338bfeb152bc1)), refs [#691](https://github.com/raydak-labs/configarr/issues/691)

## [1.44.1](https://github.com/raydak-labs/configarr/compare/v1.44.0...v1.44.1) (2026-12-24)


### Bug Fixes

* **config:** never delete resources when an include cannot be loaded ([#688](https://github.com/raydak-labs/configarr/issues/688)) (@BlackDark) ([ebb0243](https://github.com/raydak-labs/configarr/commit/ebb0243be07e0f4ef466fb4a6a4e28e7b796772b))

## [1.44.0](https://github.com/raydak-labs/configarr/compare/v1.43.1...v1.44.0) (2026-12-24)


### Features

* **config:** rename the quality profile of an include ([e42db22](https://github.com/raydak-labs/configarr/commit/e42db228606d59a4f18cfd3ee6ca2ce29f2b1773))


### Bug Fixes

* **config:** apply settings of a cloned quality profile regardless of order ([0f3165d](https://github.com/raydak-labs/configarr/commit/0f3165ded5b942113af72cba912886bdbe9657e4))
* **config:** download a repeated template URL only once ([49b3773](https://github.com/raydak-labs/configarr/commit/49b37737074527f4e89bfc62433b532d179b444e))
* **config:** keep renameQualityProfiles from changing other instances ([599fe42](https://github.com/raydak-labs/configarr/commit/599fe42174d68e6e8341409a27e9fcb2eb00ca19))
* **config:** keep scores set for a cloned quality profile ([85d914e](https://github.com/raydak-labs/configarr/commit/85d914e290848b09a4503f62558a69335025016a))
* **config:** warn that a boolean delete_unmanaged_* does not enable cleanup ([#684](https://github.com/raydak-labs/configarr/issues/684)) ([484b94b](https://github.com/raydak-labs/configarr/commit/484b94bde3a9a7a9c17b51d044f3e20e07a9dd13))


### (internal) Refactorings

* **config:** share one download between all includes of a URL ([d3333ce](https://github.com/raydak-labs/configarr/commit/d3333cea23382a077441cd079105e701277c1f72))

## [1.43.1](https://github.com/raydak-labs/configarr/compare/v1.43.0...v1.43.1) (2026-12-22)


### Bug Fixes

* fail the instance when a download client change is rejected ([#678](https://github.com/raydak-labs/configarr/issues/678)) ([5d48010](https://github.com/raydak-labs/configarr/commit/5d480104bc9c5e5041eb5a4c2e36b9344d533a46)), closes [#676](https://github.com/raydak-labs/configarr/issues/676)
* respect log settings and write the diff file when a run stops early ([#680](https://github.com/raydak-labs/configarr/issues/680)) ([584b858](https://github.com/raydak-labs/configarr/commit/584b858f6854e6e66d9a7d71df7c5f7f2e66e2df))

## [1.43.0](https://github.com/raydak-labs/configarr/compare/v1.42.0...v1.43.0) (2026-12-18)


### Features

* support sensitive_fields for download client redaction ([#673](https://github.com/raydak-labs/configarr/issues/673)) ([d2986d9](https://github.com/raydak-labs/configarr/commit/d2986d99e7a36195c656cb4c556422d104a887c7))


### Bug Fixes

* redact HTTP error responses for download client requests ([#672](https://github.com/raydak-labs/configarr/issues/672)) ([2318e17](https://github.com/raydak-labs/configarr/commit/2318e17fc7c3b261f46afb7bd8c7a955aac9e069))

## [1.42.0](https://github.com/raydak-labs/configarr/compare/v1.41.1...v1.42.0) (2026-12-17)


### Features

* **seerr:** add experimental Seerr support ([#669](https://github.com/raydak-labs/configarr/issues/669)) ([fc0874b](https://github.com/raydak-labs/configarr/commit/fc0874bce08ca695c98a68e2bb476a2d321dce7a))

## [1.41.1](https://github.com/raydak-labs/configarr/compare/v1.41.0...v1.41.1) (2026-11-29)


### Bug Fixes

* **quality-profiles:** only warn on TRaSH conflicts with non-zero scores ([a4c72e4](https://github.com/raydak-labs/configarr/commit/a4c72e4c37c2bf8c9082ea5aacf71a64464b94c1))


### (internal) Refactorings

* **quality-profiles:** extract custom format score resolution ([fae19fc](https://github.com/raydak-labs/configarr/commit/fae19fcabf82784ab7e7364b435dcb525431544c))

## [1.41.0](https://github.com/raydak-labs/configarr/compare/v1.40.0...v1.41.0) (2026-11-28)


### Features

* **sonarr-v5:** support TRaSH quality_definition presets per quality profile ([#642](https://github.com/raydak-labs/configarr/issues/642)) ([4a4579c](https://github.com/raydak-labs/configarr/commit/4a4579c77bb0be608f143b303ed4a8bf4e846a2a))

## [1.40.0](https://github.com/raydak-labs/configarr/compare/v1.39.2...v1.40.0) (2026-11-26)


### Features

* **chaptarr:** add media-typed Chaptarr support ([#635](https://github.com/raydak-labs/configarr/issues/635)) ([f6693ef](https://github.com/raydak-labs/configarr/commit/f6693ef2b19aaf72e9c226014156b735de4fa70b))
* manage host backup policy on every *arr ([#633](https://github.com/raydak-labs/configarr/issues/633)) ([3287700](https://github.com/raydak-labs/configarr/commit/3287700c504d1322cb6fc5677068a8b952ba61b9))


### (internal) Refactorings

* **chaptarr:** make Chaptarr standalone from Readarr ([#638](https://github.com/raydak-labs/configarr/issues/638)) ([c6f1f78](https://github.com/raydak-labs/configarr/commit/c6f1f786b33749fea7090e6c5bb423e41d06c808))

## [1.39.2](https://github.com/raydak-labs/configarr/compare/v1.39.1...v1.39.2) (2026-11-16)


### Bug Fixes

* align download client secret updates with the configured values ([#627](https://github.com/raydak-labs/configarr/issues/627)) ([db4f6cf](https://github.com/raydak-labs/configarr/commit/db4f6cfc18028a1324d6dc6a426ba33cd36b073c))
* **ci:** deploy documentation after release-please ([b2dfae9](https://github.com/raydak-labs/configarr/commit/b2dfae95418877cb95d2064e9b1853b5aa4586a0))
* **ci:** expand CLI release build metadata ([43f20cd](https://github.com/raydak-labs/configarr/commit/43f20cdfddcbae00a7496a67fe23e95bcff2813f))
* keep quality profile groups, ids and cutoffs stable ([#626](https://github.com/raydak-labs/configarr/issues/626)) ([0a7b118](https://github.com/raydak-labs/configarr/commit/0a7b11808f1092581dc1c381e9d40cad7c4a37f2))
* **remotePaths:** accept UNC paths and normalize trailing separators ([#628](https://github.com/raydak-labs/configarr/issues/628)) ([da5db04](https://github.com/raydak-labs/configarr/commit/da5db04c37efcb6621ebe36f28d20d72d1e75118))


### (internal) Refactorings

* simplify utilities and split large modules ([#629](https://github.com/raydak-labs/configarr/issues/629)) ([23d5286](https://github.com/raydak-labs/configarr/commit/23d528623ee6f7bcb3fd017d2b5bf0c2cf8679d6))

## [1.39.1](https://github.com/raydak-labs/configarr/compare/v1.39.0...v1.39.1) (2026-11-06)

### Bug Fixes

- install corepack in the Node 26 image ([#619](https://github.com/raydak-labs/configarr/issues/619)) ([85a3f8e](https://github.com/raydak-labs/configarr/commit/85a3f8ebdbfdcb127ae591d7e9fea3b49a9b8dcc))
- keep git clones when an insteadOf rewrite changes the remote URL ([0ad21d8](https://github.com/raydak-labs/configarr/commit/0ad21d892af4716f399b55444e3555b8ea44d188))
- write pretty logs synchronously ([8ba36df](https://github.com/raydak-labs/configarr/commit/8ba36df211e863893a13c949acc680a057c10c8d))

### (internal) Refactorings

- move the run loop from index.ts to run.ts ([b9f41d1](https://github.com/raydak-labs/configarr/commit/b9f41d1053623d7e823cb79e0935fc645aa66695))

## [1.39.0](https://github.com/raydak-labs/configarr/compare/v1.38.0...v1.39.0) (2026-11-03)

### Features

- manage notification connections and global indexer settings ([#590](https://github.com/raydak-labs/configarr/issues/590)) ([4733ff9](https://github.com/raydak-labs/configarr/commit/4733ff907810006eeaae389e7a976519e0d07102)), closes [#591](https://github.com/raydak-labs/configarr/issues/591)
- push download client secrets only when the stored one fails ([#593](https://github.com/raydak-labs/configarr/issues/593)) ([6d80b8d](https://github.com/raydak-labs/configarr/commit/6d80b8d2fabf95eac7b316c18a301338681cef78))
- sync General authentication and TLS settings ([f0fd8c0](https://github.com/raydak-labs/configarr/commit/f0fd8c0da13c07c8754d81979150f93258241aeb))
- sync metadata generation settings ([43e401b](https://github.com/raydak-labs/configarr/commit/43e401bdb5aa6d1831eae41af3b1cfa2a37aa43c))
- sync settings for existing media indexers ([#583](https://github.com/raydak-labs/configarr/issues/583)) ([9ba53a4](https://github.com/raydak-labs/configarr/commit/9ba53a4d50da0be5e0fec752bf03af1b228beeaf))
- sync Whisparr general settings ([45b46e1](https://github.com/raydak-labs/configarr/commit/45b46e15bf1ab30cdced8a7263f3c67efcf12d54))
- synchronize Radarr and Sonarr import lists ([39580d9](https://github.com/raydak-labs/configarr/commit/39580d9e8ecc7b6490a3236bd79544166b5ec988))

### Bug Fixes

- detect changes in primitive arrays ([#587](https://github.com/raydak-labs/configarr/issues/587)) ([7207ca2](https://github.com/raydak-labs/configarr/commit/7207ca284efb75f4f1400c69737319c2e83dc550))
- validate metadata before synchronization ([f0ead24](https://github.com/raydak-labs/configarr/commit/f0ead24a199b61f4655ed8121c1decb3c5af1849))

### (internal) Refactorings

- avoid cloning custom formats for new profiles ([#588](https://github.com/raydak-labs/configarr/issues/588)) ([94f8517](https://github.com/raydak-labs/configarr/commit/94f85174f09ef0def81789de776a2a0cd3ce4938))
- share download client cleanup decisions ([060c6a1](https://github.com/raydak-labs/configarr/commit/060c6a1a9f5d9c6ec6a175939bc43841f9d2d485))
- share template custom format normalization ([#585](https://github.com/raydak-labs/configarr/issues/585)) ([dc48a93](https://github.com/raydak-labs/configarr/commit/dc48a93d3d23e95fed88cd974bc3f81a99f9618d))

## [1.38.0](https://github.com/raydak-labs/configarr/compare/v1.37.0...v1.38.0) (2026-10-26)

### Features

- add Radarr v7 support ([#572](https://github.com/raydak-labs/configarr/issues/572)) ([a8867c3](https://github.com/raydak-labs/configarr/commit/a8867c3b52985d37e5f0e59fd880a5902bfccb64))

### Bug Fixes

- **deps:** update dependencies (non-major) ([#577](https://github.com/raydak-labs/configarr/issues/577)) ([57a511c](https://github.com/raydak-labs/configarr/commit/57a511ca7474565129fecad1001066ec20742d2e))

## [1.37.0](https://github.com/raydak-labs/configarr/compare/v1.36.0...v1.37.0) (2026-10-25)

### Features

- add JSON Log Format Support ([#570](https://github.com/raydak-labs/configarr/issues/570)) ([f303a4d](https://github.com/raydak-labs/configarr/commit/f303a4d80fb0394fd6b76980002a60dd927c9ad9))

## [1.36.0](https://github.com/raydak-labs/configarr/compare/v1.35.0...v1.36.0) (2026-10-22)

### Features

- support TRaSH profile quality sizes for Sonarr v5 ([#565](https://github.com/raydak-labs/configarr/issues/565)) ([42a540d](https://github.com/raydak-labs/configarr/commit/42a540d8a84a708ec6159c1ee294ca7a7d98d207))

## [1.35.0](https://github.com/raydak-labs/configarr/compare/v1.34.1...v1.35.0) (2026-10-13)

### Features

- add sonarr v5 support ([#564](https://github.com/raydak-labs/configarr/issues/564)) ([6af9dd3](https://github.com/raydak-labs/configarr/commit/6af9dd3a3ddd14281989353f3c2264f1fadf2b04))

## [1.34.1](https://github.com/raydak-labs/configarr/compare/v1.34.0...v1.34.1) (2026-10-08)

### Bug Fixes

- build pinned Nix releases from the tagged revision ([#560](https://github.com/raydak-labs/configarr/issues/560)) ([6f988c8](https://github.com/raydak-labs/configarr/commit/6f988c8390cb10d43221cc45cfab34b71d6eed82))
- match Prowlarr fields ignoring case and underscores ([#562](https://github.com/raydak-labs/configarr/issues/562)) ([3e2ded0](https://github.com/raydak-labs/configarr/commit/3e2ded0238cc93bfd97238b1b6189f15fdadf4c2))

## [1.34.0](https://github.com/raydak-labs/configarr/compare/v1.33.0...v1.34.0) (2026-10-03)

### Features

- unify tag handling and add tags/delete_unmanaged_tags config for all *arrs ([#548](https://github.com/raydak-labs/configarr/issues/548)) ([923ee6e](https://github.com/raydak-labs/configarr/commit/923ee6e9c0aa103b116122013acd67be85972d66))

### Bug Fixes

- dry run showed fake tag ids for not-yet-created tags ([c0fd354](https://github.com/raydak-labs/configarr/commit/c0fd3544a74ac149721c4437da7fee13115a3d85))
- propagate download-client pipeline failures instead of exiting 0 ([db7f764](https://github.com/raydak-labs/configarr/commit/db7f7642f243918f7dae82221bcf9d97f9b2b173))
- show *arr error body in API error messages ([#549](https://github.com/raydak-labs/configarr/issues/549)) ([d37c91f](https://github.com/raydak-labs/configarr/commit/d37c91f9527047348a7e5f3ea5caa0a8753419d6))
- stop creating Lidarr/Readarr tags during dry runs ([35dc120](https://github.com/raydak-labs/configarr/commit/35dc12048a3c3548c893181493ad846b662e2c7f))
- stop dry runs from creating missing download client tags ([cf0fef5](https://github.com/raydak-labs/configarr/commit/cf0fef517df01d9916aefb69f17656f039a6092c))
- stop leaking download client secrets into logs and diff reports ([#550](https://github.com/raydak-labs/configarr/issues/550)) ([7d66e42](https://github.com/raydak-labs/configarr/commit/7d66e42c933ad8b8118e1de61ca210bac2488042))

### (internal) Refactorings

- bind media feature syncs to per-*arr client contracts ([#555](https://github.com/raydak-labs/configarr/issues/555)) ([1bd5607](https://github.com/raydak-labs/configarr/commit/1bd5607ae8a17165830e413b71d40c9d5d2c62b8))
- drop unreachable helpers and superseded merge pass ([#556](https://github.com/raydak-labs/configarr/issues/556)) ([0d6fa81](https://github.com/raydak-labs/configarr/commit/0d6fa8182ef0e39187453840a87195225ce7b6d3))

## [1.33.0](https://github.com/raydak-labs/configarr/compare/v1.32.0...v1.33.0) (2026-09-29)

### Features

- **prowlarr:** drop deprecated app_profile alias (soft-breaking) ([d044d31](https://github.com/raydak-labs/configarr/commit/d044d31450ea4d93f2ae8b53aec1a0bf0149959a))
- support release profiles ([#542](https://github.com/raydak-labs/configarr/issues/542)) ([2fe8f2c](https://github.com/raydak-labs/configarr/commit/2fe8f2cedbe5412fe5fcc8e56bbca8014e5e8f16))

### Bug Fixes

- count skipped download clients as failed changes ([40eaae0](https://github.com/raydak-labs/configarr/commit/40eaae01703613b3721b26f5f24c82230ae73f71))
- delete unmanaged Prowlarr resources after their dependents ([cb28f5e](https://github.com/raydak-labs/configarr/commit/cb28f5e00fb504b314d25d6a7da60f2e44f0f148))
- enforce configuration validation ([#509](https://github.com/raydak-labs/configarr/issues/509)) ([c905849](https://github.com/raydak-labs/configarr/commit/c9058492b390e54478ad1f4d7c35170041b5db3b))
- **nix:** correct pnpmDeps hash for 1.32.0 ([153cd10](https://github.com/raydak-labs/configarr/commit/153cd10bf046aef9cc1d574865966dc6c57f2bc2))
- persist disabled *arr providers without connection tests ([4131e71](https://github.com/raydak-labs/configarr/commit/4131e71ee19abe099497ff0d0738337e8db0e0d6))

## [1.32.0](https://github.com/raydak-labs/configarr/compare/v1.31.0...v1.32.0) (2026-09-17)

### Features

- **prowlarr:** add sync profile support ([d5632dd](https://github.com/raydak-labs/configarr/commit/d5632ddc5ed84cfebfc94e27f82fa9e66b368184))

### Bug Fixes

- chown Whisparr's library folder to the container's runtime user ([d542c81](https://github.com/raydak-labs/configarr/commit/d542c813d37b737c888205975650cb7cd88941b4))
- **prowlarr:** exclude profiles pending deletion from the dry-run handoff ([0452ab5](https://github.com/raydak-labs/configarr/commit/0452ab5445cd665df089e932b9c99170f6c3d8a5))
- **prowlarr:** keep unmanaged server props when updating a resource ([0e8da70](https://github.com/raydak-labs/configarr/commit/0e8da70195fe28640bf21ca150ba51fbfc59dceb))
- **prowlarr:** stop dry run creating tags ([dbf7ff7](https://github.com/raydak-labs/configarr/commit/dbf7ff7cc68b5ecb8dfb026165e8d9ffbdebf323))
- refresh quality-profile cache before Lidarr/Readarr root folders sync ([28ccc15](https://github.com/raydak-labs/configarr/commit/28ccc1579b75839cc003904d775457ee27cd6d17))
- stop reporting Prowlarr's indexer-sync trigger as a config change ([a1d6828](https://github.com/raydak-labs/configarr/commit/a1d682805b3ad49f6e4a0cbd8405d24d212f0523))

### (internal) Refactorings

- replace unified client with typed per-arr clients and syncers ([1518cc8](https://github.com/raydak-labs/configarr/commit/1518cc869e4ab828ecaa6184474aabc6f1493e43))

## [1.31.0](https://github.com/raydak-labs/configarr/compare/v1.30.2...v1.31.0) (2026-09-14)

### Features

- add Prowlarr support ([#520](https://github.com/raydak-labs/configarr/issues/520)) ([edc6c89](https://github.com/raydak-labs/configarr/commit/edc6c89f04a0f7bb18c8160f7e363f4d86cb42b4))

### Bug Fixes

- **deps:** update dependencies (non-major) ([#517](https://github.com/raydak-labs/configarr/issues/517)) ([780042b](https://github.com/raydak-labs/configarr/commit/780042bcfc0ac2bc98c6c65fb281ba6e1a8b3c5c))
- include Servarr error text when the body is not JSON ([6a0cd94](https://github.com/raydak-labs/configarr/commit/6a0cd949bcdefe13024b51f80d7961e5279b41d7))
- only count download clients that actually applied ([9c8ca6b](https://github.com/raydak-labs/configarr/commit/9c8ca6b9bbb5d20b1cbce8a2e7525b1920d284fc))
- send categories when creating Prowlarr download clients ([2c4ea9d](https://github.com/raydak-labs/configarr/commit/2c4ea9d3ac1adf739bb35aece39bbebf70e4f3fb))

## [1.30.2](https://github.com/raydak-labs/configarr/compare/v1.30.1...v1.30.2) (2026-08-11)

### Bug Fixes

- **deps:** update dependencies (non-major) ([#488](https://github.com/raydak-labs/configarr/issues/488)) ([4ab75db](https://github.com/raydak-labs/configarr/commit/4ab75db463c391e35c73315e3d54d03f518fd4b4))
- **deps:** update docusaurus monorepo to v3.10.2 ([#489](https://github.com/raydak-labs/configarr/issues/489)) ([bfe97e1](https://github.com/raydak-labs/configarr/commit/bfe97e14536e2b5f643016e54616c5fa21a53532))
- pin recyclarr templates to legacy includes ([7b94d82](https://github.com/raydak-labs/configarr/commit/7b94d8235ff8566b1c7068814e524f390180e38a)), closes [#504](https://github.com/raydak-labs/configarr/issues/504)

## [1.30.1](https://github.com/raydak-labs/configarr/compare/v1.30.0...v1.30.1) (2026-07-20)

### Bug Fixes

- **delay-profiles:** support Lidarr protocol items ([35820b5](https://github.com/raydak-labs/configarr/commit/35820b59f5d32a789984f9153e5bf9690b3e35da)), closes [#481](https://github.com/raydak-labs/configarr/issues/481)

## [1.30.0](https://github.com/raydak-labs/configarr/compare/v1.29.1...v1.30.0) (2026-07-09)

### Features

- add validation utility with config/external enforcement flags ([#431](https://github.com/raydak-labs/configarr/issues/431)) ([8773478](https://github.com/raydak-labs/configarr/commit/877347825bd2c4bf33da384db16c758ad8158a07))
- detailed diff reports replacing generic DryRun/update log lines ([#478](https://github.com/raydak-labs/configarr/issues/478)) ([c5f2533](https://github.com/raydak-labs/configarr/commit/c5f2533aa6584c0a0107e85a9ef5364a736d38fa))

### Bug Fixes

- **radarr:** default omitted quality-profile language to Any on sync ([8d62c1b](https://github.com/raydak-labs/configarr/commit/8d62c1be38c9870ff57b526c99e6b323d1642bf0))

## [1.29.1](https://github.com/raydak-labs/configarr/compare/v1.29.0...v1.29.1) (2026-07-05)

### Bug Fixes

- **ci:** give gh release create a repo context in CLI Release ([3d63479](https://github.com/raydak-labs/configarr/commit/3d63479e667da06cb0aeb9105492a3aa13e63bf3))
- **ci:** replace non-functional release-it comment feature with github-release-commenter ([4c230c0](https://github.com/raydak-labs/configarr/commit/4c230c05154d23d9317be3b3f747689d5479c6e0)), closes [#123](https://github.com/raydak-labs/configarr/issues/123)

## [1.29.0](https://github.com/raydak-labs/configarr/compare/v1.28.0...v1.29.0) (2026-07-05)

### Features

- **ci:** comment on released PRs/issues via release-it's github.comments ([91df62d](https://github.com/raydak-labs/configarr/commit/91df62da1d6c0a226a9e5280177e9ec9ad6ec5ba))

### Bug Fixes

- **ci:** restore git push credentials for release-it ([0d4f02e](https://github.com/raydak-labs/configarr/commit/0d4f02e565c466d113dc6f280a9736bd2dc18168))
- **config:** propagate ui_config through mergeConfigsAndTemplates ([492cedd](https://github.com/raydak-labs/configarr/commit/492ceddb5cc43bd0c116550a76b95726a7d3b765)), closes [#470](https://github.com/raydak-labs/configarr/issues/470)
- **deps:** pin dependencies ([#450](https://github.com/raydak-labs/configarr/issues/450)) ([acb5ba5](https://github.com/raydak-labs/configarr/commit/acb5ba5609c995663c9ff4d1332fc8279822aa99))
- **deps:** update dependencies (non-major) ([#451](https://github.com/raydak-labs/configarr/issues/451)) ([29ee8f3](https://github.com/raydak-labs/configarr/commit/29ee8f3798ebe810d78ebb9818fd4c81bc8ebedd))
- **deps:** update dependency ky to v2 ([#444](https://github.com/raydak-labs/configarr/issues/444)) ([3f519e5](https://github.com/raydak-labs/configarr/commit/3f519e5e8a0c85c88d0112899be427248d59b4fd))
- **deps:** update dependency mermaid to v11.16.0 ([#466](https://github.com/raydak-labs/configarr/issues/466)) ([53246ac](https://github.com/raydak-labs/configarr/commit/53246acfff330dda075a7ef61e915e529ab93d2b))
- **deps:** update docusaurus monorepo to v3.10.1 ([#452](https://github.com/raydak-labs/configarr/issues/452)) ([775b419](https://github.com/raydak-labs/configarr/commit/775b4196ba32dea20da83f9f5e6357e1a0dc6d81))

## [1.28.0](https://github.com/raydak-labs/configarr/compare/v1.27.0...v1.28.0) (2026-05-04)

### Features

- improve handling of TRaSH CF groups ([#433](https://github.com/raydak-labs/configarr/issues/433)) ([4726d4e](https://github.com/raydak-labs/configarr/commit/4726d4e03e79ea267745a52565a361c194afdf07))

### Bug Fixes

- **deps:** update dependencies (non-major) ([#437](https://github.com/raydak-labs/configarr/issues/437)) ([4ee499d](https://github.com/raydak-labs/configarr/commit/4ee499d4431502561ed738e0117c77704d721c01))
- **deps:** update docusaurus monorepo to v3.10.0 ([#438](https://github.com/raydak-labs/configarr/issues/438)) ([7d780cd](https://github.com/raydak-labs/configarr/commit/7d780cd9a136e7758924473b5221764151dfef27))

## [1.27.0](https://github.com/raydak-labs/configarr/compare/v1.26.0...v1.27.0) (2026-04-14)

### Features

- add silenceTrashConflictWarnings config option ([b42072b](https://github.com/raydak-labs/configarr/commit/b42072bcff7d4532ba0ab42b749fbf1321fac0d9))

## [1.26.0](https://github.com/raydak-labs/configarr/compare/v1.25.0...v1.26.0) (2026-04-13)

### Features

- warn on TRaSH CF conflicts ([e5e7387](https://github.com/raydak-labs/configarr/commit/e5e738759a173e68152b53583ecbd846acf9aaa2))

### Bug Fixes

- address review findings in CF conflict handling ([92e807a](https://github.com/raydak-labs/configarr/commit/92e807a335cee08e675e0fed435ec66fa17f7a22))
- adjust conflicting cf names with different ids ([65c369d](https://github.com/raydak-labs/configarr/commit/65c369d9877e67534325a05ee7933d8309b44733))
- **deps:** update dependencies (non-major) ([#418](https://github.com/raydak-labs/configarr/issues/418)) ([50fff41](https://github.com/raydak-labs/configarr/commit/50fff41915bee98cd73b68aae025cca55dae9947))
- improve trash conflicts.json handling ([763ebef](https://github.com/raydak-labs/configarr/commit/763ebef84438f0fc13b76e6b8a6e0b9877704eff))

### (internal) Refactorings

- **internal:** move ky-client + mergedTypes from **generated** ([55acfd1](https://github.com/raydak-labs/configarr/commit/55acfd1ed7f2d0e19c6d158be5c122da69ce10d2))
- try improving error messages ([e5fcf78](https://github.com/raydak-labs/configarr/commit/e5fcf785b7094c5844a13d63141247a11502eb7a))

## [1.25.0](https://github.com/raydak-labs/configarr/compare/v1.24.1...v1.25.0) (2026-03-30)

### Features

- add support to include trash guide quality definitions by id ([#406](https://github.com/raydak-labs/configarr/issues/406)) ([c196221](https://github.com/raydak-labs/configarr/commit/c196221956e83b885d7228ad117986817c78ffe9))

### Bug Fixes

- prevent duplicate CF creates and fix error handling in manageCf ([7eff22e](https://github.com/raydak-labs/configarr/commit/7eff22efb9b20acbbd026fb47b3e13ea0ba0d3e0))

## [1.24.1](https://github.com/raydak-labs/configarr/compare/v1.24.0...v1.24.1) (2026-03-29)

### Bug Fixes

- introduce alpine3.22 images ([#411](https://github.com/raydak-labs/configarr/issues/411)) ([7f6a899](https://github.com/raydak-labs/configarr/commit/7f6a899ffab8f962d34e58d98c7d3f8f68342ff5))

## [1.24.0](https://github.com/raydak-labs/configarr/compare/v1.23.0...v1.24.0) (2026-03-09)

### Features

- add use_default_score flag to override CF scores ([#397](https://github.com/raydak-labs/configarr/issues/397)) ([3d7deeb](https://github.com/raydak-labs/configarr/commit/3d7deebd0fd5b57be34bbcec1955c02e3953fa1d))

### Bug Fixes

- correctly handle new profiles with not allowed upgrades ([5a3d8c1](https://github.com/raydak-labs/configarr/commit/5a3d8c1aa0e6b84808d32ff351cc16fca393664a)), closes [#408](https://github.com/raydak-labs/configarr/issues/408)
- **deps:** update dependencies (non-major) ([c3eb357](https://github.com/raydak-labs/configarr/commit/c3eb35730cc02bf1d1f3945789a93b6b84e6890a))

### (internal) Refactorings

- adjust example runs ([8e3ec43](https://github.com/raydak-labs/configarr/commit/8e3ec434e9ee3b451b7757dd42731c3ad1b8e490))

## [1.23.0](https://github.com/raydak-labs/configarr/compare/v1.22.0...v1.23.0) (2026-02-23)

### Features

- add enable merge option ([#394](https://github.com/raydak-labs/configarr/issues/394)) ([97d165d](https://github.com/raydak-labs/configarr/commit/97d165d3dc8af475cc51c4e89d9f5ca8ede831c8))

## [1.22.0](https://github.com/raydak-labs/configarr/compare/v1.21.0...v1.22.0) (2026-02-20)

### Features

- support the breaking changes from TRaSH-Guide. IMPORTANT ([#393](https://github.com/raydak-labs/configarr/issues/393)) ([b2320ea](https://github.com/raydak-labs/configarr/commit/b2320ead2194f9bd0e8268075b582d509bbbb96b))

## [1.21.0](https://github.com/raydak-labs/configarr/compare/v1.20.0...v1.21.0) (2026-02-17)

### Features

- add support for multiple + glob secrets ([69259b1](https://github.com/raydak-labs/configarr/commit/69259b15aa9230c000addea910faab11ad26a30a))
- **config:** Add support for managing UI Config settings ([fd7af46](https://github.com/raydak-labs/configarr/commit/fd7af463058768f89621a8b72e7be15b59ce9628))

### Bug Fixes

- cloning problems when switching urls ([#389](https://github.com/raydak-labs/configarr/issues/389)) ([1cc2c69](https://github.com/raydak-labs/configarr/commit/1cc2c6909116ca8b93b6a842d7abda8ca1792b0c)), closes [#388](https://github.com/raydak-labs/configarr/issues/388)
- **deps:** update dependencies (non-major) ([546084b](https://github.com/raydak-labs/configarr/commit/546084bb4238efe621d1364405b311ae57359ce3))
- ignore api key when syncing download clients ([356b141](https://github.com/raydak-labs/configarr/commit/356b14101686f43ba9d66504e7db8c2e6077505c))

## [1.20.0](https://github.com/raydak-labs/configarr/compare/v1.19.1...v1.20.0) (2026-01-10)

### Features

- add Readarr root folder sync support ([8d757de](https://github.com/raydak-labs/configarr/commit/8d757de5d7e4247aebf366f5dc7773d12eda90a3)), closes [raydak-labs/configarr#264](https://github.com/raydak-labs/configarr/issues/264)
- add remote path mapping for download clients ([dd7ab2a](https://github.com/raydak-labs/configarr/commit/dd7ab2a3e6138953a850099fd2867059b4358cee))

### (internal) Refactorings

- add generics for better types ([914c2c6](https://github.com/raydak-labs/configarr/commit/914c2c6f14caf9c2ac89b869dcae1226bf90c41c))
- better use client specific things ([042c8e5](https://github.com/raydak-labs/configarr/commit/042c8e528a1909e246c81299b5293ec11da2401c))
- review changes ([0b12b53](https://github.com/raydak-labs/configarr/commit/0b12b5331717b0d8b2a55a628890db7255d36577))

## [1.19.1](https://github.com/raydak-labs/configarr/compare/v1.19.0...v1.19.1) (2026-01-10)

### Bug Fixes

- repair broken changelog links and update release-it plugin ([570b90e](https://github.com/raydak-labs/configarr/commit/570b90e12b3a10e1295446f59456b5fd27d79750)), closes [#355](https://github.com/raydak-labs/configarr/issues/355)
- try implementing a fix for legacy kernels in the git checkout process ([778d6ba](https://github.com/raydak-labs/configarr/commit/778d6ba7fe0050ea981bda24a5b634cc1838a756))

## [1.19.0](https://github.com/raydak-labs/configarr/compare/v1.18.0...v1.19.0) (2025-12-19)

### Features

- add download client sync dba819f
- Add file tag 9582747
- add support for metadata profiles (lidarr, readarr) 3b7595c
- download client general configuration 53fccee

### Bug Fixes

- changing remote repos should work without manual intervention f39bac2, closes #359
- correctly handle metadata sync for unrelated services 2cfee60
- **deps:** update dependencies (non-major) ([#355](https://github.com/raydak-labs/configarr/issues/355)) fd70b7b

### (internal) Refactorings

- improve error logs a352649

## [1.18.0](https://github.com/raydak-labs/configarr/compare/v1.17.2...v1.18.0) (2025-11-23)

### Features

- add nixos module ([#341](https://github.com/raydak-labs/configarr/issues/341)) ([eabd7a2](https://github.com/raydak-labs/configarr/commit/eabd7a2c2de0151c86edaa76df41de9dce368e19))
- add support for deleting unmanaged quality profiles ([#340](https://github.com/raydak-labs/configarr/issues/340)) ([60bc77d](https://github.com/raydak-labs/configarr/commit/60bc77d00c0c79fbe82f6351ef4a2c01562e631c))
- add support for loading remote templates ([#342](https://github.com/raydak-labs/configarr/issues/342)) ([46ddfc8](https://github.com/raydak-labs/configarr/commit/46ddfc86b9b29c0cdc01ddebc2655aad40fb4ecf)), closes [#301](https://github.com/raydak-labs/configarr/issues/301)

## [1.17.2](https://github.com/raydak-labs/configarr/compare/v1.17.1...v1.17.2) (2025-11-08)

### Bug Fixes

- **deps:** update dependencies (non-major) ([#332](https://github.com/raydak-labs/configarr/issues/332)) ([7cbf309](https://github.com/raydak-labs/configarr/commit/7cbf309d951cc3fbb18e0f8b8c0548d1f8a9cd46))
- **deps:** update dependency pino to v10 ([2c2c84c](https://github.com/raydak-labs/configarr/commit/2c2c84c09bba48ef58e2e531d4a72d7f9a59915e))
- **deps:** update dependency zod to v4 ([73be722](https://github.com/raydak-labs/configarr/commit/73be722186fd42c014561c99de312b486f94e229))
- **deps:** update docusaurus monorepo to v3.9.2 ([#329](https://github.com/raydak-labs/configarr/issues/329)) ([d7a1276](https://github.com/raydak-labs/configarr/commit/d7a1276e87f3d0a2c6ccd5623b7cc422545cd36c))
- root folder for lidarr sync ([6c67999](https://github.com/raydak-labs/configarr/commit/6c67999b54cdd32c4bd119f5818cf227fcaa7eb3))
- windows binary builds ([dfc2982](https://github.com/raydak-labs/configarr/commit/dfc2982af10111d6e167bfeb3c6bb680148854d4))

### (internal) Refactorings

- restructure rootFolder code ([2f5b83d](https://github.com/raydak-labs/configarr/commit/2f5b83dd11e14ff85868b0c964d368212990a82a))

## [1.17.1](https://github.com/raydak-labs/configarr/compare/v1.17.0...v1.17.1) (2025-10-10)

### Bug Fixes

- binary variables ([a35408c](https://github.com/raydak-labs/configarr/commit/a35408c9b96c9cd6c7b863ef2c156a8aacbc9dc1))

## [1.17.0](https://github.com/raydak-labs/configarr/compare/v1.16.0...v1.17.0) (2025-10-09)

### Features

- add configarr binary ([bd8819b](https://github.com/raydak-labs/configarr/commit/bd8819b54d41778a5b52323edfc476719657d009)), closes [#272](https://github.com/raydak-labs/configarr/issues/272)

### Bug Fixes

- **deps:** update dependencies (non-major) ([#314](https://github.com/raydak-labs/configarr/issues/314)) ([5afcd36](https://github.com/raydak-labs/configarr/commit/5afcd36c3ce5091fc10d078bb05a982008f580ab))
- **deps:** update docusaurus monorepo to v3.9.1 ([1b0a4b2](https://github.com/raydak-labs/configarr/commit/1b0a4b2fa2c7e9b5651af2e0931ba9fec360ed2b))

## [1.16.0](https://github.com/raydak-labs/configarr/compare/v1.15.1...v1.16.0) (2025-09-27)

### Features

- add possibity to add custom formats without assign to profile ([88b78ca](https://github.com/raydak-labs/configarr/commit/88b78ca1c1dddeb604a6348d4589491475b72b12)), closes [#279](https://github.com/raydak-labs/configarr/issues/279)
- add telemetry - default disabled ([a0fc6d0](https://github.com/raydak-labs/configarr/commit/a0fc6d08b97b147ab168e77ade8f9a4375c0f12c))
- implement score for custom format groups closes [#196](https://github.com/raydak-labs/configarr/issues/196) ([2933d0f](https://github.com/raydak-labs/configarr/commit/2933d0f011ff12eb8b8f15952e8df7824110913f))

## [1.15.1](https://github.com/raydak-labs/configarr/compare/v1.15.0...v1.15.1) (2025-09-04)

### Bug Fixes

- recursively load all recyclarr templates and not only first level of directory ([374b767](https://github.com/raydak-labs/configarr/commit/374b767a470530b91561725e272a22fd15b3ff15)), closes [#305](https://github.com/raydak-labs/configarr/issues/305)

## [1.15.0](https://github.com/raydak-labs/configarr/compare/v1.14.1...v1.15.0) (2025-08-27)

### Features

- include all relevant CF-Groups (and marked CFs) for TRaSH-Guide profiles automatically ([065de47](https://github.com/raydak-labs/configarr/commit/065de471e4d2feecd198dcc33753933e216b9284)), closes [/github.com/TRaSH-Guides/Guides/pull/2455#discussion_r2297832409](https://github.com/raydak-labs//github.com/TRaSH-Guides/Guides/pull/2455/issues/discussion_r2297832409)

## [1.14.1](https://github.com/raydak-labs/configarr/compare/v1.14.0...v1.14.1) (2025-08-13)

### Bug Fixes

- correctly handle group cfs in mix with cfs ([8974eac](https://github.com/raydak-labs/configarr/commit/8974eac26b213c5ea3a1a437765b92fb2831bedc)), closes [#289](https://github.com/raydak-labs/configarr/issues/289)

## [1.14.0](https://github.com/raydak-labs/configarr/compare/v1.13.7...v1.14.0) (2025-08-04)

### Features

- add support for root folders ([9e717ff](https://github.com/raydak-labs/configarr/commit/9e717ff25184bec830dbec5fad0faab346f73c21)), closes [#264](https://github.com/raydak-labs/configarr/issues/264)
- implement delay profiles ([19c7bbe](https://github.com/raydak-labs/configarr/commit/19c7bbe5d65148393ddeaad37d33d21fd5010c0f))

### Bug Fixes

- **deps:** update dependencies (non-major) ([#292](https://github.com/raydak-labs/configarr/issues/292)) ([3c46cd7](https://github.com/raydak-labs/configarr/commit/3c46cd7166cafb85ef3019400f43851feadc52a6))

### (internal) Refactorings

- update generated api ([b188e8b](https://github.com/raydak-labs/configarr/commit/b188e8b1e307001795eab6610944e9ffd8f021e0))

## [1.13.7](https://github.com/raydak-labs/configarr/compare/v1.13.6...v1.13.7) (2025-07-22)

### Bug Fixes

- do not delete CFs when dry run enabled fixes [#290](https://github.com/raydak-labs/configarr/issues/290) ([cff234b](https://github.com/raydak-labs/configarr/commit/cff234be81fe5dc576ee0be1f21eb45442a5cf45))

## [1.13.6](https://github.com/raydak-labs/configarr/compare/v1.13.5...v1.13.6) (2025-07-09)

### Bug Fixes

- correctly lookup quality definition names from quality profiles fix [#281](https://github.com/raydak-labs/configarr/issues/281) ([728cbde](https://github.com/raydak-labs/configarr/commit/728cbde67f2da82805934286f0aa69ba9bbfd85b))
- **deps:** update dependencies (non-major) ([dbe405a](https://github.com/raydak-labs/configarr/commit/dbe405a9773e0c199ab87dd18160b2c44456bdce))

## [1.13.5](https://github.com/raydak-labs/configarr/compare/v1.13.4...v1.13.5) (2025-05-03)

### Bug Fixes

- correctly handle possible empty quality arrays ([1ac9912](https://github.com/raydak-labs/configarr/commit/1ac9912f6af01c20604f04a5d795648104fcb80f))
- correctly order qualities in groups of a profile ([c27b703](https://github.com/raydak-labs/configarr/commit/c27b7031eca10bcd3b09e39f72fb774f3a9bcf0f))
- **deps:** update dependencies (non-major) ([#257](https://github.com/raydak-labs/configarr/issues/257)) ([27387bb](https://github.com/raydak-labs/configarr/commit/27387bbf07be44fe9d98569693bbec5ab18f9581))
- improve check for ordering of qualities ([d9ac0ee](https://github.com/raydak-labs/configarr/commit/d9ac0ee21d8f0dd6d85cfa4080fdd86d10b3f5a4))
- reverse qualities in groups from trash guide ([83479e7](https://github.com/raydak-labs/configarr/commit/83479e771bf4a23175e698eaa64b9f31f962fed8))

### (internal) Refactorings

- remove unnecessary qualities check ([d55c0ec](https://github.com/raydak-labs/configarr/commit/d55c0ec7893b61ec69531285ffd941d05fc5a6a5))
- simplify starting code ([b969526](https://github.com/raydak-labs/configarr/commit/b9695265801e5fe5e7c3978cd1c10f6118afedcd))

## [1.13.4](https://github.com/raydak-labs/configarr/compare/v1.13.3...v1.13.4) (2025-04-12)

### Bug Fixes

- correctly import quality size / definitions from trash github ([1e2099d](https://github.com/raydak-labs/configarr/commit/1e2099d49a7f044f66dc67fc4f1c178b082dac0f))
- safe directory, see [#241](https://github.com/raydak-labs/configarr/issues/241) ([d1c237b](https://github.com/raydak-labs/configarr/commit/d1c237b2acbadce8c525d882a5a906cdb1318e68))

## [1.13.3](https://github.com/raydak-labs/configarr/compare/v1.13.2...v1.13.3) (2025-04-03)

### Bug Fixes

- allow all users to access git directory. ([#241](https://github.com/raydak-labs/configarr/issues/241)) ([a9b59da](https://github.com/raydak-labs/configarr/commit/a9b59dac61600963f66c87da8a2544da8dcae1dc)), closes [#240](https://github.com/raydak-labs/configarr/issues/240)
- **deps:** update dependencies (non-major) ([#238](https://github.com/raydak-labs/configarr/issues/238)) ([5fe6270](https://github.com/raydak-labs/configarr/commit/5fe627082873ca4bdf88e8d494ca4cacdf6d87d9))

## [1.13.2](https://github.com/raydak-labs/configarr/compare/v1.13.1...v1.13.2) (2025-03-23)

### Bug Fixes

- do not fail empty QualityProfiles or CustomFormats are received from server ([d78b441](https://github.com/raydak-labs/configarr/commit/d78b44116aeca689b6543859e711da4b36a8257a)), closes [#230](https://github.com/raydak-labs/configarr/issues/230)

## [1.13.1](https://github.com/raydak-labs/configarr/compare/v1.13.0...v1.13.1) (2025-03-10)

### Bug Fixes

- improve cloning of quality_profiles configs ([89af504](https://github.com/raydak-labs/configarr/commit/89af504f380bc7c21df2ce48a3a8f3748bae23cc)), closes [#223](https://github.com/raydak-labs/configarr/issues/223)

## [1.13.0](https://github.com/raydak-labs/configarr/compare/v1.12.2...v1.13.0) (2025-03-05)

### Features

- support mapping custom formats on unmanaged quality profiles ([cd6dea6](https://github.com/raydak-labs/configarr/commit/cd6dea67c5a7835e68b26255a7f451c73d74720e)), closes [#218](https://github.com/raydak-labs/configarr/issues/218)

### Bug Fixes

- **deps:** update dependencies (non-major) ([#208](https://github.com/raydak-labs/configarr/issues/208)) ([dbe40d1](https://github.com/raydak-labs/configarr/commit/dbe40d12dd7fe5a9a07581f5047a7920640cc8f0))

### (internal) Refactorings

- fix incorrect path in log message ([#215](https://github.com/raydak-labs/configarr/issues/215)) ([ebec0a1](https://github.com/raydak-labs/configarr/commit/ebec0a1a88ed19576a24bdedbabc1f48f8bd5249))
- fix typo (closes [#202](https://github.com/raydak-labs/configarr/issues/202)) ([1bad256](https://github.com/raydak-labs/configarr/commit/1bad256ffe13bb75431d8175094723bc09ef59f5))

## [1.12.2](https://github.com/raydak-labs/configarr/compare/v1.12.1...v1.12.2) (2025-02-27)

### Bug Fixes

- correctly merge templates and configs ([9235c47](https://github.com/raydak-labs/configarr/commit/9235c47923e3a81da081e73596d018b7c987e9d0))

### (internal) Refactorings

- improve logging for customformatgroups ([f8560df](https://github.com/raydak-labs/configarr/commit/f8560df015b3ee60393461fab3ebd5cacbcff124))

## [1.12.1](https://github.com/raydak-labs/configarr/compare/v1.12.0...v1.12.1) (2025-02-19)

### (internal) Refactorings

- **deps:** update node and pnpm ([8574d3b](https://github.com/raydak-labs/configarr/commit/8574d3b4fb380d3fbbad7bf31a0f90809f0534f6))
- improve logs ([d611c0e](https://github.com/raydak-labs/configarr/commit/d611c0e40d8166b188904f34cb19c7e1f8831860)), closes [#197](https://github.com/raydak-labs/configarr/issues/197)

## [1.12.0](https://github.com/raydak-labs/configarr/compare/v1.11.0...v1.12.0) (2025-02-10)

### Features

- add support for cleaning up custom formats ([7a28d54](https://github.com/raydak-labs/configarr/commit/7a28d54f678d9231642c02d12c0df58ee97786dd)), closes [#191](https://github.com/raydak-labs/configarr/issues/191)
- add support for trash custom format groups ([c307377](https://github.com/raydak-labs/configarr/commit/c30737781a3ce47ddd6dafcc978fddcb33137d41)), closes [#185](https://github.com/raydak-labs/configarr/issues/185)

## [1.11.0](https://github.com/raydak-labs/configarr/compare/v1.10.3...v1.11.0) (2025-02-05)

### Features

- add option to disable specific instances in config ([e228ccb](https://github.com/raydak-labs/configarr/commit/e228ccb0820cdb54daf1608280f2a3e0f1304113)), closes [#184](https://github.com/raydak-labs/configarr/issues/184)

### Bug Fixes

- do gracefully stop instance processing if an error occurs. ([8f8fca5](https://github.com/raydak-labs/configarr/commit/8f8fca5013d5abec15b35accf568b44abc17027d))

### (internal) Refactorings

- log total execution summary ([35d0c30](https://github.com/raydak-labs/configarr/commit/35d0c3049c2696a940147468c187380b08274d6f))

## [1.10.3](https://github.com/raydak-labs/configarr/compare/v1.10.2...v1.10.3) (2025-02-03)

### Bug Fixes

- correctly set language for new QualityProfiles ([9ab962b](https://github.com/raydak-labs/configarr/commit/9ab962bd469bb838ba7158594f1f841120890cdb)), closes [#180](https://github.com/raydak-labs/configarr/issues/180)
- **deps:** pin dependency raw-loader to 4.0.2 ([#171](https://github.com/raydak-labs/configarr/issues/171)) ([1fd8d46](https://github.com/raydak-labs/configarr/commit/1fd8d460f0d331970bc70d53eeac2830be7074d7))
- **deps:** update dependency docusaurus-lunr-search to v3.6.0 ([#175](https://github.com/raydak-labs/configarr/issues/175)) ([1afcaa2](https://github.com/raydak-labs/configarr/commit/1afcaa2428590509ee94fc8c0d80bd13c3cccb6c))

## [1.10.2](https://github.com/raydak-labs/configarr/compare/v1.10.1...v1.10.2) (2025-01-23)

## [1.10.1](https://github.com/raydak-labs/configarr/compare/v1.10.0...v1.10.1) (2025-01-21)

### Bug Fixes

- use new cfs in existin g qps correctly ([d24aaa6](https://github.com/raydak-labs/configarr/commit/d24aaa6cfc97806a932389f12d41ae4cecc17719)), closes [#164](https://github.com/raydak-labs/configarr/issues/164)

## [1.10.0](https://github.com/raydak-labs/configarr/compare/v1.9.0...v1.10.0) (2025-01-19)

### Features

- add experimental support for cloning quality profiles ([18941ec](https://github.com/raydak-labs/configarr/commit/18941ec259832f291474e5f140fb3f525ed5872c))
- add experimental support for quality profiles renaming ([504dfe3](https://github.com/raydak-labs/configarr/commit/504dfe3ff4de7df841878d9bf6524201d335ec46))

## [1.9.0](https://github.com/raydak-labs/configarr/compare/v1.8.0...v1.9.0) (2025-01-15)

### Features

- allow configuring quality sizes / definitions with config and templates (alpha) ([f41891b](https://github.com/raydak-labs/configarr/commit/f41891bd87b877cc3c292c737d0dca8e060932d8)), closes [#140](https://github.com/raydak-labs/configarr/issues/140)

### (internal) Refactorings

- ensure all quality definitions always exist if updated ([6aa37cd](https://github.com/raydak-labs/configarr/commit/6aa37cd9eafa6dfa748462508d7c1b0d9679ce0a))
- ignore empty local templates ([1454670](https://github.com/raydak-labs/configarr/commit/145467033c2282078a41cce98322819032ce340b))
- restructure trash QD preferred scaling ([53da038](https://github.com/raydak-labs/configarr/commit/53da0381ce928aa743f7f2655b00fc9b40c5349f))

## [1.8.0](https://github.com/raydak-labs/configarr/compare/v1.7.0...v1.8.0) (2025-01-13)

### Features

- add experimental lidarr support ([2093ae0](https://github.com/raydak-labs/configarr/commit/2093ae0fc3fc49b3bb3d77042d33f1ddd45036e4))

### Bug Fixes

- handle local templates as recyclarr templates correctly ([10d7bdb](https://github.com/raydak-labs/configarr/commit/10d7bdb1622ed7b3adbb06bda7d048f113ce24dd))

## [1.7.0](https://github.com/raydak-labs/configarr/compare/v1.6.0...v1.7.0) (2025-01-13)

### Features

- use language from TrashQPs ([7e8981b](https://github.com/raydak-labs/configarr/commit/7e8981b54d5296e1dc9830e4ab7342a948c66fc0))

### (internal) Refactorings

- only build update object for objects with keys ([7abe91c](https://github.com/raydak-labs/configarr/commit/7abe91cb9438fb43ff16d92edb1ae7d2e8693e39))

## [1.6.0](https://github.com/raydak-labs/configarr/compare/v1.5.3...v1.6.0) (2025-01-10)

### Features

- add media_naming compatibility from recyclarr ([3cf73dc](https://github.com/raydak-labs/configarr/commit/3cf73dc2cbbff6fabd1b6e82a9b5b813a307ef26))

### Bug Fixes

- adjust qualityprofile items to always include items key ([9ed86b3](https://github.com/raydak-labs/configarr/commit/9ed86b306c1e8c26bbc4a8c466acf3c84f0240d3))
- correct customFormatDefinition loading from top level ([f841617](https://github.com/raydak-labs/configarr/commit/f841617c282d0426625824a7b36939df688854ce))

### (internal) Refactorings

- create trash cache for optimization ([d142fee](https://github.com/raydak-labs/configarr/commit/d142feeda4dcccc0649d4c0ce2d65836d23640bc))
- improve types ([f44eb35](https://github.com/raydak-labs/configarr/commit/f44eb3521401ef44943b71e0921c52e97a3ca2d9))

## [1.5.3](https://github.com/raydak-labs/configarr/compare/v1.5.2...v1.5.3) (2025-01-08)

### Bug Fixes

- allow loading custom format definition correctly from templates ([a5f0f92](https://github.com/raydak-labs/configarr/commit/a5f0f9211b6eac001b9467476aab2a19c93ec6aa))

### (internal) Refactorings

- make CF loading cleaner ([5b33849](https://github.com/raydak-labs/configarr/commit/5b33849e8d30d53e38c2503c33d319035d02b9a0))
- move merge config to config.ts ([388875d](https://github.com/raydak-labs/configarr/commit/388875dd2240866b071df67d3560e5d461bc2bb7))

## [1.5.2](https://github.com/raydak-labs/configarr/compare/v1.5.1...v1.5.2) (2025-01-03)

### Bug Fixes

- correctly set preferred size value if adjusted by ratio ([5d9dc5c](https://github.com/raydak-labs/configarr/commit/5d9dc5c652f9288063391bb5317f31ad2a9d50dc))
- **deps:** pin dependency zod to 3.24.1 ([#133](https://github.com/raydak-labs/configarr/issues/133)) ([3773dde](https://github.com/raydak-labs/configarr/commit/3773ddeb7ffecb7bc979d5fa27f6f091f983e983))
- **deps:** update dependencies (non-major) ([#135](https://github.com/raydak-labs/configarr/issues/135)) ([3ac7b7c](https://github.com/raydak-labs/configarr/commit/3ac7b7c5cad63ac3acc99a3cd95fe3c9854634f6))
- **deps:** update react monorepo to v19 ([c57a95b](https://github.com/raydak-labs/configarr/commit/c57a95b2394875843d2554d4a1fb910ca32a96be))
- use quality_defintion from main config if defined ([94d1861](https://github.com/raydak-labs/configarr/commit/94d186160832a2249dfa7626d532a690d91ea72a))

### (internal) Refactorings

- rename variables in code only ([f2f3736](https://github.com/raydak-labs/configarr/commit/f2f37362153bbc09b8633f710b506ed5d26d9db5))

## [1.5.1](https://github.com/raydak-labs/configarr/compare/v1.5.0...v1.5.1) (2024-12-29)

### Bug Fixes

- correctly handle diffs for minFormatScores ([a2494db](https://github.com/raydak-labs/configarr/commit/a2494db839f283d9b0b16b18584b7b745af65e20))

## [1.5.0](https://github.com/raydak-labs/configarr/compare/v1.4.0...v1.5.0) (2024-12-17)

### Features

- add configuration options for media management tab ([c2f2110](https://github.com/raydak-labs/configarr/commit/c2f2110f58f05cd7400ad12f0dc7bf77b0343d3c))
- add support for loading customformat definitions ([4014d93](https://github.com/raydak-labs/configarr/commit/4014d938f5ab4b747be90c5a65e180941a3dcbdb))
- optimize envs and add support for custom root for data [#117](https://github.com/raydak-labs/configarr/issues/117) ([f218b56](https://github.com/raydak-labs/configarr/commit/f218b56cf6b43e0508efa1f061223c264985bc1e))

### Bug Fixes

- **deps:** pin dependencies ([#118](https://github.com/raydak-labs/configarr/issues/118)) ([912130a](https://github.com/raydak-labs/configarr/commit/912130a347ff7e06f012778c87a72db20e8aee2b))
- **deps:** update dependencies (non-major) ([a181831](https://github.com/raydak-labs/configarr/commit/a181831ad10b30b945683a1d0f005a6ed54d64c7))
- **deps:** update dependency pino-pretty to v13 ([c05c07f](https://github.com/raydak-labs/configarr/commit/c05c07f1241c0c0f47f916071b9c426883b2117e))
- set default language for new profiles to any ([ffd6faa](https://github.com/raydak-labs/configarr/commit/ffd6faae718df8e13e520db8bf7d4525bcc31d5b))

### (internal) Refactorings

- improve typings for client ([b9ad772](https://github.com/raydak-labs/configarr/commit/b9ad772418fd041f72fd9432d89bb2adf54b083b))

## [1.4.0](https://github.com/raydak-labs/configarr/compare/v1.3.0...v1.4.0) (2024-11-17)

### Features

- add experimental support for readarr ([9085a52](https://github.com/raydak-labs/configarr/commit/9085a5248199bc710187f0a9a8a4c46df43f5083))
- add expermintal whisparr v3 support ([ff2f08e](https://github.com/raydak-labs/configarr/commit/ff2f08ea551bbd1e57322a82c6705168ac256e73))
- implement preferredRatio ([b6333db](https://github.com/raydak-labs/configarr/commit/b6333db1a14a4ac68da3c74e43ac9a1a2a15179f))
- make Trash template / QualityProfiles includable ([5339ced](https://github.com/raydak-labs/configarr/commit/5339ced26ee4f5596f23a10cc93e8879efddc9e6))

### Bug Fixes

- **deps:** update dependencies (non-major) ([cd8b081](https://github.com/raydak-labs/configarr/commit/cd8b081b1432ddbc4f0695859335bee0e33760b1))

### (internal) Refactorings

- adjust some logging ([795ecbd](https://github.com/raydak-labs/configarr/commit/795ecbd2baf9dfbd0a448763b74e838d01c8c904))
- fix test ([bcfa622](https://github.com/raydak-labs/configarr/commit/bcfa62289913d1ce96a9c1ec675278e80f99e461))
- improve flow ([738949a](https://github.com/raydak-labs/configarr/commit/738949ae2df841742585a93a510b3c5849623972))
- improve ky error log ([e68e073](https://github.com/raydak-labs/configarr/commit/e68e073d986e387d362b8826e5d526f97515c35d))
- move index.ts to src ([b6052e5](https://github.com/raydak-labs/configarr/commit/b6052e5669ac21368635a670fe8e06e7e6c71f07))
- move types ([98aa2fe](https://github.com/raydak-labs/configarr/commit/98aa2feef8ed0f2579fffeb46c8262e33431c25f))
- remove tsconfig paths config ([4a34869](https://github.com/raydak-labs/configarr/commit/4a34869e6ba4f25f22180ce20606d7734e55e5a3))
- rewrite api client usage ([43784ba](https://github.com/raydak-labs/configarr/commit/43784ba3988b9dafb1a65fd63d1b2cc16c8650d9))
- split config merging and improve types ([2aa101c](https://github.com/raydak-labs/configarr/commit/2aa101cb3f16c70473c4469423eaf97f0425a18c))
- split local path importer ([e0871ac](https://github.com/raydak-labs/configarr/commit/e0871ac9443007f3bf3f8011870c1f0413022715))
- unify clone repo ([18c1b69](https://github.com/raydak-labs/configarr/commit/18c1b69b8571dd4dcd7d7973e65fe36a31c403d0))
- update sonarr/radarr apis ([1dc0d09](https://github.com/raydak-labs/configarr/commit/1dc0d094a0533d61cc078b901b0307602632ddf0))
- use configureApi ([27aed23](https://github.com/raydak-labs/configarr/commit/27aed239c93b9aab7c5cae773c821f3819b27075))
