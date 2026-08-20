// Populates the minimal env vars required for config/env.ts's module-level
// validation to pass when unit-testing modules that transitively import it
// (syncCalendar.ts -> db/prisma.ts / lib/googleCalendar.ts -> config/env.ts),
// without needing a real .env file or live credentials. Must be imported before
// any module that imports "../config/env". Placeholder values only — nothing
// here is a real secret, and no network/DB connection is ever attempted by the
// tests that use this (Prisma's client connects lazily, on first query).
const placeholders: Record<string, string> = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/test",
  JWT_ACCESS_SECRET: "test-access-secret",
  JWT_REFRESH_SECRET: "test-refresh-secret",
  OAUTH_STATE_SECRET: "test-oauth-state-secret",
  CALENDAR_TOKEN_ENC_KEY: "0".repeat(64),
};

for (const [key, value] of Object.entries(placeholders)) {
  if (!process.env[key]) process.env[key] = value;
}
