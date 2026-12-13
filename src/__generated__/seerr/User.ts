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
import { MediaInfo, MediaRequest, PageInfo, User, UserSettings, UserSettingsNotifications } from "./data-contracts";

export class User<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns all users in a JSON object.
   *
   * @tags users
   * @name UserList
   * @summary Get all users
   * @request GET:/user
   * @secure
   */
  userList = (
    query?: {
      /** @example 20 */
      take?: number | null;
      /** @example 0 */
      skip?: number | null;
      /** @default "created" */
      sort?: "created" | "updated" | "requests" | "displayname" | "usertype" | "role";
      /**
       * Sort direction. When omitted, the server chooses the direction per sort
       * field (e.g. displayname defaults to asc, requests/updated to desc).
       */
      sortDirection?: "asc" | "desc";
      q?: string;
      includeIds?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        pageInfo?: PageInfo;
        results?: User[];
      },
      any
    >({
      path: `/user`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Creates a new user. Requires the `MANAGE_USERS` permission.
   *
   * @tags users
   * @name UserCreate
   * @summary Create new user
   * @request POST:/user
   * @secure
   */
  userCreate = (
    data: {
      /** @example "hey@itsme.com" */
      email?: string;
      username?: string;
      permissions?: number;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User, any>({
      path: `/user`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Update users with given IDs with provided values in request `body.settings`. You cannot update users' Plex tokens through this request. Requires the `MANAGE_USERS` permission.
   *
   * @tags users
   * @name UserUpdate
   * @summary Update batch of users
   * @request PUT:/user
   * @secure
   */
  userUpdate = (
    data: {
      ids?: number[];
      permissions?: number;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User[], any>({
      path: `/user`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Fetches and imports users from the Plex server. If a list of Plex IDs is provided in the request body, only the specified users will be imported. Otherwise, all users will be imported. Requires the `MANAGE_USERS` permission.
   *
   * @tags users
   * @name ImportFromPlexCreate
   * @summary Import all users from Plex
   * @request POST:/user/import-from-plex
   * @secure
   */
  importFromPlexCreate = (
    data?: {
      plexIds?: string[];
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User[], any>({
      path: `/user/import-from-plex`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Fetches and imports users from the Jellyfin server. Requires the `MANAGE_USERS` permission.
   *
   * @tags users
   * @name ImportFromJellyfinCreate
   * @summary Import all users from Jellyfin
   * @request POST:/user/import-from-jellyfin
   * @secure
   */
  importFromJellyfinCreate = (
    data?: {
      jellyfinUserIds?: string[];
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User[], any>({
      path: `/user/import-from-jellyfin`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Registers a web push subscription for the logged-in user
   *
   * @tags users
   * @name RegisterPushSubscriptionCreate
   * @summary Register a web push /user/registerPushSubscription
   * @request POST:/user/registerPushSubscription
   * @secure
   */
  registerPushSubscriptionCreate = (
    data: {
      endpoint: string;
      auth: string;
      p256dh: string;
      userAgent?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/user/registerPushSubscription`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns all web push notification settings for a user in a JSON object.
   *
   * @tags users
   * @name PushSubscriptionsList
   * @summary Get all web push notification settings for a user
   * @request GET:/user/{userId}/pushSubscriptions
   * @secure
   */
  pushSubscriptionsList = (userId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        endpoint?: string;
        p256dh?: string;
        auth?: string;
        userAgent?: string;
      },
      any
    >({
      path: `/user/${userId}/pushSubscriptions`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns web push notification settings for a user in a JSON object.
   *
   * @tags users
   * @name PushSubscriptionDetail
   * @summary Get web push notification settings for a user
   * @request GET:/user/{userId}/pushSubscription/{endpoint}
   * @secure
   */
  pushSubscriptionDetail = (userId: number, endpoint: string, params: RequestParams = {}) =>
    this.http.request<
      {
        endpoint?: string;
        p256dh?: string;
        auth?: string;
        userAgent?: string;
      },
      any
    >({
      path: `/user/${userId}/pushSubscription/${endpoint}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Deletes the user push subscription with the provided key.
   *
   * @tags users
   * @name PushSubscriptionDelete
   * @summary Delete user push subscription by key
   * @request DELETE:/user/{userId}/pushSubscription/{endpoint}
   * @secure
   */
  pushSubscriptionDelete = (userId: number, endpoint: string, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/user/${userId}/pushSubscription/${endpoint}`,
      method: "DELETE",
      secure: true,
      ...params,
    });
  /**
   * @description Retrieves user details in a JSON object. Requires the `MANAGE_USERS` permission.
   *
   * @tags users
   * @name UserDetail
   * @summary Get user by ID
   * @request GET:/user/{userId}
   * @secure
   */
  userDetail = (userId: number, params: RequestParams = {}) =>
    this.http.request<User, any>({
      path: `/user/${userId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Update a user with the provided values. You cannot update a user's Plex token through this request. Requires the `MANAGE_USERS` permission.
   *
   * @tags users
   * @name UserUpdate2
   * @summary Update a user by user ID
   * @request PUT:/user/{userId}
   * @originalName userUpdate
   * @duplicate
   * @secure
   */
  userUpdate2 = (userId: number, data: User, params: RequestParams = {}) =>
    this.http.request<User, any>({
      path: `/user/${userId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Deletes the user with the provided userId. Requires the `MANAGE_USERS` permission.
   *
   * @tags users
   * @name UserDelete
   * @summary Delete user by ID
   * @request DELETE:/user/{userId}
   * @secure
   */
  userDelete = (userId: number, params: RequestParams = {}) =>
    this.http.request<User, any>({
      path: `/user/${userId}`,
      method: "DELETE",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves user details by Jellyfin user ID in a JSON object. Returns filtered data based on the caller's permissions.
   *
   * @tags users
   * @name JellyfinDetail
   * @summary Get user by Jellyfin user ID
   * @request GET:/user/jellyfin/{jellyfinUserId}
   * @secure
   */
  jellyfinDetail = (jellyfinUserId: string, params: RequestParams = {}) =>
    this.http.request<User, void>({
      path: `/user/jellyfin/${jellyfinUserId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves a user's requests in a JSON object.
   *
   * @tags users
   * @name RequestsList
   * @summary Get requests for a specific user
   * @request GET:/user/{userId}/requests
   * @secure
   */
  requestsList = (
    userId: number,
    query?: {
      /** @example 20 */
      take?: number | null;
      /** @example 0 */
      skip?: number | null;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        pageInfo?: PageInfo;
        results?: MediaRequest[];
      },
      any
    >({
      path: `/user/${userId}/requests`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns quota details for a user in a JSON object. Requires `MANAGE_USERS` permission if viewing other users.
   *
   * @tags users
   * @name QuotaList
   * @summary Get quotas for a specific user
   * @request GET:/user/{userId}/quota
   * @secure
   */
  quotaList = (userId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        movie?: {
          /** @example 7 */
          days?: number;
          /** @example 10 */
          limit?: number;
          /** @example 6 */
          used?: number;
          /** @example 4 */
          remaining?: number;
          /** @example false */
          restricted?: boolean;
        };
        tv?: {
          /** @example 7 */
          days?: number;
          /** @example 10 */
          limit?: number;
          /** @example 6 */
          used?: number;
          /** @example 4 */
          remaining?: number;
          /** @example false */
          restricted?: boolean;
        };
      },
      any
    >({
      path: `/user/${userId}/quota`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Retrieves a user's Plex Watchlist in a JSON object.
   *
   * @tags users, watchlist
   * @name WatchlistList
   * @summary Get the Plex watchlist for a specific user
   * @request GET:/user/{userId}/watchlist
   * @secure
   */
  watchlistList = (
    userId: number,
    query?: {
      /**
       * @default 1
       * @example 1
       */
      page?: number;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        page?: number;
        totalPages?: number;
        totalResults?: number;
        results?: {
          /** @example 1 */
          tmdbId?: number;
          ratingKey?: string;
          type?: string;
          title?: string;
        }[];
      },
      any
    >({
      path: `/user/${userId}/watchlist`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns general settings for a specific user. Requires `MANAGE_USERS` permission if viewing other users.
   *
   * @tags users
   * @name SettingsMainList
   * @summary Get general settings for a user
   * @request GET:/user/{userId}/settings/main
   * @secure
   */
  settingsMainList = (userId: number, params: RequestParams = {}) =>
    this.http.request<UserSettings, any>({
      path: `/user/${userId}/settings/main`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates and returns general settings for a specific user. Requires `MANAGE_USERS` permission if editing other users.
   *
   * @tags users
   * @name SettingsMainCreate
   * @summary Update general settings for a user
   * @request POST:/user/{userId}/settings/main
   * @secure
   */
  settingsMainCreate = (userId: number, data: UserSettings, params: RequestParams = {}) =>
    this.http.request<UserSettings, any>({
      path: `/user/${userId}/settings/main`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns important data for the password page to function correctly. Requires `MANAGE_USERS` permission if viewing other users.
   *
   * @tags users
   * @name SettingsPasswordList
   * @summary Get password page informatiom
   * @request GET:/user/{userId}/settings/password
   * @secure
   */
  settingsPasswordList = (userId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example true */
        hasPassword?: boolean;
      },
      any
    >({
      path: `/user/${userId}/settings/password`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates a user's password. Requires `MANAGE_USERS` permission if editing other users.
   *
   * @tags users
   * @name SettingsPasswordCreate
   * @summary Update password for a user
   * @request POST:/user/{userId}/settings/password
   * @secure
   */
  settingsPasswordCreate = (
    userId: number,
    data: {
      currentPassword?: string | null;
      newPassword: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/user/${userId}/settings/password`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Logs in to Plex with the provided auth token, then links the associated Plex account with the user's account. Users can only link external accounts to their own account.
   *
   * @tags users
   * @name SettingsLinkedAccountsPlexCreate
   * @summary Link the provided Plex account to the current user
   * @request POST:/user/{userId}/settings/linked-accounts/plex
   * @secure
   */
  settingsLinkedAccountsPlexCreate = (
    userId: number,
    data: {
      authToken: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, void>({
      path: `/user/${userId}/settings/linked-accounts/plex`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Removes the linked Plex account for a specific user. Requires `MANAGE_USERS` permission if editing other users.
   *
   * @tags users
   * @name SettingsLinkedAccountsPlexDelete
   * @summary Remove the linked Plex account for a user
   * @request DELETE:/user/{userId}/settings/linked-accounts/plex
   * @secure
   */
  settingsLinkedAccountsPlexDelete = (userId: number, params: RequestParams = {}) =>
    this.http.request<void, void>({
      path: `/user/${userId}/settings/linked-accounts/plex`,
      method: "DELETE",
      secure: true,
      ...params,
    });
  /**
   * @description Logs in to Jellyfin with the provided credentials, then links the associated Jellyfin account with the user's account. Users can only link external accounts to their own account.
   *
   * @tags users
   * @name SettingsLinkedAccountsJellyfinCreate
   * @summary Link the provided Jellyfin account to the current user
   * @request POST:/user/{userId}/settings/linked-accounts/jellyfin
   * @secure
   */
  settingsLinkedAccountsJellyfinCreate = (
    userId: number,
    data: {
      /** @example "Mr User" */
      username?: string;
      /** @example "supersecret" */
      password?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, void>({
      path: `/user/${userId}/settings/linked-accounts/jellyfin`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Removes the linked Jellyfin account for a specific user. Requires `MANAGE_USERS` permission if editing other users.
   *
   * @tags users
   * @name SettingsLinkedAccountsJellyfinDelete
   * @summary Remove the linked Jellyfin account for a user
   * @request DELETE:/user/{userId}/settings/linked-accounts/jellyfin
   * @secure
   */
  settingsLinkedAccountsJellyfinDelete = (userId: number, params: RequestParams = {}) =>
    this.http.request<void, void>({
      path: `/user/${userId}/settings/linked-accounts/jellyfin`,
      method: "DELETE",
      secure: true,
      ...params,
    });
  /**
   * @description Links a Jellyfin/Emby account to the user's profile using Quick Connect authentication
   *
   * @tags users
   * @name SettingsLinkedAccountsJellyfinQuickconnectCreate
   * @summary Link Jellyfin/Emby account with Quick Connect
   * @request POST:/user/{userId}/settings/linked-accounts/jellyfin/quickconnect
   * @secure
   */
  settingsLinkedAccountsJellyfinQuickconnectCreate = (
    userId: number,
    data: {
      secret: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, void>({
      path: `/user/${userId}/settings/linked-accounts/jellyfin/quickconnect`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Returns notification settings for a specific user. Requires `MANAGE_USERS` permission if viewing other users.
   *
   * @tags users
   * @name SettingsNotificationsList
   * @summary Get notification settings for a user
   * @request GET:/user/{userId}/settings/notifications
   * @secure
   */
  settingsNotificationsList = (userId: number, params: RequestParams = {}) =>
    this.http.request<UserSettingsNotifications, any>({
      path: `/user/${userId}/settings/notifications`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates and returns notification settings for a specific user. Requires `MANAGE_USERS` permission if editing other users.
   *
   * @tags users
   * @name SettingsNotificationsCreate
   * @summary Update notification settings for a user
   * @request POST:/user/{userId}/settings/notifications
   * @secure
   */
  settingsNotificationsCreate = (userId: number, data: UserSettingsNotifications, params: RequestParams = {}) =>
    this.http.request<UserSettingsNotifications, any>({
      path: `/user/${userId}/settings/notifications`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns permission settings for a specific user. Requires `MANAGE_USERS` permission if viewing other users.
   *
   * @tags users
   * @name SettingsPermissionsList
   * @summary Get permission settings for a user
   * @request GET:/user/{userId}/settings/permissions
   * @secure
   */
  settingsPermissionsList = (userId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example 2 */
        permissions?: number;
      },
      any
    >({
      path: `/user/${userId}/settings/permissions`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates and returns permission settings for a specific user. Requires `MANAGE_USERS` permission if editing other users.
   *
   * @tags users
   * @name SettingsPermissionsCreate
   * @summary Update permission settings for a user
   * @request POST:/user/{userId}/settings/permissions
   * @secure
   */
  settingsPermissionsCreate = (
    userId: number,
    data: {
      permissions: number;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example 2 */
        permissions?: number;
      },
      any
    >({
      path: `/user/${userId}/settings/permissions`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns play count, play duration, and recently watched media. Requires the `ADMIN` permission to fetch results for other users.
   *
   * @tags users
   * @name WatchDataList
   * @summary Get watch data
   * @request GET:/user/{userId}/watch_data
   * @secure
   */
  watchDataList = (userId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        recentlyWatched?: MediaInfo[];
        playCount?: number;
      },
      any
    >({
      path: `/user/${userId}/watch_data`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
