# Healthcare Appointment & Follow-up Manager — MASTER BLUEPRINT

Status: Design complete, no application code written yet. This document is the single source of truth for implementation.

---

## 1. Project Overview

A clinic platform with three portals — **Patient**, **Doctor**, **Admin** — built around one core object: the **Appointment**. Patients book slots and describe symptoms; an LLM turns those symptoms into a pre-visit summary with an urgency flag for the doctor; after the visit the doctor's notes/prescription are turned into a patient-friendly post-visit summary; both sides get email confirmations and Google Calendar events; medication reminders fire on a schedule derived from the prescription.

The hardest parts of this system are not the CRUD screens — they are **not losing appointment integrity** under concurrent bookings, **not silently dropping** a doctor's leave conflict, and **not letting a flaky LLM or email/calendar API take the system down**. The blueprint below optimizes for those three things over feature breadth.

---

## 2. Requirements (source of truth: assignment PDF)

**Functional**
- Admin: create/manage doctor profiles (specialization, working hours, slot duration, leave days).
- Patient: register, log in, search doctors by specialization, book a slot.
- Prevent double-booking; handle simultaneous booking attempts safely.
- Doctor leave marked on a date with existing bookings → affected patients notified.
- Patient fills symptom form before confirming → LLM pre-visit summary (urgency + chief complaint + 3 questions) for the doctor.
- Doctor submits post-visit notes + prescription → LLM patient-friendly post-visit summary.
- Medication reminders based on prescription frequency.
- Email: booking confirmation, reminder, cancellation (both parties).
- Google Calendar: event created on booking, updated/deleted on reschedule/cancellation.

**Technical**
- Backend API + Frontend + DB, role-based auth (patient/doctor/admin).
- LLM integration for both summaries, outputs stored in DB.
- Background job for medication reminders + email retries.
- Email service (Nodemailer or equivalent).
- Google Calendar API with OAuth 2.0.
- LLM failures handled gracefully — system must not break.

**Explicitly out of scope** (not requested, not built): payments, video consultation, multi-clinic/multi-tenant support, native mobile apps, SMS/push notifications, real-time websocket slot updates, HIPAA-grade compliance program.

---

## 3. Users & Roles

| Role | Capabilities |
|---|---|
| **Patient** | Register/login, search doctors by specialization, view doctor availability, hold + book a slot, submit symptom form, view pre/post-visit summaries, view/cancel/reschedule own appointments, receive emails + calendar invite. |
| **Doctor** | Login (created by admin), set/view working hours (admin-managed), view upcoming appointments + pre-visit AI summary, submit post-visit notes/prescription, connect Google Calendar (OAuth), mark availability implicitly via admin-set leave. |
| **Admin** | Create/manage doctor accounts + profiles (specialization, working hours, slot duration), create/manage doctor leave days, view all appointments (read-only oversight). |

Auth is role-based (RBAC) on every endpoint; a JWT claim carries `role` and `userId`.

---

## 4. User Flows

**Booking (patient)**
1. Search doctors by specialization → pick doctor → pick date → see computed available slots (working hours − leave − existing HELD/CONFIRMED appointments).
2. Select slot → `POST /appointments/hold` creates a `HELD` row (5-minute TTL). If the slot was just taken, the DB exclusion constraint rejects it → patient sees "slot no longer available" and re-fetches availability.
3. Patient fills symptom form → `POST /appointments/:id/confirm` → re-validates the hold is unexpired and the doctor isn't newly on leave → appointment becomes `CONFIRMED` → confirmation email + calendar event queued, LLM pre-visit summary generated **asynchronously** (booking never waits on the LLM).

**Leave (admin)**
1. Admin marks doctor on leave for a date range.
2. Backend finds all `HELD`/`CONFIRMED` appointments for that doctor in range → marks them `CANCELLED_BY_LEAVE` → queues cancellation email + calendar-deletion job for each affected patient (and doctor).

**Post-visit (doctor)**
1. Doctor opens a `CONFIRMED` (past) appointment → submits notes + structured prescription → appointment moves to `COMPLETED`.
2. LLM converts notes → patient-friendly summary + medication schedule + follow-up steps, stored alongside the raw notes.
3. Medication reminder rows are pre-computed from the structured prescription frequency and queued in `notification_log`.

**Reschedule (patient)**
1. Patient picks a new slot → `POST /appointments/:id/reschedule` moves the same appointment row (§9). A taken slot returns `409` and changes nothing.
2. Calendar event is patched, a fresh confirmation email is queued, and the old pending reminder is replaced.

---

## 5. Architecture

**Style:** Monolithic REST API + separate SPA frontend. No microservices — the assignment's scope (single clinic, moderate traffic) does not justify the operational cost of splitting services; a monolith keeps transactions (the thing that guarantees no double-booking) trivially consistent, which a distributed system would have to work hard to re-earn.

```
┌─────────────────┐        HTTPS/JSON        ┌──────────────────────────┐
│  React (Vite)    │ ───────────────────────▶ │  Node.js / Express API   │
│  SPA — 3 portals  │ ◀─────────────────────── │  (single process)        │
└─────────────────┘                            │                          │
                                                │  ┌────────────────────┐ │
                                                │  │ node-cron jobs      │ │
                                                │  │ (in-process, same   │ │
                                                │  │  Node runtime)      │ │
                                                │  └────────────────────┘ │
                                                └───────────┬──────────────┘
                                                             │ Prisma
                                                    ┌────────▼─────────┐
                                                    │   PostgreSQL      │
                                                    └────────────────────┘
                                        External:  Groq API · SMTP · Google Calendar API
```

- **Frontend/backend boundary:** frontend never talks to Postgres, Groq, SMTP, or Google directly — everything goes through the Express API. Frontend holds only the JWT access token (memory) + refresh token (httpOnly cookie).
- **Background jobs run in the same Node process** as the API (via `node-cron`), not a separate worker service — this avoids needing Redis/a queue broker, which is unjustified complexity for this scope and free-tier hosting. Documented as a scaling limit in §22.
- **Auth:** JWT access token (15 min) + httpOnly refresh-token cookie (7 days, rotated on use). Password hashing with bcrypt.

---

