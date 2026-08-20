import { addHours, subHours } from "date-fns";
import { AppointmentStatus, NotificationType } from "@prisma/client";
import { prisma } from "../db/prisma";
import { queueNotification } from "../modules/notifications/notification.service";
import { env } from "../config/env";

// Hourly tick. scheduledAt is DERIVED from appointment.startTime, never `now()`
// (ARCHITECTURE.md §13) — that keeps the idempotency key identical across every tick
// that sees the same appointment, so ON CONFLICT DO NOTHING collapses the repeats
// instead of mailing the patient every hour for a day.
export async function scheduleReminders(): Promise<void> {
  const now = new Date();
  const windowEnd = addHours(now, env.reminderLeadHours);

  const upcoming = await prisma.appointment.findMany({
    where: {
      status: AppointmentStatus.CONFIRMED,
      startTime: { gt: now, lte: windowEnd },
    },
    include: { doctor: true },
  });

  for (const appt of upcoming) {
    const scheduledAt = subHours(appt.startTime, env.reminderLeadHours);
    await queueNotification({ type: NotificationType.REMINDER, recipientId: appt.patientId, appointmentId: appt.id, scheduledAt });
    await queueNotification({ type: NotificationType.REMINDER, recipientId: appt.doctor.userId, appointmentId: appt.id, scheduledAt });
  }
  if (upcoming.length > 0) console.log(`[schedule-reminders] considered ${upcoming.length} appointment(s)`);
}
