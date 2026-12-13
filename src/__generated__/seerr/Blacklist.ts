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

export class Blacklist<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description **DEPRECATED**: Use `/blocklist` instead. This endpoint will be deprecated soon.
   *
   * @tags blocklist
   * @name BlacklistList
   * @summary Returns blocklisted items
   * @request GET:/blacklist
   * @deprecated
   * @secure
   */
  blacklistList = (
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
      path: `/blacklist`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description **DEPRECATED**: Use `/blocklist` instead. This endpoint will be deprecated soon.
   *
   * @tags blocklist
   * @name BlacklistCreate
   * @summary Add media to blocklist
   * @request POST:/blacklist
   * @deprecated
   * @secure
   */
  blacklistCreate = (data: Blocklist, params: RequestParams = {}) =>
    this.http.request<void, void>({
      path: `/blacklist`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      ...params,
    });
  /**
   * @description **DEPRECATED**: Use `/blocklist/{tmdbId}` instead. This endpoint will be deprecated soon.
   *
   * @tags blocklist
   * @name BlacklistDetail
   * @summary Get media from blocklist
   * @request GET:/blacklist/{tmdbId}
   * @deprecated
   * @secure
   */
  blacklistDetail = (
    tmdbId: string,
    query: {
      mediaType: "movie" | "tv";
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/blacklist/${tmdbId}`,
      method: "GET",
      query: query,
      secure: true,
      ...params,
    });
  /**
   * @description **DEPRECATED**: Use `/blocklist/{tmdbId}` instead. This endpoint will be deprecated soon.
   *
   * @tags blocklist
   * @name BlacklistDelete
   * @summary Remove media from blocklist
   * @request DELETE:/blacklist/{tmdbId}
   * @deprecated
   * @secure
   */
  blacklistDelete = (
    tmdbId: string,
    query: {
      mediaType: "movie" | "tv";
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/blacklist/${tmdbId}`,
      method: "DELETE",
      query: query,
      secure: true,
      ...params,
    });
}