## 6. Technology Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + TypeScript, React Router, plain fetch/axios | Minimal, fast dev loop, no meta-framework tax; deploys as a static bundle. |
| Backend | Node.js + Express + TypeScript | One language across stack; Claude Code is highly effective with it; huge ecosystem for the exact integrations needed (Nodemailer, googleapis). |
| ORM/DB | PostgreSQL + Prisma | Postgres gives real transactions, unique/partial indexes, and row-level locking — the actual mechanism that prevents double-booking. Prisma keeps schema + migrations in one place and is easy for Claude Code to generate/extend safely. |
| Background jobs | `node-cron`, in-process | No extra infra (no Redis/BullMQ) needed at this scale; jobs are idempotent via DB state, so an in-process scheduler is sufficient and free. |
| LLM | Groq API (`openai/gpt-oss-120b`), OpenAI-compatible REST endpoint | Fast inference, generous free tier, zero SDK dependency — called via plain `fetch`, same "respond with JSON only" + Zod-validation pattern as any other provider. |
| Email | Nodemailer over SMTP (provider-agnostic: Gmail app password for dev, Brevo/SMTP2GO free tier for prod) | Zero paid dependency, works with any SMTP host via env config — satisfies "minimal dependencies." |
| Calendar | Google Calendar API v3 + `googleapis`, OAuth 2.0 (Authorization Code) | Required by assignment; only the **doctor** authorizes (see §14) — avoids forcing every patient through Google OAuth. |
| Auth | JWT (`jsonwebtoken`) + `bcrypt` | Stateless, simple, no session store needed. |
| Validation | `zod` | Shared schema validation for API input and LLM JSON output parsing. |
| Date/timezone | `date-fns` + `date-fns-tz` (or `luxon`) | Non-negotiable: `working_hours` are local wall-clock strings while storage is UTC `timestamptz`. Hand-rolled `Date` arithmetic silently produces wrong slots across a DST boundary. This is the one dependency worth spending against "minimal dependencies." |
| Deployment | Render (backend web service) + Render/Neon Postgres (free tier) + Vercel (frontend static) | Free-tier throughout. **Caveat:** Render's *free* web service spins down after ~15 min without HTTP traffic, which stops `node-cron` — see §19 for the required external-pinger mitigation. |

---

## 7. Database Design

`status` enums are Postgres enums. All timestamps are `timestamptz`, stored/compared in UTC; the clinic operates in a single configured timezone (see §22).

### `users`
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| email | text UNIQUE NOT NULL | |
| password_hash | text NOT NULL | bcrypt |
| role | enum(patient, doctor, admin) NOT NULL | |
| name | text NOT NULL | |
| phone | text NULL | |
| created_at | timestamptz DEFAULT now() | |

### `doctor_profiles`
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid FK → users.id UNIQUE NOT NULL | one profile per doctor user |
| specialization | text NOT NULL | indexed for search |
| bio | text NULL | |
| working_hours | jsonb NOT NULL | e.g. `{"mon":[["09:00","13:00"],["14:00","17:00"]], ...}` |
| slot_duration_minutes | int NOT NULL DEFAULT 30 | |
| created_at | timestamptz DEFAULT now() | |

Index: `(specialization)`.

### `doctor_leave`
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| doctor_id | uuid FK → doctor_profiles.id NOT NULL | |
| start_date | date NOT NULL | |
| end_date | date NOT NULL | inclusive |
| reason | text NULL | |
| created_by | uuid FK → users.id NOT NULL | admin |
| created_at | timestamptz DEFAULT now() | |

Index: `(doctor_id, start_date, end_date)`.

### `appointments` (the integrity-critical table)
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| patient_id | uuid FK → users.id NOT NULL | |
| doctor_id | uuid FK → doctor_profiles.id NOT NULL | |
| start_time | timestamptz NOT NULL | |
| end_time | timestamptz NOT NULL | |
| status | enum(HELD, CONFIRMED, EXPIRED, CANCELLED, CANCELLED_BY_LEAVE, COMPLETED) NOT NULL | `EXPIRED` = abandoned hold (see below); `COMPLETED` set by post-visit submission |
| hold_expires_at | timestamptz NULL | set only while status=HELD |
| symptoms_text | text NULL | filled at confirm step |
| google_event_id | text NULL | set once calendar event created |
| created_at | timestamptz DEFAULT now() | |
| updated_at | timestamptz DEFAULT now() | |

**Status transitions** (the only legal ones):
`HELD → CONFIRMED` (confirm) · `HELD → EXPIRED` (expiry job) · `CONFIRMED → CANCELLED` (patient/doctor/admin cancel) · `CONFIRMED|HELD → CANCELLED_BY_LEAVE` (leave conflict) · `CONFIRMED → COMPLETED` (doctor submits post-visit notes).

`EXPIRED` is deliberately distinct from `CANCELLED`: an abandoned hold must not trigger a cancellation email and must not appear in the patient's appointment history, and collapsing the two would make both behaviours impossible to express.

**Critical constraint (double-booking prevention):**
```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE appointments ADD CONSTRAINT no_doctor_overlap
  EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(start_time, end_time) WITH &&
  ) WHERE (status IN ('HELD', 'CONFIRMED'));
```
An exclusion constraint over "live" statuses only. A simpler `UNIQUE (doctor_id, start_time)` was considered and **rejected**: it only catches identical start times, so the moment an admin changes `slot_duration_minutes` (or working hours shift the grid) while bookings exist, 10:00–11:00 and 10:30–11:00 coexist happily — two distinct start times, constraint satisfied, doctor double-booked. The range-overlap form is correct under any slot-grid change. Cancelled/expired/completed rows are excluded, so a freed slot is immediately re-bookable.

A violation raises Postgres `exclusion_violation` (SQLSTATE `23P01`), which the API maps to `409 Conflict` (§9).

Indexes: `(doctor_id, start_time)` (availability queries; the GiST constraint indexes the range separately), `(patient_id, start_time)`, `(status, hold_expires_at)` for the expiry job.

### `pre_visit_summaries`
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| appointment_id | uuid FK → appointments.id UNIQUE NOT NULL | |
| urgency | enum(Low, Medium, High, Unknown) NOT NULL DEFAULT 'Unknown' | |
| chief_complaint | text NULL | null while PENDING; raw symptom text on failure |
| suggested_questions | jsonb NOT NULL DEFAULT '[]' | array of ≤3 strings |
| llm_status | enum(PENDING, SUCCESS, FAILED) NOT NULL DEFAULT 'PENDING' | row is inserted as PENDING at confirm time |
| attempts | int NOT NULL DEFAULT 0 | incremented per LLM call; retry job caps at 2 |
| raw_llm_response | jsonb NULL | audit trail |
| created_at | timestamptz DEFAULT now() | |

