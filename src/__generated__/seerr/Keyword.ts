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
import { Keyword } from "./data-contracts";

export class Keyword<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a single keyword in JSON format.
   *
   * @tags other
   * @name KeywordDetail
   * @summary Get keyword
   * @request GET:/keyword/{keywordId}
   * @secure
   */
  keywordDetail = (keywordId: number, params: RequestParams = {}) =>
    this.http.request<
      Keyword | null,
      {
        /** @example "Unable to retrieve keyword data." */
        message?: string;
      }
    >({
      path: `/keyword/${keywordId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
