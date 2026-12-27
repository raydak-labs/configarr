import { Api as SonarrApiV3 } from "../__generated__/sonarr/Api";
import type {
  CustomFormatResource,
  DelayProfileResource,
  DownloadClientConfigResource,
  DownloadClientResource,
  ImportListResource,
  IndexerConfigResource,
  MetadataResource,
  NamingConfigResource,
  NotificationResource,
  QualityDefinitionResource,
  QualityProfileResource,
  RemotePathMappingResource,
  RootFolderResource,
  SystemResource,
  TagResource,
  UiConfigResource,
} from "../__generated__/sonarr/data-contracts";
import { Api as SonarrApiV5 } from "../__generated__/sonarr-v5/Api";
import type {
  ApiInfoResource as SonarrApiInfoV5,
  CustomFormatSpecificationSchema as SonarrCustomFormatSpecificationV5,
  ImportListSettingsResource as SonarrImportListSettingsV5,
  QualityDefinitionResource as SonarrQualityDefinitionV5,
  QualityProfileResource as SonarrQualityProfileV5,
  ReleaseProfileResource as SonarrReleaseProfileV5,
  SystemResource as SonarrSystemV5,
} from "../__generated__/sonarr-v5/data-contracts";
import { SkipValidation } from "../__generated__/sonarr-v5/data-contracts";
import type { CustomFormatRequest } from "../customFormats/customFormat.types";
import { KyHttpClient } from "../ky-client";
import { logger } from "../logger";
import type {
  CustomFormatsClient,
  DownloadClientsClient,
  QualityDefinitionsClient,
  QualityProfilesClient,
  SystemClient,
  TagsClient,
} from "./capabilities";
import { forceSaveIfDisabled, logConnectionError, validateClientParams } from "./connection";
import type {
  QualitySize,
  SonarrHostConfigResource,
  SonarrMediaManagementResource,
  SonarrProfileQualitySize,
  SonarrProfileQualitySizes,
  SonarrProfileQualitySizeValues,
} from "./sonarr-resource-mapper";
import {
  collectProfileQualitySizes,
  commonQualitySizes,
  copyV3HostConfig,
  copyV3ImportListConfig,
  copyV3ReleaseProfile,
  copyV5MediaManagementToV3,
  copyV5Naming,
  copyV5QualityDefinition,
  copyV5QualityProfile,
  mergeProfileQualitySizes,
  mergeV5MediaManagement,
  mergeV5QualityItems,
  toV3HostConfig,
  toV3ImportListConfig,
  toV3ReleaseProfile,
  toV5CustomFormat,
} from "./sonarr-resource-mapper";

