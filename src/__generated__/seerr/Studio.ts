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
import { ProductionCompany } from "./data-contracts";

export class Studio<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns movie studio details in a JSON object.
   *
   * @tags tmdb
   * @name StudioDetail
   * @summary Get movie studio details
   * @request GET:/studio/{studioId}
   * @secure
   */
  studioDetail = (studioId: number, params: RequestParams = {}) =>
    this.http.request<ProductionCompany, any>({
      path: `/studio/${studioId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
