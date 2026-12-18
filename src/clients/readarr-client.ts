import { Api } from "../__generated__/readarr/Api";
import {
  type CustomFormatResource,
  type DelayProfileResource,
  type DownloadClientConfigResource,
  type DownloadClientResource,
  type HostConfigResource,
  type IndexerConfigResource,
  LanguageResource,
  type MediaManagementConfigResource,
  type MetadataProfileResource,
  type NamingConfigResource,
  type NotificationResource,
  type QualityDefinitionResource,
  type QualityProfileResource,
  type ReleaseProfileResource,
  type RemotePathMappingResource,
  type RootFolderResource,
  type SystemResource,
  type TagResource,
  type UiConfigResource,
} from "../__generated__/readarr/data-contracts";
import type { CustomFormatRequest } from "../customFormats/customFormat.types";
import { KyHttpClient } from "../ky-client";
import { logger } from "../logger";
import type {
  CustomFormatsClient,
  DownloadClientsClient,
  MetadataProfilesClient,
  QualityDefinitionsClient,
  QualityProfilesClient,
  SystemClient,
  TagsClient,
} from "./capabilities";
import { forceSaveIfDisabled, logConnectionError, validateClientParams } from "./connection";
export class ReadarrClient
  implements
    SystemClient,
    TagsClient,
    DownloadClientsClient<DownloadClientResource>,
    QualityProfilesClient<QualityProfileResource>,
    CustomFormatsClient<CustomFormatResource>,
    QualityDefinitionsClient<QualityDefinitionResource>,
    MetadataProfilesClient<MetadataProfileResource>
{
  private api!: Api<unknown>;

  constructor(baseUrl: string, apiKey: string) {
    this.initialize(baseUrl, apiKey);
  }

  private initialize(baseUrl: string, apiKey: string) {
    validateClientParams(baseUrl, apiKey, "READARR");

    const httpClient = new KyHttpClient({
      headers: {
        "X-Api-Key": apiKey,
      },
      prefix: baseUrl,
    });

    this.api = new Api(httpClient);
  }

  async getLanguages() {
    return this.api.v1LanguageList();
  }

  // Quality Management
  getQualityDefinitions() {
    return this.api.v1QualitydefinitionList();
  }

  async updateQualityDefinitions(definitions: QualityDefinitionResource[]) {
    await this.api.v1QualitydefinitionUpdateUpdate(definitions);
    return this.api.v1QualitydefinitionList();
  }

  // Quality Profiles
  getQualityProfiles() {
    return this.api.v1QualityprofileList();
  }

  createQualityProfile(profile: QualityProfileResource) {
    return this.api.v1QualityprofileCreate(profile);
  }

  updateQualityProfile(id: string, profile: QualityProfileResource) {
    return this.api.v1QualityprofileUpdate(id, profile);
  }

  deleteQualityProfile(id: string): Promise<void> {
    return this.api.v1QualityprofileDelete(Number(id));
  }

  // Custom Formats
  getCustomFormats() {
    return this.api.v1CustomformatList();
  }

  createCustomFormat(format: CustomFormatRequest) {
    return this.api.v1CustomformatCreate(format);
  }

  updateCustomFormat(id: string, format: CustomFormatRequest) {
    return this.api.v1CustomformatUpdate(id, format);
  }

  deleteCustomFormat(id: string) {
    return this.api.v1CustomformatDelete(+id);
  }

  // Metadata Profiles
  async getMetadataProfiles() {
    return this.api.v1MetadataprofileList();
  }

  async createMetadataProfile(profile: MetadataProfileResource) {
    return this.api.v1MetadataprofileCreate(profile);
  }

  async updateMetadataProfile(id: string, profile: MetadataProfileResource) {
    return this.api.v1MetadataprofileUpdate(id, profile);
  }

  async deleteMetadataProfile(id: string) {
    return this.api.v1MetadataprofileDelete(Number(id));
  }

  async getNaming(): Promise<NamingConfigResource> {
    return this.api.v1ConfigNamingList();
  }

  async updateNaming(id: string, data: NamingConfigResource): Promise<NamingConfigResource> {
    return this.api.v1ConfigNamingUpdate(id, data);
  }

  async getMediamanagement(): Promise<MediaManagementConfigResource> {
    return this.api.v1ConfigMediamanagementList();
  }

  async updateMediamanagement(id: string, data: MediaManagementConfigResource): Promise<MediaManagementConfigResource> {
    return this.api.v1ConfigMediamanagementUpdate(id, data);
  }

  async getUiConfig(): Promise<UiConfigResource> {
    return this.api.v1ConfigUiList();
  }

  async updateUiConfig(id: string, data: UiConfigResource): Promise<UiConfigResource> {
    return this.api.v1ConfigUiUpdate(id, data);
  }

  async getHostConfig(): Promise<HostConfigResource> {
    return this.api.v1ConfigHostList({ redactResponseErrors: true });
  }

  async updateHostConfig(id: string, data: HostConfigResource): Promise<void> {
    await this.api.v1ConfigHostUpdate(id, data, { redactResponseErrors: true });
  }

  async getRootfolders(): Promise<RootFolderResource[]> {
    return this.api.v1RootfolderList();
  }

  async addRootFolder(data: RootFolderResource): Promise<RootFolderResource> {
    return this.api.v1RootfolderCreate(data);
  }

  async updateRootFolder(id: string, data: RootFolderResource): Promise<RootFolderResource> {
    return this.api.v1RootfolderUpdate(id, data);
  }

  async deleteRootFolder(id: string): Promise<void> {
    return this.api.v1RootfolderDelete(+id);
  }

  // Delay Profiles
  async getDelayProfiles(): Promise<DelayProfileResource[]> {
    return this.api.v1DelayprofileList();
  }

  async createDelayProfile(profile: DelayProfileResource): Promise<DelayProfileResource> {
    return this.api.v1DelayprofileCreate(profile);
  }

  async updateDelayProfile(id: string, data: DelayProfileResource): Promise<DelayProfileResource> {
    return this.api.v1DelayprofileUpdate(id, data);
  }

  async deleteDelayProfile(id: string): Promise<void> {
    return this.api.v1DelayprofileDelete(+id);
  }

  async getReleaseProfiles(): Promise<ReleaseProfileResource[]> {
    return this.api.v1ReleaseprofileList();
  }

  async createReleaseProfile(profile: ReleaseProfileResource): Promise<ReleaseProfileResource> {
    return this.api.v1ReleaseprofileCreate(profile);
  }

  async updateReleaseProfile(id: string, data: ReleaseProfileResource): Promise<ReleaseProfileResource> {
    return this.api.v1ReleaseprofileUpdate(id, data);
  }

  async deleteReleaseProfile(id: string): Promise<void> {
    return this.api.v1ReleaseprofileDelete(+id);
  }

  async getIndexers() {
    return this.api.v1IndexerList();
  }

  async getIndexerConfig(): Promise<IndexerConfigResource> {
    return this.api.v1ConfigIndexerList();
  }

  async updateIndexerConfig(id: string, data: IndexerConfigResource): Promise<IndexerConfigResource> {
    return this.api.v1ConfigIndexerUpdate(id, data);
  }

  async getNotificationSchema(): Promise<NotificationResource[]> {
    return this.api.v1NotificationSchemaList();
  }

  async getNotifications(): Promise<NotificationResource[]> {
    return this.api.v1NotificationList();
  }

  async createNotification(notification: NotificationResource): Promise<NotificationResource> {
    return this.api.v1NotificationCreate(notification, { forceSave: true }, { redactResponseErrors: true });
  }

  async updateNotification(id: string, notification: NotificationResource): Promise<NotificationResource> {
    return this.api.v1NotificationUpdate(id, notification, { forceSave: true }, { redactResponseErrors: true });
  }

  async deleteNotification(id: string): Promise<void> {
    return this.api.v1NotificationDelete(+id);
  }

  async getTags(): Promise<TagResource[]> {
    return this.api.v1TagList();
  }

  async createTag(tag: TagResource): Promise<TagResource> {
    return this.api.v1TagCreate(tag);
  }

  async deleteTag(id: string): Promise<void> {
    return this.api.v1TagDelete(+id);
  }

  // Download Clients
  async getDownloadClientSchema(): Promise<DownloadClientResource[]> {
    return this.api.v1DownloadclientSchemaList({ redactResponseErrors: true });
  }

  async getDownloadClients(): Promise<DownloadClientResource[]> {
    return this.api.v1DownloadclientList({ redactResponseErrors: true });
  }

  async createDownloadClient(client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.api.v1DownloadclientCreate(client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true });
  }

  // Note: Readarr's v1 API expects string for update but number for delete
  async updateDownloadClient(id: string, client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.api.v1DownloadclientUpdate(id, client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true });
  }

  async deleteDownloadClient(id: string): Promise<void> {
    return this.api.v1DownloadclientDelete(+id);
  }

  // Leave response errors unredacted: isCredentialTestFailure inspects HTTP status and message.
  async testDownloadClient(client: DownloadClientResource): Promise<void> {
    return this.api.v1DownloadclientTestCreate(client);
  }

  // Download Client Configuration
  async getDownloadClientConfig(): Promise<DownloadClientConfigResource> {
    return this.api.v1ConfigDownloadclientList();
  }

  async updateDownloadClientConfig(id: string, config: DownloadClientConfigResource): Promise<DownloadClientConfigResource> {
    return this.api.v1ConfigDownloadclientUpdate(id, config);
  }

  // Remote Path Mappings
  async getRemotePathMappings(): Promise<RemotePathMappingResource[]> {
    return this.api.v1RemotepathmappingList();
  }

  async createRemotePathMapping(mapping: RemotePathMappingResource): Promise<RemotePathMappingResource> {
    return this.api.v1RemotepathmappingCreate(mapping);
  }

  async updateRemotePathMapping(id: string, mapping: RemotePathMappingResource): Promise<RemotePathMappingResource> {
    return this.api.v1RemotepathmappingUpdate(id, mapping);
  }

  async deleteRemotePathMapping(id: string): Promise<void> {
    return this.api.v1RemotepathmappingDelete(+id);
  }

  // System/Health Check
  getSystemStatus(): Promise<SystemResource> {
    return this.api.v1SystemStatusList();
  }

  async testConnection() {
    try {
      await this.api.v1HealthList();
    } catch (error) {
      const message = logConnectionError(error, "READARR");
      logger.error(message);
      return false;
    }

    return true;
  }
}
