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

import { ContentType, HttpClient, RequestParams } from "./../../ky-client";
import { OverrideRule } from "./data-contracts";

export class OverrideRule<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of all override rules with their conditions and settings
   *
   * @tags overriderule
   * @name OverrideRuleList
   * @summary Get override rules
   * @request GET:/overrideRule
   * @secure
   */
  overrideRuleList = (params: RequestParams = {}) =>
    this.http.request<OverrideRule[], any>({
      path: `/overrideRule`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Creates a new Override Rule from the request body.
   *
   * @tags overriderule
   * @name OverrideRuleCreate
   * @summary Create override rule
   * @request POST:/overrideRule
   * @secure
   */
  overrideRuleCreate = (params: RequestParams = {}) =>
    this.http.request<OverrideRule[], any>({
      path: `/overrideRule`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates an Override Rule from the request body.
   *
   * @tags overriderule
   * @name OverrideRuleUpdate
   * @summary Update override rule
   * @request PUT:/overrideRule/{ruleId}
   * @secure
   */
  overrideRuleUpdate = (ruleId: number, params: RequestParams = {}) =>
    this.http.request<OverrideRule[], any>({
      path: `/overrideRule/${ruleId}`,
      method: "PUT",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Deletes the override rule with the provided ruleId.
   *
   * @tags overriderule
   * @name OverrideRuleDelete
   * @summary Delete override rule by ID
   * @request DELETE:/overrideRule/{ruleId}
   * @secure
   */
  overrideRuleDelete = (ruleId: number, params: RequestParams = {}) =>
    this.http.request<OverrideRule, any>({
      path: `/overrideRule/${ruleId}`,
      method: "DELETE",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Processes an advanced override rule request.
   *
   * @tags overriderule
   * @name AdvancedRequestCreate
   * @summary Advanced override rule request
   * @request POST:/overrideRule/advancedRequest
   * @secure
   */
  advancedRequestCreate = (
    data: {
      mediaType: string;
      /** @example 1 */
      tmdbId: number;
      /** @example false */
      is4k?: boolean;
      requestId?: number | null;
      requestUser?: number | null;
      tags?: number[] | null;
      serviceId?: number | null;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        rootFolder?: string | null;
        profileId?: number | null;
        tags?: number[] | null;
      },
      void
    >({
      path: `/overrideRule/advancedRequest`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
}
