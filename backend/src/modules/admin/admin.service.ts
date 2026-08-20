import bcrypt from "bcryptjs";
import { AppointmentStatus, CalendarOperation, NotificationType, Prisma, Role } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { queueNotificationsBatch } from "../notifications/notification.service";
import { queueCalendarSync } from "../calendar/calendar.service";
import { env } from "../../config/env";

const BCRYPT_ROUNDS = 12;

export async function createDoctor(input: {
  email: string;
  password: string;
  name: string;
  phone?: string;
  specialization: string;
  bio?: string;
  workingHours: unknown;
  slotDurationMinutes: number;
}) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new HttpError(409, "An account with this email already exists");

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      phone: input.phone,
      role: Role.doctor,
      doctorProfile: {
        create: {
          specialization: input.specialization,
          bio: input.bio,
          workingHours: input.workingHours as Prisma.InputJsonValue,
          slotDurationMinutes: input.slotDurationMinutes,
        },
      },
    },
    include: { doctorProfile: true },
  });
  // Never return passwordHash to the client (§16).
  const { passwordHash: _omit, ...safeUser } = user;
  return safeUser;
}

export async function updateDoctor(
  doctorId: string,
  input: { specialization?: string; bio?: string; workingHours?: unknown; slotDurationMinutes?: number }
) {
  const doctor = await prisma.doctorProfile.findUnique({ where: { id: doctorId } });
  if (!doctor) throw new HttpError(404, "Doctor not found");

  return prisma.doctorProfile.update({
    where: { id: doctorId },
    data: {
      specialization: input.specialization,
      bio: input.bio,
      workingHours: input.workingHours as Prisma.InputJsonValue | undefined,
      slotDurationMinutes: input.slotDurationMinutes,
    },
  });
}

// Everything below — the leave record, every conflicting appointment's
// cancellation, and the notification/calendar-sync rows generated for each — runs
// inside ONE transaction (ARCHITECTURE.md §11). Previously these were separate,
// individually-committed statements: a crash or DB error partway through the
// cancellation loop (e.g. after cancelling appointment 1 of 3) could leave the
// leave record in place with only some conflicting appointments actually
// cancelled — exactly the inconsistent state §11 says this operation must not
// produce. Wrapping it doesn't change when the leave becomes visible to a
// concurrently-confirming patient (Postgres only makes a transaction's writes
// visible to others at COMMIT regardless of whether they're batched or
// individually auto-committed) — the write-skew guard on the confirm side (see
// appointments.service.confirmAppointment's NOT EXISTS check) is unaffected.
// Notifications are queued via queueNotificationsBatch (createMany +
// skipDuplicates) rather than one-by-one: Postgres aborts an entire transaction
// on the first statement error, so catching a duplicate-key error per row (the
// pattern queueNotification uses outside a transaction) would otherwise poison
// every later statement in this same transaction, including unrelated
// appointment updates.
export async function createLeave(doctorId: string, createdBy: string, startDate: string, endDate: string, reason?: string) {
  const doctor = await prisma.doctorProfile.findUnique({
    where: { id: doctorId },
    include: { user: { select: { id: true } } },
  });
  if (!doctor) throw new HttpError(404, "Doctor not found");

  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T23:59:59.999Z`);
  if (start > end) throw new HttpError(400, "startDate must be before endDate");

  return prisma.$transaction(async (tx) => {
    const leave = await tx.doctorLeave.create({
      data: { doctorId, startDate: start, endDate: end, reason, createdBy },
    });

    const conflicting = await tx.appointment.findMany({
      where: {
        doctorId,
        status: { in: [AppointmentStatus.HELD, AppointmentStatus.CONFIRMED] },
        startTime: { lte: end },
        endTime: { gte: start },
      },
    });

    if (conflicting.length > 0) {
      await tx.appointment.updateMany({
        where: { id: { in: conflicting.map((a) => a.id) } },
        data: { status: AppointmentStatus.CANCELLED_BY_LEAVE },
      });

      const now = new Date();
      await queueNotificationsBatch(
        conflicting.flatMap((appt) => [
          { type: NotificationType.LEAVE_CONFLICT, recipientId: appt.patientId, appointmentId: appt.id, scheduledAt: now },
          { type: NotificationType.LEAVE_CONFLICT, recipientId: doctor.user.id, appointmentId: appt.id, scheduledAt: now },
        ]),
        tx
      );

      for (const appt of conflicting) {
        if (appt.googleEventId) {
          await queueCalendarSync(appt.id, CalendarOperation.DELETE, tx);
        }
      }
    }

    return { leave, affectedAppointments: conflicting.length };
  });
}

export async function listLeave(doctorId: string) {
  const doctor = await prisma.doctorProfile.findUnique({ where: { id: doctorId } });
  if (!doctor) throw new HttpError(404, "Doctor not found");
  return prisma.doctorLeave.findMany({ where: { doctorId }, orderBy: { startDate: "desc" } });
}

export async function listAppointments(filters: { status?: AppointmentStatus; doctorId?: string; from?: string; to?: string }) {
  return prisma.appointment.findMany({
    where: {
      status: filters.status,
      doctorId: filters.doctorId,
      startTime: {
        gte: filters.from ? new Date(filters.from) : undefined,
        lte: filters.to ? new Date(filters.to) : undefined,
      },
    },
    include: {
      patient: { select: { name: true, email: true } },
      doctor: { include: { user: { select: { name: true } } } },
    },
    orderBy: { startTime: "desc" },
    take: 200,
  });
}

// "Terminally" failed only — status=FAILED with attempts still under the cap is just
// waiting for the next retry tick (§13, §14), not something the admin needs to see.
export async function listFailedItems() {
  const [notifications, calendarSync] = await Promise.all([
    prisma.notificationLog.findMany({ where: { status: "FAILED", attempts: { gte: 5 } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.calendarSyncQueue.findMany({ where: { status: "FAILED", attempts: { gte: 5 } }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return { notifications, calendarSync };
}
