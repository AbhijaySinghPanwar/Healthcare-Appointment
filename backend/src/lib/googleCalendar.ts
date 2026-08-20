import { google } from "googleapis";
import { env } from "../config/env";

export function createOAuthClient() {
  return new google.auth.OAuth2(env.google.clientId, env.google.clientSecret, env.google.redirectUri);
}

export function getAuthUrl(state: string): string {
  const client = createOAuthClient();
  return client.generateAuthUrl({
    access_type: "offline", // required to receive a refresh_token
    prompt: "consent", // required on repeat authorizations, or Google omits the refresh_token
    scope: ["https://www.googleapis.com/auth/calendar.events"],
    state,
  });
}

export function calendarClientFor(refreshToken: string) {
  const client = createOAuthClient();
  client.setCredentials({ refresh_token: refreshToken });
  return google.calendar({ version: "v3", auth: client });
}

// Deterministic event id derived from the appointment id, so calendar.events.insert
// is idempotent under retry (ARCHITECTURE.md §14) — a retried insert after a timeout
// that Google already processed returns 409 alreadyExists instead of creating a duplicate.
// Google event ids must be lowercase base32hex characters (a-v, 0-9), 5-1024 chars.
export function deterministicEventId(appointmentId: string): string {
  return "apt" + appointmentId.replace(/-/g, "").toLowerCase();
}
