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
import { MediaRequest, PageInfo } from "./data-contracts";

export class Request<SecurityDataType = unknown> {
  http: HttpClient<SecurityDataType>;

  constructor(http: HttpClient<SecurityDataType>) {
    this.http = http;
  }

  /**
   * @description Returns all requests if the user has the `ADMIN` or `MANAGE_REQUESTS` permissions. Otherwise, only the logged-in user's requests are returned. If the `requestedBy` parameter is specified, only requests from that particular user ID will be returned.
   *
   * @tags request
   * @name RequestList
   * @summary Get all requests
   * @request GET:/request
   * @secure
   */
  requestList = (
    query?: {
      /** @example 20 */
      take?: number | null;
      /** @example 0 */
      skip?: number | null;
      filter?: "all" | "approved" | "available" | "pending" | "processing" | "unavailable" | "failed" | "deleted" | "completed" | null;
      /** @default "added" */
      sort?: "added" | "modified";
      /** @default "desc" */
      sortDirection?: "asc" | "desc" | null;
      /** @example 1 */
      requestedBy?: number | null;
      /** @default "all" */
      mediaType?: "movie" | "tv" | "all" | null;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<
      {
        pageInfo?: PageInfo;
        results?: MediaRequest[];
      },
      any
    >({
      path: `/request`,
      method: "GET",
      query: query,
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Creates a new request with the provided media ID and type. The `REQUEST` permission is required. If the user has the `ADMIN` or `AUTO_APPROVE` permissions, their request will be auomatically approved.
   *
   * @tags request
   * @name RequestCreate
   * @summary Create new request
   * @request POST:/request
   * @secure
   */
  requestCreate = (
    data: {
      /** @example "movie" */
      mediaType: "movie" | "tv";
      /** @example 123 */
      mediaId: number;
      /** @example 123 */
      tvdbId?: number;
      seasons?: number[] | "all";
      /** @example false */
      is4k?: boolean;
      serverId?: number;
      profileId?: number;
      rootFolder?: string;
      languageProfileId?: number;
      userId?: number | null;
      /**
       * If true, this request will not count against the user's quota. Requires MANAGE_REQUESTS permission.
       * @example false
       */
      ignoreQuota?: boolean;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<MediaRequest, any>({
      path: `/request`,
      method: "POST",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Returns the number of requests by status including pending, approved, available, and completed requests.
   *
   * @tags request
   * @name CountList
   * @summary Gets request counts
   * @request GET:/request/count
   * @secure
   */
  countList = (params: RequestParams = {}) =>
    this.http.request<
      {
        total?: number;
        movie?: number;
        tv?: number;
        pending?: number;
        approved?: number;
        declined?: number;
        processing?: number;
        available?: number;
        completed?: number;
      },
      any
    >({
      path: `/request/count`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Returns a specific MediaRequest in a JSON object.
   *
   * @tags request
   * @name RequestDetail
   * @summary Get MediaRequest
   * @request GET:/request/{requestId}
   * @secure
   */
  requestDetail = (requestId: string, params: RequestParams = {}) =>
    this.http.request<MediaRequest, any>({
      path: `/request/${requestId}`,
      method: "GET",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates a specific media request and returns the request in a JSON object. Requires the `MANAGE_REQUESTS` permission.
   *
   * @tags request
   * @name RequestUpdate
   * @summary Update MediaRequest
   * @request PUT:/request/{requestId}
   * @secure
   */
  requestUpdate = (
    requestId: string,
    data: {
      mediaType: "movie" | "tv";
      seasons?: number[];
      /** @example false */
      is4k?: boolean;
      serverId?: number;
      profileId?: number;
      rootFolder?: string;
      languageProfileId?: number;
      userId?: number | null;
    },
    params: RequestParams = {},
  ) =>
    this.http.request<MediaRequest, void>({
      path: `/request/${requestId}`,
      method: "PUT",
      body: data,
      secure: true,
      type: ContentType.Json,
      format: "json",
      ...params,
    });
  /**
   * @description Removes a request. If the user has the `MANAGE_REQUESTS` permission, any request can be removed. Otherwise, only pending requests can be removed.
   *
   * @tags request
   * @name RequestDelete
   * @summary Delete request
   * @request DELETE:/request/{requestId}
   * @secure
   */
  requestDelete = (requestId: string, params: RequestParams = {}) =>
    this.http.request<void, any>({
      path: `/request/${requestId}`,
      method: "DELETE",
      secure: true,
      ...params,
    });
  /**
   * @description Retries a request by resending requests to Sonarr or Radarr. Requires the `MANAGE_REQUESTS` permission or `ADMIN`.
   *
   * @tags request
   * @name RetryCreate
   * @summary Retry failed request
   * @request POST:/request/{requestId}/retry
   * @secure
   */
  retryCreate = (requestId: string, params: RequestParams = {}) =>
    this.http.request<MediaRequest, void>({
      path: `/request/${requestId}/retry`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
  /**
   * @description Updates a request's status to approved or declined. Also returns the request in a JSON object. Requires the `MANAGE_REQUESTS` permission or `ADMIN`.
   *
   * @tags request
   * @name RequestCreate2
   * @summary Update a request's status
   * @request POST:/request/{requestId}/{status}
   * @originalName requestCreate
   * @duplicate
   * @secure
   */
  requestCreate2 = (requestId: string, status: "approve" | "decline", params: RequestParams = {}) =>
    this.http.request<MediaRequest, void>({
      path: `/request/${requestId}/${status}`,
      method: "POST",
      secure: true,
      format: "json",
      ...params,
    });
}
