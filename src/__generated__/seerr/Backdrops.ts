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

export class Backdrops<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of backdrop image paths in a JSON array.
   *
   * @tags tmdb
   * @name BackdropsList
   * @summary Get backdrops of trending items
   * @request GET:/backdrops
   */
  backdropsList = (params: RequestParams = {}) =>
    this.http.request<string[], any>({
      path: `/backdrops`,
      method: "GET",
      format: "json",
      ...params,
    });
}
