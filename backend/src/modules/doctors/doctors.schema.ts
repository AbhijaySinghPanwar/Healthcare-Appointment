import { z } from "zod";

export const searchDoctorsQuerySchema = z.object({
  specialization: z.string().optional(),
});

export const availabilityQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD"),
});
