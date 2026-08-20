import { Router } from "express";
import * as controller from "./auth.controller";
import { registerSchema, loginSchema } from "./auth.schema";
import { validateBody } from "../../middleware/validate";
import { requireAuth } from "../../middleware/auth";
import { authRateLimit } from "../../middleware/rateLimit";
import { asyncHandler } from "../../lib/asyncHandler";

export const authRouter = Router();

authRouter.post("/register", authRateLimit, validateBody(registerSchema), asyncHandler(controller.register));
authRouter.post("/login", authRateLimit, validateBody(loginSchema), asyncHandler(controller.login));
authRouter.post("/refresh", authRateLimit, asyncHandler(controller.refresh));
authRouter.post("/logout", requireAuth, asyncHandler(controller.logout));
