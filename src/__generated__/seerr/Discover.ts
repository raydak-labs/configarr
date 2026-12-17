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
import { Genre, MovieResult, Network, PersonResult, ProductionCompany, SpokenLanguage, TvResult } from "./data-contracts";

export class Discover<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of movies in a JSON object.
   *
   * @tags search
   * @name MoviesList
   * @summary Discover movies
   * @request GET:/discover/movies
   * @secure
   */
  moviesList = (
    query?: {
      /**
       * @default 1
       * @example 1
       */
      page?: number;
      /** @example "en" */
      language?: string;
      /** @example 18 */
      genre?: string;
      /** @example 1 */
      studio?: number;
      /** @example "1,2" */
      keywords?: string;
      /**
       * Comma-separated list of keyword IDs to exclude from results
       * @example "3,4"
       */
      excludeKeywords?: string;
      /** @example "popularity.desc" */
      sortBy?: string;
      /** @example "2022-01-01" */
      primaryReleaseDateGte?: string;
      /** @example "2023-01-01" */
      primaryReleaseDateLte?: string;
      /** @example 60 */
      withRuntimeGte?: number;
      /** @example 120 */
      withRuntimeLte?: number;
      /** @example 7 */
      voteAverageGte?: number;
      /** @example 10 */
      voteAverageLte?: number;
      /** @example 7 */
      voteCountGte?: number;
      /** @example 10 */
      voteCountLte?: number;
      /** @example "US" */
      watchRegion?: string;
      /** @example "8|9" */
      watchProviders?: string;
      /**
       * Exact certification to filter by (used when certificationMode is 'exact')
       * @example "PG-13"
       */
      certification?: string;
      /**
       * Minimum certification to filter by (used when certificationMode is 'range')
       * @example "G"
       */
      certificationGte?: string;
      /**
       * Maximum certification to filter by (used when certificationMode is 'range')
       * @example "PG-13"
       */
      certificationLte?: string;
      /**
       * Country code for the certification system (e.g., US, GB, CA)
       * @example "US"
       */
      certificationCountry?: string;
      /**
       * Determines whether to use exact certification matching or a certification range (internal use only, not sent to TMDB API)
       * @example "exact"
       */
      certificationMode?: "exact" | "range";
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
      path: `/discover/movies`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of movies based on the provided genre ID in a JSON object.
   *
   * @tags search
   * @name MoviesGenreDetail
   * @summary Discover movies by genre
   * @request GET:/discover/movies/genre/{genreId}
   * @secure
   */
  moviesGenreDetail = (
    genreId: string,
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
        genre?: Genre;
        results?: MovieResult[];
      },
      any
    >({
      path: `/discover/movies/genre/${genreId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of movies based on the provided ISO 639-1 language code in a JSON object.
   *
   * @tags search
   * @name MoviesLanguageDetail
   * @summary Discover movies by original language
   * @request GET:/discover/movies/language/{language}
   * @secure
   */
  moviesLanguageDetail = (
    language: string,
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
        language?: SpokenLanguage;
        results?: MovieResult[];
      },
      any
    >({
      path: `/discover/movies/language/${language}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of movies based on the provided studio ID in a JSON object.
   *
   * @tags search
   * @name MoviesStudioDetail
   * @summary Discover movies by studio
   * @request GET:/discover/movies/studio/{studioId}
   * @secure
   */
  moviesStudioDetail = (
    studioId: string,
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
        studio?: ProductionCompany;
        results?: MovieResult[];
      },
      any
    >({
      path: `/discover/movies/studio/${studioId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of movies in a JSON object.
   *
   * @tags search
   * @name MoviesUpcomingList
   * @summary Upcoming movies
   * @request GET:/discover/movies/upcoming
   * @secure
   */
  moviesUpcomingList = (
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
      path: `/discover/movies/upcoming`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of TV shows in a JSON object.
   *
   * @tags search
   * @name GetDiscover
   * @summary Discover TV shows
   * @request GET:/discover/tv
   * @secure
   */
  getDiscover = (
    query?: {
      /**
       * @default 1
       * @example 1
       */
      page?: number;
      /** @example "en" */
      language?: string;
      /** @example 18 */
      genre?: string;
      /** @example 1 */
      network?: number;
      /** @example "1,2" */
      keywords?: string;
      /**
       * Comma-separated list of keyword IDs to exclude from results
       * @example "3,4"
       */
      excludeKeywords?: string;
      /** @example "popularity.desc" */
      sortBy?: string;
      /** @example "2022-01-01" */
      firstAirDateGte?: string;
      /** @example "2023-01-01" */
      firstAirDateLte?: string;
      /** @example 60 */
      withRuntimeGte?: number;
      /** @example 120 */
      withRuntimeLte?: number;
      /** @example 7 */
      voteAverageGte?: number;
      /** @example 10 */
      voteAverageLte?: number;
      /** @example 7 */
      voteCountGte?: number;
      /** @example 10 */
      voteCountLte?: number;
      /** @example "US" */
      watchRegion?: string;
      /** @example "8|9" */
      watchProviders?: string;
      /** @example "3|4" */
      status?: string;
      /**
       * Exact certification to filter by (used when certificationMode is 'exact')
       * @example "TV-14"
       */
      certification?: string;
      /**
       * Minimum certification to filter by (used when certificationMode is 'range')
       * @example "TV-PG"
       */
      certificationGte?: string;
      /**
       * Maximum certification to filter by (used when certificationMode is 'range')
       * @example "TV-MA"
       */
      certificationLte?: string;
      /**
       * Country code for the certification system (e.g., US, GB, CA)
       * @example "US"
       */
      certificationCountry?: string;
      /**
       * Determines whether to use exact certification matching or a certification range (internal use only, not sent to TMDB API)
       * @example "exact"
       */
      certificationMode?: "exact" | "range";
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
      path: `/discover/tv`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of TV shows based on the provided ISO 639-1 language code in a JSON object.
   *
   * @tags search
   * @name TvLanguageDetail
   * @summary Discover TV shows by original language
   * @request GET:/discover/tv/language/{language}
   * @secure
   */
  tvLanguageDetail = (
    language: string,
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
        language?: SpokenLanguage;
        results?: TvResult[];
      },
      any
    >({
      path: `/discover/tv/language/${language}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of TV shows based on the provided genre ID in a JSON object.
   *
   * @tags search
   * @name TvGenreDetail
   * @summary Discover TV shows by genre
   * @request GET:/discover/tv/genre/{genreId}
   * @secure
   */
  tvGenreDetail = (
    genreId: string,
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
        genre?: Genre;
        results?: TvResult[];
      },
      any
    >({
      path: `/discover/tv/genre/${genreId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of TV shows based on the provided network ID in a JSON object.
   *
   * @tags search
   * @name TvNetworkDetail
   * @summary Discover TV shows by network
   * @request GET:/discover/tv/network/{networkId}
   * @secure
   */
  tvNetworkDetail = (
    networkId: string,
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
        network?: Network;
        results?: TvResult[];
      },
      any
    >({
      path: `/discover/tv/network/${networkId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of upcoming TV shows in a JSON object.
   *
   * @tags search
   * @name TvUpcomingList
   * @summary Discover Upcoming TV shows
   * @request GET:/discover/tv/upcoming
   * @secure
   */
  tvUpcomingList = (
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
      path: `/discover/tv/upcoming`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of movies and TV shows in a JSON object.
   *
   * @tags search
   * @name TrendingList
   * @summary Trending movies and TV
   * @request GET:/discover/trending
   * @secure
   */
  trendingList = (
    query?: {
      /**
       * @default 1
       * @example 1
       */
      page?: number;
      /** @example "en" */
      language?: string;
      /** @default "all" */
      mediaType?: "all" | "movie" | "tv";
      /** @default "day" */
      timeWindow?: "day" | "week";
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
      path: `/discover/trending`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns list of movies based on the provided keyword ID a JSON object.
   *
   * @tags search
   * @name KeywordMoviesList
   * @summary Get movies from keyword
   * @request GET:/discover/keyword/{keywordId}/movies
   * @secure
   */
  keywordMoviesList = (
    keywordId: number,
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
      path: `/discover/keyword/${keywordId}/movies`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of genres with backdrops attached
   *
   * @tags search
   * @name GenresliderMovieList
   * @summary Get genre slider data for movies
   * @request GET:/discover/genreslider/movie
   * @secure
   */
  genresliderMovieList = (
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example 1 */
        id?: number;
        backdrops?: string[];
        /** @example "Genre Name" */
        name?: string;
      }[],
      any
    >({
      path: `/discover/genreslider/movie`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a list of genres with backdrops attached
   *
   * @tags search
   * @name GenresliderTvList
   * @summary Get genre slider data for TV series
   * @request GET:/discover/genreslider/tv
   * @secure
   */
  genresliderTvList = (
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        /** @example 1 */
        id?: number;
        backdrops?: string[];
        /** @example "Genre Name" */
        name?: string;
      }[],
      any
    >({
      path: `/discover/genreslider/tv`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * No description
   *
   * @tags search
   * @name WatchlistList
   * @summary Get the Plex watchlist.
   * @request GET:/discover/watchlist
   * @secure
   */
  watchlistList = (
    query?: {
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
        page?: number;
        totalPages?: number;
        totalResults?: number;
        results?: {
          /** @example 1 */
          tmdbId?: number;
          ratingKey?: string;
          type?: string;
          title?: string;
        }[];
      },
      any
    >({
      path: `/discover/watchlist`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
}
