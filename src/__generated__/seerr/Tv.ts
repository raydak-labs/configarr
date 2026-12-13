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
import { Season, TvDetails, TvResult } from "./data-contracts";

export class Tv<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns full TV details in a JSON object.
   *
   * @tags tv
   * @name GetTv
   * @summary Get TV details
   * @request GET:/tv/{tvId}
   * @secure
   */
  getTv = (
    tvId: number,
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<TvDetails, any>({
      path: `/tv/${tvId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns season details with a list of episodes in a JSON object.
   *
   * @tags tv
   * @name SeasonDetail
   * @summary Get season details and episode list
   * @request GET:/tv/{tvId}/season/{seasonNumber}
   * @secure
   */
  seasonDetail = (
    tvId: number,
    seasonNumber: number,
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<Season, any>({
      path: `/tv/${tvId}/season/${seasonNumber}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns list of recommended TV series based on the provided tvId in a JSON object.
   *
   * @tags tv
   * @name RecommendationsList
   * @summary Get recommended TV series
   * @request GET:/tv/{tvId}/recommendations
   * @secure
   */
  recommendationsList = (
    tvId: number,
    query?: {
      /**
       * @default 1
       * @example 1
       */
      page?: number;
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example 1 */
        page?: number;
        /** @example 20 */
        totalPages?: number;
        /** @example 200 */
        totalResults?: number;
        results?: TvResult[];
      },
      any
    >({
      path: `/tv/${tvId}/recommendations`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns list of similar TV series based on the provided tvId in a JSON object.
   *
   * @tags tv
   * @name SimilarList
   * @summary Get similar TV series
   * @request GET:/tv/{tvId}/similar
   * @secure
   */
  similarList = (
    tvId: number,
    query?: {
      /**
       * @default 1
       * @example 1
       */
      page?: number;
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example 1 */
        page?: number;
        /** @example 20 */
        totalPages?: number;
        /** @example 200 */
        totalResults?: number;
        results?: TvResult[];
      },
      any
    >({
      path: `/tv/${tvId}/similar`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns ratings based on provided tvId in a JSON object.
   *
   * @tags tv
   * @name RatingsList
   * @summary Get TV ratings
   * @request GET:/tv/{tvId}/ratings
   * @secure
   */
  ratingsList = (tvId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example "The Boys" */
        title?: string;
        /** @example 2019 */
        year?: number;
        /** @example "http://www.rottentomatoes.com/m/mulan_2020/" */
        url?: string;
        /** @example 85 */
        criticsScore?: number;
        criticsRating?: "Rotten" | "Fresh";
      },
      any
    >({
      path: `/tv/${tvId}/ratings`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
