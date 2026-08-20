# Pre-Test Code Review

Reviewed against [ARCHITECTURE.md](ARCHITECTURE.md) and the original assignment PDF. No code was modified. Every raw-SQL statement, Prisma schema field, and cross-file contract (frontend↔backend, service↔job) was re-read line by line; nothing here is inferred from memory of writing it.

**Bottom line:** the design is sound and matches the architecture closely, but two implementation bugs make the core booking flow non-functional as committed, and a third breaks session persistence in the deployment topology the architecture itself recommends. None of these are design flaws — they're each a one-line-scale fix — but all three must be fixed before any local testing will get past "book an appointment."

---

## 1. Every requirement is implemented

**MEDIUM.** All functional requirements from the assignment PDF have corresponding code: admin doctor/leave management, patient search/book, symptom form → LLM pre-visit summary, post-visit notes/prescription → LLM summary, medication reminders, email notifications, Google Calendar sync, RBAC. Verified present and wired end-to-end (routes → controllers → services → DB).

Gap: **Deliverable #4** ("System design write-up, 800 words max," covering double-booking prevention, leave conflict handling, slot-hold mechanism, notification failure handling) is not satisfied as a standalone artifact. [ARCHITECTURE.md](ARCHITECTURE.md) is a comprehensive multi-thousand-word blueprint — appropriate as an implementation reference, but not the word-capped write-up the assignment explicitly asks for as a separate deliverable.

Also see §3 below: the double-booking-prevention requirement is implemented but currently non-functional at runtime due to a CRITICAL bug, so "implemented" and "working" diverge here.

## 2. Database schema matches the architecture

**HIGH** (one systemic issue) **+ LOW** (one minor deviation). Field-by-field comparison against ARCHITECTURE.md §7 shows every table, column, index, and enum present and correctly named — with two exceptions:

- **No `@db.Timestamptz` on any instant-valued `DateTime` field** (`startTime`, `endTime`, `holdExpiresAt`, `scheduledAt`, `sentAt`, `createdAt`, etc., across every model). Prisma's default PostgreSQL mapping for `DateTime` without a native-type annotation is `timestamp` **without** time zone, not `timestamptz`. ARCHITECTURE.md §7 explicitly states "All timestamps are `timestamptz`." This means the exclusion constraint's `tstzrange(start_time, end_time)` and every `now()`-comparison in raw SQL (`hold_expires_at > now()`, `scheduled_at <= now()`) work only via Postgres's implicit `timestamp → timestamptz` cast, which resolves using the **database session's `TimeZone` setting** — not explicit UTC. This "happens to work" only if the Postgres session timezone is UTC (common on managed hosts, but not guaranteed), and is a latent correctness risk for exactly the time-sensitive logic the architecture was most careful about (hold expiry, exclusion-constraint ranges, reminder timing). Only `DoctorLeave.startDate`/`endDate` correctly use `@db.Date` (no tz concept needed there).
- **`pre_visit_summaries.urgency` is a plain `String`**, not a DB-level enum as ARCHITECTURE.md §7 specifies (`enum(Low, Medium, High, Unknown)`). Zod validates it at the API boundary, so the app never writes an invalid value today, but the database itself doesn't enforce it — a defense-in-depth gap versus the documented design. **LOW.**

## 3. Appointment double-booking prevention under concurrent requests

**CRITICAL.** [appointments.service.ts:48-49](backend/src/modules/appointments/appointments.service.ts) (`confirmAppointment`) and [appointments.service.ts:129-130](backend/src/modules/appointments/appointments.service.ts) (`rescheduleAppointment`) cast raw-SQL parameters with `${appointmentId}::uuid` and `${patientId}::uuid` and compare them against the `id`/`patient_id` columns. Those columns are Prisma `String @id @default(uuid())` fields with no `@db.Uuid` annotation — per §2 above, Prisma maps them to native `text`, not `uuid`. Postgres has no `=` operator between `text` and `uuid` and no implicit cast between them, so **both of these queries will fail on every single invocation** with `operator does not exist: text = uuid`. Since `confirmAppointment` is the only path that turns a `HELD` slot into a real `CONFIRMED` appointment, **no booking can ever be completed as the code currently stands**, and no appointment can ever be rescheduled. This is the single most important thing to fix before any testing.

