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
import { Blocklist, PageInfo, User } from "./data-contracts";

export class Blocklist<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns list of all blocklisted media
   *
   * @tags blocklist
   * @name BlocklistList
   * @summary Returns blocklisted items
   * @request GET:/blocklist
   * @secure
   */
  blocklistList = (
    query?: {
      /** @example 25 */
      take?: number | null;
      /** @example 0 */
      skip?: number | null;
      /** @example "dune" */
      search?: string | null;
      /** @default "manual" */
      filter?: "all" | "manual" | "blocklistedTags";
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        pageInfo?: PageInfo;
        results?: {
          user?: User;
          /** @example "2024-04-21T01:55:44.000Z" */
          createdAt?: string;
          /** @example 1 */
          id?: number;
          /** @example "movie" */
          mediaType?: string;
          /** @example "Dune" */
          title?: string;
          /** @example 438631 */
          tmdbId?: number;
        }[];
      },
      any
    >({
      path: `/blocklist`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * No description
   *
   * @tags blocklist
   * @name BlocklistCreate
   * @summary Add media to blocklist
   * @request POST:/blocklist
   * @secure
   */
  blocklistCreate = (data: Blocklist, params: RequestParams = {}) =>
    this.http.request<void, void>({
      path: `/blocklist`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * No description
   *
   * @tags blocklist
   * @name BlocklistDetail
   * @summary Get media from blocklist
   * @request GET:/blocklist/{tmdbId}
   * @secure
   */
  blocklistDetail = (
    tmdbId: string,
    query: {
      mediaType: "movie" | "tv";
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/blocklist/${tmdbId}`,
      method: "GET",
      query: query,
      secure: true,
      ...params,
    });
  /**
   * No description
   *
   * @tags blocklist
   * @name BlocklistDelete
   * @summary Remove media from blocklist
   * @request DELETE:/blocklist/{tmdbId}
   * @secure
   */
  blocklistDelete = (
    tmdbId: string,
    query: {
      mediaType: "movie" | "tv";
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/blocklist/${tmdbId}`,
      method: "DELETE",
      query: query,
      secure: true,
      ...params,
    });
  /**
   * @description Adds all movies in a collection to the blocklist
   *
   * @tags blocklist
   * @name CollectionCreate
   * @summary Add collection to blocklist
   * @request POST:/blocklist/collection/{collectionId}
   * @secure
   */
  collectionCreate = (collectionId: string, data?: object, params: RequestParams = {}) =>
    this.http.request<void, void>({
      path: `/blocklist/collection/${collectionId}`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description Removes all movies in a collection from the blocklist
   *
   * @tags blocklist
   * @name CollectionDelete
   * @summary Remove collection from blocklist
   * @request DELETE:/blocklist/collection/{collectionId}
   * @secure
   */
  collectionDelete = (collectionId: string, params: RequestParams = {}) =>
    this.http.request<void, void>({
      path: `/blocklist/collection/${collectionId}`,
      method: "DELETE",
      secure: true,
      ...params,
    });
}
