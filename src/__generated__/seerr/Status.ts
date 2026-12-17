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

import { HttpClient, RequestParams } from "./../../ky-client";

export class Status<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns the current Seerr status in a JSON object. updateAvailable and commitsBehind are omitted when checkUpdateAvailable is false.
   *
   * @tags public
   * @name StatusList
   * @summary Get Seerr status
   * @request GET:/status
   */
  statusList = (
    query?: {
      /**
       * If false, updateAvailable and commitsBehind will be omitted from the response. Defaults to the versionCheck setting.
       * @example false
       */
      checkUpdateAvailable?: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example "1.0.0" */
        version?: string;
        commitTag?: string;
        updateAvailable?: boolean;
        commitsBehind?: number;
        restartRequired?: boolean;
      },
      any
    >({
      path: `/status`,
      method: "GET",
      query: query,
      format: "json",
      ...params,
    });
  /**
   * @description For Docker installs, returns whether or not the volume mount was configured properly. Always returns true for non-Docker installs.
   *
   * @tags public
   * @name AppdataList
   * @summary Get application data volume status
   * @request GET:/status/appdata
   */
  appdataList = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example true */
        appData?: boolean;
        /** @example "/app/config" */
        appDataPath?: string;
        /** @example true */
        appDataPermissions?: boolean;
      },
      any
    >({
      path: `/status/appdata`,
      method: "GET",
      format: "json",
      ...params,
    });
}
