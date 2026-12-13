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
import { WatchProviderDetails, WatchProviderRegion } from "./data-contracts";

export class Watchproviders<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of all available watch provider regions.
   *
   * @tags other
   * @name RegionsList
   * @summary Get watch provider regions
   * @request GET:/watchproviders/regions
   * @secure
   */
  regionsList = (params: RequestParams = {}) =>
    this.http.request<WatchProviderRegion[], any>({
      path: `/watchproviders/regions`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of all available watch providers for movies.
   *
   * @tags other
   * @name MoviesList
   * @summary Get watch provider movies
   * @request GET:/watchproviders/movies
   * @secure
   */
  moviesList = (
    query: {
      /** @example "US" */
      watchRegion: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<WatchProviderDetails[], any>({
      path: `/watchproviders/movies`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of all available watch providers for series.
   *
   * @tags other
   * @name GetWatchproviders
   * @summary Get watch provider series
   * @request GET:/watchproviders/tv
   * @secure
   */
  getWatchproviders = (
    query: {
      /** @example "US" */
      watchRegion: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<WatchProviderDetails[], any>({
      path: `/watchproviders/tv`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
}
