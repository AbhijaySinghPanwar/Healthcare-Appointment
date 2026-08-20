import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import { apiRateLimit } from "./middleware/rateLimit";
import { errorHandler } from "./middleware/errorHandler";
import { authRouter } from "./modules/auth/auth.routes";
import { doctorsRouter } from "./modules/doctors/doctors.routes";
import { calendarRouter } from "./modules/calendar/calendar.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import { appointmentsRouter } from "./modules/appointments/appointments.routes";

export const app = express();

app.use(helmet());
app.use(cors({ origin: env.frontendUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(apiRateLimit);

// Required for the Render free-tier keep-alive pinger (ARCHITECTURE.md §19).
app.get("/health", (_req, res) => res.status(200).json({ ok: true }));

app.use("/api/auth", authRouter);
app.use("/api/doctors", doctorsRouter);
// Calendar OAuth routes are nested under /api/doctors to match the
// /api/doctors/me/calendar/* paths in ARCHITECTURE.md §8/§14.
app.use("/api/doctors", calendarRouter);
app.use("/api/admin", adminRouter);
app.use("/api/appointments", appointmentsRouter);

app.use(errorHandler);
