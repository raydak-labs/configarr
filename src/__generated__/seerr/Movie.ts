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
import { MovieDetails, MovieResult } from "./data-contracts";

export class Movie<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns full movie details in a JSON object.
   *
   * @tags movies
   * @name MovieDetail
   * @summary Get movie details
   * @request GET:/movie/{movieId}
   * @secure
   */
  movieDetail = (
    movieId: number,
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<MovieDetails, any>({
      path: `/movie/${movieId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns list of recommended movies based on provided movie ID in a JSON object.
   *
   * @tags movies
   * @name RecommendationsList
   * @summary Get recommended movies
   * @request GET:/movie/{movieId}/recommendations
   * @secure
   */
  recommendationsList = (
    movieId: number,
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
        results?: MovieResult[];
      },
      any
    >({
      path: `/movie/${movieId}/recommendations`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns list of similar movies based on the provided movieId in a JSON object.
   *
   * @tags movies
   * @name SimilarList
   * @summary Get similar movies
   * @request GET:/movie/{movieId}/similar
   * @secure
   */
  similarList = (
    movieId: number,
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
        results?: MovieResult[];
      },
      any
    >({
      path: `/movie/${movieId}/similar`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns ratings based on the provided movieId in a JSON object.
   *
   * @tags movies
   * @name RatingsList
   * @summary Get movie ratings
   * @request GET:/movie/{movieId}/ratings
   * @secure
   */
  ratingsList = (movieId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example "Mulan" */
        title?: string;
        /** @example 2020 */
        year?: number;
        /** @example "http://www.rottentomatoes.com/m/mulan_2020/" */
        url?: string;
        /** @example 85 */
        criticsScore?: number;
        criticsRating?: "Rotten" | "Fresh" | "Certified Fresh";
        /** @example 65 */
        audienceScore?: number;
        audienceRating?: "Spilled" | "Upright";
      },
      any
    >({
      path: `/movie/${movieId}/ratings`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns ratings from RottenTomatoes and IMDB based on the provided movieId in a JSON object.
   *
   * @tags movies
   * @name RatingscombinedList
   * @summary Get RT and IMDB movie ratings combined
   * @request GET:/movie/{movieId}/ratingscombined
   * @secure
   */
  ratingscombinedList = (movieId: number, params: RequestParams = {}) =>
    this.http.request<
      {
        rt?: {
          /** @example "Mulan" */
          title?: string;
          /** @example 2020 */
          year?: number;
          /** @example "http://www.rottentomatoes.com/m/mulan_2020/" */
          url?: string;
          /** @example 85 */
          criticsScore?: number;
          criticsRating?: "Rotten" | "Fresh" | "Certified Fresh";
          /** @example 65 */
          audienceScore?: number;
          audienceRating?: "Spilled" | "Upright";
        };
        imdb?: {
          /** @example "I am Legend" */
          title?: string;
          /** @example "https://www.imdb.com/title/tt0480249" */
          url?: string;
          /** @example 6.5 */
          criticsScore?: number;
        };
      },
      any
    >({
      path: `/movie/${movieId}/ratingscombined`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
