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
import { CertificationResponse } from "./data-contracts";

export class Certifications<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns list of movie certifications from TMDB.
   *
   * @tags other
   * @name MovieList
   * @summary Get movie certifications
   * @request GET:/certifications/movie
   * @secure
   */
  movieList = (params: RequestParams = {}) =>
    this.http.request<
      CertificationResponse,
      {
        /** @example 500 */
        status?: number;
        /** @example "Unable to retrieve movie certifications." */
        message?: string;
      }
    >({
      path: `/certifications/movie`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns list of TV show certifications from TMDB.
   *
   * @tags other
   * @name GetCertifications
   * @summary Get TV certifications
   * @request GET:/certifications/tv
   * @secure
   */
  getCertifications = (params: RequestParams = {}) =>
    this.http.request<
      CertificationResponse,
      {
        /** @example 500 */
        status?: number;
        /** @example "Unable to retrieve TV certifications." */
        message?: string;
      }
    >({
      path: `/certifications/tv`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
