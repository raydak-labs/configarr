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
import { RadarrSettings, ServiceProfile, SonarrSeries, SonarrSettings } from "./data-contracts";

export class Service<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of Radarr server IDs and names in a JSON object.
   *
   * @tags service
   * @name RadarrList
   * @summary Get non-sensitive Radarr server list
   * @request GET:/service/radarr
   * @secure
   */
  radarrList = (params: RequestParams = {}) =>
    this.http.request<RadarrSettings[], any>({
      path: `/service/radarr`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a Radarr server's quality profile and root folder details in a JSON object.
   *
   * @tags service
   * @name RadarrDetail
   * @summary Get Radarr server quality profiles and root folders
   * @request GET:/service/radarr/{radarrId}
   * @secure
   */
  radarrDetail = (radarrId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        server?: RadarrSettings;
        profiles?: ServiceProfile;
      },
      any
    >({
      path: `/service/radarr/${radarrId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of Sonarr server IDs and names in a JSON object.
   *
   * @tags service
   * @name SonarrList
   * @summary Get non-sensitive Sonarr server list
   * @request GET:/service/sonarr
   * @secure
   */
  sonarrList = (params: RequestParams = {}) =>
    this.http.request<SonarrSettings[], any>({
      path: `/service/sonarr`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a Sonarr server's quality profile and root folder details in a JSON object.
   *
   * @tags service
   * @name SonarrDetail
   * @summary Get Sonarr server quality profiles and root folders
   * @request GET:/service/sonarr/{sonarrId}
   * @secure
   */
  sonarrDetail = (sonarrId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        server?: SonarrSettings;
        profiles?: ServiceProfile;
      },
      any
    >({
      path: `/service/sonarr/${sonarrId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of series returned by searching for the name in Sonarr.
   *
   * @tags service
   * @name SonarrLookupDetail
   * @summary Get series from Sonarr
   * @request GET:/service/sonarr/lookup/{tmdbId}
   * @secure
   */
  sonarrLookupDetail = (tmdbId: number, params: RequestParams = {}) =>
    this.http.request<SonarrSeries[], any>({
      path: `/service/sonarr/lookup/${tmdbId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
