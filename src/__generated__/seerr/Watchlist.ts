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
import { Watchlist, WatchlistRequest } from "./data-contracts";

export class Watchlist<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * No description
   *
   * @tags watchlist
   * @name WatchlistCreate
   * @summary Add media to watchlist
   * @request POST:/watchlist
   * @secure
   */
  watchlistCreate = (data: WatchlistRequest, params: RequestParams = {}) =>
    this.http.request<Watchlist, any>({
      path: `/watchlist`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Removes a watchlist item.
   *
   * @tags watchlist
   * @name WatchlistDelete
   * @summary Delete watchlist item
   * @request DELETE:/watchlist/{tmdbId}
   * @secure
   */
  watchlistDelete = (
    tmdbId: string,
    query: {
      mediaType: "movie" | "tv";
    },
    params: RequestParams = {},
  ) =>
    this.http.request<void, any>({
      path: `/watchlist/${tmdbId}`,
      method: "DELETE",
      query: query,
      secure: true,
      ...params,
    });
}
