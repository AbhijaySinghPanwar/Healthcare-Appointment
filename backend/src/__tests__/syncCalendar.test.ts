// Focused unit tests for the Google Calendar error-classification helpers.
// The googleapis/gaxios error shape was verified directly against the installed
// gaxios@6.7.1 type declarations (see comments in syncCalendar.ts) rather than
// assumed: GaxiosError.status (number) carries the HTTP status; GaxiosError.code
// is a Node.js system error code string (e.g. "ECONNRESET"), not the HTTP status.
// These tests use plain object literals shaped like a GaxiosError rather than
// importing the real class, since gaxios is only a transitive dependency here.
import "./setupEnv"; // must run before importing syncCalendar's module graph (see setupEnv.ts)
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { httpStatusOf, isRevokedTokenError } from "../jobs/syncCalendar";

function gaxiosLikeError(opts: { message?: string; status?: number; responseStatus?: number; code?: string }) {
  const err = new Error(opts.message ?? "request failed") as Error & {
    status?: number;
    code?: string;
    response?: { status: number };
  };
  if (opts.status !== undefined) err.status = opts.status;
  if (opts.code !== undefined) err.code = opts.code;
  if (opts.responseStatus !== undefined) err.response = { status: opts.responseStatus };
  return err;
}

describe("httpStatusOf", () => {
  it("reads the HTTP status from .status", () => {
    assert.equal(httpStatusOf(gaxiosLikeError({ status: 409 })), 409);
  });

  it("falls back to .response.status when .status is absent", () => {
    assert.equal(httpStatusOf(gaxiosLikeError({ responseStatus: 404 })), 404);
  });

  it("prefers .status over .response.status when both are present", () => {
    assert.equal(httpStatusOf(gaxiosLikeError({ status: 200, responseStatus: 404 })), 200);
  });

  it("returns undefined for a network-level error carrying only a Node system error code", () => {
    // This is the exact shape that broke the original implementation: .code is a
    // string like "ECONNRESET", not an HTTP status, and no .status is present.
    assert.equal(httpStatusOf(gaxiosLikeError({ code: "ECONNRESET" })), undefined);
  });

  it("returns undefined for non-object values", () => {
    assert.equal(httpStatusOf(null), undefined);
    assert.equal(httpStatusOf("boom"), undefined);
    assert.equal(httpStatusOf(undefined), undefined);
  });
});

describe("isRevokedTokenError", () => {
  it("treats a direct 401 from the Calendar API as a revoked token", () => {
    assert.equal(isRevokedTokenError(gaxiosLikeError({ status: 401 })), true);
  });

  it("treats Google's invalid_grant token-refresh failure (HTTP 400) as a revoked token", () => {
    assert.equal(isRevokedTokenError(gaxiosLikeError({ status: 400, message: "invalid_grant" })), true);
  });

  it("does not treat a plain 400 (no invalid_grant) as a revoked token", () => {
    assert.equal(isRevokedTokenError(gaxiosLikeError({ status: 400, message: "Bad Request" })), false);
  });

  it("does not treat other statuses (404, 409, 429, 500) as a revoked token", () => {
    for (const status of [404, 409, 429, 500]) {
      assert.equal(isRevokedTokenError(gaxiosLikeError({ status })), false);
    }
  });
});
