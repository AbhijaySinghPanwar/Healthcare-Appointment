import { randomUUID } from "crypto";
import { addMinutes, addDays, format } from "date-fns";
import { fromZonedTime } from "date-fns-tz";
import { Appointment, AppointmentStatus, CalendarOperation, NotificationStatus, NotificationType, Prisma, Role } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { queueNotification } from "../notifications/notification.service";
import { queueCalendarSync } from "../calendar/calendar.service";
import { generatePreVisitSummary, generatePostVisitSummary } from "../llm/llm.service";
import { env } from "../../config/env";

interface Actor {
  userId: string;
  role: Role;
}

export async function holdSlot(patientId: string, doctorId: string, startTime: Date): Promise<Appointment> {
  const doctor = await prisma.doctorProfile.findUnique({ where: { id: doctorId } });
  if (!doctor) throw new HttpError(404, "Doctor not found");

  const endTime = addMinutes(startTime, doctor.slotDurationMinutes);
  if (startTime < new Date()) throw new HttpError(400, "Cannot book a slot in the past");

  // The INSERT itself is the concurrency check (ARCHITECTURE.md §9): the GiST
  // exclusion constraint rejects an overlapping HELD/CONFIRMED row for this doctor
  // atomically — no application-level lock needed. Written as raw SQL (matching
  // confirmAppointment/rescheduleAppointment, the other two writes that can hit this
  // constraint) rather than the ORM's `.create()` so a violation always surfaces as
  // Prisma's well-documented P2010 ("raw query failed") error, with the underlying
  // Postgres SQLSTATE available in `err.meta.code` — a stable, structured signal
  // instead of depending on whichever error shape `.create()` happens to produce for
  // a constraint type Prisma's schema language doesn't know about. See
  // errorHandler.isSlotConflict for the corresponding check.
  const id = randomUUID();
  const holdExpiresAt = addMinutes(new Date(), env.holdTtlMinutes);
  const now = new Date();

  const [created] = await prisma.$queryRaw<Appointment[]>`
    INSERT INTO appointments (
      id, patient_id, doctor_id, start_time, end_time, status, hold_expires_at, created_at, updated_at
    ) VALUES (
      ${id}::uuid, ${patientId}::uuid, ${doctorId}::uuid, ${startTime}, ${endTime}, 'HELD', ${holdExpiresAt}, ${now}, ${now}
    )
    RETURNING
      id, patient_id AS "patientId", doctor_id AS "doctorId",
      start_time AS "startTime", end_time AS "endTime", status,
      hold_expires_at AS "holdExpiresAt", symptoms_text AS "symptomsText",
      google_event_id AS "googleEventId", created_at AS "createdAt", updated_at AS "updatedAt"
  `;
  return created;
}

export async function confirmAppointment(appointmentId: string, patientId: string, symptoms: string) {
  // Raw SQL: the WHERE clause both re-validates the hold hasn't expired (defense in
  // depth over the expire-holds cron job) and guards against a doctor going on leave
  // between hold and confirm (closes the write-skew window described in §11) — neither
  // condition is expressible through Prisma's fluent update() API.
  const affected = await prisma.$executeRaw`
    UPDATE appointments
    SET status = 'CONFIRMED', symptoms_text = ${symptoms}, updated_at = now()
    WHERE id = ${appointmentId}::uuid
      AND patient_id = ${patientId}::uuid
      AND status = 'HELD'
      AND hold_expires_at > now()
      AND NOT EXISTS (
        SELECT 1 FROM doctor_leave l
        WHERE l.doctor_id = appointments.doctor_id
          AND appointments.start_time::date BETWEEN l.start_date AND l.end_date
      )
  `;

  if (affected === 0) {
    throw new HttpError(410, "Hold no longer valid — it may have expired or the doctor became unavailable. Please pick a new slot.");
  }

  const appt = await prisma.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    include: { doctor: { include: { user: { select: { name: true } } } } },
  });

  // Seed the PENDING pre-visit summary row inside the same flow so the LLM retry job
  // (§12) has something to find even if the process dies right after this point.
  await prisma.preVisitSummary.create({
    data: { appointmentId, llmStatus: "PENDING" },
  });

  await Promise.all([
    queueNotification({ type: NotificationType.BOOKING_CONFIRMATION, recipientId: appt.patientId, appointmentId, scheduledAt: new Date() }),
    queueNotification({ type: NotificationType.BOOKING_CONFIRMATION, recipientId: appt.doctor.userId, appointmentId, scheduledAt: new Date() }),
    queueCalendarSync(appointmentId, CalendarOperation.CREATE),
  ]);

  // Fire-and-forget: booking has already succeeded and the response is about to be
  // sent. Failures are handled entirely inside generatePreVisitSummary's own
  // try/catch (fallback + retry job), never surfaced to this request.
  generatePreVisitSummary(appointmentId, symptoms).catch((err) => console.error("pre-visit LLM error", err));

  return appt;
}

