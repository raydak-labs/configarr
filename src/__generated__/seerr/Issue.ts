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
import { Issue, PageInfo } from "./data-contracts";

export class Issue<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a list of issues in JSON format.
   *
   * @tags issue
   * @name IssueList
   * @summary Get all issues
   * @request GET:/issue
   * @secure
   */
  issueList = (
    query?: {
      /** @example 20 */
      take?: number | null;
      /** @example 0 */
      skip?: number | null;
      /** @default "added" */
      sort?: "added" | "modified";
      /** @default "open" */
      filter?: "all" | "open" | "resolved";
      /** @example 1 */
      requestedBy?: number | null;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        pageInfo?: PageInfo;
        results?: Issue[];
      },
      any
    >({
      path: `/issue`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Creates a new issue
   *
   * @tags issue
   * @name IssueCreate
   * @summary Create new issue
   * @request POST:/issue
   * @secure
   */
  issueCreate = (
    data: {
      issueType?: number;
      message?: string;
      mediaId?: number;
      userId?: number | null;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<Issue, any>({
      path: `/issue`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns the number of open and closed issues, as well as the number of issues of each type.
   *
   * @tags issue
   * @name CountList
   * @summary Gets issue counts
   * @request GET:/issue/count
   * @secure
   */
  countList = (params: RequestParams = {}) =>
    this.http.request<
      {
        total?: number;
        video?: number;
        audio?: number;
        subtitles?: number;
        others?: number;
        open?: number;
        closed?: number;
      },
      any
    >({
      path: `/issue/count`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a single issue in JSON format.
   *
   * @tags issue
   * @name IssueDetail
   * @summary Get issue
   * @request GET:/issue/{issueId}
   * @secure
   */
  issueDetail = (issueId: number, params: RequestParams = {}) =>
    this.http.request<Issue, any>({
      path: `/issue/${issueId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Removes an issue. If the user has the `MANAGE_ISSUES` permission, any issue can be removed. Otherwise, only a users own issues can be removed.
   *
   * @tags issue
   * @name IssueDelete
   * @summary Delete issue
   * @request DELETE:/issue/{issueId}
   * @secure
   */
  issueDelete = (issueId: string, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/issue/${issueId}`,
      method: "DELETE",
      secure: true,
      ...params,
    });
  /**
   * @description Creates a comment and returns associated issue in JSON format.
   *
   * @tags issue
   * @name CommentCreate
   * @summary Create a comment
   * @request POST:/issue/{issueId}/comment
   * @secure
   */
  commentCreate = (
    issueId: number,
    data: {
      message: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<Issue, any>({
      path: `/issue/${issueId}/comment`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Updates an issue's status to approved or declined. Also returns the issue in a JSON object. Requires the `MANAGE_ISSUES` permission or `ADMIN`.
   *
   * @tags issue
   * @name IssueCreate2
   * @summary Update an issue's status
   * @request POST:/issue/{issueId}/{status}
   * @originalName issueCreate
   * @duplicate
   * @secure
   */
  issueCreate2 = (issueId: string, status: "open" | "resolved", params: RequestParams = {}) =>
    this.http.request<Issue, any>({
      path: `/issue/${issueId}/${status}`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
}
