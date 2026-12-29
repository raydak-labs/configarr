import kyDefault, { HTTPError, type Options as KyOptions, type NormalizedOptions } from "ky";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ContentType, HttpClient } from "./ky-client";

vi.mock("ky", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ky")>();
  return {
    ...actual,
    default: {
      create: vi.fn(),
    },
  };
});

vi.mock("./logger", () => ({
  logger: { debug: vi.fn(), error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

vi.mock("./clients/connection", () => ({
  createConnectionErrorParts: vi.fn().mockReturnValue([]),
  selectConnectionErrorDetail: vi.fn().mockReturnValue(undefined),
}));

const makeHTTPError = (status: number, statusText: string, body: string, contentType: string) => {
  const response = new Response(body, { status, statusText, headers: { "Content-Type": contentType } });
  return new HTTPError(response, new Request("http://localhost/test"), {} as NormalizedOptions);
};

describe("HttpClient", () => {
  let mockKyFn: ReturnType<typeof vi.fn>;
  let client: HttpClient;

  beforeEach(() => {
    vi.clearAllMocks();
    mockKyFn = vi.fn();
    vi.mocked(kyDefault.create).mockReturnValue(mockKyFn as any);
    client = new HttpClient({ prefix: "http://localhost:7878" });
  });

  /**
   * Mimics how ky 2.x rejects: the registered `afterResponse` hooks receive an unconsumed clone of the
   * response, afterwards the original response body is consumed before the `HTTPError` is thrown.
   */
  const rejectLikeKy = (error: HTTPError) => {
    mockKyFn.mockImplementationOnce(async (_path: string, options: KyOptions) => {
      for (const hook of options.hooks?.afterResponse ?? []) {
        await hook({
          request: error.request,
          options: {} as NormalizedOptions,
          response: error.response.clone(),
          retryCount: 0,
        });
      }
      await error.response.text();
      throw error;
    });
  };

  describe("JSON error responses", () => {
    test("extracts messages from array response", async () => {
      const error = makeHTTPError(
        400,
        "Bad Request",
        JSON.stringify([{ message: "First error" }, { message: "Second error" }]),
        "application/json",
      );
      rejectLikeKy(error);

      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow("First error, Second error");
    });

    test("extracts errorMessage field from array items", async () => {
      const error = makeHTTPError(422, "Unprocessable Entity", JSON.stringify([{ errorMessage: "Validation failed" }]), "application/json");
      rejectLikeKy(error);

      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow("Validation failed");
    });

    test("falls back to a fixed message when array items have no message fields", async () => {
      const body = JSON.stringify([{ code: 123 }, { code: 456 }]);
      const error = makeHTTPError(400, "Bad Request", body, "application/json");
      rejectLikeKy(error);

      // The payload itself is not part of the message: an error body can carry submitted values back.
      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow("unknown error");
      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.not.toThrow("123");
    });

    test("extracts message from object response", async () => {
      const error = makeHTTPError(401, "Unauthorized", JSON.stringify({ message: "Invalid API key" }), "application/json");
      rejectLikeKy(error);

      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow("Invalid API key");
    });

    test("extracts errorMessage field from object response", async () => {
      const error = makeHTTPError(400, "Bad Request", JSON.stringify({ errorMessage: "Resource not found" }), "application/json");
      rejectLikeKy(error);

      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow("Resource not found");
    });

    test("includes non-JSON body when content-type is application/json", async () => {
      const error = makeHTTPError(409, "Conflict", "NOT NULL constraint failed: DownloadClients.Categories", "application/json");
      rejectLikeKy(error);

      const thrown = await client.request({ path: "/api/test", method: "GET" }).catch((e: Error) => e);
      expect((thrown as Error).message).toContain("409 Conflict");
      expect((thrown as Error).message).toContain("NOT NULL constraint failed: DownloadClients.Categories");
      // ky 2.x consumes the error body before throwing, so the message can only be built from the captured text
      const cause = (thrown as Error).cause as HTTPError;
      expect(cause.response.bodyUsed).toBe(true);
    });
  });

  describe("non-JSON HTTP errors", () => {
    test("includes HTTP status in message for non-JSON responses", async () => {
      const error = makeHTTPError(503, "Service Unavailable", "<html>Down</html>", "text/html");
      rejectLikeKy(error);

      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow("HTTP Error: 503 Service Unavailable");
    });

    test("no trailing punctuation when no additional context", async () => {
      const error = makeHTTPError(404, "Not Found", "Not found", "text/plain");
      rejectLikeKy(error);

      const thrown = await client.request({ path: "/api/test", method: "GET" }).catch((e: Error) => e);
      expect((thrown as Error).message).toBe("HTTP Error: 404 Not Found");
    });
  });

  describe("connection errors", () => {
    test("TypeError produces a user-friendly message", async () => {
      const typeError = new TypeError("fetch failed");
      mockKyFn.mockRejectedValueOnce(typeError);

      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow(/connection issues/i);
    });

    test("TypeError includes cause details when available", async () => {
      const cause = new Error("connect ECONNREFUSED 127.0.0.1:7878");
      const typeError = new TypeError("fetch failed", { cause });
      mockKyFn.mockRejectedValueOnce(typeError);

      await expect(client.request({ path: "/api/test", method: "GET" })).rejects.toThrow(/ECONNREFUSED/);
    });
  });

  describe("redirect handling", () => {
    test("creates the ky instance with redirect error", () => {
      expect(kyDefault.create).toHaveBeenCalledWith(expect.objectContaining({ redirect: "error" }));
    });

    test("forces redirect error per request even when the caller asks to follow", async () => {
      mockKyFn.mockResolvedValueOnce(new Response("{}"));

      const followRedirect: KyOptions = { redirect: "follow" };
      await client.request({ path: "/api/test", method: "GET", ...followRedirect });

      const options = mockKyFn.mock.calls[0]?.[1] as KyOptions;
      expect(options.redirect).toBe("error");
    });
  });

  describe("request bodies", () => {
    test("builds FormData from scalar, repeated, and object fields", async () => {
      mockKyFn.mockResolvedValueOnce(new Response("{}"));

      await client.request({
        path: "/api/test",
        method: "POST",
        type: ContentType.FormData,
        body: { plain: "value", repeated: ["one", "two"], nested: { enabled: true } },
      });

      const options = mockKyFn.mock.calls[0]?.[1] as KyOptions;
      expect(options.json).toBeUndefined();
      const body = options.body as FormData;
      expect(body).toBeInstanceOf(FormData);
      expect(body.get("plain")).toBe("value");
      expect(body.getAll("repeated")).toEqual(["one", "two"]);
      expect(body.get("nested")).toBe('{"enabled":true}');
    });

    test("uses the json option for non-FormData bodies", async () => {
      mockKyFn.mockResolvedValueOnce(new Response("{}"));
      const input = { plain: "value" };

      await client.request({ path: "/api/test", method: "POST", type: ContentType.Json, body: input });

      const options = mockKyFn.mock.calls[0]?.[1] as KyOptions;
      expect(options.json).toEqual(input);
      expect(options.body).toBeUndefined();
    });
  });
});
