import { Router } from "express";
import * as controller from "./appointments.controller";
import { requireAuth } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { validateBody } from "../../middleware/validate";
import { holdSchema, confirmSchema, rescheduleSchema, postVisitSchema } from "./appointments.schema";
import { asyncHandler } from "../../lib/asyncHandler";
import { Role } from "@prisma/client";

export const appointmentsRouter = Router();

appointmentsRouter.post("/hold", requireAuth, requireRole(Role.patient), validateBody(holdSchema), asyncHandler(controller.hold));
appointmentsRouter.post(
  "/:id/confirm",
  requireAuth,
  requireRole(Role.patient),
  validateBody(confirmSchema),
  asyncHandler(controller.confirm)
);
appointmentsRouter.post("/:id/cancel", requireAuth, asyncHandler(controller.cancel));
appointmentsRouter.post(
  "/:id/reschedule",
  requireAuth,
  requireRole(Role.patient),
  validateBody(rescheduleSchema),
  asyncHandler(controller.reschedule)
);
appointmentsRouter.post(
  "/:id/post-visit",
  requireAuth,
  requireRole(Role.doctor),
  validateBody(postVisitSchema),
  asyncHandler(controller.postVisit)
);
appointmentsRouter.get("/mine", requireAuth, requireRole(Role.patient, Role.doctor), asyncHandler(controller.mine));
appointmentsRouter.get("/:id", requireAuth, asyncHandler(controller.get));
