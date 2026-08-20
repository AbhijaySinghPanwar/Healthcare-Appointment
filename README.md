# Healthcare Appointment & Follow-up Manager

Full implementation blueprint: [ARCHITECTURE.md](ARCHITECTURE.md). This README covers setup, API reference, DB schema summary, LLM prompts, and Google Calendar configuration.

## Live deployment

- **Frontend (Vercel):** [healthcare-appointment-zeta.vercel.app](https://healthcare-appointment-zeta.vercel.app)
- **Backend API (Render):** [healthcare-appointment-lwvc.onrender.com](https://healthcare-appointment-lwvc.onrender.com)

## Stack

- **Backend:** Node.js + Express + TypeScript, Prisma ORM
- **Database:** PostgreSQL (requires the `btree_gist` extension)
- **Frontend:** React + Vite + TypeScript
- **LLM:** Groq API (OpenAI-compatible REST endpoint, no SDK dependency)
- **Email:** Nodemailer over SMTP (any provider)
- **Calendar:** Google Calendar API v3, OAuth 2.0
- **Background jobs:** `node-cron`, in-process

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full rationale behind every choice.

## Project layout

```
backend/    Express API, Prisma schema, background jobs
frontend/   React SPA — patient, doctor, admin portals
```

## Prerequisites

- Node.js 20+
- A PostgreSQL 14+ database (local, or a free-tier host like Neon/Render)
- A Groq API key
- An SMTP account (Gmail app password works for local dev)
- A Google Cloud project with the Calendar API enabled and OAuth 2.0 credentials

## Setup

### 1. Database

```bash
cd backend
cp .env.example .env
# fill in DATABASE_URL and the other required values (see "Environment variables" below)
npm install
npx prisma migrate dev --name init
```

Then apply the exclusion constraint that Prisma's schema language cannot express (this is the core double-booking prevention mechanism — see ARCHITECTURE.md §7, §9):

```bash
npx prisma db execute --file prisma/manual/001_exclusion_constraint.sql --schema prisma/schema.prisma
```

Seed the first admin account (admins are never self-registered — only patients are):

```bash
SEED_ADMIN_EMAIL=admin@example.com SEED_ADMIN_PASSWORD=ChangeMe123! npm run seed
```

### 2. Backend

```bash
cd backend
npm run dev        # http://localhost:4000
```

Unit tests (no database required — pure logic checks for the double-booking conflict detection and Google Calendar error classification):

```bash
npm test
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev         # http://localhost:5173
```

Log in as the seeded admin, create doctor accounts (with working hours and specialization), then register as a patient to try the booking flow.

## Environment variables

### Backend (`backend/.env`)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | JWT signing secrets (use long random strings) |
| `OAUTH_STATE_SECRET` | Signs the short-lived state token for the Google OAuth redirect flow |
| `CALENDAR_TOKEN_ENC_KEY` | 32-byte hex key (`openssl rand -hex 32`) encrypting stored Google refresh tokens |
| `GROQ_API_KEY` | Groq API key ([console.groq.com/keys](https://console.groq.com/keys)) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `EMAIL_FROM` | SMTP credentials |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` | Google OAuth 2.0 credentials (see below) |
| `FRONTEND_URL` | Used for CORS and post-OAuth redirects |
| `CLINIC_TIMEZONE` | IANA timezone doctors' working hours are interpreted in, e.g. `Asia/Kolkata` |
| `REMINDER_LEAD_HOURS` | Hours before an appointment the reminder email fires (default 24) |
| `MED_REMINDER_TIMES` | Comma-separated clinic-local times for medication reminders, e.g. `08:00,14:00,20:00` |
| `HOLD_TTL_MINUTES` | Slot hold duration (default 5) |
| `PORT` | API port (default 4000) |

### Frontend (`frontend/.env`)

| Variable | Purpose |
|---|---|
| `VITE_API_BASE_URL` | Backend base URL, e.g. `http://localhost:4000` |

## Google Calendar setup

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Calendar API**.
2. Configure the OAuth consent screen (External is fine for testing; add your test doctor Google accounts as test users if the app is in testing mode).
3. Create an **OAuth 2.0 Client ID** (type: Web application).
   - Authorized redirect URI: `http://localhost:4000/api/doctors/me/calendar/callback` (match `GOOGLE_REDIRECT_URI` exactly; update for your deployed backend URL in production).
4. Copy the Client ID and Client Secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
5. In the app: log in as a doctor → **Calendar** → **Connect Google Calendar**. Only the doctor authorizes; the patient is added as an event attendee and receives Google's own invite email — no OAuth needed on the patient side (see ARCHITECTURE.md §14 for why).

## LLM prompts

Exactly as specified by the assignment, sent to Groq (`openai/gpt-oss-120b`, via its OpenAI-compatible chat completions endpoint) with a "respond with JSON only" instruction and validated against a schema before being trusted (see `backend/src/modules/llm/prompts.ts` and `llm.service.ts`).

**Pre-visit summary:**
> Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: `<symptoms>`

**Post-visit summary:**
> Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: `<notes>`

If Groq errors, times out, or returns invalid JSON, the system falls back to showing the raw symptoms/notes and retries automatically up to twice via a background job — booking and clinical-data saves are never blocked by an LLM failure (ARCHITECTURE.md §12).

## Database schema

Full field-level design with constraints, indexes, and the double-booking-prevention rationale is in [ARCHITECTURE.md §7](ARCHITECTURE.md). Summary of tables:

- `users` — patients, doctors, admins (role-based)
- `doctor_profiles` — specialization, working hours, slot duration
- `doctor_leave` — leave date ranges
- `appointments` — the core table; a GiST exclusion constraint prevents any doctor from having two overlapping live (`HELD`/`CONFIRMED`) appointments
- `pre_visit_summaries` / `post_visit_summaries` — LLM outputs, with fallback state
- `notification_log` — unified, idempotent, retryable queue for all email types
- `calendar_sync_queue` — async, retryable queue for Google Calendar operations
- `doctor_calendar_tokens` — encrypted Google refresh tokens

## API reference

All endpoints are under `/api`. Authenticated requests carry `Authorization: Bearer <accessToken>`; the refresh token lives in an httpOnly cookie scoped to `/api/auth`.

### Auth
- `POST /api/auth/register` — patient self-registration
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout` — [authenticated]

### Doctors
- `GET /api/doctors/specializations` — [authenticated]
- `GET /api/doctors?specialization=` — search
- `GET /api/doctors/:id` — profile
- `GET /api/doctors/:id/availability?date=YYYY-MM-DD` — [patient]
- `GET /api/doctors/me` — [doctor]
- `GET /api/doctors/me/calendar/connect` — [doctor] returns `{ url }` to navigate to
- `GET /api/doctors/me/calendar/callback` — public, Google redirects here
- `DELETE /api/doctors/me/calendar` — [doctor]

### Appointments
- `POST /api/appointments/hold` `{doctorId, startTime}` — [patient]
- `POST /api/appointments/:id/confirm` `{symptoms}` — [patient, owner]
- `POST /api/appointments/:id/cancel` — [owner patient/doctor, admin]
- `POST /api/appointments/:id/reschedule` `{newStartTime}` — [patient, owner] — moves the same appointment in place
- `POST /api/appointments/:id/post-visit` `{notes, prescription}` — [doctor, owner]
- `GET /api/appointments/mine` — [patient, doctor]
- `GET /api/appointments/:id` — [owner, admin]

### Admin
- `POST /api/admin/doctors` — create a doctor account + profile
- `PATCH /api/admin/doctors/:id` — update specialization/working hours/slot duration
- `POST /api/admin/doctors/:id/leave` `{startDate, endDate, reason}` — cancels conflicting appointments, notifies patients
- `GET /api/admin/doctors/:id/leave`
- `GET /api/admin/appointments?status=&doctorId=&from=&to=`
- `GET /api/admin/failed-items` — notifications/calendar syncs that exhausted retries

## Background jobs

Run in-process via `node-cron` (`backend/src/jobs/`): hold expiration (1 min), notification dispatch (2 min), reminder scheduling (hourly), calendar sync (1 min), LLM retry (2 min). See ARCHITECTURE.md §15 for the duplicate-execution-prevention design.

**Deployment note:** if the backend is hosted on a free tier that sleeps after inactivity (e.g. Render free), configure an external pinger (cron-job.org / UptimeRobot) against `GET /health` every ~10 minutes, or background jobs will stall while the instance is asleep (ARCHITECTURE.md §19).

## Deployment

- **Frontend:** Vercel (root directory `frontend`, build command `npm run build`, output directory `dist`). `frontend/vercel.json` adds the SPA fallback rewrite (`/(.*)` → `/index.html`) that client-side routing needs — without it, a direct visit or refresh on any route other than `/` 404s.
- **Backend:** Render (root directory `backend`, build command `npm ci --include=dev && npx prisma generate && npm run build`, start command `npm run start`) — Render or any host supporting a long-running Node process (required for `node-cron`). `--include=dev` is required because `NODE_ENV=production` (needed at runtime for secure cross-site cookies) otherwise makes `npm ci` skip `devDependencies`, including TypeScript itself.
- **Database:** Render/Neon Postgres — confirm `btree_gist` can be created

Run `npx prisma migrate deploy` followed by the manual exclusion-constraint SQL against the production database before first deploy. In production, set `FRONTEND_URL` and `GOOGLE_REDIRECT_URI` to the deployed URLs above (not the `localhost` defaults), and add the deployed `GOOGLE_REDIRECT_URI` to the OAuth client's Authorized redirect URIs in Google Cloud Console.

## System design write-up

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full design — sections 9–15 specifically cover double-booking prevention, the slot-hold mechanism, doctor-leave conflict handling, and notification/calendar failure handling in detail.