export async function cancelAppointment(appointmentId: string, actor: Actor) {
  const appt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: { doctor: true },
  });
  if (!appt) throw new HttpError(404, "Appointment not found");

  const isOwnerPatient = actor.role === Role.patient && actor.userId === appt.patientId;
  const isOwnerDoctor = actor.role === Role.doctor && actor.userId === appt.doctor.userId;
  const isAdmin = actor.role === Role.admin;
  if (!isOwnerPatient && !isOwnerDoctor && !isAdmin) throw new HttpError(403, "Forbidden");

  // Atomic conditional UPDATE, not read-then-write: two concurrent cancel requests
  // for the same appointment (double-click, two open tabs) previously could both
  // pass the in-memory `appt.status !== CONFIRMED` check before either wrote,
  // then both queue duplicate cancellation notifications and calendar deletes —
  // the same class of race confirmAppointment/rescheduleAppointment already avoid
  // with this exact pattern. Only the request whose UPDATE actually flips
  // CONFIRMED -> CANCELLED (Postgres serializes the two via the row lock; the
  // loser's WHERE no longer matches once the winner commits) proceeds past this
  // point; the other still gets the same 409 it always would have.
  const affected = await prisma.$executeRaw`
    UPDATE appointments
    SET status = 'CANCELLED', updated_at = now()
    WHERE id = ${appointmentId}::uuid AND status = 'CONFIRMED'
  `;
  if (affected === 0) {
    throw new HttpError(409, "Only confirmed appointments can be cancelled");
  }

  await Promise.all([
    queueNotification({ type: NotificationType.CANCELLATION, recipientId: appt.patientId, appointmentId, scheduledAt: new Date() }),
    queueNotification({ type: NotificationType.CANCELLATION, recipientId: appt.doctor.userId, appointmentId, scheduledAt: new Date() }),
    queueCalendarSync(appointmentId, CalendarOperation.DELETE),
  ]);
}

// Reschedule moves the SAME row (ARCHITECTURE.md §9), never cancel-and-rebook — that
// keeps symptoms_text, the pre_visit_summaries row and google_event_id attached to
// the appointment the doctor and patient already see. A slot taken by someone else
// trips the exclusion constraint on this UPDATE exactly as it would on an INSERT.
export async function rescheduleAppointment(appointmentId: string, patientId: string, newStartTime: Date) {
  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId }, include: { doctor: true } });
  if (!appt) throw new HttpError(404, "Appointment not found");
  if (appt.patientId !== patientId) throw new HttpError(403, "Forbidden");
  if (appt.status !== AppointmentStatus.CONFIRMED) throw new HttpError(409, "Only confirmed appointments can be rescheduled");
  if (newStartTime < new Date()) throw new HttpError(400, "Cannot reschedule into the past");

  const newEndTime = addMinutes(newStartTime, appt.doctor.slotDurationMinutes);

  const affected = await prisma.$executeRaw`
    UPDATE appointments
    SET start_time = ${newStartTime}, end_time = ${newEndTime}, updated_at = now()
    WHERE id = ${appointmentId}::uuid
      AND patient_id = ${patientId}::uuid
      AND status = 'CONFIRMED'
      AND NOT EXISTS (
        SELECT 1 FROM doctor_leave l
        WHERE l.doctor_id = appointments.doctor_id
          AND ${newStartTime}::date BETWEEN l.start_date AND l.end_date
      )
  `;
  if (affected === 0) {
    throw new HttpError(409, "Appointment could not be rescheduled — it may no longer be confirmed, or the doctor is on leave that day.");
  }

  // The old reminder was scheduled for the old start_time; delete it so the hourly
  // schedule-reminders job (§13) regenerates one for the new time on its next tick.
  await prisma.notificationLog.deleteMany({
    where: { appointmentId, type: NotificationType.REMINDER, status: NotificationStatus.PENDING },
  });

  const refreshed = await prisma.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    include: { doctor: { include: { user: { select: { name: true } } } } },
  });

  await Promise.all([
    queueNotification({ type: NotificationType.BOOKING_CONFIRMATION, recipientId: refreshed.patientId, appointmentId, scheduledAt: new Date() }),
    queueNotification({ type: NotificationType.BOOKING_CONFIRMATION, recipientId: refreshed.doctor.userId, appointmentId, scheduledAt: new Date() }),
    queueCalendarSync(appointmentId, CalendarOperation.UPDATE),
  ]);

  return refreshed;
}

