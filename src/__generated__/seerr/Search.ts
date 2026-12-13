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
import { Company, Keyword, MovieResult, PersonResult, TvResult } from "./data-contracts";

export class Search<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of movies, TV shows, or people a JSON object.
   *
   * @tags search
   * @name SearchList
   * @summary Search for movies, TV shows, or people
   * @request GET:/search
   * @secure
   */
  searchList = (
    query: {
      /** @example "Mulan" */
      query: string;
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
        results?: (MovieResult | TvResult | PersonResult)[];
      },
      any
    >({
      path: `/search`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of TMDB keywords matching the search query
   *
   * @tags search
   * @name KeywordList
   * @summary Search for keywords
   * @request GET:/search/keyword
   * @secure
   */
  keywordList = (
    query: {
      /** @example "christmas" */
      query: string;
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
        /** @example 1 */
        page?: number;
        /** @example 20 */
        totalPages?: number;
        /** @example 200 */
        totalResults?: number;
        results?: Keyword[];
      },
      any
    >({
      path: `/search/keyword`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of TMDB companies matching the search query. (Will not return origin country)
   *
   * @tags search
   * @name CompanyList
   * @summary Search for companies
   * @request GET:/search/company
   * @secure
   */
  companyList = (
    query: {
      /** @example "Disney" */
      query: string;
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
        /** @example 1 */
        page?: number;
        /** @example 20 */
        totalPages?: number;
        /** @example 200 */
        totalResults?: number;
        results?: Company[];
      },
      any
    >({
      path: `/search/company`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
}
