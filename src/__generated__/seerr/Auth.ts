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
import { User } from "./data-contracts";

export class Auth<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns the currently logged-in user.
   *
   * @tags auth, users
   * @name GetAuth
   * @summary Get logged-in user
   * @request GET:/auth/me
   * @secure
   */
  getAuth = (params: RequestParams = {}) =>
    this.http.request<User, any>({
      path: `/auth/me`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Takes an `authToken` (Plex token) to log the user in. Generates a session cookie for use in further requests. If the user does not exist, and there are no other users, then a user will be created with full admin privileges. If a user logs in with access to the main Plex server, they will also have an account created, but without any permissions.
   *
   * @tags auth
   * @name PlexCreate
   * @summary Sign in using a Plex token
   * @request POST:/auth/plex
   */
  plexCreate = (
    data: {
      authToken: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User, any>({
      path: `/auth/plex`,
      method: "POST",
      body: data,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Takes the user's username and password to log the user in. Generates a session cookie for use in further requests. If the user does not exist, and there are no other users, then a user will be created with full admin privileges. If a user logs in with access to the Jellyfin server, they will also have an account created, but without any permissions.
   *
   * @tags auth
   * @name JellyfinCreate
   * @summary Sign in using a Jellyfin username and password
   * @request POST:/auth/jellyfin
   */
  jellyfinCreate = (
    data: {
      username: string;
      password: string;
      hostname?: string;
      email?: string;
      serverType?: number;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User, any>({
      path: `/auth/jellyfin`,
      method: "POST",
      body: data,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Initiates a Quick Connect session and returns a code for the user to authorize on their Jellyfin server.
   *
   * @tags auth
   * @name JellyfinQuickconnectInitiateCreate
   * @summary Initiate Jellyfin Quick Connect
   * @request POST:/auth/jellyfin/quickconnect/initiate
   */
  jellyfinQuickconnectInitiateCreate = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example "123456" */
        code?: string;
        /** @example "abc123def456" */
        secret?: string;
      },
      void
    >({
      path: `/auth/jellyfin/quickconnect/initiate`,
      method: "POST",
      format: "json",
      ...params,
    });
  /**
   * @description Checks if the Quick Connect code has been authorized by the user.
   *
   * @tags auth
   * @name JellyfinQuickconnectCheckList
   * @summary Check Quick Connect authorization status
   * @request GET:/auth/jellyfin/quickconnect/check
   */
  jellyfinQuickconnectCheckList = (
    query: {
      /** The secret returned from the initiate endpoint */
      secret: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example false */
        authenticated?: boolean;
      },
      void
    >({
      path: `/auth/jellyfin/quickconnect/check`,
      method: "GET",
      query: query,
      format: "json",
      ...params,
    });
  /**
   * @description Completes the Quick Connect authentication flow and creates a user session.
   *
   * @tags auth
   * @name JellyfinQuickconnectAuthenticateCreate
   * @summary Authenticate with Quick Connect
   * @request POST:/auth/jellyfin/quickconnect/authenticate
   */
  jellyfinQuickconnectAuthenticateCreate = (
    data: {
      secret: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User, void>({
      path: `/auth/jellyfin/quickconnect/authenticate`,
      method: "POST",
      body: data,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Takes an `email` and a `password` to log the user in. Generates a session cookie for use in further requests.
   *
   * @tags auth
   * @name LocalCreate
   * @summary Sign in using a local account
   * @request POST:/auth/local
   */
  localCreate = (
    data: {
      email: string;
      password: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<User, any>({
      path: `/auth/local`,
      method: "POST",
      body: data,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Completely clear the session cookie and associated values, effectively signing the user out.
   *
   * @tags auth
   * @name LogoutCreate
   * @summary Sign out and clear session cookie
   * @request POST:/auth/logout
   * @secure
   */
  logoutCreate = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example "ok" */
        status?: string;
      },
      any
    >({
      path: `/auth/logout`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Sends a reset password email to the email if the user exists
   *
   * @tags users
   * @name ResetPasswordCreate
   * @summary Send a reset password email
   * @request POST:/auth/reset-password
   */
  resetPasswordCreate = (
    data: {
      email: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example "ok" */
        status?: string;
      },
      any
    >({
      path: `/auth/reset-password`,
      method: "POST",
      body: data,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Resets the password for a user if the given guid is connected to a user
   *
   * @tags users
   * @name ResetPasswordCreate2
   * @summary Reset the password for a user
   * @request POST:/auth/reset-password/{guid}
   * @originalName resetPasswordCreate
   * @duplicate
   */
  resetPasswordCreate2 = (
    guid: string,
    data: {
      password: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example "ok" */
        status?: string;
      },
      any
    >({
      path: `/auth/reset-password/${guid}`,
      method: "POST",
      body: data,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
}