export async function getAppointment(appointmentId: string, actor: Actor) {
  const appt = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    include: {
      doctor: { include: { user: { select: { name: true } } } },
      patient: { select: { name: true, email: true } },
      preVisitSummary: true,
      postVisitSummary: true,
    },
  });
  if (!appt) throw new HttpError(404, "Appointment not found");

  const isOwnerPatient = actor.role === Role.patient && actor.userId === appt.patientId;
  const isOwnerDoctor = actor.role === Role.doctor && actor.userId === appt.doctor.userId;
  const isAdmin = actor.role === Role.admin;
  if (!isOwnerPatient && !isOwnerDoctor && !isAdmin) throw new HttpError(403, "Forbidden");

  return appt;
}

export async function listMine(actor: Actor) {
  if (actor.role === Role.patient) {
    return prisma.appointment.findMany({
      where: { patientId: actor.userId, status: { not: AppointmentStatus.EXPIRED } },
      include: { doctor: { include: { user: { select: { name: true } } } } },
      orderBy: { startTime: "desc" },
    });
  }
  if (actor.role === Role.doctor) {
    const doctor = await prisma.doctorProfile.findUnique({ where: { userId: actor.userId } });
    if (!doctor) throw new HttpError(404, "Doctor profile not found");
    return prisma.appointment.findMany({
      where: { doctorId: doctor.id, status: { not: AppointmentStatus.EXPIRED } },
      include: { patient: { select: { name: true } }, preVisitSummary: true },
      orderBy: { startTime: "desc" },
    });
  }
  throw new HttpError(403, "Forbidden");
}

export async function submitPostVisit(appointmentId: string, doctorUserId: string, notes: string, prescription: PrescriptionItem[]) {
  const appt = await prisma.appointment.findUnique({ where: { id: appointmentId }, include: { doctor: true } });
  if (!appt) throw new HttpError(404, "Appointment not found");
  if (appt.doctor.userId !== doctorUserId) throw new HttpError(403, "Forbidden");
  if (appt.status !== AppointmentStatus.CONFIRMED) {
    throw new HttpError(409, "Post-visit notes can only be submitted for a confirmed appointment");
  }

  await prisma.$transaction([
    prisma.appointment.update({ where: { id: appointmentId }, data: { status: AppointmentStatus.COMPLETED } }),
    prisma.postVisitSummary.create({
      data: { appointmentId, doctorNotes: notes, prescription: prescription as unknown as Prisma.InputJsonValue, llmStatus: "PENDING" },
    }),
  ]);

  await scheduleMedicationReminders(appointmentId, appt.patientId, prescription);

  generatePostVisitSummary(appointmentId, notes, prescription).catch((err) => console.error("post-visit LLM error", err));

  return prisma.appointment.findUniqueOrThrow({ where: { id: appointmentId }, include: { postVisitSummary: true } });
}

interface PrescriptionItem {
  drug: string;
  dosage: string;
  frequencyPerDay: number;
  durationDays: number;
  instructions?: string;
}

// Computed once, upfront, directly from the structured prescription (ARCHITECTURE.md
// §13) — never parsed out of LLM prose, so reminder timing is deterministic and
// independent of LLM output quality.
async function scheduleMedicationReminders(appointmentId: string, patientId: string, prescription: PrescriptionItem[]) {
  const slots = env.medReminderTimes;
  const jobs: Promise<void>[] = [];

  for (const item of prescription) {
    const timesPerDay = Math.min(item.frequencyPerDay, slots.length) || 1;
    for (let day = 0; day < item.durationDays; day++) {
      const date = format(addDays(new Date(), day), "yyyy-MM-dd");
      for (let t = 0; t < timesPerDay; t++) {
        const timeStr = slots[t % slots.length];
        const scheduledAt = fromZonedTime(`${date} ${timeStr}`, env.clinicTimezone);
        jobs.push(
          queueNotification({
            type: NotificationType.MED_REMINDER,
            recipientId: patientId,
            appointmentId,
            scheduledAt,
          })
        );
      }
    }
  }
  await Promise.all(jobs);
}
