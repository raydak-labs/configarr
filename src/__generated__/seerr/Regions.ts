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

export class Regions<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of regions in a JSON object.
   *
   * @tags tmdb
   * @name RegionsList
   * @summary Regions supported by TMDB
   * @request GET:/regions
   * @secure
   */
  regionsList = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example "US" */
        iso_3166_1?: string;
        /** @example "United States of America" */
        english_name?: string;
      }[],
      any
    >({
      path: `/regions`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