### `post_visit_summaries`
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| appointment_id | uuid FK → appointments.id UNIQUE NOT NULL | |
| doctor_notes | text NOT NULL | raw clinical notes |
| prescription | jsonb NOT NULL | array of `{drug, dosage, frequency_per_day, duration_days, instructions?}`; only the numeric fields drive reminder scheduling (§13) |
| patient_summary | text NULL | LLM output; null while PENDING or on failure |
| llm_status | enum(PENDING, SUCCESS, FAILED) NOT NULL DEFAULT 'PENDING' | |
| attempts | int NOT NULL DEFAULT 0 | incremented per LLM call; retry job caps at 2 |
| raw_llm_response | jsonb NULL | |
| created_at | timestamptz DEFAULT now() | |

### `notification_log` (unifies email + reminders, gives idempotency + retry)
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| type | enum(BOOKING_CONFIRMATION, REMINDER, CANCELLATION, LEAVE_CONFLICT, MED_REMINDER) NOT NULL | |
| recipient_id | uuid FK → users.id NOT NULL | |
| appointment_id | uuid FK → appointments.id NULL | |
| channel | enum(EMAIL) NOT NULL DEFAULT 'EMAIL' | extensible later |
| status | enum(PENDING, SENDING, SENT, FAILED) NOT NULL DEFAULT 'PENDING' | `SENDING` = claimed by a dispatch tick (§13) |
| attempts | int NOT NULL DEFAULT 0 | |
| idempotency_key | text UNIQUE NOT NULL | see §13 |
| scheduled_at | timestamptz NOT NULL | when it should be sent; part of the idempotency key, so it must be a *stable, derived* value — never `now()` (§13) |
| sent_at | timestamptz NULL | |
| created_at | timestamptz DEFAULT now() | |

Index: `(status, scheduled_at)` for the dispatch job.

### `calendar_sync_queue`
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| appointment_id | uuid FK → appointments.id NOT NULL | |
| operation | enum(CREATE, UPDATE, DELETE) NOT NULL | |
| status | enum(PENDING, DONE, FAILED) NOT NULL DEFAULT 'PENDING' | |
| attempts | int NOT NULL DEFAULT 0 | |
| created_at | timestamptz DEFAULT now() | ordering key — rows for one appointment MUST be processed FIFO (§14) |

Index: `(status, created_at)` for the sync job.

The Google event id is **derived deterministically** from the appointment id rather than left to Google (§14), which makes `events.insert` idempotent under retry — a network timeout after Google already created the event cannot produce a duplicate.

### `doctor_calendar_tokens`
| Field | Type | Notes |
|---|---|---|
| id | uuid PK | |
| doctor_id | uuid FK → doctor_profiles.id UNIQUE NOT NULL | |
| refresh_token | text NOT NULL | AES-256-GCM encrypted at rest |
| connected_at | timestamptz DEFAULT now() | |

---

## 8. API Design

Auth: `Bearer <JWT>` unless noted. Role required in brackets.

**Auth**
- `POST /api/auth/register` — patient self-registration — public
- `POST /api/auth/login` — issue access + refresh token — public
- `POST /api/auth/refresh` — rotate access token from refresh cookie — public (cookie required)
- `POST /api/auth/logout` — clear refresh cookie — [any authenticated]

**Doctors / Admin**
- `POST /api/admin/doctors` — create doctor account + profile — [admin]
- `PATCH /api/admin/doctors/:id` — update specialization/working hours/slot duration — [admin]
- `POST /api/admin/doctors/:id/leave` — create leave period, triggers conflict handling — [admin]
- `GET /api/admin/doctors/:id/leave` — list leave — [admin]
- `GET /api/admin/appointments?status=&doctorId=&from=&to=` — clinic-wide appointment oversight — [admin]
- `GET /api/admin/failed-items` — `notification_log` and `calendar_sync_queue` rows in terminal `FAILED` state, for operational visibility (§13, §14, §17) — [admin]
- `GET /api/specializations` — distinct specializations, to populate patient search — [any authenticated]
- `GET /api/doctors?specialization=` — search doctors — [patient, public optional]
- `GET /api/doctors/:id/availability?date=` — computed free slots for a date — [patient]
- `GET /api/doctors/me` — doctor's own profile + calendar-connection status — [doctor]

**Appointments**
- `POST /api/appointments/hold` — `{doctorId, startTime}` → creates HELD row — [patient]
- `POST /api/appointments/:id/confirm` — `{symptoms}` → validates hold, confirms, triggers pre-visit LLM + notifications + calendar (async) — [patient, owner]
- `POST /api/appointments/:id/cancel` — cancels, triggers notifications + calendar deletion — [patient/doctor owner, admin]
- `POST /api/appointments/:id/reschedule` — `{newStartTime}` → moves the **same appointment row** to the new slot (§9), keeping its symptoms, pre-visit summary and calendar event — [patient, owner]
- `GET /api/appointments/mine` — patient's or doctor's appointments (excludes `EXPIRED` holds) — [patient, doctor]
- `GET /api/appointments/:id` — full detail incl. pre/post-visit summary — [owner patient, owner doctor, admin]

**Post-visit**
- `POST /api/appointments/:id/post-visit` — `{notes, prescription}` → sets appointment `COMPLETED`, triggers post-visit LLM + med-reminder scheduling — [doctor, owner]

**Google Calendar** — note these are browser-navigation endpoints, not XHR, so they cannot carry a `Bearer` header (§14):
- `GET /api/doctors/me/calendar/connect` — issues a short-lived signed `state` token identifying the doctor, then 302s to Google's consent screen — [doctor; authenticated via the refresh cookie, not a Bearer header]
- `GET /api/doctors/me/calendar/callback` — **public route** (Google calls it with no session); the doctor's identity comes from the signed `state` param, which is verified before the code exchange — public
- `DELETE /api/doctors/me/calendar` — disconnect, deletes stored refresh token — [doctor]

All mutating endpoints validate body with `zod`; all appointment endpoints check ownership (patient/doctor id on the row) or admin role server-side, never trust client-supplied ids for authorization.

---

## 9. Appointment / Concurrency Strategy

**Slot generation is computed, not pre-materialized.** For a given doctor + date: take `working_hours[weekday]` ranges (local wall-clock, converted to UTC through `CLINIC_TIMEZONE` with a DST-aware date library — see §6), slice into `slot_duration_minutes` chunks, subtract any date covered by `doctor_leave`, then subtract every candidate slot whose `[start, end)` range **overlaps** an existing `HELD`/`CONFIRMED` appointment for that doctor. Overlap, not start-time equality — otherwise a slot-duration change leaves half-covered slots looking free. This is a read-only query — no rows are written until a patient actually attempts to hold a slot, so there is nothing to garbage-collect for slots nobody looked at.