Separately, and independent of the above: the *mechanism* the whole design rests on — the `no_doctor_overlap` GiST exclusion constraint — is architecturally correct, but the **409-conflict mapping for the primary hold path is unverified**. `holdSlot` uses Prisma's ORM `.create()` (not raw SQL); Prisma commonly reports constraint types it doesn't natively recognize (like `EXCLUDE`) as error code `P2004` ("a constraint failed on the database"), and that message's format is not guaranteed to contain the string `no_doctor_overlap` or `23P01` that `isSlotConflict()` searches for ([errorHandler.ts:13-16](backend/src/middleware/errorHandler.ts)). If it doesn't match, a genuine concurrent double-booking attempt on the *hold* step will surface as an opaque 500 instead of the intended "slot just taken" 409 — a UX/robustness gap, not a data-integrity one, since the constraint itself still rejects the second write either way. **This needs to be run once against a real Postgres instance** to confirm the actual error shape; I could not do so in this environment. **HIGH.**

## 4. Slot-hold expiration

**PASS**, with the shared timezone caveat from §2. [expireHolds.ts](backend/src/jobs/expireHolds.ts) is a single idempotent `UPDATE ... WHERE status='HELD' AND hold_expires_at < now()`, correctly flips to `EXPIRED` (not `CANCELLED`), and the confirm-time re-check (`AND hold_expires_at > now()`) provides defense-in-depth against a stalled cron tick — exactly as designed. No `::uuid` casts here, so this specific job is not affected by the §3 bug.

## 5. Doctor leave cancellation / conflict handling

**MEDIUM.** [admin.service.ts:83-114](backend/src/modules/admin/admin.service.ts) (`createLeave`) correctly finds every overlapping `HELD`/`CONFIRMED` appointment, cancels each to `CANCELLED_BY_LEAVE`, and queues a `LEAVE_CONFLICT` notification plus a calendar `DELETE` where applicable — matching the intended behavior. However, ARCHITECTURE.md §11 explicitly calls for this to run "in a single transaction," and the implementation instead runs the leave insert and the cancellation loop as separate, sequentially-awaited statements with **no `prisma.$transaction`**. If the process dies partway through the loop (e.g., a dropped DB connection after cancelling appointment 1 of 3), the leave record exists but only some conflicting appointments get cancelled — the exact inconsistent state the architecture's transactional design was meant to prevent.

