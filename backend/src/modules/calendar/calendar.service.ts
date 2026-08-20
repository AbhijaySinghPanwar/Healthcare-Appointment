import { CalendarOperation, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { encrypt } from "../../lib/crypto";
import { getAuthUrl, createOAuthClient } from "../../lib/googleCalendar";
import { signOAuthState, verifyOAuthState } from "../../lib/jwt";

// Accepts either the global client or a `tx` from prisma.$transaction (see
// notification.service.ts's Db type — same reasoning: lets createLeave queue
// calendar deletes atomically alongside the appointment cancellations that
// trigger them). CalendarSyncQueue has no unique constraint beyond its PK, so
// unlike notifications there's no P2002-abort risk from calling this inside a
// transaction — no batch variant is needed.
type Db = Prisma.TransactionClient | typeof prisma;

// Queues a calendar operation instead of calling the Google API inline (ARCHITECTURE.md §14).
// Booking/cancel/reschedule must never block on or fail because of Google's API.
export async function queueCalendarSync(appointmentId: string, operation: CalendarOperation, db: Db = prisma): Promise<void> {
  await db.calendarSyncQueue.create({ data: { appointmentId, operation } });
}

export async function startOAuth(userId: string): Promise<string> {
  const doctor = await prisma.doctorProfile.findUnique({ where: { userId } });
  if (!doctor) throw new HttpError(404, "Doctor profile not found");
  const state = signOAuthState({ doctorId: doctor.id });
  return getAuthUrl(state);
}

export async function handleOAuthCallback(code: string, state: string): Promise<void> {
  const { doctorId } = verifyOAuthState(state);
  const client = createOAuthClient();
  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    // Happens if the doctor had already granted consent and Google skipped issuing
    // a new refresh_token despite prompt=consent being requested — surfaced to the UI
    // as a retryable failure so the doctor can revoke access at myaccount.google.com
    // and reconnect.
    throw new HttpError(400, "Google did not return a refresh token. Please revoke prior access and try again.");
  }

  await prisma.doctorCalendarToken.upsert({
    where: { doctorId },
    create: { doctorId, refreshToken: encrypt(tokens.refresh_token) },
    update: { refreshToken: encrypt(tokens.refresh_token) },
  });
}

export async function disconnect(userId: string): Promise<void> {
  const doctor = await prisma.doctorProfile.findUnique({ where: { userId } });
  if (!doctor) throw new HttpError(404, "Doctor profile not found");
  await prisma.doctorCalendarToken.deleteMany({ where: { doctorId: doctor.id } });
}
