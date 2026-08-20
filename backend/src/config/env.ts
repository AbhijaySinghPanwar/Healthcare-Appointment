import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const env = {
  isProduction: process.env.NODE_ENV === "production",
  databaseUrl: required("DATABASE_URL"),
  jwtAccessSecret: required("JWT_ACCESS_SECRET"),
  jwtRefreshSecret: required("JWT_REFRESH_SECRET"),
  oauthStateSecret: required("OAUTH_STATE_SECRET"),
  calendarTokenEncKey: required("CALENDAR_TOKEN_ENC_KEY"),
  groqApiKey: process.env.GROQ_API_KEY ?? "",
  smtp: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.EMAIL_FROM ?? "Healthcare Clinic <no-reply@example.com>",
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID ?? "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    redirectUri: process.env.GOOGLE_REDIRECT_URI ?? "",
  },
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:5173",
  clinicTimezone: process.env.CLINIC_TIMEZONE ?? "Asia/Kolkata",
  reminderLeadHours: Number(process.env.REMINDER_LEAD_HOURS ?? 24),
  medReminderTimes: (process.env.MED_REMINDER_TIMES ?? "08:00,14:00,20:00").split(","),
  holdTtlMinutes: Number(process.env.HOLD_TTL_MINUTES ?? 5),
  port: Number(process.env.PORT ?? 4000),
};