The write-skew guard against a *concurrently confirming* patient (the `NOT EXISTS (doctor_leave)` clause inside `confirmAppointment`'s raw SQL) is correctly present and matches the architecture's stated design for closing that race — this part is sound, once §3's cast bug is fixed.

## 6. Rescheduling cannot create invalid/overlapping appointments

**PASS** (mechanism) **but currently unreachable** due to the §3 CRITICAL bug — `rescheduleAppointment`'s raw `UPDATE` will error before it ever reaches the point of testing the exclusion constraint. Once the cast bug is fixed: the design is correct — reschedule mutates `start_time`/`end_time` on the same row, which Postgres re-validates against `no_doctor_overlap` on every `UPDATE` (exclusion constraints, like unique constraints, are checked on both `INSERT` and `UPDATE`), so a reschedule into an overlapping slot is rejected exactly as a fresh hold would be. Because this path goes through `$executeRaw`, a violation there is more likely to surface as Prisma's `P2010` ("raw query failed") error, whose message format reliably embeds the underlying Postgres error text — making this path's conflict-detection *more* likely to be reliably caught by `isSlotConflict()` than the ORM `.create()` path in §3.

## 7. RBAC — patients/doctors/admins restricted to authorized resources

**PASS.** Traced every route: `adminRouter` applies `requireRole(admin)` at the router level; appointment/doctor-specific routes apply `requireRole(patient)`/`requireRole(doctor)` per-route matching the API design in ARCHITECTURE.md §8; and ownership (not just role) is separately re-checked inside the service layer for `cancelAppointment`, `getAppointment`, `submitPostVisit`, `rescheduleAppointment` — a patient cannot cancel another patient's appointment even though both share the `patient` role, and the check is server-side, never trusting a client-supplied ID. The Google OAuth callback is correctly left **public** (identity travels via the signed `state` param, not a session), while `connect`/`disconnect` correctly require `doctor` + Bearer auth. Frontend `RequireRole` route guards align with backend role requirements everywhere checked, so there's no case where the UI offers an action the API would then reject.

## 8. `passwordHash` and sensitive fields never appear in API responses

**PASS** — but only after fixes made during initial implementation, worth confirming explicitly here since it's exactly the kind of thing worth re-verifying rather than trusting. Every controller-reachable Prisma query was re-traced:
- `admin.service.createDoctor` explicitly destructures `passwordHash` out before returning ([admin.service.ts:44](backend/src/modules/admin/admin.service.ts)).
- `confirmAppointment`, `rescheduleAppointment`, `cancelAppointment`, `getAppointment`, `listMine`, `searchDoctors`, `listAppointments` all select only `{ name: true }` or `{ name: true, email: true }` on nested `user`/`patient` relations — never the bare model.
- `auth.controller` responses are `{ accessToken, role }` only, never a user object.
- Refresh tokens for Google Calendar are AES-256-GCM encrypted at rest and never selected in any client-facing query (`getOwnDoctorProfile` selects only `connectedAt` from `calendarToken`).

No remaining leak found in any HTTP-response-reachable code path. (Internal, server-only job code — `dispatchNotifications`, `syncCalendar` — does fetch full `User`/`Appointment` objects for template rendering, but these values are never serialized into an HTTP response, so this is not a finding.)

## 9. LLM failure/fallback behavior

**PASS.** [llm.service.ts](backend/src/modules/llm/llm.service.ts) matches the design precisely: a `PENDING` row is seeded before booking confirms; `generatePreVisitSummary`/`generatePostVisitSummary` validate Claude's output with Zod, write `SUCCESS` + raw response on success, or `FAILED` + a sensible fallback (raw symptoms truncated to 500 chars / `null` summary) on any error, always incrementing `attempts`; `retryLlmFallbacks.ts` re-attempts up to `MAX_ATTEMPTS=2` and then stops permanently, matching ARCHITECTURE.md §12 exactly. Booking and post-visit-notes saves never wait on or fail because of the LLM call (confirmed — `generatePreVisitSummary(...).catch(...)` is fire-and-forget after the response-bearing work is done).

Two minor gaps, both **LOW**: (a) the `PENDING` row is seeded in a *separate* statement from the raw-SQL confirm `UPDATE`, not the same transaction — a crash in that exact window would leave a `CONFIRMED` appointment with no summary row for the retry job to ever find; (b) `retryLlmFallbacks` has no claim/lock, so in principle a still-in-flight fire-and-forget call and a concurrent retry tick could both process the same row (wasted LLM call, not a correctness bug).

## 10. Notification jobs are idempotent

**MEDIUM.** The core mechanism — `idempotencyKey` unique constraint + `ON CONFLICT` no-op in [notification.service.ts](backend/src/modules/notifications/notification.service.ts), and claim-into-`SENDING`-before-send with `FOR UPDATE SKIP LOCKED` in [dispatchNotifications.ts](backend/src/jobs/dispatchNotifications.ts) — is correctly designed and matches ARCHITECTURE.md §13/§15.

However, `cancelAppointment` ([appointments.service.ts:88-111](backend/src/modules/appointments/appointments.service.ts)) breaks this guarantee at the call site: unlike `confirmAppointment`/`rescheduleAppointment`, it uses a plain **read-then-write** pattern (`findUnique` → check `status === CONFIRMED` → `update`), not an atomic conditional `UPDATE ... WHERE status = 'CONFIRMED'`. Two concurrent cancel requests for the same appointment (double-click, two open tabs) can both pass the status check before either writes, and both then call `queueNotification` with `scheduledAt: new Date()` — a fresh, millisecond-precision timestamp each time, which almost always produces two *different* idempotency keys. Net effect: the patient and doctor can each receive two "your appointment was cancelled" emails. No data corruption results (the appointment ends up `CANCELLED` either way, and a duplicate calendar `DELETE` is a harmless no-op), but this is a real gap against the stated idempotency guarantee, and an easy one to close by mirroring the same `WHERE status = ...`-guarded pattern already used elsewhere.

## 11. Calendar synchronization idempotency and ordering

**HIGH.** The ordering guarantee — a `DELETE` waits if a `PENDING` `CREATE` for the same appointment still exists ([syncCalendar.ts:22-30](backend/src/jobs/syncCalendar.ts)) — is correctly implemented and prevents the book-then-cancel race the architecture called out. The deterministic event ID (derived from the appointment UUID) is the right idempotency primitive for `CREATE`.

But the actual "already exists / already deleted, treat as success" logic depends on comparisons like `err.code !== 409`, `err.code !== 404 && err.code !== 410`, and `err.code === 401` ([syncCalendar.ts:64-104](backend/src/jobs/syncCalendar.ts)) against **numeric** literals. `googleapis`/`gaxios` errors commonly expose `.code` as a **string** (or nest the real HTTP status under `.response.status` instead), which is a well-known inconsistency in that library. If `.code` is a string here, every one of these comparisons evaluates opposite to intent: the idempotent-retry-treats-409-as-success path never fires (rethrows instead, eventually exhausting retries and reporting a false `FAILED` even when the Google event genuinely exists), the already-deleted-is-fine path never fires, and the automatic revoked-token cleanup on 401 never triggers. This doesn't create duplicates or data corruption (the deterministic ID and DB-side idempotency still hold), but it can produce **incorrect failure reporting** and a **stale, never-cleared dead token** — exactly the two things this code was written to prevent. **This needs to be verified against real `googleapis` error objects**, which requires live Google OAuth credentials not available in this environment.

## 12. Cron jobs are safe to run repeatedly

**PASS.** All five jobs in [jobs/index.ts](backend/src/jobs/index.ts) are wrapped in an in-process `isRunning` guard, and — more importantly — each job's actual unit of work is either a pure conditional `UPDATE`/`INSERT ... ON CONFLICT DO NOTHING` (expire-holds, schedule-reminders) or a claim-first pattern with `FOR UPDATE SKIP LOCKED` (dispatch-notifications) or ordering + `DONE`-marking (sync-calendar), so a second concurrent run — whether from node-cron overlap, a second instance, or a manual re-trigger — finds nothing left to (mis)process. This holds independently of the bugs noted in §10/§11, which are call-site idempotency gaps, not job re-entrancy gaps.

## 13. No unnecessary dependencies or files

**LOW.** `google-auth-library` is listed as a direct dependency in `backend/package.json` but is never imported anywhere in `backend/src` — it's already a transitive dependency of `googleapis`, which is what's actually used ([googleCalendar.ts](backend/src/lib/googleCalendar.ts)). Every other dependency in both `package.json` files was traced to at least one real import; no unused packages, no stray files, no build artifacts, no `.vscode`/`.idea` present. Both `package-lock.json` files are appropriate to keep (reproducible installs; not excluded by the submission guidelines, which call out `node_modules`, `.env`, and build output specifically).

## 14. Frontend flows match backend API behavior

**PASS**, with **one CRITICAL** cross-cutting issue that belongs here as much as anywhere (see next paragraph). Every request body/response shape was cross-checked field-by-field: `holdSchema`↔`BookAppointment.tsx`, `confirmSchema`↔same, `rescheduleSchema`↔`AppointmentDetail.tsx`, `postVisitSchema`↔`DoctorAppointmentDetail.tsx`, `createDoctorSchema`/`createLeaveSchema`↔the two admin forms, and the Calendar-connect `{url}` JSON contract↔`CalendarConnect.tsx` — all consistent. Route-level RBAC also lines up with which portal calls which endpoint (§7). Error messages are passed through generically (`err.message`) except one deliberate substring match (`"expired"` in `BookAppointment.tsx`'s confirm handler), which matches the backend's actual 410 message text.

**CRITICAL (cross-reference):** the refresh-token cookie is issued with `sameSite: "strict"` ([auth.controller.ts:9](backend/src/modules/auth/auth.controller.ts)). This only works today because local dev has the frontend (`:5173`) and backend (`:4000`) on the same registrable domain (`localhost`), which `SameSite` treats as same-site regardless of port. ARCHITECTURE.md §19's own recommended production deployment — Vercel frontend + Render backend — puts them on genuinely different domains, which **is** cross-site. `SameSite=Strict` blocks the cookie from being sent on any cross-site request, including credentialed `fetch`/XHR, so in production `/api/auth/refresh` will never receive the cookie: every page reload logs the user out, and every 15-minute access-token expiry silently ends the session mid-use. This will pass every local test and then fail the moment the app is deployed per the architecture's own hosting plan — should be `sameSite: "none"` (with `secure: true`, which is already correctly conditioned on `NODE_ENV === "production"`).

## 15. `.env` secrets not committed or exposed

**PASS.** No `.env` file exists anywhere in the repo (only `.env.example` in each package, with placeholder values). `.gitignore` at the repo root correctly excludes `node_modules/`, `.env`, `.env.local`, `dist/`, `build/`, `*.log`, `.vscode/`, `.idea/`, `coverage/`, `*.tsbuildinfo` — verified with `git check-ignore` against both `backend/.env` and `frontend/.env` paths. `git status` shows nothing tracked that shouldn't be. No secrets are hardcoded anywhere in source (grepped for common patterns during review; every credential is read via `process.env`).

---

## Assignment evaluation-criteria mapping

| Evaluation focus | Status |
|---|---|
| Slot-conflict problem-solving | Design correct (GiST exclusion constraint); **currently non-functional** due to §3's CRITICAL bug |
| Leave management | Correct behavior; missing the transactional atomicity the architecture specifies (§5, MEDIUM) |
| Notification reliability | Core design (idempotency key + claim pattern) correct; one call site (`cancelAppointment`) bypasses it (§10, MEDIUM) |
| LLM prompt quality & failure handling | Matches assignment-specified prompts verbatim; fallback/retry state machine correctly implemented (§9, PASS) |
| Database schema design | Matches architecture field-for-field except the timestamptz omission (§2, HIGH) |
| API design & code structure | Clean, modular, matches ARCHITECTURE.md §8 exactly; RBAC correctly layered (§7, PASS) |
| Email integration | Implemented via Nodemailer through the same reliable queue as everything else (PASS) |
| Google Calendar integration | Ordering/idempotency design correct; error-code type mismatch risk unverified (§11, HIGH) |
| Documentation | README + ARCHITECTURE.md are thorough; the required ≤800-word standalone write-up (deliverable #4) is missing (§1, MEDIUM) |

---

## Minimum fixes required before local testing

In priority order — the first two block any meaningful testing at all:

1. **Fix the `::uuid` cast bug** in `confirmAppointment` and `rescheduleAppointment` ([appointments.service.ts](backend/src/modules/appointments/appointments.service.ts)) — either drop the `::uuid` casts (columns are `text`) or add `@db.Uuid` to every id field in `schema.prisma` and re-migrate. Without this, no appointment can ever be confirmed. **(CRITICAL)**
2. **Change the refresh cookie's `sameSite` from `"strict"` to `"none"`** ([auth.controller.ts](backend/src/modules/auth/auth.controller.ts)) so session refresh survives the frontend/backend being on different domains in production, as the architecture's own deployment plan requires. **(CRITICAL)**
3. **Add `@db.Timestamptz` to every instant-valued `DateTime` field** in `schema.prisma` and re-migrate, so hold expiry, the exclusion constraint, and reminder scheduling stop depending on the database session's timezone setting. **(HIGH)**
4. **Run one real concurrent-hold test against a live Postgres instance** to confirm `isSlotConflict()` actually catches the error Prisma produces for the exclusion constraint on the `.create()` path; if it doesn't, either widen the string match or check `err.code === 'P2004'`/`'P2010'` explicitly. **(HIGH)**
5. **Verify (or defensively fix) the `err.code` comparisons in `syncCalendar.ts`** against real `googleapis` error shapes once Google OAuth credentials are available — cast to `Number(err.code)` or check `err.response?.status` instead of assuming `.code` is numeric. **(HIGH)**
6. **Wrap `createLeave`'s cancellation loop in `prisma.$transaction`** ([admin.service.ts](backend/src/modules/admin/admin.service.ts)) for atomicity. **(MEDIUM)**
7. **Rewrite `cancelAppointment`** to use the same atomic `WHERE status = 'CONFIRMED'`-guarded update pattern as `confirmAppointment`/`rescheduleAppointment`, closing the duplicate-cancellation-email race. **(MEDIUM)**
8. **Write the standalone ≤800-word system design write-up** the assignment requires as deliverable #4, distinct from ARCHITECTURE.md. **(MEDIUM, deliverable gap not a code bug)**

Everything else in this document (the `google-auth-library` dependency, the `urgency` column type, the UTC-day-boundary edge case, the PENDING-vs-FAILED LLM UI label, the timing-oracle on login, and the rest) is safe to defer past first local testing.
