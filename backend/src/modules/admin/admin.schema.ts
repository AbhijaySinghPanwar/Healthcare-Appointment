import { z } from "zod";

const timeRange = z.tuple([z.string().regex(/^\d{2}:\d{2}$/), z.string().regex(/^\d{2}:\d{2}$/)]);

export const workingHoursSchema = z
  .object({
    sun: z.array(timeRange).optional(),
    mon: z.array(timeRange).optional(),
    tue: z.array(timeRange).optional(),
    wed: z.array(timeRange).optional(),
    thu: z.array(timeRange).optional(),
    fri: z.array(timeRange).optional(),
    sat: z.array(timeRange).optional(),
  })
  .partial();

export const createDoctorSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  phone: z.string().optional(),
  specialization: z.string().min(1),
  bio: z.string().optional(),
  workingHours: workingHoursSchema,
  slotDurationMinutes: z.number().int().min(5).max(240).default(30),
});

export const updateDoctorSchema = z.object({
  specialization: z.string().min(1).optional(),
  bio: z.string().optional(),
  workingHours: workingHoursSchema.optional(),
  slotDurationMinutes: z.number().int().min(5).max(240).optional(),
});

export const createLeaveSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().optional(),
});
