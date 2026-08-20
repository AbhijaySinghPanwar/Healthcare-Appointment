import { Router } from "express";
import * as controller from "./doctors.controller";
import { requireAuth } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { validateQuery } from "../../middleware/validate";
import { searchDoctorsQuerySchema, availabilityQuerySchema } from "./doctors.schema";
import { asyncHandler } from "../../lib/asyncHandler";
import { Role } from "@prisma/client";

export const doctorsRouter = Router();

doctorsRouter.get("/specializations", requireAuth, asyncHandler(controller.specializations));
doctorsRouter.get("/me", requireAuth, requireRole(Role.doctor), asyncHandler(controller.me));
doctorsRouter.get("/", requireAuth, validateQuery(searchDoctorsQuerySchema), asyncHandler(controller.search));
doctorsRouter.get("/:id", requireAuth, asyncHandler(controller.get));
doctorsRouter.get(
  "/:id/availability",
  requireAuth,
  requireRole(Role.patient),
  validateQuery(availabilityQuerySchema),
  asyncHandler(controller.availability)
);
