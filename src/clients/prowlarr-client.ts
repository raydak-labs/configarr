import { Api } from "../__generated__/prowlarr/Api";
import type {
  ApplicationResource,
  AppProfileResource,
  CommandResource,
  DownloadClientResource,
  HostConfigResource,
  IndexerProxyResource,
  IndexerResource,
  NotificationResource,
  TagResource,
} from "../__generated__/prowlarr/data-contracts";
import { KyHttpClient } from "../ky-client";
import { logger } from "../logger";
import type { DownloadClientsClient, SystemClient, TagsClient } from "./capabilities";
import { forceSaveIfDisabled, logConnectionError, validateClientParams } from "./connection";

/**
 * Prowlarr is an indexer manager, not a media manager. It implements System, Tags,
 * and DownloadClients plus Prowlarr-only application, indexer, and proxy APIs.
 */
export class ProwlarrClient implements SystemClient, TagsClient<TagResource>, DownloadClientsClient<DownloadClientResource> {
  private api!: Api<unknown>;

  constructor(baseUrl: string, apiKey: string) {
    this.initialize(baseUrl, apiKey);
  }

  private initialize(baseUrl: string, apiKey: string) {
    validateClientParams(baseUrl, apiKey, "PROWLARR");

    const httpClient = new KyHttpClient({
      headers: {
        "X-Api-Key": apiKey,
      },
      prefix: baseUrl,
    });

    this.api = new Api(httpClient);
  }

  async getApplicationSchema(): Promise<ApplicationResource[]> {
    return this.api.v1ApplicationsSchemaList();
  }

  async getApplications(): Promise<ApplicationResource[]> {
    return this.api.v1ApplicationsList();
  }

  async createApplication(application: ApplicationResource): Promise<ApplicationResource> {
    return this.api.v1ApplicationsCreate(application);
  }

  async updateApplication(id: string, application: ApplicationResource): Promise<ApplicationResource> {
    return this.api.v1ApplicationsUpdate(id, application);
  }

  async deleteApplication(id: string): Promise<void> {
    return this.api.v1ApplicationsDelete(+id);
  }

  /**
   * Trigger Prowlarr's global "Sync App Indexers" command so it pushes its indexer
   * list to every configured application. Command names are runtime strings and are
   * not part of the OpenAPI spec.
   */
  async syncAppIndexers(): Promise<CommandResource> {
    return this.api.v1CommandCreate({ name: "ApplicationIndexerSync" });
  }

  async getIndexerSchema(): Promise<IndexerResource[]> {
    return this.api.v1IndexerSchemaList();
  }

  async getIndexers(): Promise<IndexerResource[]> {
    return this.api.v1IndexerList();
  }

  async createIndexer(indexer: IndexerResource): Promise<IndexerResource> {
    return this.api.v1IndexerCreate(indexer, forceSaveIfDisabled(indexer.enable));
  }

  async updateIndexer(id: string, indexer: IndexerResource): Promise<IndexerResource> {
    return this.api.v1IndexerUpdate(id, indexer, forceSaveIfDisabled(indexer.enable));
  }

  async deleteIndexer(id: string): Promise<void> {
    return this.api.v1IndexerDelete(+id);
  }

  async getAppProfiles(): Promise<AppProfileResource[]> {
    return this.api.v1AppprofileList();
  }

  async createAppProfile(profile: AppProfileResource): Promise<AppProfileResource> {
    return this.api.v1AppprofileCreate(profile);
  }

  async updateAppProfile(id: string, profile: AppProfileResource): Promise<AppProfileResource> {
    return this.api.v1AppprofileUpdate(id, profile);
  }

  async deleteAppProfile(id: string): Promise<void> {
    return this.api.v1AppprofileDelete(+id);
  }

  async getIndexerProxySchema(): Promise<IndexerProxyResource[]> {
    return this.api.v1IndexerproxySchemaList();
  }

  async getIndexerProxies(): Promise<IndexerProxyResource[]> {
    return this.api.v1IndexerproxyList();
  }

  async createIndexerProxy(proxy: IndexerProxyResource): Promise<IndexerProxyResource> {
    return this.api.v1IndexerproxyCreate(proxy);
  }

  async updateIndexerProxy(id: string, proxy: IndexerProxyResource): Promise<IndexerProxyResource> {
    return this.api.v1IndexerproxyUpdate(id, proxy);
  }

  async deleteIndexerProxy(id: string): Promise<void> {
    return this.api.v1IndexerproxyDelete(+id);
  }

  async getDownloadClientSchema(): Promise<DownloadClientResource[]> {
    return this.api.v1DownloadclientSchemaList({ redactResponseErrors: true });
  }

  async getDownloadClients(): Promise<DownloadClientResource[]> {
    return this.api.v1DownloadclientList({ redactResponseErrors: true });
  }

  async createDownloadClient(client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.api.v1DownloadclientCreate(client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true });
  }

  async updateDownloadClient(id: string, client: DownloadClientResource): Promise<DownloadClientResource> {
    return this.api.v1DownloadclientUpdate(id, client, forceSaveIfDisabled(client.enable), { redactResponseErrors: true });
  }

  async deleteDownloadClient(id: string): Promise<void> {
    return this.api.v1DownloadclientDelete(+id);
  }

  // Leave response errors unredacted: isCredentialTestFailure inspects HTTP status and message.
  async testDownloadClient(client: DownloadClientResource): Promise<unknown> {
    return this.api.v1DownloadclientTestCreate(client);
  }

  async getTags() {
    return this.api.v1TagList();
  }

  async createTag(tag: TagResource) {
    return this.api.v1TagCreate(tag);
  }

  async deleteTag(id: string): Promise<void> {
    return this.api.v1TagDelete(+id);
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

  getSystemStatus() {
    return this.api.v1SystemStatusList();
  }

  async getHostConfig(): Promise<HostConfigResource> {
    return this.api.v1ConfigHostList({ redactResponseErrors: true });
  }

  async updateHostConfig(id: string, data: HostConfigResource): Promise<void> {
    await this.api.v1ConfigHostUpdate(id, data, { redactResponseErrors: true });
  }

  async testConnection() {
    try {
      await this.api.v1HealthList();
    } catch (error) {
      const message = logConnectionError(error, "PROWLARR");
      logger.error(message);
      return false;
    }

    return true;
  }
}
