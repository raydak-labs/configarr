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
import { Collection } from "./data-contracts";

export class Collection<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns full collection details in a JSON object.
   *
   * @tags collection
   * @name CollectionDetail
   * @summary Get collection details
   * @request GET:/collection/{collectionId}
   * @secure
   */
  collectionDetail = (
    collectionId: number,
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<Collection, any>({
      path: `/collection/${collectionId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
}
