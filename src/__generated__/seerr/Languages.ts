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

export class Languages<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of languages in a JSON object.
   *
   * @tags tmdb
   * @name LanguagesList
   * @summary Languages supported by TMDB
   * @request GET:/languages
   * @secure
   */
  languagesList = (params: RequestParams = {}) =>
    this.http.request<
      {
        /** @example "en" */
        iso_639_1?: string;
        /** @example "English" */
        english_name?: string;
        /** @example "English" */
        name?: string;
      }[],
      any
    >({
      path: `/languages`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
}
