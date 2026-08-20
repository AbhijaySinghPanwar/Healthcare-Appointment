// Focused unit tests for isSlotConflict() — the function that decides whether a
// concurrent double-booking attempt surfaces as a 409 ("slot taken") or falls
// through to a generic 500. No database or network access; pure error-shape checks.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { isSlotConflict } from "../middleware/errorHandler";

describe("isSlotConflict", () => {
  it("matches a P2010 raw-query error whose meta.code is the exclusion_violation SQLSTATE", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Raw query failed. Code: `23P01`. Message: `...`", {
      code: "P2010",
      clientVersion: "test",
      meta: { code: "23P01", message: 'conflicting key value violates exclusion constraint "no_doctor_overlap"' },
    });
    assert.equal(isSlotConflict(err), true);
  });

  it("matches a P2010 error via meta.message even if meta.code is absent", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Raw query failed.", {
      code: "P2010",
      clientVersion: "test",
      meta: { message: 'ERROR: conflicting key value violates exclusion constraint "no_doctor_overlap"' },
    });
    assert.equal(isSlotConflict(err), true);
  });

  it("does not match a P2010 error unrelated to the exclusion constraint", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Raw query failed.", {
      code: "P2010",
      clientVersion: "test",
      meta: { code: "42601", message: "syntax error at or near ..." },
    });
    assert.equal(isSlotConflict(err), false);
  });

  it("falls back to substring-matching a PrismaClientUnknownRequestError's message", () => {
    const err = new Prisma.PrismaClientUnknownRequestError(
      'conflicting key value violates exclusion constraint "no_doctor_overlap"',
      { clientVersion: "test" }
    );
    assert.equal(isSlotConflict(err), true);
  });

  it("does not misclassify an unrelated non-Prisma error, even if its message contains the same substrings", () => {
    // Regression guard: the fallback must never run against arbitrary JS errors —
    // only Prisma's own error types — so an unrelated bug can't be misrouted to 409.
    const err = new Error("something mentions 23P01 and no_doctor_overlap in passing");
    assert.equal(isSlotConflict(err), false);
  });

  it("does not match an unrelated Prisma error code (e.g. P2002 unique violation)", () => {
    const err = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      code: "P2002",
      clientVersion: "test",
      meta: { target: ["email"] },
    });
    assert.equal(isSlotConflict(err), false);
  });

  it("returns false for a plain string or non-error value", () => {
    assert.equal(isSlotConflict("boom"), false);
    assert.equal(isSlotConflict(undefined), false);
  });
});
