import { NextFunction, Request, Response } from "express";
import { Prisma } from "@prisma/client";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// SQLSTATE for Postgres's exclusion_violation error class — what a GiST exclusion
// constraint violation (our double-booking guard, ARCHITECTURE.md §7/§9) reports.
const EXCLUSION_VIOLATION_SQLSTATE = "23P01";
const EXCLUSION_CONSTRAINT_NAME = "no_doctor_overlap";

// The constraint isn't expressible in Prisma's schema, so every write that can hit
// it (holdSlot, confirmAppointment's raw UPDATE, rescheduleAppointment's raw UPDATE)
// goes through $queryRaw/$executeRaw rather than the ORM. That makes the error
// surface deterministic: Prisma's documented behavior for a failed raw query is
// PrismaClientKnownRequestError with code "P2010" ("Raw query failed"), whose `meta`
// carries the underlying driver's error code and message as structured fields
// (`meta.code` = the raw Postgres SQLSTATE, `meta.message` = the raw Postgres error
// text) — a stable, documented contract, unlike guessing at whichever error shape
// the ORM's `.create()` happens to produce for a constraint type outside Prisma's
// own schema vocabulary. `meta.code` is checked first as the primary signal; the
// substring match on the constraint name is kept only as a defensive fallback in
// case a future Prisma version changes P2010's exact meta shape.
export function isSlotConflict(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2010") {
    const meta = err.meta as { code?: unknown; message?: unknown } | undefined;
    if (typeof meta?.code === "string" && meta.code === EXCLUSION_VIOLATION_SQLSTATE) {
      return true;
    }
    if (typeof meta?.message === "string" && meta.message.includes(EXCLUSION_CONSTRAINT_NAME)) {
      return true;
    }
  }

  // Fallback only for Prisma's own error types, never arbitrary JS errors — an
  // unrelated bug whose message happens to contain these substrings must still
  // reach the generic 500 branch below, not be misclassified as a 409.
  if (err instanceof Prisma.PrismaClientKnownRequestError || err instanceof Prisma.PrismaClientUnknownRequestError) {
    return err.message.includes(EXCLUSION_CONSTRAINT_NAME) || err.message.includes(EXCLUSION_VIOLATION_SQLSTATE);
  }
  return false;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }

  if (isSlotConflict(err)) {
    return res.status(409).json({ error: "That slot was just taken. Please pick another." });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "Duplicate entry" });
    }
    if (err.code === "P2025") {
      return res.status(404).json({ error: "Not found" });
    }
  }

  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
}
