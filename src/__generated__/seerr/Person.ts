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
import { CreditCast, CreditCrew, PersonDetails } from "./data-contracts";

export class Person<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns person details based on provided personId in a JSON object.
   *
   * @tags person
   * @name PersonDetail
   * @summary Get person details
   * @request GET:/person/{personId}
   * @secure
   */
  personDetail = (
    personId: number,
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<PersonDetails, any>({
      path: `/person/${personId}`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns the person's combined credits based on the provided personId in a JSON object.
   *
   * @tags person
   * @name CombinedCreditsList
   * @summary Get combined credits
   * @request GET:/person/{personId}/combined_credits
   * @secure
   */
  combinedCreditsList = (
    personId: number,
    query?: {
      /** @example "en" */
      language?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        cast?: CreditCast[];
        crew?: CreditCrew[];
        id?: number;
      },
      any
    >({
      path: `/person/${personId}/combined_credits`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
}
