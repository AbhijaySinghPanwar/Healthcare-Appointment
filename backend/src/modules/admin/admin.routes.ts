import { Router } from "express";
import * as controller from "./admin.controller";
import { requireAuth } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { validateBody } from "../../middleware/validate";
import { createDoctorSchema, updateDoctorSchema, createLeaveSchema } from "./admin.schema";
import { asyncHandler } from "../../lib/asyncHandler";
import { Role } from "@prisma/client";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(Role.admin));

adminRouter.post("/doctors", validateBody(createDoctorSchema), asyncHandler(controller.createDoctor));
adminRouter.patch("/doctors/:id", validateBody(updateDoctorSchema), asyncHandler(controller.updateDoctor));
adminRouter.post("/doctors/:id/leave", validateBody(createLeaveSchema), asyncHandler(controller.createLeave));
adminRouter.get("/doctors/:id/leave", asyncHandler(controller.listLeave));
adminRouter.get("/appointments", asyncHandler(controller.listAppointments));
adminRouter.get("/failed-items", asyncHandler(controller.failedItems));
