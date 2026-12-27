import { Api } from "../__generated__/radarr/Api";
import type {
  CustomFormatResource,
  DelayProfileResource,
  DownloadClientConfigResource,
  DownloadClientResource,
  HostConfigResource,
  ImportListConfigResource,
  ImportListResource,
  IndexerConfigResource,
  LanguageResource,
  MediaManagementConfigResource,
  MetadataResource,
  NamingConfigResource,
  NotificationResource,
  QualityDefinitionResource,
  QualityProfileResource,
  ReleaseProfileResource,
  RemotePathMappingResource,
  RootFolderResource,
  SystemResource,
  TagResource,
  UiConfigResource,
} from "../__generated__/radarr/data-contracts";
import type { CustomFormatRequest } from "../customFormats/customFormat.types";
import { KyHttpClient } from "../ky-client";
import { logger } from "../logger";
import { ANY_LANGUAGE_NAME, cloneWithJSON } from "../util";
import type {
  CustomFormatsClient,
  DownloadClientsClient,
  QualityDefinitionsClient,
  QualityProfilesClient,
  SystemClient,
  TagsClient,
} from "./capabilities";
import { forceSaveIfDisabled, logConnectionError, validateClientParams } from "./connection";
export class RadarrClient
  implements
    SystemClient,
    TagsClient,
    DownloadClientsClient<DownloadClientResource>,
    QualityProfilesClient<QualityProfileResource>,
    CustomFormatsClient<CustomFormatResource>,
    QualityDefinitionsClient<QualityDefinitionResource>
{
  private api!: Api<unknown>;
  private languageMap: Map<string, LanguageResource> = new Map();

  constructor(baseUrl: string, apiKey: string) {
    this.initialize(baseUrl, apiKey);
  }

  private initialize(baseUrl: string, apiKey: string) {
    validateClientParams(baseUrl, apiKey, "RADARR");

    const httpClient = new KyHttpClient({
      headers: {
        "X-Api-Key": apiKey,
      },
      prefix: baseUrl,
    });

    this.api = new Api(httpClient);
  }

  getHostConfig(): Promise<HostConfigResource> {
    return this.api.v3ConfigHostList({ redactResponseErrors: true });
  }

  async updateHostConfig(id: string, data: HostConfigResource): Promise<void> {
    await this.api.v3ConfigHostUpdate(id, data, { redactResponseErrors: true });
  }

  getImportListSchema(): Promise<ImportListResource[]> {
    return this.api.v3ImportlistSchemaList({ redactResponseErrors: true });
  }

  getImportLists(): Promise<ImportListResource[]> {
    return this.api.v3ImportlistList({ redactResponseErrors: true });
  }

  createImportList(item: ImportListResource): Promise<ImportListResource> {
    return this.api.v3ImportlistCreate(item, { forceSave: item.enabled === false }, { redactResponseErrors: true });
  }

  updateImportList(id: string, item: ImportListResource): Promise<ImportListResource> {
    return this.api.v3ImportlistUpdate(Number(id), item, { forceSave: item.enabled === false }, { redactResponseErrors: true });
  }

  deleteImportList(id: string): Promise<void> {
    return this.api.v3ImportlistDelete(Number(id), { redactResponseErrors: true });
  }

  getImportListConfig(): Promise<ImportListConfigResource> {
    return this.api.v3ConfigImportlistList();
  }

  updateImportListConfig(id: string, data: ImportListConfigResource): Promise<ImportListConfigResource> {
    return this.api.v3ConfigImportlistUpdate(id, data);
  }

  getMetadata(): Promise<MetadataResource[]> {
    return this.api.v3MetadataList();
  }

  updateMetadata(id: string, data: MetadataResource): Promise<unknown> {
    return this.api.v3MetadataUpdate(Number(id), data);
  }

  async getLanguages() {
    return this.api.v3LanguageList();
  }

  getQualityDefinitions() {
    return this.api.v3QualitydefinitionList();
  }

  async updateQualityDefinitions(definitions: QualityDefinitionResource[]) {
    await this.api.v3QualitydefinitionUpdateUpdate(definitions);
    return this.getQualityDefinitions();
  }

  getQualityProfiles() {
    return this.api.v3QualityprofileList();
  }

  async createQualityProfile(profile: QualityProfileResource) {
    const cloned = cloneWithJSON(profile);

    if (this.languageMap.size <= 0) {
      const languages = await this.getLanguages();
      this.languageMap = new Map(languages.map((i) => [i.name!, i]));
    }

    if (profile.language == null) {
      cloned.language = this.languageMap.get(ANY_LANGUAGE_NAME);
    }

    return this.api.v3QualityprofileCreate(cloned);
  }

  updateQualityProfile(id: string, profile: QualityProfileResource) {
    return this.api.v3QualityprofileUpdate(id, profile);
  }

  deleteQualityProfile(id: string): Promise<void> {
    return this.api.v3QualityprofileDelete(Number(id));
  }

  getCustomFormats() {
    return this.api.v3CustomformatList();
  }

  createCustomFormat(format: CustomFormatRequest) {
    return this.api.v3CustomformatCreate(format);
  }

  updateCustomFormat(id: string, format: CustomFormatRequest) {
    return this.api.v3CustomformatUpdate(id, format);
  }

  deleteCustomFormat(id: string) {
    return this.api.v3CustomformatDelete(+id);
  }

  async getNaming(): Promise<NamingConfigResource> {
    return this.api.v3ConfigNamingList();
  }

  async updateNaming(id: string, data: NamingConfigResource): Promise<NamingConfigResource> {
    return this.api.v3ConfigNamingUpdate(id, data);
  }

  async getMediamanagement(): Promise<MediaManagementConfigResource> {
    return this.api.v3ConfigMediamanagementList();
  }

  async updateMediamanagement(id: string, data: MediaManagementConfigResource): Promise<MediaManagementConfigResource> {
    return this.api.v3ConfigMediamanagementUpdate(id, data);
  }

  async getUiConfig(): Promise<UiConfigResource> {
    return this.api.v3ConfigUiList();
  }

  async updateUiConfig(id: string, data: UiConfigResource): Promise<UiConfigResource> {
    return this.api.v3ConfigUiUpdate(id, data);
  }

  async getRootfolders(): Promise<RootFolderResource[]> {
    return this.api.v3RootfolderList();
  }

  async addRootFolder(data: RootFolderResource): Promise<RootFolderResource> {
    return this.api.v3RootfolderCreate(data);
  }

  async updateRootFolder(id: string, data: RootFolderResource): Promise<RootFolderResource> {
    throw new Error("Radarr does not support updating root folders");
  }

  async deleteRootFolder(id: string): Promise<void> {
    return this.api.v3RootfolderDelete(+id);
  }

  async getDelayProfiles(): Promise<DelayProfileResource[]> {
    return this.api.v3DelayprofileList();
  }

  async createDelayProfile(profile: DelayProfileResource): Promise<DelayProfileResource> {
    return this.api.v3DelayprofileCreate(profile);
  }

  async updateDelayProfile(id: string, data: DelayProfileResource): Promise<DelayProfileResource> {
    return this.api.v3DelayprofileUpdate(id, data);
  }

  async deleteDelayProfile(id: string): Promise<void> {
    return this.api.v3DelayprofileDelete(+id);
  }

  async getReleaseProfiles(): Promise<ReleaseProfileResource[]> {
    return this.api.v3ReleaseprofileList();
  }

  async createReleaseProfile(profile: ReleaseProfileResource): Promise<ReleaseProfileResource> {
    return this.api.v3ReleaseprofileCreate(profile);
  }

  async updateReleaseProfile(id: string, data: ReleaseProfileResource): Promise<ReleaseProfileResource> {
    return this.api.v3ReleaseprofileUpdate(id, data);
  }

  async deleteReleaseProfile(id: string): Promise<void> {
    return this.api.v3ReleaseprofileDelete(+id);
  }

  async getIndexers() {
    return this.api.v3IndexerList({ redactResponseErrors: true });
  }

  async updateIndexer(id: string, indexer: import("../__generated__/radarr/data-contracts").IndexerResource) {
    return this.api.v3IndexerUpdate(+id, indexer, { forceSave: true }, { redactResponseErrors: true });
  }

  async getIndexerConfig(): Promise<IndexerConfigResource> {
    return this.api.v3ConfigIndexerList();
  }

  async updateIndexerConfig(id: string, data: IndexerConfigResource): Promise<IndexerConfigResource> {
    return this.api.v3ConfigIndexerUpdate(id, data);
  }

  async getNotificationSchema(): Promise<NotificationResource[]> {
    return this.api.v3NotificationSchemaList();
  }

  async getNotifications(): Promise<NotificationResource[]> {
    return this.api.v3NotificationList();
  }

  async createNotification(notification: NotificationResource): Promise<NotificationResource> {
    return this.api.v3NotificationCreate(notification, { forceSave: true }, { redactResponseErrors: true });
  }

  async updateNotification(id: string, notification: NotificationResource): Promise<NotificationResource> {
    return this.api.v3NotificationUpdate(+id, notification, { forceSave: true }, { redactResponseErrors: true });
  }

  async deleteNotification(id: string): Promise<void> {
    return this.api.v3NotificationDelete(+id);
  }

  async getTags(): Promise<TagResource[]> {
    return this.api.v3TagList();
  }

  async createTag(tag: TagResource): Promise<TagResource> {
    return this.api.v3TagCreate(tag);
  }

  async deleteTag(id: string): Promise<void> {
    return this.api.v3TagDelete(+id);
  }

  async getDownloadClientSchema(): Promise<DownloadClientResource[]> {
    return this.api.v3DownloadclientSchemaList({ redactResponseErrors: true });
  }

  async getDownloadClients(): Promise<DownloadClientResource[]> {
    return this.api.v3DownloadclientList({ redactResponseErrors: true });
  }

  async createDownloadClient(client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.api.v3DownloadclientCreate(client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true });
  }

  async updateDownloadClient(id: string, client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.api.v3DownloadclientUpdate(+id, client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true });
  }

  async deleteDownloadClient(id: string): Promise<void> {
    return this.api.v3DownloadclientDelete(+id);
  }

  // Leave response errors unredacted: isCredentialTestFailure inspects HTTP status and message.
  async testDownloadClient(client: DownloadClientResource): Promise<void> {
    return this.api.v3DownloadclientTestCreate(client);
  }

  async getDownloadClientConfig(): Promise<DownloadClientConfigResource> {
    return this.api.v3ConfigDownloadclientList();
  }

  async updateDownloadClientConfig(id: string, config: DownloadClientConfigResource): Promise<DownloadClientConfigResource> {
    return this.api.v3ConfigDownloadclientUpdate(id, config);
  }

  async getRemotePathMappings(): Promise<RemotePathMappingResource[]> {
    return this.api.v3RemotepathmappingList();
  }

  async createRemotePathMapping(mapping: RemotePathMappingResource): Promise<RemotePathMappingResource> {
    return this.api.v3RemotepathmappingCreate(mapping);
  }

  async updateRemotePathMapping(id: string, mapping: RemotePathMappingResource): Promise<RemotePathMappingResource> {
    return this.api.v3RemotepathmappingUpdate(id, mapping);
  }

  async deleteRemotePathMapping(id: string): Promise<void> {
    return this.api.v3RemotepathmappingDelete(+id);
  }

  getSystemStatus(): Promise<SystemResource> {
    return this.api.v3SystemStatusList();
  }

  async testConnection() {
    try {
      await this.api.v3HealthList();
    } catch (error) {
      const message = logConnectionError(error, "RADARR");
      logger.error(message);
      return false;
    }

    return true;
  }
}
