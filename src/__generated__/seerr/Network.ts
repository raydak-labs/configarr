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

export class Network<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns TV network details in a JSON object.
   *
   * @tags tmdb
   * @name NetworkDetail
   * @summary Get TV network details
   * @request GET:/network/{networkId}
   * @secure
   */
  networkDetail = (networkId: number, params: RequestParams = {}) =>
    this.http.request<ProductionCompany, any>({
      path: `/network/${networkId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
