import { z } from "zod";

export const holdSchema = z.object({
  doctorId: z.string().uuid(),
  startTime: z.string().datetime(),
});

export const confirmSchema = z.object({
  symptoms: z.string().min(1).max(4000),
});

export const rescheduleSchema = z.object({
  newStartTime: z.string().datetime(),
});

const prescriptionItemSchema = z.object({
  drug: z.string().min(1),
  dosage: z.string().min(1),
  frequencyPerDay: z.number().int().min(1).max(12),
  durationDays: z.number().int().min(1).max(90),
  instructions: z.string().optional(),
});

export const postVisitSchema = z.object({
  notes: z.string().min(1).max(8000),
  prescription: z.array(prescriptionItemSchema).max(20),
});