export class SonarrClient
  implements
    SystemClient,
    TagsClient,
    DownloadClientsClient<DownloadClientResource>,
    QualityProfilesClient<QualityProfileResource>,
    CustomFormatsClient<CustomFormatResource>,
    QualityDefinitionsClient<QualityDefinitionResource>
{
  private apiV3!: SonarrApiV3<unknown>;
  private apiV5!: SonarrApiV5<unknown>;
  private apiVersion?: Promise<"v3" | "v5">;
  private v5QualitySizes = new Map<string, QualitySize>();
  private v5QualityProfiles: SonarrQualityProfileV5[] = [];
  private v5CustomFormatSchema?: Promise<SonarrCustomFormatSpecificationV5[]>;

  constructor(baseUrl: string, apiKey: string) {
    this.initialize(baseUrl, apiKey);
  }

  private initialize(baseUrl: string, apiKey: string) {
    validateClientParams(baseUrl, apiKey, "SONARR");

    const httpClient = new KyHttpClient({
      headers: {
        "X-Api-Key": apiKey,
      },
      prefix: baseUrl,
    });

    this.apiV3 = new SonarrApiV3(httpClient);
    this.apiV5 = new SonarrApiV5(httpClient);
  }

  private getApiVersion(): Promise<"v3" | "v5"> {
    this.apiVersion ??= this.apiV5.http.request<SonarrApiInfoV5>({ path: "/api", method: "GET", secure: true }).then(({ current }) => {
      if (current !== "v3" && current !== "v5") {
        throw new Error(`Unsupported Sonarr API version '${current ?? "unknown"}'. Expected v3 or v5.`);
      }
      return current;
    });

    return this.apiVersion;
  }

  private async versioned<T>(v3: () => Promise<T>, v5: () => Promise<T>): Promise<T> {
    return (await this.getApiVersion()) === "v3" ? v3() : v5();
  }

  async getHostConfig(): Promise<SonarrHostConfigResource> {
    return this.versioned<SonarrHostConfigResource>(
      async () => copyV3HostConfig(await this.apiV3.v3ConfigHostList({ redactResponseErrors: true })),
      () => this.apiV5.v5SettingsGeneralList({ redactResponseErrors: true }),
    );
  }

  async updateHostConfig(id: string, data: SonarrHostConfigResource): Promise<void> {
    // The PUT endpoints echo their own resource type, so unify the unused return value.
    await this.versioned<unknown>(
      () => this.apiV3.v3ConfigHostUpdate(id, toV3HostConfig(data), { redactResponseErrors: true }),
      () => this.apiV5.v5SettingsGeneralUpdate(id, data, { redactResponseErrors: true }),
    );
  }

  getImportListSchema(): Promise<ImportListResource[]> {
    return this.versioned(
      () => this.apiV3.v3ImportlistSchemaList({ redactResponseErrors: true }),
      () => this.apiV5.v5ImportlistSchemaList({ redactResponseErrors: true }),
    );
  }

  getImportLists(): Promise<ImportListResource[]> {
    return this.versioned(
      () => this.apiV3.v3ImportlistList({ redactResponseErrors: true }),
      () => this.apiV5.v5ImportlistList({ redactResponseErrors: true }),
    );
  }

  createImportList(item: ImportListResource): Promise<ImportListResource> {
    return this.versioned(
      () => this.apiV3.v3ImportlistCreate(item, { forceSave: item.enableAutomaticAdd === false }, { redactResponseErrors: true }),
      () => this.apiV5.v5ImportlistCreate(item, { skipTesting: item.enableAutomaticAdd === false }, { redactResponseErrors: true }),
    );
  }

  updateImportList(id: string, item: ImportListResource): Promise<ImportListResource> {
    return this.versioned(
      () =>
        this.apiV3.v3ImportlistUpdate(Number(id), item, { forceSave: item.enableAutomaticAdd === false }, { redactResponseErrors: true }),
      () =>
        this.apiV5.v5ImportlistUpdate(Number(id), item, { skipTesting: item.enableAutomaticAdd === false }, { redactResponseErrors: true }),
    );
  }

  deleteImportList(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3ImportlistDelete(Number(id), { redactResponseErrors: true }),
      () => this.apiV5.v5ImportlistDelete(Number(id), { redactResponseErrors: true }),
    );
  }

  getImportListConfig(): Promise<SonarrImportListSettingsV5> {
    return this.versioned(
      async () => copyV3ImportListConfig(await this.apiV3.v3ConfigImportlistList()),
      () => this.apiV5.v5SettingsImportlistList(),
    );
  }

  updateImportListConfig(id: string, data: SonarrImportListSettingsV5): Promise<SonarrImportListSettingsV5> {
    return this.versioned(
      async () => copyV3ImportListConfig(await this.apiV3.v3ConfigImportlistUpdate(id, toV3ImportListConfig(data))),
      () => this.apiV5.v5SettingsImportlistUpdate(id, data),
    );
  }

  getMetadata(): Promise<MetadataResource[]> {
    return this.versioned(
      () => this.apiV3.v3MetadataList(),
      () => this.apiV5.v5MetadataList(),
    );
  }

  updateMetadata(id: string, data: MetadataResource): Promise<unknown> {
    return this.versioned(
      () => this.apiV3.v3MetadataUpdate(Number(id), data),
      () => this.apiV5.v5MetadataUpdate(Number(id), data),
    );
  }

  async getLanguages() {
    return this.versioned(
      () => this.apiV3.v3LanguageList(),
      () => this.apiV5.v5LanguageList(),
    );
  }

  getQualityDefinitions() {
    return this.versioned(
      () => this.apiV3.v3QualitydefinitionList(),
      async () => {
        const [definitions, profiles] = await Promise.all([this.apiV5.v5QualitydefinitionList(), this.apiV5.v5QualityprofileList()]);
        this.v5QualityProfiles = profiles;
        this.v5QualitySizes = commonQualitySizes(profiles);
        return definitions.map((definition) =>
          copyV5QualityDefinition(definition, definition.quality?.name ? this.v5QualitySizes.get(definition.quality.name) : undefined),
        );
      },
    );
  }

  async updateQualityDefinitions(definitions: QualityDefinitionResource[]) {
    return this.versioned(
      async () => {
        await this.apiV3.v3QualitydefinitionUpdateUpdate(definitions);
        return this.apiV3.v3QualitydefinitionList();
      },
      async () => {
        const v5Definitions: SonarrQualityDefinitionV5[] = definitions.map(({ id, quality, title, weight }) => ({
          id,
          quality,
          title,
          weight,
        }));
        await this.apiV5.v5QualitydefinitionUpdate2(v5Definitions);
        return definitions;
      },
    );
  }

  getQualityProfiles() {
    return this.versioned(
      () => this.apiV3.v3QualityprofileList(),
      async () => {
        this.v5QualityProfiles = await this.apiV5.v5QualityprofileList();
        return this.v5QualityProfiles.map(copyV5QualityProfile);
      },
    );
  }

  async supportsProfileQualitySizes(): Promise<boolean> {
    return (await this.getApiVersion()) === "v5";
  }

  async supportsMediaManagementControls(): Promise<boolean> {
    return (await this.getApiVersion()) === "v5";
  }

  async getProfileQualitySizes(): Promise<SonarrProfileQualitySizes[]> {
    if (!(await this.supportsProfileQualitySizes())) {
      throw new Error("Sonarr per-profile quality sizes require the v5 API.");
    }
    const profiles = await this.apiV5.v5QualityprofileList();
    return profiles.flatMap((profile) =>
      profile.id == null || profile.name == null
        ? []
        : [{ id: profile.id, name: profile.name, items: collectProfileQualitySizes(profile.items) }],
    );
  }

  async updateProfileQualitySizes(profileId: string, overrides: readonly SonarrProfileQualitySize[]): Promise<void> {
    if (!(await this.supportsProfileQualitySizes())) {
      throw new Error("Sonarr per-profile quality sizes require the v5 API.");
    }
    const profiles = await this.apiV5.v5QualityprofileList();
    const current = profiles.find((profile) => profile.id === Number(profileId));
    if (current == null) {
      throw new Error(`Sonarr quality profile '${profileId}' was not found while updating quality sizes.`);
    }
    const sizes = new Map<string, SonarrProfileQualitySizeValues>();
    for (const { quality, ...size } of overrides) {
      if (sizes.has(quality)) {
        throw new Error(`Duplicate quality size override for '${quality}'.`);
      }
      sizes.set(quality, size);
    }
    await this.apiV5.v5QualityprofileUpdate(profileId, {
      ...current,
      items: mergeProfileQualitySizes(current.items, sizes),
    });
  }

  createQualityProfile(profile: QualityProfileResource) {
    return this.versioned(
      () => this.apiV3.v3QualityprofileCreate(profile),
      async () => {
        const created = await this.apiV5.v5QualityprofileCreate({
          ...profile,
          items: mergeV5QualityItems(profile.items, undefined, this.v5QualitySizes),
        });
        this.v5QualityProfiles.push(created);
        return copyV5QualityProfile(created);
      },
    );
  }

  updateQualityProfile(id: string, profile: QualityProfileResource) {
    return this.versioned(
      () => this.apiV3.v3QualityprofileUpdate(id, profile),
      async () => {
        const current = this.v5QualityProfiles.find((candidate) => candidate.id === Number(id));
        const updated = await this.apiV5.v5QualityprofileUpdate(id, {
          ...profile,
          items: mergeV5QualityItems(profile.items, current?.items, this.v5QualitySizes),
        });
        this.v5QualityProfiles = this.v5QualityProfiles.map((candidate) => (candidate.id === updated.id ? updated : candidate));
        return copyV5QualityProfile(updated);
      },
    );
  }

  deleteQualityProfile(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3QualityprofileDelete(Number(id)),
      () => this.apiV5.v5QualityprofileDelete(Number(id)),
    );
  }

  getCustomFormats() {
    return this.versioned(
      () => this.apiV3.v3CustomformatList(),
      () => this.apiV5.v5CustomformatList(),
    );
  }

  createCustomFormat(format: CustomFormatRequest) {
    return this.versioned(
      () => this.apiV3.v3CustomformatCreate(format),
      async () => {
        const schemas = await this.getV5CustomFormatSchema();
        return this.apiV5.v5CustomformatCreate(toV5CustomFormat(format, schemas));
      },
    );
  }

  updateCustomFormat(id: string, format: CustomFormatRequest) {
    return this.versioned(
      () => this.apiV3.v3CustomformatUpdate(id, format),
      async () => {
        const schemas = await this.getV5CustomFormatSchema();
        return this.apiV5.v5CustomformatUpdate(id, toV5CustomFormat(format, schemas));
      },
    );
  }

  private getV5CustomFormatSchema(): Promise<SonarrCustomFormatSpecificationV5[]> {
    this.v5CustomFormatSchema ??= this.apiV5.v5CustomformatSchemaList();
    return this.v5CustomFormatSchema;
  }

  deleteCustomFormat(id: string) {
    return this.versioned(
      () => this.apiV3.v3CustomformatDelete(+id),
      () => this.apiV5.v5CustomformatDelete(+id),
    );
  }

  async getNaming(): Promise<NamingConfigResource> {
    return this.versioned(
      () => this.apiV3.v3ConfigNamingList(),
      async () => copyV5Naming(await this.apiV5.v5SettingsNamingList()),
    );
  }

  async updateNaming(id: string, data: NamingConfigResource): Promise<NamingConfigResource> {
    return this.versioned(
      () => this.apiV3.v3ConfigNamingUpdate(id, data),
      async () => copyV5Naming(await this.apiV5.v5SettingsNamingUpdate(id, data)),
    );
  }

  async getMediamanagement(): Promise<SonarrMediaManagementResource> {
    return this.versioned<SonarrMediaManagementResource>(
      () => this.apiV3.v3ConfigMediamanagementList(),
      () => this.apiV5.v5SettingsMediamanagementList(),
    );
  }

  async updateMediamanagement(id: string, data: SonarrMediaManagementResource): Promise<SonarrMediaManagementResource> {
    return this.versioned<SonarrMediaManagementResource>(
      () => this.apiV3.v3ConfigMediamanagementUpdate(id, copyV5MediaManagementToV3(data)),
      async () => {
        const current = await this.apiV5.v5SettingsMediamanagementList();
        return this.apiV5.v5SettingsMediamanagementUpdate(id, mergeV5MediaManagement(data, current));
      },
    );
  }

  async getUiConfig(): Promise<UiConfigResource> {
    return this.versioned(
      () => this.apiV3.v3ConfigUiList(),
      () => this.apiV5.v5SettingsUiList(),
    );
  }

  async updateUiConfig(id: string, data: UiConfigResource): Promise<UiConfigResource> {
    return this.versioned(
      () => this.apiV3.v3ConfigUiUpdate(id, data),
      () => this.apiV5.v5SettingsUiUpdate(id, data),
    );
  }

  async getRootfolders(): Promise<RootFolderResource[]> {
    return this.versioned(
      () => this.apiV3.v3RootfolderList(),
      () => this.apiV5.v5RootfolderList(),
    );
  }

  async addRootFolder(data: RootFolderResource): Promise<RootFolderResource> {
    return this.versioned(
      () => this.apiV3.v3RootfolderCreate(data),
      () => this.apiV5.v5RootfolderCreate(data),
    );
  }

  async updateRootFolder(id: string, data: RootFolderResource): Promise<RootFolderResource> {
    throw new Error("Sonarr does not support updating root folders");
  }

  async deleteRootFolder(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3RootfolderDelete(+id),
      () => this.apiV5.v5RootfolderDelete(+id),
    );
  }

  async getDelayProfiles(): Promise<DelayProfileResource[]> {
    return this.versioned(
      () => this.apiV3.v3DelayprofileList(),
      () => this.apiV5.v5DelayprofileList(),
    );
  }

  async createDelayProfile(profile: DelayProfileResource): Promise<DelayProfileResource> {
    return this.versioned(
      () => this.apiV3.v3DelayprofileCreate(profile),
      () => this.apiV5.v5DelayprofileCreate(profile),
    );
  }

  async updateDelayProfile(id: string, data: DelayProfileResource): Promise<DelayProfileResource> {
    return this.versioned(
      () => this.apiV3.v3DelayprofileUpdate(id, data),
      () => this.apiV5.v5DelayprofileUpdate(id, data),
    );
  }

  async deleteDelayProfile(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3DelayprofileDelete(+id),
      () => this.apiV5.v5DelayprofileDelete(+id),
    );
  }

  async supportsReleaseProfileControls(): Promise<boolean> {
    return (await this.getApiVersion()) === "v5";
  }

  async supportsImportListLanguage(): Promise<boolean> {
    return (await this.getApiVersion()) === "v5";
  }

  async getReleaseProfiles(): Promise<SonarrReleaseProfileV5[]> {
    return this.versioned(
      async () => (await this.apiV3.v3ReleaseprofileList()).map(copyV3ReleaseProfile),
      () => this.apiV5.v5ReleaseprofileList(),
    );
  }

  async createReleaseProfile(profile: SonarrReleaseProfileV5): Promise<SonarrReleaseProfileV5> {
    return this.versioned(
      async () => copyV3ReleaseProfile(await this.apiV3.v3ReleaseprofileCreate(toV3ReleaseProfile(profile))),
      () => this.apiV5.v5ReleaseprofileCreate({ ...profile, airDateGracePeriod: profile.airDateGracePeriod ?? 0 }),
    );
  }

  async updateReleaseProfile(id: string, data: SonarrReleaseProfileV5): Promise<SonarrReleaseProfileV5> {
    return this.versioned(
      async () => copyV3ReleaseProfile(await this.apiV3.v3ReleaseprofileUpdate(id, toV3ReleaseProfile(data))),
      () => this.apiV5.v5ReleaseprofileUpdate(id, data),
    );
  }

  async deleteReleaseProfile(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3ReleaseprofileDelete(+id),
      () => this.apiV5.v5ReleaseprofileDelete(+id),
    );
  }

  async getIndexers() {
    return this.versioned(
      () => this.apiV3.v3IndexerList({ redactResponseErrors: true }),
      () => this.apiV5.v5IndexerList({ redactResponseErrors: true }),
    );
  }

  async updateIndexer(id: string, indexer: import("../__generated__/sonarr/data-contracts").IndexerResource) {
    return this.versioned(
      () => this.apiV3.v3IndexerUpdate(+id, indexer, { forceSave: true }, { redactResponseErrors: true }),
      () => this.apiV5.v5IndexerUpdate(+id, indexer, { skipTesting: true }, { redactResponseErrors: true }),
    );
  }

  async getIndexerConfig(): Promise<IndexerConfigResource> {
    return this.apiV3.v3ConfigIndexerList();
  }

  async updateIndexerConfig(id: string, data: IndexerConfigResource): Promise<IndexerConfigResource> {
    return this.apiV3.v3ConfigIndexerUpdate(id, data);
  }

  async getNotificationSchema(): Promise<NotificationResource[]> {
    return this.apiV3.v3NotificationSchemaList();
  }

  async getNotifications(): Promise<NotificationResource[]> {
    return this.apiV3.v3NotificationList();
  }

  async createNotification(notification: NotificationResource): Promise<NotificationResource> {
    return this.apiV3.v3NotificationCreate(notification, { forceSave: true }, { redactResponseErrors: true });
  }

  async updateNotification(id: string, notification: NotificationResource): Promise<NotificationResource> {
    return this.apiV3.v3NotificationUpdate(+id, notification, { forceSave: true }, { redactResponseErrors: true });
  }

  async deleteNotification(id: string): Promise<void> {
    return this.apiV3.v3NotificationDelete(+id);
  }

  async getTags(): Promise<TagResource[]> {
    return this.versioned(
      () => this.apiV3.v3TagList(),
      () => this.apiV5.v5TagList(),
    );
  }

  async createTag(tag: TagResource): Promise<TagResource> {
    return this.versioned(
      () => this.apiV3.v3TagCreate(tag),
      () => this.apiV5.v5TagCreate(tag),
    );
  }

  async deleteTag(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3TagDelete(+id),
      () => this.apiV5.v5TagDelete(+id),
    );
  }

  async getDownloadClientSchema(): Promise<DownloadClientResource[]> {
    return this.versioned(
      () => this.apiV3.v3DownloadclientSchemaList({ redactResponseErrors: true }),
      () => this.apiV5.v5DownloadclientSchemaList({ redactResponseErrors: true }),
    );
  }

  async getDownloadClients(): Promise<DownloadClientResource[]> {
    return this.versioned(
      () => this.apiV3.v3DownloadclientList({ redactResponseErrors: true }),
      () => this.apiV5.v5DownloadclientList({ redactResponseErrors: true }),
    );
  }

  async createDownloadClient(client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.versioned(
      () => this.apiV3.v3DownloadclientCreate(client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true }),
      () => this.apiV5.v5DownloadclientCreate(client, this.v5DownloadClientOptions(client), { redactResponseErrors: true }),
    );
  }

  async updateDownloadClient(id: string, client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.versioned(
      () => this.apiV3.v3DownloadclientUpdate(+id, client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true }),
      () => this.apiV5.v5DownloadclientUpdate(+id, client, this.v5DownloadClientOptions(client), { redactResponseErrors: true }),
    );
  }

  async deleteDownloadClient(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3DownloadclientDelete(+id),
      () => this.apiV5.v5DownloadclientDelete(+id),
    );
  }

  // Leave response errors unredacted: isCredentialTestFailure inspects HTTP status and message.
  async testDownloadClient(client: DownloadClientResource): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3DownloadclientTestCreate(client),
      () => this.apiV5.v5DownloadclientTestCreate(client, this.v5DownloadClientOptions(client)),
    );
  }

  private v5DownloadClientOptions(client: DownloadClientResource) {
    return client.enable === false ? { skipTesting: true, skipValidation: SkipValidation.All } : undefined;
  }

  async getDownloadClientConfig(): Promise<DownloadClientConfigResource> {
    return this.versioned(
      () => this.apiV3.v3ConfigDownloadclientList(),
      () => this.apiV5.v5SettingsDownloadclientList(),
    );
  }

  async updateDownloadClientConfig(id: string, config: DownloadClientConfigResource): Promise<DownloadClientConfigResource> {
    return this.versioned(
      () => this.apiV3.v3ConfigDownloadclientUpdate(id, config),
      () => this.apiV5.v5SettingsDownloadclientUpdate(id, config),
    );
  }

  async getRemotePathMappings(): Promise<RemotePathMappingResource[]> {
    return this.versioned(
      () => this.apiV3.v3RemotepathmappingList(),
      () => this.apiV5.v5RemotepathmappingList(),
    );
  }

  async createRemotePathMapping(mapping: RemotePathMappingResource): Promise<RemotePathMappingResource> {
    return this.versioned(
      () => this.apiV3.v3RemotepathmappingCreate(mapping),
      () => this.apiV5.v5RemotepathmappingCreate(mapping),
    );
  }

  async updateRemotePathMapping(id: string, mapping: RemotePathMappingResource): Promise<RemotePathMappingResource> {
    return this.versioned(
      () => this.apiV3.v3RemotepathmappingUpdate(id, mapping),
      () => this.apiV5.v5RemotepathmappingUpdate(id, mapping),
    );
  }

  async deleteRemotePathMapping(id: string): Promise<void> {
    return this.versioned(
      () => this.apiV3.v3RemotepathmappingDelete(+id),
      () => this.apiV5.v5RemotepathmappingDelete(+id),
    );
  }

  getSystemStatus(): Promise<SystemResource> {
    return this.versioned(
      () => this.apiV3.v3SystemStatusList(),
      async () => {
        const status: SonarrSystemV5 = await this.apiV5.v5SystemStatusList();
        return {
          appName: status.appName,
          instanceName: status.instanceName,
          version: status.version,
          buildTime: status.buildTime,
          isDebug: status.isDebug,
          isProduction: status.isProduction,
          isAdmin: status.isAdmin,
          isUserInteractive: status.isUserInteractive,
          startupPath: status.startupPath,
          appData: status.appData,
          osName: status.osName,
          osVersion: status.osVersion,
          isNetCore: status.isNetCore,
          isLinux: status.isLinux,
          isOsx: status.isOsx,
          isWindows: status.isWindows,
          isDocker: status.isDocker,
          mode: status.mode,
          branch: status.branch,
          migrationVersion: status.migrationVersion,
          urlBase: status.urlBase,
          runtimeVersion: status.runtimeVersion,
          runtimeName: status.runtimeName,
          startTime: status.startTime,
          packageVersion: status.packageVersion,
          packageAuthor: status.packageAuthor,
        };
      },
    );
  }

  async testConnection() {
    try {
      if ((await this.getApiVersion()) === "v3") {
        await this.apiV3.v3HealthList();
      } else {
        await this.apiV5.v5HealthList();
      }
    } catch (error) {
      const message = logConnectionError(error, "SONARR");
      logger.error(message);
      return false;
    }

    return true;
  }
}
