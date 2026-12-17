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
import { IssueComment } from "./data-contracts";

export class IssueComment<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns a single issue comment in JSON format.
   *
   * @tags issue
   * @name IssueCommentDetail
   * @summary Get issue comment
   * @request GET:/issueComment/{commentId}
   * @secure
   */
  issueCommentDetail = (commentId: string, params: RequestParams = {}) =>
    this.http.request<IssueComment, any>({
      path: `/issueComment/${commentId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates and returns a single issue comment in JSON format.
   *
   * @tags issue
   * @name IssueCommentUpdate
   * @summary Update issue comment
   * @request PUT:/issueComment/{commentId}
   * @secure
   */
  issueCommentUpdate = (
    commentId: string,
    data: {
      message?: string;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<IssueComment, any>({
      path: `/issueComment/${commentId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Deletes an issue comment. Only users with `MANAGE_ISSUES` or the user who created the comment can perform this action.
   *
   * @tags issue
   * @name IssueCommentDelete
   * @summary Delete issue comment
   * @request DELETE:/issueComment/{commentId}
   * @secure
   */
  issueCommentDelete = (commentId: string, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/issueComment/${commentId}`,
      method: "DELETE",
      secure: true,
      ...params,
    });
}