**Double-booking prevention — the core mechanism is a database constraint, not application logic:**
```sql
ALTER TABLE appointments ADD CONSTRAINT no_doctor_overlap
  EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(start_time, end_time) WITH &&
  ) WHERE (status IN ('HELD', 'CONFIRMED'));
```
`POST /appointments/hold` does a plain `INSERT`. Two concurrent requests for overlapping times with the same doctor race at the database, and Postgres guarantees exactly one succeeds — the loser gets an `exclusion_violation` (SQLSTATE `23P01`), which the API maps to `409 Conflict` with a "slot just taken" message. **No explicit application-level locking, mutex, or `SELECT ... FOR UPDATE` is needed** — the constraint is the lock, enforced atomically by the database regardless of how many API instances are running. This is deliberately simpler than a distributed lock and correct by construction.

Why range-overlap rather than `UNIQUE (doctor_id, start_time)`: the unique form is only sound while every appointment sits on one fixed grid. An admin editing `slot_duration_minutes` on a doctor who already has bookings breaks that assumption immediately (10:00–11:00 and 10:30–11:00 have different start times and would both be admitted). See §7.

**Hold → Confirm → expire:**
- Hold: insert `status=HELD`, `hold_expires_at = now() + 5 minutes`.
- Confirm:
  ```sql
  UPDATE appointments SET status='CONFIRMED', symptoms_text=$1, updated_at=now()
  WHERE id=$2 AND patient_id=$3 AND status='HELD' AND hold_expires_at > now()
    AND NOT EXISTS (
      SELECT 1 FROM doctor_leave l
      WHERE l.doctor_id = appointments.doctor_id
        AND appointments.start_time::date BETWEEN l.start_date AND l.end_date
    );
  ```
  If zero rows are affected: the hold expired, was never this patient's, or the doctor went on leave in the meantime — return `410 Gone` ("hold no longer valid, please pick a new slot"). The expiry re-check is defense-in-depth over the background job (it makes expiry correct even if the cron tick is late); the leave re-check closes the write-skew window described in §11.
- Expiry job (every 1 min): `UPDATE appointments SET status='EXPIRED' WHERE status='HELD' AND hold_expires_at < now()`. The exclusion constraint ignores `EXPIRED`, so the slot becomes bookable again. `EXPIRED` — not `CANCELLED` — so that no cancellation email is generated and abandoned holds stay out of the patient's history.

**Reschedule — in place, on the same row.** `POST /appointments/:id/reschedule` runs a single `UPDATE` moving `start_time`/`end_time` to the new slot. If the new slot is taken, the exclusion constraint rejects the update with `23P01` → `409`, and the appointment is left exactly where it was. Keeping the same row id is what makes the rest of the system work without special cases: `symptoms_text`, the `pre_visit_summaries` row (`UNIQUE(appointment_id)`) and `google_event_id` all travel with it, so the doctor still sees the pre-visit summary and §14 can issue a genuine `events.patch` against an event id that actually exists.

A hold-new-then-cancel-old flow was considered and rejected: it produces two rows, orphaning the pre-visit summary on the cancelled one and leaving the new one with a null `google_event_id` — which contradicts the calendar `UPDATE` path entirely.

Reschedule also queues an `UPDATE` calendar sync and a fresh confirmation notification, and invalidates any already-scheduled `REMINDER` row for the old time (delete `PENDING` reminders for that appointment; `schedule-reminders` re-creates one for the new time on its next tick).

**Cancellation:** `status='CANCELLED'`; triggers a `CANCELLATION` notification row and a `DELETE` `calendar_sync_queue` entry if a `google_event_id` exists (or if a `CREATE` is still pending — see §14).

**Patient-side overlap is deliberately not constrained.** A patient may hold overlapping appointments with two different doctors; the clinic has no stake in a patient's personal calendar, and enforcing it would add a second exclusion constraint for no functional gain.

---

## 10. Slot Hold Strategy

- Hold TTL: 5 minutes, fixed (not user-configurable) — long enough to fill a symptom form, short enough that abandoned holds don't meaningfully reduce availability.
- A hold is scoped to `(patient_id, appointment_id)`; only that patient can confirm it.
- No polling/websocket "someone else is looking at this slot" indicator — out of scope; a 409 on hold attempt is sufficient per the assignment's requirement ("handle simultaneous booking attempts safely"), not "show live contention."
- If a patient abandons a hold, the expiry job flips it to `EXPIRED` within 1 minute of TTL expiry (worst case ~6 minutes total: 5 min TTL + up to 1 min until the next cron tick). No email is sent and the row is filtered out of `GET /appointments/mine`.
- Even if the expiry job is stalled entirely (e.g. a sleeping free-tier instance, §19), correctness holds: the confirm statement re-checks `hold_expires_at > now()`, so an expired hold can never be confirmed. A stalled job only delays the slot returning to the availability list.

---

## 11. Doctor Leave Strategy

