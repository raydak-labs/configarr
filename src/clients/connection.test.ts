import { describe, expect, test } from "vitest";
import { createConnectionErrorParts, forceSaveIfDisabled, httpStatus, logConnectionError, selectConnectionErrorDetail } from "./connection";

describe("forceSaveIfDisabled", () => {
  test("skips connection tests only when enable is false", () => {
    expect(forceSaveIfDisabled(false)).toEqual({ forceSave: true });
    expect(forceSaveIfDisabled(true)).toEqual({ forceSave: false });
    expect(forceSaveIfDisabled(undefined)).toEqual({ forceSave: false });
  });
});

describe("connection errors", () => {
  test("selects the structured HTTP detail when no friendly match exists", () => {
    const error = { message: "request failed", response: { status: 500, data: { message: "boom" } } };
    const parts = createConnectionErrorParts(error);

    expect(selectConnectionErrorDetail(parts)).toBe("HTTP 500: boom");
    expect(logConnectionError(error, "SONARR")).toBe("Connection to sonarr API failed: HTTP 500: boom");
  });

  test("names a refused redirect buried in the cause chain", () => {
    const error = new Error("Request failed due to a network error: POST http://localhost/api", {
      cause: new TypeError("fetch failed", { cause: new Error("unexpected redirect") }),
    });
    const parts = createConnectionErrorParts(error);

    expect(selectConnectionErrorDetail(parts)).toBe(
      "Server returned a redirect, which is refused - check the URL scheme/host and any reverse-proxy redirects",
    );
    expect(logConnectionError(error, "SONARR")).toContain("Server returned a redirect");
  });
});

describe("httpStatus", () => {
  test("reads the status from the wrapped HTTPError cause", () => {
    const error = new Error("Forbidden", { cause: { response: { status: 403 } } });

    expect(httpStatus(error)).toBe(403);
  });

  test("is undefined when no status is present, even on a cyclic cause chain", () => {
    const error = new Error("boom") as Error & { cause?: unknown };
    error.cause = error;

    expect(httpStatus(error)).toBeUndefined();
  });
});
