import { prisma } from "../../db/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { computeAvailableSlots, WorkingHours } from "./availability";
import { AppointmentStatus } from "@prisma/client";

export async function searchDoctors(specialization?: string) {
  return prisma.doctorProfile.findMany({
    where: specialization ? { specialization: { equals: specialization, mode: "insensitive" } } : undefined,
    include: { user: { select: { name: true } } },
    orderBy: { specialization: "asc" },
  });
}

export async function listSpecializations(): Promise<string[]> {
  const rows = await prisma.doctorProfile.findMany({
    select: { specialization: true },
    distinct: ["specialization"],
    orderBy: { specialization: "asc" },
  });
  return rows.map((r) => r.specialization);
}

export async function getDoctorAvailability(doctorId: string, dateStr: string) {
  const doctor = await prisma.doctorProfile.findUnique({ where: { id: doctorId } });
  if (!doctor) throw new HttpError(404, "Doctor not found");

  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);

  const [leave, appointments] = await Promise.all([
    prisma.doctorLeave.findFirst({
      where: {
        doctorId,
        startDate: { lte: dayEnd },
        endDate: { gte: dayStart },
      },
    }),
    prisma.appointment.findMany({
      where: {
        doctorId,
        status: { in: [AppointmentStatus.HELD, AppointmentStatus.CONFIRMED] },
        startTime: { lte: dayEnd },
        endTime: { gte: dayStart },
      },
      select: { startTime: true, endTime: true },
    }),
  ]);

  return computeAvailableSlots({
    dateStr,
    workingHours: doctor.workingHours as WorkingHours,
    slotDurationMinutes: doctor.slotDurationMinutes,
    isOnLeave: !!leave,
    busyRanges: appointments.map((a) => ({ start: a.startTime, end: a.endTime })),
  });
}

export async function getOwnDoctorProfile(userId: string) {
  const profile = await prisma.doctorProfile.findUnique({
    where: { userId },
    include: { calendarToken: { select: { connectedAt: true } } },
  });
  if (!profile) throw new HttpError(404, "Doctor profile not found");
  return {
    ...profile,
    calendarConnected: !!profile.calendarToken,
  };
}