1. Admin calls `POST /api/admin/doctors/:id/leave` with `{startDate, endDate, reason}`.
2. In a single transaction: insert the `doctor_leave` row, then `SELECT` all `appointments` for that doctor with `status IN ('HELD','CONFIRMED')` and `start_time` in `[startDate, endDate]`.
3. For each affected appointment: `status='CANCELLED_BY_LEAVE'`; insert a `LEAVE_CONFLICT` row into `notification_log` for the patient (and a courtesy one for the doctor); if `google_event_id` is set, insert a `DELETE` row into `calendar_sync_queue`.
4. The leave-creation request itself only writes rows (fast, transactional, can't partially fail) — actually **sending** the email and deleting the calendar event happens asynchronously via the existing notification/calendar retry jobs (§15), so a slow SMTP server or Google API outage never blocks or fails the admin's leave request.
5. The `LEAVE_CONFLICT` email includes a direct link to re-book with the same doctor (or search other doctors of the same specialization).

Future availability queries automatically exclude leave dates (§9), so no separate "block slots" step is needed going forward.

**Closing the write-skew window.** Steps 2–3 run at READ COMMITTED, so a patient confirming a slot *concurrently* with leave creation could insert after the `SELECT` and never be cancelled or notified — availability would exclude them going forward, but that one appointment slips through silently. Rather than escalating the whole transaction to SERIALIZABLE (and having to handle serialization failures on an admin-facing endpoint), the confirm statement itself carries a `NOT EXISTS (SELECT 1 FROM doctor_leave …)` guard (§9). Whichever transaction commits second sees the other's effect: either the leave row is visible to confirm (confirm fails with `410`), or the appointment is visible to the leave scan (it gets cancelled and notified). The hole is closed on the cheap side.

---

## 12. LLM Architecture

Both prompts are sent to Groq with a strict "return JSON only" instruction and validated against a `zod` schema before being trusted. **The LLM never determines booking eligibility, diagnosis, or treatment — it only summarizes/structures human-provided text.** Every rendered summary carries a fixed UI disclaimer ("AI-generated summary — clinical judgment governs care"); it is a frontend constant, not a stored column.

**Pre-visit summary**
- Trigger: `POST /appointments/:id/confirm` inserts the `pre_visit_summaries` row as `llm_status='PENDING'` (`chief_complaint` null, `urgency='Unknown'`) inside the confirm transaction, then fires the LLM call **after** the response is returned — booking itself never blocks on the LLM. Inserting the PENDING row up front is what gives the retry job something to find if the process dies mid-call.
- Prompt (per assignment spec): *"Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: `<symptoms>`"* — instructed to respond as JSON: `{"urgency": "Low|Medium|High", "chiefComplaint": string, "suggestedQuestions": [string, string, string]}`.
- Validate with zod (`urgency` in enum, `suggestedQuestions` length ≤ 3, all strings non-empty). On success: `pre_visit_summaries` row with `llm_status='SUCCESS'`.
- **On failure** (API error, timeout, malformed JSON, schema mismatch): write `llm_status='FAILED'`, `attempts += 1`, `urgency='Unknown'`, `chief_complaint` = the raw symptom text (truncated to 500 chars), `suggested_questions=[]`. Doctor portal renders the raw symptoms with an "AI summary unavailable" badge instead of erroring. The `retry-llm-fallbacks` job re-attempts rows with `llm_status IN ('PENDING','FAILED') AND attempts < 2`; after that it stays in the fallback state permanently — no infinite retries.
- Booking succeeds and the confirmation email sends regardless of LLM outcome.

**Post-visit summary**
- Trigger: `POST /appointments/:id/post-visit` with doctor notes + structured prescription.
- Prompt (per assignment spec): *"Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: `<notes>`"* — the structured prescription (drug/dosage/frequency/duration, entered by the doctor as data, not free text) is included in the prompt context so the LLM's medication-schedule wording matches the actual structured data, but reminder scheduling itself (§13) is computed from the structured `prescription` field directly, **never parsed out of LLM prose** — that keeps reminder timing deterministic and independent of LLM output quality.
- Same validate/fallback pattern: on failure, `patient_summary = null`, `llm_status='FAILED'`, `attempts += 1`, and the patient portal falls back to rendering the doctor's raw notes plainly. Same 2-attempt cap via the same retry job.
- Post-visit save (notes + prescription) succeeds, the appointment moves to `COMPLETED`, and medication reminders are scheduled regardless of LLM outcome — the LLM only affects the human-readable summary text.

**Storage:** both raw LLM response (`jsonb`) and parsed fields are kept for audit/debugging.

---

## 13. Notification Architecture

Single `notification_log` table backs every email type, giving one retry/idempotency mechanism instead of five.

- **Idempotency key** = `sha256(type + ':' + appointmentId + ':' + recipientId + ':' + scheduledAt.toISOString())`, stored `UNIQUE`. Any code path that would create a duplicate notification (e.g., a retried request handler, a cron tick that double-fires) hits the unique constraint and is safely ignored (`ON CONFLICT DO NOTHING`).
  **`scheduled_at` must be a stable derived value, never `now()`** for anything a recurring job inserts. Because it is part of the key, using `now()` in the hourly reminder tick would produce a different key every hour and mail the patient 24 times. Rules: one-shot events (confirmation, cancellation, leave conflict) use `now()` safely because they're inserted exactly once by a request handler; recurring-job inserts must derive it (`appointment.start_time - 24h`, or the medication slot's calendar time).
- **Booking confirmation / cancellation / leave-conflict:** row inserted synchronously (fast, in-transaction) with `status='PENDING'`, `scheduled_at=now()`; the actual send happens in the dispatch job within ~2 minutes.
- **Reminder** (appointment reminder, 24h before visit): the hourly tick inserts a `REMINDER` row for any `CONFIRMED` appointment **starting within the next 24 hours** (not a 24–25h band — a band lets one missed tick drop the reminder permanently), with `scheduled_at = start_time - 24h`. Because that value is derived from the appointment rather than the clock, the idempotency key is identical on every tick and `ON CONFLICT DO NOTHING` collapses the repeats. A rescheduled appointment has its `PENDING` reminder deleted (§9) so the next tick regenerates one at the new time.
- **Medication reminders:** computed once, at post-visit save time, directly from the structured `prescription` (`frequency_per_day`, `duration_days`) — e.g. 3×/day for 5 days → 15 rows, each `scheduled_at` set to a fixed clinic-local slot (08:00/14:00/20:00, configurable) on each of the 5 days. Computed upfront rather than "just-in-time" so the dispatch job only ever has to ask "what's due now," not "what should exist."
- **Dispatch job** (every 2 min) — **claim, then send.** The batch is claimed in one atomic statement before any SMTP call:
  ```sql
  UPDATE notification_log SET status='SENDING', attempts = attempts + 1
  WHERE id IN (
    SELECT id FROM notification_log
    WHERE status IN ('PENDING','FAILED') AND attempts < 5 AND scheduled_at <= now()
    ORDER BY scheduled_at LIMIT 100
    FOR UPDATE SKIP LOCKED
  ) RETURNING *;
  ```
  Then for each returned row: send via Nodemailer; on success `status='SENT', sent_at=now()`; on failure `status='FAILED'` (eligible again next tick). After 5 attempts the row stops being selected and surfaces in `GET /api/admin/failed-items` rather than being retried forever. Retry cadence is a **fixed 2-minute interval, not exponential backoff** — adequate at this volume, and stated plainly so nobody looks for backoff code that isn't there.
- **Duplicate prevention across job runs:** the claim-first pattern is the reason this holds. `node-cron` does *not* suppress overlapping executions, and 100 sequential SMTP sends can easily exceed the 2-minute tick — with a select-send-then-mark design the next tick would re-select the same rows and send every email twice. Claiming into `SENDING` first (plus `FOR UPDATE SKIP LOCKED`) makes an overlapping tick, a second instance, or a redeploy race find nothing to take. Duplicate *row creation* is separately prevented by the unique idempotency key.
- **Delivery is at-least-once, by design.** A crash between a successful SMTP handoff and the `SENT` write re-sends that email on the next tick. Exactly-once would require a distributed transaction with the mail provider; for appointment and medication emails a rare duplicate is strictly preferable to a rare silent drop.

---

## 14. Google Calendar Architecture

**Only the doctor authorizes Google Calendar** — not every patient. The doctor's calendar event lists the patient as an **attendee** by email; Google's own invite/notification system emails the patient an "Add to Calendar" invite as a side effect of `sendUpdates: 'all'`, with zero OAuth burden on the patient. This is the simplest design that still satisfies "calendar event created for both."

