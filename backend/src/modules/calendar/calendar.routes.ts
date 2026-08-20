import { Router } from "express";
import * as controller from "./calendar.controller";
import { requireAuth } from "../../middleware/auth";
import { requireRole } from "../../middleware/rbac";
import { asyncHandler } from "../../lib/asyncHandler";
import { Role } from "@prisma/client";

export const calendarRouter = Router();

calendarRouter.get("/me/calendar/connect", requireAuth, requireRole(Role.doctor), asyncHandler(controller.connect));
// Public: Google calls this directly, identity comes from the signed `state` param.
calendarRouter.get("/me/calendar/callback", asyncHandler(controller.callback));
calendarRouter.delete("/me/calendar", requireAuth, requireRole(Role.doctor), asyncHandler(controller.disconnect));
