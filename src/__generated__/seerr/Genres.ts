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

export class Genres<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of genres in a JSON array.
   *
   * @tags tmdb
   * @name MovieList
   * @summary Get list of official TMDB movie genres
   * @request GET:/genres/movie
   * @secure
   */
  movieList = (
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example 10751 */
        id?: number;
        /** @example "Family" */
        name?: string;
      }[],
      any
    >({
      path: `/genres/movie`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of genres in a JSON array.
   *
   * @tags tmdb
   * @name GetGenres
   * @summary Get list of official TMDB movie genres
   * @request GET:/genres/tv
   * @secure
   */
  getGenres = (
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example 18 */
        id?: number;
        /** @example "Drama" */
        name?: string;
      }[],
      any
    >({
      path: `/genres/tv`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
}