- **OAuth flow:** Authorization Code flow, scope `https://www.googleapis.com/auth/calendar.events`, with `access_type=offline` and `prompt=consent` — **both are required**, or Google returns no `refresh_token` on re-authorization and the integration silently stops working after the first access token expires.
  - Doctor clicks "Connect Google Calendar" → `GET /api/doctors/me/calendar/connect`. This is a **browser navigation, not an XHR**, so it cannot carry a `Bearer` header: the route authenticates from the httpOnly refresh cookie, mints a short-lived signed `state` token (JWT, ~10 min, containing `doctorId`), and 302s to Google.
  - `GET /api/doctors/me/calendar/callback` is a **public route** — Google calls it with no session of any kind. The doctor's identity comes exclusively from verifying the signed `state`, which doubles as the CSRF defense; an unverifiable `state` is rejected before the code exchange.
  - The callback exchanges the code, stores the encrypted `refresh_token` in `doctor_calendar_tokens`, and redirects back to the doctor portal. Access tokens are never stored — `googleapis`'s `OAuth2Client` mints one from the refresh token on demand.
- **Token storage:** `refresh_token` encrypted at rest with AES-256-GCM using a server-side key from `CALENDAR_TOKEN_ENC_KEY` env var.
- **Event creation (on confirm):** insert into `calendar_sync_queue` (`operation='CREATE'`) instead of calling the Google API inline — the `sync-calendar` job processes the queue: builds the event (`summary`, `start/end` in clinic timezone, `attendees:[{email: patient.email}]`, `sendUpdates:'all'`), calls `calendar.events.insert`, marks the queue row `DONE`.
  **The event id is supplied by us, not Google:** a deterministic value derived from the appointment id (base32hex of the uuid, which satisfies Google's id charset rules) is passed on insert and written to `appointments.google_event_id`. This makes `insert` idempotent — a retry after a network timeout that Google actually processed returns `409 alreadyExists`, which the job treats as success rather than creating a second event on the doctor's calendar.
- **Update (reschedule):** queue `operation='UPDATE'`; the job calls `calendar.events.patch` with the new start/end against the stored `google_event_id`. This works precisely because reschedule mutates the appointment in place (§9) and the event id therefore still belongs to the row being rescheduled.
- **Delete (cancel / leave conflict):** queue `operation='DELETE'`; the job calls `calendar.events.delete`.
- **Ordering is mandatory, per appointment.** The job processes rows `ORDER BY created_at`, and never runs an operation for an appointment that has an older `PENDING` row still outstanding. Without this, a book-then-cancel inside one tick interval can run `DELETE` first — see the null `google_event_id` and no-op — after which `CREATE` runs and leaves a live calendar event for a cancelled appointment that nothing will ever clean up. Concretely: a `DELETE` whose appointment still has a `PENDING` `CREATE` **waits** (stays `PENDING`) rather than no-opping. A `DELETE` on an appointment with no `google_event_id` and no pending `CREATE` is a genuine no-op — the doctor simply never connected a calendar, and cancellation is never blocked by calendar state.
- **Failure/retry:** any Google API error (expired/revoked token, rate limit, transient 5xx) leaves the queue row `PENDING` with `attempts += 1`; retried by the same job up to 5 attempts, then marked `FAILED` and surfaced in `GET /api/admin/failed-items`. A revoked token additionally clears `doctor_calendar_tokens` so the portal prompts the doctor to reconnect. Calendar failures never block booking, confirmation, or email — they're strictly best-effort and asynchronous, exactly like notifications.
- **If the doctor hasn't connected Calendar at all:** booking/confirm/cancel flows behave identically, just without a calendar event; the API never requires it.

---

## 15. Background Jobs

All run in-process via `node-cron` inside the single backend service (see §6 for why no separate worker/queue infra is used at this scale).

| Job | Interval | Responsibility |
|---|---|---|
| `expire-holds` | every 1 min | Flip expired `HELD` → `EXPIRED`, releasing the exclusion constraint so the slot is bookable again. |
| `dispatch-notifications` | every 2 min | Claim a batch into `SENDING`, then send via Nodemailer (§13). |
| `schedule-reminders` | every 1 hour | Insert `REMINDER` rows for `CONFIRMED` appointments starting within 24h, with a derived `scheduled_at` so the idempotency key is stable across ticks. |
| `sync-calendar` | every 1 min | Process `calendar_sync_queue` FIFO per appointment (create/update/delete) against the Google Calendar API. |
| `retry-llm-fallbacks` | every 2 min (piggybacks on the dispatch tick) | Re-attempt summary rows with `llm_status IN ('PENDING','FAILED') AND attempts < 2`. |

**Duplicate execution prevention.** Two distinct mechanisms, because idempotency alone is not sufficient:

1. **Claim before side effect.** `node-cron` does not skip a tick because the previous one is still running, so any job whose work takes longer than its interval *will* overlap itself. Jobs with an external side effect (`dispatch-notifications`, `sync-calendar`) therefore claim their batch in one atomic `UPDATE … FOR UPDATE SKIP LOCKED RETURNING` before making a single network call (§13). An overlapping tick, a second instance, or a redeploy race finds the rows already claimed. Each job additionally holds an in-process `isRunning` guard as a cheap first line of defence.
2. **Idempotent state transitions.** Jobs with no external side effect (`expire-holds`, `schedule-reminders`) are pure conditional `UPDATE`/`INSERT … ON CONFLICT DO NOTHING` statements — running them twice is genuinely a no-op.

Rows stuck in `SENDING`/claimed state for more than 10 minutes (i.e. the process died mid-send) are reset to `FAILED` by the next dispatch tick so they re-enter the retry path; this is the price of at-least-once delivery (§13). Single-instance deployment (§6, §22) means there is no cross-instance race today, but nothing above depends on that assumption.

---

## 16. Security

- **Passwords:** bcrypt, cost factor 12.
- **Auth:** JWT access token (15 min expiry, `role`+`userId` claims) + httpOnly refresh-token cookie (7 days, rotated on every refresh, revocable via a `token_version` column on `users` bumped on logout-all/password-change). `Secure` and `SameSite` are environment-conditional, not fixed: frontend (Vercel) and backend (Render) sit on different registrable domains in production — genuinely cross-site — so the cookie needs `SameSite=None; Secure` there, while local dev (same site, different ports only) uses `SameSite=Lax` over plain HTTP. A fixed `SameSite=Strict`/`Lax` would work in local testing and then silently fail to be sent by the browser once deployed, since both block cross-site `fetch`/XHR outright.
- **RBAC:** Express middleware resolves role from the verified JWT; every route declares its allowed roles; ownership checks (e.g., "this appointment belongs to this patient/doctor") are enforced server-side against the authenticated user id, never a client-supplied id.
- **Input validation:** `zod` schemas on every request body/query param; reject unknown fields.
- **Secrets/env vars:** all credentials (DB URL, JWT secret, Groq key, SMTP creds, Google OAuth client secret, calendar token encryption key) via `.env`, never committed; `.env.example` documents required keys with placeholder values.
- **OAuth token protection:** Google refresh tokens encrypted at rest (§14); never returned in any API response.
- **Sensitive healthcare data:** symptom text, clinical notes, and prescriptions are only ever returned to the owning patient, the owning doctor, or admin (read-only); no endpoint returns another patient's data. HTTPS enforced in production (Render/Vercel default). No PHI logged in plaintext (log appointment ids, not symptom text).
- **Rate limiting:** `express-rate-limit` on `/api/auth/*` (e.g., 10 req/min/IP) to blunt credential stuffing; a lighter global limit on the rest of the API.
- **CORS:** locked to the deployed frontend origin only.
- **Security headers:** `helmet` middleware.

---

## 17. Error Handling

General principle: **the booking/clinical-data path never fails because of a downstream integration (LLM, email, calendar).** Those are all queued and retried asynchronously; only validation errors and genuine conflicts (409 on double-hold, 410 on expired hold) are surfaced synchronously to the user.

- Centralized Express error-handling middleware maps: `ZodError` → 400, **`exclusion_violation` (`23P01`) on `no_doctor_overlap` → 409** ("slot just taken"), `unique_violation` (`23505`) → 409 (duplicate email on register, duplicate idempotency key), expired/invalid hold (zero rows updated on confirm) → 410, not-found/ownership mismatch → 404, JWT invalid/expired → 401, everything else → 500 with a generic message (no stack traces to clients).
- All external calls (Groq, Nodemailer, Google) are wrapped in try/catch and never thrown out of a request handler that also performs a DB write the user is waiting on — they write to their respective queue/log tables instead (§12–§15).
- Background jobs log failures with enough context (job name, row id, attempt count) to be debuggable, and cap retries (5 for notifications/calendar, 2 for LLM) so a permanently-broken integration doesn't spin forever — it surfaces in an admin "failed items" view instead.

---

## 18. Project Structure

```
healthcare-appointment-manager/
├── backend/
│   ├── src/
│   │   ├── config/            # env loading, constants
│   │   ├── db/                # Prisma client singleton
│   │   ├── middleware/        # auth, rbac, error handler, rate limit
│   │   ├── modules/
│   │   │   ├── auth/          # routes, controller, service
│   │   │   ├── doctors/       # profile, availability, leave
│   │   │   ├── appointments/  # hold/confirm/cancel/reschedule
│   │   │   ├── llm/           # pre-visit + post-visit prompt/parse/fallback
│   │   │   ├── notifications/ # notification_log service + templates
│   │   │   ├── calendar/      # OAuth, event CRUD, sync queue
│   │   │   └── admin/         # doctor management
│   │   ├── jobs/               # node-cron job definitions (§15)
│   │   ├── lib/                 # nodemailer client, groq client, google client, crypto
│   │   ├── app.ts
│   │   └── server.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── portals/
│   │   │   ├── patient/
│   │   │   ├── doctor/
│   │   │   └── admin/
│   │   ├── components/        # shared UI
│   │   ├── api/                # typed API client
│   │   ├── auth/                # auth context, route guards
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── README.md
└── ARCHITECTURE.md
```

No `node_modules`, `.env`, `dist/`, `.vscode/`, or other build/editor artifacts are committed (per submission guidelines).

---

## 19. Deployment

| Component | Service | Notes |
|---|---|---|
| Frontend | Vercel (or Netlify) free tier | Static Vite build. |
| Backend API + cron jobs | Render web service | Long-running Node process — required so `node-cron` jobs run at all (a serverless function platform would not keep them alive). |
| Database | Render PostgreSQL free tier (or Neon free tier) | Managed Postgres. Confirm `btree_gist` can be created — it ships with both, and the exclusion constraint in §7 depends on it. Automated backups are paid-tier only; acceptable at assignment scope. |
| Keep-alive pinger | cron-job.org / UptimeRobot free tier | **Required on Render's free tier** — see below. |

**Render free-tier spin-down (must be mitigated, not ignored).** A free Render web service sleeps after ~15 minutes without inbound HTTP traffic, and a sleeping process runs no `node-cron` ticks: holds don't expire, queued emails don't dispatch, medication reminders miss their slot. Two things make this survivable:

1. **Every job is a catch-up query.** Nothing is scheduled "in memory" — each job asks the database *what is due now* (`scheduled_at <= now()`), so an instance that wakes after two hours immediately drains everything it missed. Work is delivered late, never lost. This is the main reason `scheduled_at` lives in the database rather than in a timer.
2. **An external pinger hits `GET /health` every 10 minutes**, which keeps the instance awake in practice. Set this up as part of deployment; it is not optional if medication reminders are expected to arrive on time.

Upgrading to Render's paid Starter tier removes the constraint entirely and is the right call for anything beyond a demo.

**Environment variables** (names only, no real values — mirrored in `.env.example`):

Backend:
```
DATABASE_URL=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
CALENDAR_TOKEN_ENC_KEY=
GROQ_API_KEY=
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=
OAUTH_STATE_SECRET=
FRONTEND_URL=
CLINIC_TIMEZONE=
REMINDER_LEAD_HOURS=
MED_REMINDER_TIMES=
HOLD_TTL_MINUTES=
PORT=
```

Frontend:
```
VITE_API_BASE_URL=
```

---

## 20. Assignment Evaluation Mapping

| Assignment focus | Where addressed |
|---|---|
| Double-booking prevention | §7, §9 — GiST exclusion constraint on overlapping `tstzrange` per doctor for live statuses; DB-enforced, correct even if slot duration changes, no app-level lock needed. |
| Simultaneous booking attempts | §9 — concurrent inserts race at the DB, loser gets `409` from `exclusion_violation` (`23P01`). |
| Doctor leave conflict handling | §11 — transactional cancel + async notify/calendar-delete of every affected appointment, with the concurrent-confirm write-skew window closed at the confirm statement. |
| Slot hold mechanism | §10 — 5-min TTL hold, re-validated at confirm time (so correctness survives a stalled job), reclaimed to `EXPIRED` by `expire-holds`. |
| Notification reliability | §13, §15 — unified `notification_log`, stable idempotency keys, claim-before-send batching, capped retry, at-least-once delivery stated explicitly. |
| LLM prompt quality & failure handling | §12 — exact assignment-specified prompts, `zod`-validated structured output, graceful fallback to raw text, capped retry, never blocks booking. |
| Database schema design | §7 — full entity list with constraints/indexes centered on appointment integrity. |
| API design & code structure | §8, §18 — REST endpoints with explicit roles; modular backend by domain. |
| Email integration | §13 — Nodemailer via the retryable notification log. |
| Google Calendar integration | §14 — OAuth (doctor-side, `offline`+`consent`, signed `state`), idempotent create, FIFO-ordered create/update/delete via an async retryable sync queue. |
| Documentation | README (setup, `.env.example`, API docs, DB schema, LLM prompts, Calendar setup) + this file + the 800-word system design write-up (roadmap phase 16). |

---

## 21. Implementation Roadmap

Each phase is small enough to implement and verify independently; later phases depend only on earlier ones being done, not on later ones.

1. **Project foundation** — `git init`, public GitHub repo on `main`, `.gitignore` (excluding `node_modules`, `.env`, `dist/`, `.vscode/`), backend (Express+TS) and frontend (Vite+TS) skeletons, lint/format config, `.env.example` files. *Depends on: nothing.*
2. **Database** — Prisma schema for all tables in §7. The exclusion constraint and `CREATE EXTENSION btree_gist` must be hand-written into the migration SQL — Prisma's schema language cannot express `EXCLUDE USING gist`, so generate the migration, then edit it before applying. Verify with a direct SQL test that two overlapping live rows are rejected. *Depends on: 1.*
3. **Authentication / RBAC** — register/login/refresh/logout, bcrypt, JWT issuing/verification middleware, role-guard middleware. *Depends on: 2.*
4. **Admin & doctor management** — admin creates doctor accounts/profiles, sets working hours/slot duration, doctor search endpoint. *Depends on: 3.*
5. **Availability computation** — slot-generation logic (working hours − leave − existing appointments) as a pure, unit-testable function. *Depends on: 4.*
6. **Appointment engine core** — hold/confirm/cancel/reschedule (in-place) endpoints, `23P01` → `409` mapping, verified under concurrent load with a script firing N parallel holds at one slot and asserting exactly one 201 and N−1 409s. *Depends on: 5.*
7. **Slot-hold expiry job** — `expire-holds` cron, confirm-time re-validation. *Depends on: 6.*
8. **Doctor leave + conflict handling** — leave creation endpoint, transactional cancellation of conflicting appointments. *Depends on: 6.*
9. **LLM integration** — Groq client, pre-visit and post-visit prompt/parse/validate/fallback logic, `retry-llm-fallbacks` job. *Depends on: 6.*
10. **Notifications** — `notification_log` service, Nodemailer templates for all 5 notification types, `dispatch-notifications` + `schedule-reminders` jobs, medication-reminder scheduling from prescriptions. *Depends on: 8, 9 (leave/post-visit produce notification triggers).*
11. **Google Calendar** — OAuth connect/callback, `calendar_sync_queue`, `sync-calendar` job wired into confirm/reschedule/cancel/leave flows. *Depends on: 6, 8.*
12. **Patient portal (frontend)** — search, book, symptom form, view summaries, cancel/reschedule. *Depends on: 6, 9, 10, 11 (API surface complete).*
13. **Doctor portal (frontend)** — appointment list + pre-visit summary, post-visit notes/prescription form, Calendar connect UI. *Depends on: 9, 10, 11.*
14. **Admin portal (frontend)** — doctor CRUD, leave management, failed-notification/calendar-sync visibility. *Depends on: 8, 10, 11.*
15. **Testing & security pass** — concurrency test for double-booking, RBAC boundary tests, rate limiting, helmet/CORS check. *Depends on: 12, 13, 14.*
16. **Deployment & documentation** — deploy backend/DB/frontend, configure the keep-alive pinger (§19), push to public GitHub `main` with no `.env`/`node_modules`/build artifacts, write README (setup, API docs, DB schema, LLM prompts, Calendar setup steps) and the 800-word system design write-up covering double-booking prevention, leave conflicts, slot holds and notification failure handling. *Depends on: 15.*

---

## 22. Risks / Open Decisions

- **Patient-side Google Calendar:** chosen design invites the patient as an event attendee on the doctor's calendar rather than giving patients their own OAuth connection. This satisfies "calendar event created for both" with far less integration complexity and no forced Google login for patients — flagged here because it's a deliberate interpretation, not an explicit assignment requirement either way.
- **Single clinic timezone:** the schema assumes one `CLINIC_TIMEZONE` for working-hours interpretation and reminder scheduling, not per-patient timezones. Reasonable for a single-clinic app; would need revisiting for a multi-region product.
- **Single backend instance:** background jobs run in-process on one Render instance. Correctness does not depend on this — the claim-before-side-effect pattern and `FOR UPDATE SKIP LOCKED` (§15) already make overlapping or multi-instance execution safe. Scaling out would only warrant adding `pg_try_advisory_lock` per job to avoid *redundant* (not incorrect) work.
- **Free-tier spin-down:** on Render's free tier the process sleeps and cron stops. Mitigated by catch-up-query job design plus an external pinger (§19), so the failure mode is *late* notifications rather than lost ones — but a demo left unpinged for an hour will visibly lag. Paid tier removes it.
- **Email provider for production:** Nodemailer is provider-agnostic by design; the specific SMTP provider (Gmail app password vs. Brevo/SMTP2GO free tier) is a deployment-time choice left to `.env`, not hardcoded.
- **At-least-once email delivery:** a crash between SMTP handoff and the `SENT` write re-sends. Accepted deliberately (§13) — a duplicate medication reminder is far preferable to a missed one.
- **Reminder lead time (24h)**, **medication reminder daily slots (08:00/14:00/20:00 clinic-local)** and **hold TTL (5 min)** are reasonable defaults, not specified by the assignment — all env-configurable (§19).
- **Prescription frequency model:** `frequency_per_day` + `duration_days` covers "twice daily for 5 days" but not "every 6 hours" or "as needed." Chosen because it makes reminder scheduling fully deterministic; a free-text `instructions` field carries anything it can't express, and that text is never used to schedule reminders.
- **Doctor working-hours editing after bookings exist:** if an admin shrinks a doctor's working hours after appointments were already booked outside the new hours, existing appointments are left untouched (not retroactively cancelled) — only leave days trigger conflict handling, matching the assignment's explicit requirement. This is called out in case grading expects working-hours changes to behave like leave; the assignment text only specifies leave-day conflicts, so that's what's built.
