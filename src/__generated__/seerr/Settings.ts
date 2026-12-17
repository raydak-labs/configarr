/* eslint-disable */
/* tslint:disable */
// @ts-nocheck
/*
 * ---------------------------------------------------------------
 * ## THIS FILE WAS GENERATED VIA SWAGGER-TYPESCRIPT-API        ##
 * ##                                                           ##
 * ## AUTHOR: acacode                                           ##
 * ## SOURCE: https://github.com/acacode/swagger-typescript-api ##
 * ---------------------------------------------------------------
 */

import { ContentType, HttpClient, RequestParams } from "./../../ky-client";
import {
  DiscordSettings,
  DiscoverSlider,
  GotifySettings,
  JellyfinLibrary,
  JellyfinSettings,
  Job,
  MainSettings,
  MetadataSettings,
  NetworkSettings,
  NotificationEmailSettings,
  NtfySettings,
  PlexDevice,
  PlexLibrary,
  PlexSettings,
  PublicSettings,
  PushbulletSettings,
  PushoverSettings,
  RadarrSettings,
  ServiceProfile,
  SlackSettings,
  SonarrSettings,
  TautulliSettings,
  TelegramSettings,
  WebPushSettings,
  WebhookSettings,
} from "./data-contracts";

export class Settings<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Retrieves all main settings in a JSON object.
   *
   * @tags settings
   * @name MainList
   * @summary Get main settings
   * @request GET:/settings/main
   * @secure
   */
  mainList = (params: RequestParams = {}) =>
    this.http.request<MainSettings, any>({
      path: `/settings/main`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates main settings with the provided values.
   *
   * @tags settings
   * @name MainCreate
   * @summary Update main settings
   * @request POST:/settings/main
   * @secure
   */
  mainCreate = (data: MainSettings, params: RequestParams = {}) =>
    this.http.request<MainSettings, any>({
      path: `/settings/main`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves all network settings in a JSON object.
   *
   * @tags settings
   * @name NetworkList
   * @summary Get network settings
   * @request GET:/settings/network
   * @secure
   */
  networkList = (params: RequestParams = {}) =>
    this.http.request<MainSettings, any>({
      path: `/settings/network`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates network settings with the provided values.
   *
   * @tags settings
   * @name NetworkCreate
   * @summary Update network settings
   * @request POST:/settings/network
   * @secure
   */
  networkCreate = (data: NetworkSettings, params: RequestParams = {}) =>
    this.http.request<NetworkSettings, any>({
      path: `/settings/network`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns main settings in a JSON object, using the new API key.
   *
   * @tags settings
   * @name MainRegenerateCreate
   * @summary Get main settings with newly-generated API key
   * @request POST:/settings/main/regenerate
   * @secure
   */
  mainRegenerateCreate = (params: RequestParams = {}) =>
    this.http.request<MainSettings, any>({
      path: `/settings/main/regenerate`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves current Jellyfin settings.
   *
   * @tags settings
   * @name JellyfinList
   * @summary Get Jellyfin settings
   * @request GET:/settings/jellyfin
   * @secure
   */
  jellyfinList = (params: RequestParams = {}) =>
    this.http.request<JellyfinSettings, any>({
      path: `/settings/jellyfin`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates Jellyfin settings with the provided values.
   *
   * @tags settings
   * @name JellyfinCreate
   * @summary Update Jellyfin settings
   * @request POST:/settings/jellyfin
   * @secure
   */
  jellyfinCreate = (data: JellyfinSettings, params: RequestParams = {}) =>
    this.http.request<JellyfinSettings, any>({
      path: `/settings/jellyfin`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of Jellyfin libraries in a JSON array.
   *
   * @tags settings
   * @name JellyfinLibraryList
   * @summary Get Jellyfin libraries
   * @request GET:/settings/jellyfin/library
   * @secure
   */
  jellyfinLibraryList = (params: RequestParams = {}) =>
    this.http.request<JellyfinLibrary[], any>({
      path: `/settings/jellyfin/library`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates a single Jellyfin library with the provided values.
   *
   * @tags settings
   * @name JellyfinLibraryUpdate
   * @summary Update a single Jellyfin library
   * @request PUT:/settings/jellyfin/library/{libraryId}
   * @secure
   */
  jellyfinLibraryUpdate = (
    libraryId: string,
    data: {
      /** @example true */
      enabled: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<JellyfinLibrary, void>({
      path: `/settings/jellyfin/library/${libraryId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Syncs the current libraries with the current Jellyfin server. Enabled flags are preserved.
   *
   * @tags settings
   * @name JellyfinLibrarySyncCreate
   * @summary Sync Jellyfin libraries
   * @request POST:/settings/jellyfin/library/sync
   * @secure
   */
  jellyfinLibrarySyncCreate = (params: RequestParams = {}) =>
    this.http.request<JellyfinLibrary[], void>({
      path: `/settings/jellyfin/library/sync`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of Jellyfin Users in a JSON array.
   *
   * @tags settings, users
   * @name JellyfinUsersList
   * @summary Get Jellyfin Users
   * @request GET:/settings/jellyfin/users
   * @secure
   */
  jellyfinUsersList = (params: RequestParams = {}) =>
    this.http.request<
      {
        username?: string;
        id?: string;
        thumb?: string;
        email?: string;
      }[],
      any
    >({
      path: `/settings/jellyfin/users`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns sync progress in a JSON array.
   *
   * @tags settings
   * @name JellyfinSyncList
   * @summary Get status of full Jellyfin library sync
   * @request GET:/settings/jellyfin/sync
   * @secure
   */
  jellyfinSyncList = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example false */
        running?: boolean;
        /** @example 0 */
        progress?: number;
        /** @example 100 */
        total?: number;
        currentLibrary?: JellyfinLibrary;
        libraries?: JellyfinLibrary[];
      },
      any
    >({
      path: `/settings/jellyfin/sync`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Runs a full Jellyfin library sync and returns the progress in a JSON array.
   *
   * @tags settings
   * @name JellyfinSyncCreate
   * @summary Start full Jellyfin library sync
   * @request POST:/settings/jellyfin/sync
   * @secure
   */
  jellyfinSyncCreate = (
    data: {
      /** @example false */
      cancel?: boolean;
      /** @example false */
      start?: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example false */
        running?: boolean;
        /** @example 0 */
        progress?: number;
        /** @example 100 */
        total?: number;
        currentLibrary?: JellyfinLibrary;
        libraries?: JellyfinLibrary[];
      },
      any
    >({
      path: `/settings/jellyfin/sync`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves current Plex settings.
   *
   * @tags settings
   * @name PlexList
   * @summary Get Plex settings
   * @request GET:/settings/plex
   * @secure
   */
  plexList = (params: RequestParams = {}) =>
    this.http.request<PlexSettings, any>({
      path: `/settings/plex`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates Plex settings with the provided values.
   *
   * @tags settings
   * @name PlexCreate
   * @summary Update Plex settings
   * @request POST:/settings/plex
   * @secure
   */
  plexCreate = (data: PlexSettings, params: RequestParams = {}) =>
    this.http.request<PlexSettings, any>({
      path: `/settings/plex`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of Plex libraries in a JSON array.
   *
   * @tags settings
   * @name PlexLibraryList
   * @summary Get Plex libraries
   * @request GET:/settings/plex/library
   * @secure
   */
  plexLibraryList = (params: RequestParams = {}) =>
    this.http.request<PlexLibrary[], any>({
      path: `/settings/plex/library`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates a single Plex library with the provided values.
   *
   * @tags settings
   * @name PlexLibraryUpdate
   * @summary Update a single Plex library
   * @request PUT:/settings/plex/library/{libraryId}
   * @secure
   */
  plexLibraryUpdate = (
    libraryId: string,
    data: {
      /** @example true */
      enabled: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<PlexLibrary, void>({
      path: `/settings/plex/library/${libraryId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Syncs the current libraries with the current Plex server. Enabled flags are preserved.
   *
   * @tags settings
   * @name PlexLibrarySyncCreate
   * @summary Sync Plex libraries
   * @request POST:/settings/plex/library/sync
   * @secure
   */
  plexLibrarySyncCreate = (params: RequestParams = {}) =>
    this.http.request<PlexLibrary[], any>({
      path: `/settings/plex/library/sync`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns scan progress in a JSON array.
   *
   * @tags settings
   * @name PlexSyncList
   * @summary Get status of full Plex library scan
   * @request GET:/settings/plex/sync
   * @secure
   */
  plexSyncList = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example false */
        running?: boolean;
        /** @example 0 */
        progress?: number;
        /** @example 100 */
        total?: number;
        currentLibrary?: PlexLibrary;
        libraries?: PlexLibrary[];
      },
      any
    >({
      path: `/settings/plex/sync`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Runs a full Plex library scan and returns the progress in a JSON array.
   *
   * @tags settings
   * @name PlexSyncCreate
   * @summary Start full Plex library scan
   * @request POST:/settings/plex/sync
   * @secure
   */
  plexSyncCreate = (
    data: {
      /** @example false */
      cancel?: boolean;
      /** @example false */
      start?: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example false */
        running?: boolean;
        /** @example 0 */
        progress?: number;
        /** @example 100 */
        total?: number;
        currentLibrary?: PlexLibrary;
        libraries?: PlexLibrary[];
      },
      any
    >({
      path: `/settings/plex/sync`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of available Plex servers and their connectivity state
   *
   * @tags settings
   * @name PlexDevicesServersList
   * @summary Gets the user's available Plex servers
   * @request GET:/settings/plex/devices/servers
   * @secure
   */
  plexDevicesServersList = (params: RequestParams = {}) =>
    this.http.request<PlexDevice[], any>({
      path: `/settings/plex/devices/servers`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of Plex users in a JSON array. Requires the `MANAGE_USERS` permission.
   *
   * @tags settings, users
   * @name PlexUsersList
   * @summary Get Plex users
   * @request GET:/settings/plex/users
   * @secure
   */
  plexUsersList = (params: RequestParams = {}) =>
    this.http.request<
      {
        id?: string;
        title?: string;
        username?: string;
        email?: string;
        thumb?: string;
      }[],
      any
    >({
      path: `/settings/plex/users`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves current Metadata settings.
   *
   * @tags settings
   * @name MetadatasList
   * @summary Get Metadata settings
   * @request GET:/settings/metadatas
   * @secure
   */
  metadatasList = (params: RequestParams = {}) =>
    this.http.request<MetadataSettings, any>({
      path: `/settings/metadatas`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates Metadata settings with the provided values.
   *
   * @tags settings
   * @name MetadatasUpdate
   * @summary Update Metadata settings
   * @request PUT:/settings/metadatas
   * @secure
   */
  metadatasUpdate = (data: MetadataSettings, params: RequestParams = {}) =>
    this.http.request<MetadataSettings, any>({
      path: `/settings/metadatas`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Tests if the TVDB configuration is valid. Returns a list of available languages on success.
   *
   * @tags settings
   * @name MetadatasTestCreate
   * @summary Test Provider configuration
   * @request POST:/settings/metadatas/test
   * @secure
   */
  metadatasTestCreate = (
    data: {
      /** @example true */
      tmdb?: boolean;
      /** @example true */
      tvdb?: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example "Successfully connected to TVDB" */
        message?: string;
      },
      any
    >({
      path: `/settings/metadatas/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves current Tautulli settings.
   *
   * @tags settings
   * @name TautulliList
   * @summary Get Tautulli settings
   * @request GET:/settings/tautulli
   * @secure
   */
  tautulliList = (params: RequestParams = {}) =>
    this.http.request<TautulliSettings, any>({
      path: `/settings/tautulli`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates Tautulli settings with the provided values.
   *
   * @tags settings
   * @name TautulliCreate
   * @summary Update Tautulli settings
   * @request POST:/settings/tautulli
   * @secure
   */
  tautulliCreate = (data: TautulliSettings, params: RequestParams = {}) =>
    this.http.request<TautulliSettings, any>({
      path: `/settings/tautulli`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns all Radarr settings in a JSON array.
   *
   * @tags settings
   * @name RadarrList
   * @summary Get Radarr settings
   * @request GET:/settings/radarr
   * @secure
   */
  radarrList = (params: RequestParams = {}) =>
    this.http.request<RadarrSettings[], any>({
      path: `/settings/radarr`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Creates a new Radarr instance from the request body.
   *
   * @tags settings
   * @name RadarrCreate
   * @summary Create Radarr instance
   * @request POST:/settings/radarr
   * @secure
   */
  radarrCreate = (data: RadarrSettings, params: RequestParams = {}) =>
    this.http.request<RadarrSettings, any>({
      path: `/settings/radarr`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Tests if the Radarr configuration is valid. Returns profiles and root folders on success.
   *
   * @tags settings
   * @name RadarrTestCreate
   * @summary Test Radarr configuration
   * @request POST:/settings/radarr/test
   * @secure
   */
  radarrTestCreate = (
    data: {
      /** @example "127.0.0.1" */
      hostname: string;
      /** @example 7878 */
      port: number;
      /** @example "yourapikey" */
      apiKey: string;
      /** @example false */
      useSsl: boolean;
      baseUrl?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        profiles?: ServiceProfile[];
      },
      any
    >({
      path: `/settings/radarr/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Updates an existing Radarr instance with the provided values.
   *
   * @tags settings
   * @name RadarrUpdate
   * @summary Update Radarr instance
   * @request PUT:/settings/radarr/{radarrId}
   * @secure
   */
  radarrUpdate = (radarrId: number, data: RadarrSettings, params: RequestParams = {}) =>
    this.http.request<RadarrSettings, any>({
      path: `/settings/radarr/${radarrId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Deletes an existing Radarr instance based on the radarrId parameter.
   *
   * @tags settings
   * @name RadarrDelete
   * @summary Delete Radarr instance
   * @request DELETE:/settings/radarr/{radarrId}
   * @secure
   */
  radarrDelete = (radarrId: number, params: RequestParams = {}) =>
    this.http.request<RadarrSettings, any>({
      path: `/settings/radarr/${radarrId}`,
      method: "DELETE",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of profiles available on the Radarr server instance in a JSON array.
   *
   * @tags settings
   * @name RadarrProfilesList
   * @summary Get available Radarr profiles
   * @request GET:/settings/radarr/{radarrId}/profiles
   * @secure
   */
  radarrProfilesList = (radarrId: number, params: RequestParams = {}) =>
    this.http.request<ServiceProfile[], any>({
      path: `/settings/radarr/${radarrId}/profiles`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns all Sonarr settings in a JSON array.
   *
   * @tags settings
   * @name SonarrList
   * @summary Get Sonarr settings
   * @request GET:/settings/sonarr
   * @secure
   */
  sonarrList = (params: RequestParams = {}) =>
    this.http.request<SonarrSettings[], any>({
      path: `/settings/sonarr`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Creates a new Sonarr instance from the request body.
   *
   * @tags settings
   * @name SonarrCreate
   * @summary Create Sonarr instance
   * @request POST:/settings/sonarr
   * @secure
   */
  sonarrCreate = (data: SonarrSettings, params: RequestParams = {}) =>
    this.http.request<SonarrSettings, any>({
      path: `/settings/sonarr`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Tests if the Sonarr configuration is valid. Returns profiles and root folders on success.
   *
   * @tags settings
   * @name SonarrTestCreate
   * @summary Test Sonarr configuration
   * @request POST:/settings/sonarr/test
   * @secure
   */
  sonarrTestCreate = (
    data: {
      /** @example "127.0.0.1" */
      hostname: string;
      /** @example 8989 */
      port: number;
      /** @example "yourapikey" */
      apiKey: string;
      /** @example false */
      useSsl: boolean;
      baseUrl?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        profiles?: ServiceProfile[];
      },
      any
    >({
      path: `/settings/sonarr/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Updates an existing Sonarr instance with the provided values.
   *
   * @tags settings
   * @name SonarrUpdate
   * @summary Update Sonarr instance
   * @request PUT:/settings/sonarr/{sonarrId}
   * @secure
   */
  sonarrUpdate = (sonarrId: number, data: SonarrSettings, params: RequestParams = {}) =>
    this.http.request<SonarrSettings, any>({
      path: `/settings/sonarr/${sonarrId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Deletes an existing Sonarr instance based on the sonarrId parameter.
   *
   * @tags settings
   * @name SonarrDelete
   * @summary Delete Sonarr instance
   * @request DELETE:/settings/sonarr/{sonarrId}
   * @secure
   */
  sonarrDelete = (sonarrId: number, params: RequestParams = {}) =>
    this.http.request<SonarrSettings, any>({
      path: `/settings/sonarr/${sonarrId}`,
      method: "DELETE",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns settings that are not protected or sensitive. Mainly used to determine if the application has been configured for the first time.
   *
   * @tags settings
   * @name PublicList
   * @summary Get public settings
   * @request GET:/settings/public
   */
  publicList = (params: RequestParams = {}) =>
    this.http.request<PublicSettings, any>({
      path: `/settings/public`,
      method: "GET",
      format: "json",
      ...params,
    });
  /**
   * @description Sets the app as initialized, allowing the user to navigate to pages other than the setup page.
   *
   * @tags settings
   * @name InitializeCreate
   * @summary Initialize application
   * @request POST:/settings/initialize
   * @secure
   */
  initializeCreate = (params: RequestParams = {}) =>
    this.http.request<PublicSettings, any>({
      path: `/settings/initialize`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns list of all scheduled jobs and details about their next execution time in a JSON array.
   *
   * @tags settings
   * @name JobsList
   * @summary Get scheduled jobs
   * @request GET:/settings/jobs
   * @secure
   */
  jobsList = (params: RequestParams = {}) =>
    this.http.request<Job[], any>({
      path: `/settings/jobs`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Invokes a specific job to run. Will return the new job status in JSON format.
   *
   * @tags settings
   * @name JobsRunCreate
   * @summary Invoke a specific job
   * @request POST:/settings/jobs/{jobId}/run
   * @secure
   */
  jobsRunCreate = (jobId: string, params: RequestParams = {}) =>
    this.http.request<Job, any>({
      path: `/settings/jobs/${jobId}/run`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Cancels a specific job. Will return the new job status in JSON format.
   *
   * @tags settings
   * @name JobsCancelCreate
   * @summary Cancel a specific job
   * @request POST:/settings/jobs/{jobId}/cancel
   * @secure
   */
  jobsCancelCreate = (jobId: string, params: RequestParams = {}) =>
    this.http.request<Job, any>({
      path: `/settings/jobs/${jobId}/cancel`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Re-registers the job with the schedule specified. Will return the job in JSON format.
   *
   * @tags settings
   * @name JobsScheduleCreate
   * @summary Modify job schedule
   * @request POST:/settings/jobs/{jobId}/schedule
   * @secure
   */
  jobsScheduleCreate = (
    jobId: string,
    data: {
      /** @example "0 *\/5 * * * *" */
      schedule?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<Job, any>({
      path: `/settings/jobs/${jobId}/schedule`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves a list of all active caches and their current stats.
   *
   * @tags settings
   * @name CacheList
   * @summary Get a list of active caches
   * @request GET:/settings/cache
   * @secure
   */
  cacheList = (params: RequestParams = {}) =>
    this.http.request<
      {
        imageCache?: {
          tmdb?: {
            /** @example 123456 */
            size?: number;
            /** @example 123 */
            imageCount?: number;
          };
          avatar?: {
            /** @example 123456 */
            size?: number;
            /** @example 123 */
            imageCount?: number;
          };
        };
        dnsCache?: {
          stats?: {
            /** @example 1 */
            size?: number;
            /** @example 500 */
            maxSize?: number;
            /** @example 19 */
            hits?: number;
            /** @example 1 */
            misses?: number;
            /** @example 0 */
            failures?: number;
            /** @example 0 */
            ipv4Fallbacks?: number;
            /** @example 0.95 */
            hitRate?: number;
          };
          entries?: any[];
        };
        apiCaches?: {
          /** @example "cache-id" */
          id?: string;
          /** @example "cache name" */
          name?: string;
          stats?: {
            hits?: number;
            misses?: number;
            keys?: number;
            ksize?: number;
            vsize?: number;
          };
        }[];
      },
      any
    >({
      path: `/settings/cache`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Flushes all data from the cache ID provided
   *
   * @tags settings
   * @name CacheFlushCreate
   * @summary Flush a specific cache
   * @request POST:/settings/cache/{cacheId}/flush
   * @secure
   */
  cacheFlushCreate = (cacheId: string, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/cache/${cacheId}/flush`,
      method: "POST",
      secure: true,
      ...params,
    });
  /**
   * @description Flushes a specific DNS cache entry
   *
   * @tags settings
   * @name CacheDnsFlushCreate
   * @summary Flush a specific DNS cache entry
   * @request POST:/settings/cache/dns/{dnsEntry}/flush
   * @secure
   */
  cacheDnsFlushCreate = (dnsEntry: string, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/cache/dns/${dnsEntry}/flush`,
      method: "POST",
      secure: true,
      ...params,
    });
  /**
   * @description Returns list of all log items and details
   *
   * @tags settings
   * @name LogsList
   * @summary Returns logs
   * @request GET:/settings/logs
   * @secure
   */
  logsList = (
    query?: {
      /** @example 25 */
      take?: number | null;
      /** @example 0 */
      skip?: number | null;
      /** @default "debug" */
      filter?: "debug" | "info" | "warn" | "error" | null;
      /** @example "plex" */
      search?: string | null;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example "server" */
        label?: string;
        /** @example "info" */
        level?: string;
        /** @example "Server ready on port 5055" */
        message?: string;
        /** @example "2020-12-15T16:20:00.069Z" */
        timestamp?: string;
      }[],
      any
    >({
      path: `/settings/logs`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns current email notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsEmailList
   * @summary Get email notification settings
   * @request GET:/settings/notifications/email
   * @secure
   */
  notificationsEmailList = (params: RequestParams = {}) =>
    this.http.request<NotificationEmailSettings, any>({
      path: `/settings/notifications/email`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates email notification settings with provided values
   *
   * @tags settings
   * @name NotificationsEmailCreate
   * @summary Update email notification settings
   * @request POST:/settings/notifications/email
   * @secure
   */
  notificationsEmailCreate = (data: NotificationEmailSettings, params: RequestParams = {}) =>
    this.http.request<NotificationEmailSettings, any>({
      path: `/settings/notifications/email`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the email agent.
   *
   * @tags settings
   * @name NotificationsEmailTestCreate
   * @summary Test email settings
   * @request POST:/settings/notifications/email/test
   * @secure
   */
  notificationsEmailTestCreate = (data: NotificationEmailSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/email/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current Discord notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsDiscordList
   * @summary Get Discord notification settings
   * @request GET:/settings/notifications/discord
   * @secure
   */
  notificationsDiscordList = (params: RequestParams = {}) =>
    this.http.request<DiscordSettings, any>({
      path: `/settings/notifications/discord`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates Discord notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsDiscordCreate
   * @summary Update Discord notification settings
   * @request POST:/settings/notifications/discord
   * @secure
   */
  notificationsDiscordCreate = (data: DiscordSettings, params: RequestParams = {}) =>
    this.http.request<DiscordSettings, any>({
      path: `/settings/notifications/discord`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the Discord agent.
   *
   * @tags settings
   * @name NotificationsDiscordTestCreate
   * @summary Test Discord settings
   * @request POST:/settings/notifications/discord/test
   * @secure
   */
  notificationsDiscordTestCreate = (data: DiscordSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/discord/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current Pushbullet notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsPushbulletList
   * @summary Get Pushbullet notification settings
   * @request GET:/settings/notifications/pushbullet
   * @secure
   */
  notificationsPushbulletList = (params: RequestParams = {}) =>
    this.http.request<PushbulletSettings, any>({
      path: `/settings/notifications/pushbullet`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Update Pushbullet notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsPushbulletCreate
   * @summary Update Pushbullet notification settings
   * @request POST:/settings/notifications/pushbullet
   * @secure
   */
  notificationsPushbulletCreate = (data: PushbulletSettings, params: RequestParams = {}) =>
    this.http.request<PushbulletSettings, any>({
      path: `/settings/notifications/pushbullet`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the Pushbullet agent.
   *
   * @tags settings
   * @name NotificationsPushbulletTestCreate
   * @summary Test Pushbullet settings
   * @request POST:/settings/notifications/pushbullet/test
   * @secure
   */
  notificationsPushbulletTestCreate = (data: PushbulletSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/pushbullet/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current Pushover notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsPushoverList
   * @summary Get Pushover notification settings
   * @request GET:/settings/notifications/pushover
   * @secure
   */
  notificationsPushoverList = (params: RequestParams = {}) =>
    this.http.request<PushoverSettings, any>({
      path: `/settings/notifications/pushover`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Update Pushover notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsPushoverCreate
   * @summary Update Pushover notification settings
   * @request POST:/settings/notifications/pushover
   * @secure
   */
  notificationsPushoverCreate = (data: PushoverSettings, params: RequestParams = {}) =>
    this.http.request<PushoverSettings, any>({
      path: `/settings/notifications/pushover`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the Pushover agent.
   *
   * @tags settings
   * @name NotificationsPushoverTestCreate
   * @summary Test Pushover settings
   * @request POST:/settings/notifications/pushover/test
   * @secure
   */
  notificationsPushoverTestCreate = (data: PushoverSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/pushover/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns valid Pushover sound options in a JSON array.
   *
   * @tags settings
   * @name NotificationsPushoverSoundsList
   * @summary Get Pushover sounds
   * @request GET:/settings/notifications/pushover/sounds
   * @secure
   */
  notificationsPushoverSoundsList = (
    query: {
      token: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        name?: string;
        description?: string;
      }[],
      any
    >({
      path: `/settings/notifications/pushover/sounds`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns current Gotify notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsGotifyList
   * @summary Get Gotify notification settings
   * @request GET:/settings/notifications/gotify
   * @secure
   */
  notificationsGotifyList = (params: RequestParams = {}) =>
    this.http.request<GotifySettings, any>({
      path: `/settings/notifications/gotify`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Update Gotify notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsGotifyCreate
   * @summary Update Gotify notification settings
   * @request POST:/settings/notifications/gotify
   * @secure
   */
  notificationsGotifyCreate = (data: GotifySettings, params: RequestParams = {}) =>
    this.http.request<GotifySettings, any>({
      path: `/settings/notifications/gotify`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the Gotify agent.
   *
   * @tags settings
   * @name NotificationsGotifyTestCreate
   * @summary Test Gotify settings
   * @request POST:/settings/notifications/gotify/test
   * @secure
   */
  notificationsGotifyTestCreate = (data: GotifySettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/gotify/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current ntfy.sh notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsNtfyList
   * @summary Get ntfy.sh notification settings
   * @request GET:/settings/notifications/ntfy
   * @secure
   */
  notificationsNtfyList = (params: RequestParams = {}) =>
    this.http.request<NtfySettings, any>({
      path: `/settings/notifications/ntfy`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Update ntfy.sh notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsNtfyCreate
   * @summary Update ntfy.sh notification settings
   * @request POST:/settings/notifications/ntfy
   * @secure
   */
  notificationsNtfyCreate = (data: NtfySettings, params: RequestParams = {}) =>
    this.http.request<NtfySettings, any>({
      path: `/settings/notifications/ntfy`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the ntfy.sh agent.
   *
   * @tags settings
   * @name NotificationsNtfyTestCreate
   * @summary Test ntfy.sh settings
   * @request POST:/settings/notifications/ntfy/test
   * @secure
   */
  notificationsNtfyTestCreate = (data: NtfySettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/ntfy/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current Slack notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsSlackList
   * @summary Get Slack notification settings
   * @request GET:/settings/notifications/slack
   * @secure
   */
  notificationsSlackList = (params: RequestParams = {}) =>
    this.http.request<SlackSettings, any>({
      path: `/settings/notifications/slack`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates Slack notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsSlackCreate
   * @summary Update Slack notification settings
   * @request POST:/settings/notifications/slack
   * @secure
   */
  notificationsSlackCreate = (data: SlackSettings, params: RequestParams = {}) =>
    this.http.request<SlackSettings, any>({
      path: `/settings/notifications/slack`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the Slack agent.
   *
   * @tags settings
   * @name NotificationsSlackTestCreate
   * @summary Test Slack settings
   * @request POST:/settings/notifications/slack/test
   * @secure
   */
  notificationsSlackTestCreate = (data: SlackSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/slack/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current Telegram notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsTelegramList
   * @summary Get Telegram notification settings
   * @request GET:/settings/notifications/telegram
   * @secure
   */
  notificationsTelegramList = (params: RequestParams = {}) =>
    this.http.request<TelegramSettings, any>({
      path: `/settings/notifications/telegram`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Update Telegram notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsTelegramCreate
   * @summary Update Telegram notification settings
   * @request POST:/settings/notifications/telegram
   * @secure
   */
  notificationsTelegramCreate = (data: TelegramSettings, params: RequestParams = {}) =>
    this.http.request<TelegramSettings, any>({
      path: `/settings/notifications/telegram`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the Telegram agent.
   *
   * @tags settings
   * @name NotificationsTelegramTestCreate
   * @summary Test Telegram settings
   * @request POST:/settings/notifications/telegram/test
   * @secure
   */
  notificationsTelegramTestCreate = (data: TelegramSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/telegram/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current Web Push notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsWebpushList
   * @summary Get Web Push notification settings
   * @request GET:/settings/notifications/webpush
   * @secure
   */
  notificationsWebpushList = (params: RequestParams = {}) =>
    this.http.request<WebPushSettings, any>({
      path: `/settings/notifications/webpush`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates Web Push notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsWebpushCreate
   * @summary Update Web Push notification settings
   * @request POST:/settings/notifications/webpush
   * @secure
   */
  notificationsWebpushCreate = (data: WebPushSettings, params: RequestParams = {}) =>
    this.http.request<WebPushSettings, any>({
      path: `/settings/notifications/webpush`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the Web Push agent.
   *
   * @tags settings
   * @name NotificationsWebpushTestCreate
   * @summary Test Web Push settings
   * @request POST:/settings/notifications/webpush/test
   * @secure
   */
  notificationsWebpushTestCreate = (data: WebPushSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/webpush/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns current webhook notification settings in a JSON object.
   *
   * @tags settings
   * @name NotificationsWebhookList
   * @summary Get webhook notification settings
   * @request GET:/settings/notifications/webhook
   * @secure
   */
  notificationsWebhookList = (params: RequestParams = {}) =>
    this.http.request<WebhookSettings, any>({
      path: `/settings/notifications/webhook`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates webhook notification settings with the provided values.
   *
   * @tags settings
   * @name NotificationsWebhookCreate
   * @summary Update webhook notification settings
   * @request POST:/settings/notifications/webhook
   * @secure
   */
  notificationsWebhookCreate = (data: WebhookSettings, params: RequestParams = {}) =>
    this.http.request<WebhookSettings, any>({
      path: `/settings/notifications/webhook`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a test notification to the webhook agent.
   *
   * @tags settings
   * @name NotificationsWebhookTestCreate
   * @summary Test webhook settings
   * @request POST:/settings/notifications/webhook/test
   * @secure
   */
  notificationsWebhookTestCreate = (data: WebhookSettings, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/notifications/webhook/test`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns all discovery sliders. Built-in and custom made.
   *
   * @tags settings
   * @name DiscoverList
   * @summary Get all discover sliders
   * @request GET:/settings/discover
   * @secure
   */
  discoverList = (params: RequestParams = {}) =>
    this.http.request<DiscoverSlider[], any>({
      path: `/settings/discover`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Batch update all sliders at once. Should also be used for creation. Will only update sliders provided and will not delete any sliders not present in the request. If a slider is missing a required field, it will be ignored. Requires the `ADMIN` permission.
   *
   * @tags settings
   * @name DiscoverCreate
   * @summary Batch update all sliders.
   * @request POST:/settings/discover
   * @secure
   */
  discoverCreate = (data: DiscoverSlider[], params: RequestParams = {}) =>
    this.http.request<DiscoverSlider[], any>({
      path: `/settings/discover`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Updates a single slider and return the newly updated slider. Requires the `ADMIN` permission.
   *
   * @tags settings
   * @name DiscoverUpdate
   * @summary Update a single slider
   * @request PUT:/settings/discover/{sliderId}
   * @secure
   */
  discoverUpdate = (
    sliderId: number,
    data: {
      /** @example "Slider Title" */
      title?: string;
      /** @example 1 */
      type?: number;
      /** @example "1" */
      data?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<DiscoverSlider, any>({
      path: `/settings/discover/${sliderId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Deletes the slider with the provided sliderId. Requires the `ADMIN` permission.
   *
   * @tags settings
   * @name DiscoverDelete
   * @summary Delete slider by ID
   * @request DELETE:/settings/discover/{sliderId}
   * @secure
   */
  discoverDelete = (sliderId: number, params: RequestParams = {}) =>
    this.http.request<DiscoverSlider, any>({
      path: `/settings/discover/${sliderId}`,
      method: "DELETE",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Add a single slider and return the newly created slider. Requires the `ADMIN` permission.
   *
   * @tags settings
   * @name DiscoverAddCreate
   * @summary Add a new slider
   * @request POST:/settings/discover/add
   * @secure
   */
  discoverAddCreate = (
    data: {
      /** @example "New Slider" */
      title?: string;
      /** @example 1 */
      type?: number;
      /** @example "1" */
      data?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<DiscoverSlider, any>({
      path: `/settings/discover/add`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Resets all discovery sliders to the default values. Requires the `ADMIN` permission.
   *
   * @tags settings
   * @name DiscoverResetList
   * @summary Reset all discover sliders
   * @request GET:/settings/discover/reset
   * @secure
   */
  discoverResetList = (params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/settings/discover/reset`,
      method: "GET",
      secure: true,
      ...params,
    });
  /**
   * @description Returns current server stats in a JSON object.
   *
   * @tags settings
   * @name AboutList
   * @summary Get server stats
   * @request GET:/settings/about
   * @secure
   */
  aboutList = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example "1.0.0" */
        version?: string;
        /** @example 100 */
        totalRequests?: number;
        /** @example 100 */
        totalMediaItems?: number;
        /** @example "Asia/Tokyo" */
        tz?: string | null;
        /** @example "/app/config" */
        appDataPath?: string;
      },
      any
    >({
      path: `/settings/about`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
