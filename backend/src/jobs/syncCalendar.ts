import { CalendarSyncQueue } from "@prisma/client";
import { prisma } from "../db/prisma";
import { decrypt } from "../lib/crypto";
import { calendarClientFor, deterministicEventId } from "../lib/googleCalendar";
import { env } from "../config/env";

const MAX_ATTEMPTS = 5;
const BATCH_SIZE = 50;

// `googleapis` calls throw `gaxios`'s `GaxiosError`. Verified against the installed
// gaxios@6.7.1 type declarations (node_modules/gaxios/build/src/common.d.ts):
// `GaxiosError.code` is documented and typed as a Node.js system error code
// (e.g. "ECONNRESET") — NOT the HTTP status — while the real HTTP status is
// `GaxiosError.status: number` (also mirrored at `.response.status`). A previous
// version of this code compared `err.code` against numeric HTTP status literals,
// which was checking the wrong field entirely: for a normal HTTP error response
// (as opposed to a network-level failure), `.code` is `undefined`, so every one of
// those comparisons always evaluated as "not a match" and rethrew unconditionally —
// meaning the idempotent-retry and stale-token-cleanup logic below could never fire.
// Duck-typed (no `instanceof` against gaxios's class) so this file doesn't need
// `gaxios` declared as a direct dependency — it's already transitively installed
// via `googleapis`, and its error shape is a stable part of that library's contract.
export function httpStatusOf(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const candidate = err as { status?: unknown; response?: { status?: unknown } };
  if (typeof candidate.status === "number") return candidate.status;
  if (typeof candidate.response?.status === "number") return candidate.response.status;
  return undefined;
}

// A revoked/expired refresh token doesn't surface as a 401 on the Calendar API call
// itself — google-auth-library's token-refresh step fails first, with Google's OAuth
// token endpoint returning HTTP 400 and an `invalid_grant` error body (verified in
// node_modules/google-auth-library/build/src/auth/oauth2client.js, refreshTokenNoCache,
// which rethrows that error unchanged). A direct 401 from the API call itself (e.g. a
// stale access token used without a successful refresh) is also treated as revoked.
export function isRevokedTokenError(err: unknown): boolean {
  const status = httpStatusOf(err);
  if (status === 401) return true;
  if (status === 400 && err instanceof Error && err.message.includes("invalid_grant")) return true;
  return false;
}

// Processes strictly in creation order per appointment (ARCHITECTURE.md §14): a
// DELETE whose appointment still has a PENDING CREATE waits rather than no-opping,
// which is what prevents a fast book-then-cancel from leaving a live calendar event
// nothing will ever remove (DELETE runs first, sees no google_event_id yet, no-ops;
// CREATE then runs and orphans an event for a cancelled appointment).
export async function syncCalendar(): Promise<void> {
  const queue = await prisma.calendarSyncQueue.findMany({
    where: { status: "PENDING", attempts: { lt: MAX_ATTEMPTS } },
    orderBy: { createdAt: "asc" },
    take: BATCH_SIZE,
  });

  for (const row of queue) {
    if (row.operation === "DELETE") {
      const pendingCreate = await prisma.calendarSyncQueue.findFirst({
        where: { appointmentId: row.appointmentId, operation: "CREATE", status: "PENDING" },
      });
      if (pendingCreate) continue; // wait for the CREATE to land first
    }
    await processOne(row);
  }
}

async function processOne(row: CalendarSyncQueue): Promise<void> {
  try {
    const appt = await prisma.appointment.findUniqueOrThrow({
      where: { id: row.appointmentId },
      include: { doctor: { include: { calendarToken: true } }, patient: true },
    });

    const token = appt.doctor.calendarToken;
    if (!token) {
      // Doctor never connected Google Calendar — every operation is a no-op.
      // Cancellation/booking must never be blocked by calendar state (§14).
      await prisma.calendarSyncQueue.update({ where: { id: row.id }, data: { status: "DONE" } });
      return;
    }

    const calendar = calendarClientFor(decrypt(token.refreshToken));
    const eventId = deterministicEventId(appt.id);

    if (row.operation === "CREATE") {
      try {
        await calendar.events.insert({
          calendarId: "primary",
          sendUpdates: "all",
          requestBody: {
            id: eventId,
            summary: `Appointment with ${appt.patient.name}`,
            start: { dateTime: appt.startTime.toISOString(), timeZone: env.clinicTimezone },
            end: { dateTime: appt.endTime.toISOString(), timeZone: env.clinicTimezone },
            attendees: [{ email: appt.patient.email }],
          },
        });
      } catch (err) {
        // 409 alreadyExists means a prior attempt succeeded but the response was lost
        // (e.g. a timeout) — the deterministic event id makes this safe to treat as success.
        if (httpStatusOf(err) !== 409) throw err;
      }
      await prisma.appointment.update({ where: { id: appt.id }, data: { googleEventId: eventId } });
    } else if (row.operation === "UPDATE") {
      if (appt.googleEventId) {
        await calendar.events.patch({
          calendarId: "primary",
          eventId: appt.googleEventId,
          sendUpdates: "all",
          requestBody: {
            start: { dateTime: appt.startTime.toISOString(), timeZone: env.clinicTimezone },
            end: { dateTime: appt.endTime.toISOString(), timeZone: env.clinicTimezone },
          },
        });
      }
    } else if (row.operation === "DELETE") {
      if (appt.googleEventId) {
        try {
          await calendar.events.delete({ calendarId: "primary", eventId: appt.googleEventId, sendUpdates: "all" });
        } catch (err) {
          const status = httpStatusOf(err);
          if (status !== 404 && status !== 410) throw err;
        }
      }
    }

    await prisma.calendarSyncQueue.update({ where: { id: row.id }, data: { status: "DONE" } });
  } catch (err) {
    console.error(`[sync-calendar] operation ${row.operation} failed for queue row ${row.id}`, err);
    const attempts = row.attempts + 1;
    await prisma.calendarSyncQueue.update({
      where: { id: row.id },
      data: { attempts, status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING" },
    });
    // A revoked/expired token will keep failing identically; clear it so the doctor
    // portal prompts a reconnect instead of retrying forever against a dead token.
    if (isRevokedTokenError(err)) {
      const appt = await prisma.appointment.findUnique({ where: { id: row.appointmentId } });
      if (appt) await prisma.doctorCalendarToken.deleteMany({ where: { doctorId: appt.doctorId } });
    }
  }
}
