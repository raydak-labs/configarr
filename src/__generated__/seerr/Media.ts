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
import { MediaInfo, PageInfo, User } from "./data-contracts";

export class Media<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns all media (can be filtered and limited) in a JSON object.
   *
   * @tags media
   * @name MediaList
   * @summary Get media
   * @request GET:/media
   * @secure
   */
  mediaList = (
    query?: {
      /** @example 20 */
      take?: number | null;
      /** @example 0 */
      skip?: number | null;
      filter?: "all" | "available" | "partial" | "allavailable" | "processing" | "pending" | "deleted" | null;
      /** @default "added" */
      sort?: "added" | "modified" | "mediaAdded";
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        pageInfo?: PageInfo;
        results?: MediaInfo[];
      },
      any
    >({
      path: `/media`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Removes a media item. The `MANAGE_REQUESTS` permission is required to perform this action.
   *
   * @tags media
   * @name MediaDelete
   * @summary Delete media item
   * @request DELETE:/media/{mediaId}
   * @secure
   */
  mediaDelete = (mediaId: string, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/media/${mediaId}`,
      method: "DELETE",
      secure: true,
      ...params,
    });
  /**
   * @description Removes a media file from radarr/sonarr. The `ADMIN` permission is required to perform this action.
   *
   * @tags media
   * @name FileDelete
   * @summary Delete media file
   * @request DELETE:/media/{mediaId}/file
   * @secure
   */
  fileDelete = (
    mediaId: string,
    query?: {
      /**
       * Whether to remove from 4K service instance (true) or regular service instance (false)
       * @example false
       */
      is4k?: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/media/${mediaId}/file`,
      method: "DELETE",
      query: query,
      secure: true,
      ...params,
    });
  /**
   * @description Updates a media item's status and returns the media in JSON format
   *
   * @tags media
   * @name MediaCreate
   * @summary Update media status
   * @request POST:/media/{mediaId}/{status}
   * @secure
   */
  mediaCreate = (
    mediaId: string,
    status: "available" | "partial" | "processing" | "pending" | "unknown" | "deleted",
    data: {
      /**
       * When true, updates the 4K status field (status4k).
       * When false or not provided, updates the regular status field (status).
       * This applies to all status values (available, partial, processing, pending, unknown).
       * @example false
       */
      is4k?: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<MediaInfo, any>({
      path: `/media/${mediaId}/${status}`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns play count, play duration, and users who have watched the media. Requires the `ADMIN` permission.
   *
   * @tags media
   * @name WatchDataList
   * @summary Get watch data
   * @request GET:/media/{mediaId}/watch_data
   * @secure
   */
  watchDataList = (mediaId: string, params: RequestParams = {}) =>
    this.http.request<
      {
        data?: {
          playCount7Days?: number;
          playCount30Days?: number;
          playCount?: number;
          users?: User[];
        };
        data4k?: {
          playCount7Days?: number;
          playCount30Days?: number;
          playCount?: number;
          users?: User[];
        };
      },
      any
    >({
      path: `/media/${mediaId}/watch_data`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
