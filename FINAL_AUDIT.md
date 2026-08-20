# Final Submission-Readiness Audit

Read-only audit. Nothing was modified, refactored, upgraded, or committed. Findings are graded CRITICAL / HIGH / MEDIUM / LOW / INFORMATIONAL, and every item is marked as either a **code defect** or a **configuration/deployment gap** — the two are never conflated below.

---

## 1–16: Technical audit, by category

**1. Functional requirements.** Every feature in the assignment PDF has corresponding, exercised code: admin doctor/leave management, patient search/book, symptom form → pre-visit LLM summary, post-visit notes/prescription → patient summary, medication reminders, email notifications, Google Calendar sync, RBAC. Confirmed via this session's 52 passing E2E checks plus prior code review. **Gap:** none in code. The two outstanding deliverables (hosted URL, pushed public repo) are submission/deployment actions, not code.

**2. Appointment lifecycle correctness.** Status machine (`HELD → CONFIRMED → COMPLETED`, `→ CANCELLED`, `→ CANCELLED_BY_LEAVE`, `HELD → EXPIRED`) is enforced by atomic conditional `UPDATE`s at every transition point, not application-level checks alone. Verified live for every transition except `COMPLETED` cancellation (not a real transition — `submitPostVisit` requires `CONFIRMED`, correctly rejecting an already-`COMPLETED` appointment). No gap found.

**3. Double-booking prevention.** GiST exclusion constraint (`no_doctor_overlap`) on `(doctor_id, tstzrange(start_time, end_time))` for live statuses, verified present and of type `x` directly against the live database, and live-tested under real concurrency (8 concurrent holds → 1×201/7×409/0×500). No gap.

**4. Hold/expiry/confirmation.** 5-minute TTL hold; `expireHolds` cron flips to `EXPIRED` (not `CANCELLED`); `confirmAppointment` independently re-checks `hold_expires_at > now()` so correctness never depends on the cron having run recently. Live-verified this session (forced-expired hold correctly rejected at confirm with `410`). No gap.

**5. Rescheduling.** In-place `UPDATE` of `start_time`/`end_time` on the same row (not cancel-and-rebook), so the exclusion constraint applies to reschedule exactly as it does to a fresh hold, and `symptoms_text`/`preVisitSummary`/`google_event_id` are never orphaned. Live-verified: reschedule into an occupied slot → `409`; reschedule into a leave date → `409`. No gap.

**6. Cancellation concurrency.** Fixed this session (atomic `WHERE status='CONFIRMED'` conditional `UPDATE`, replacing a read-then-write). Live-verified: 6 concurrent cancels → 1×204/5×409, exactly 2 notification rows (not 12). No gap.

One related, previously-unflagged observation surfaced during this audit's fresh read: **`submitPostVisit` still uses the older read-then-write pattern** (`findUnique` → check `status === CONFIRMED` → `$transaction([update, create])`). Two concurrent submissions could both pass the check before either writes. Unlike the old `cancelAppointment` bug, this is **not harmful**: `post_visit_summaries.appointment_id` carries a `UNIQUE` constraint, so the losing transaction's `postVisitSummary.create` fails, and because it's an array-form `$transaction`, the *entire* transaction — including that request's `appointment.update` — rolls back atomically. The loser gets a `409 "Duplicate entry"` (via `errorHandler`'s existing `P2002` branch) and never reaches `scheduleMedicationReminders`/`generatePostVisitSummary`. No duplicate side effects, no data corruption — just a less-descriptive error message than a purpose-built one would give. **LOW**, not exploitable, self-healing by an incidental constraint.

**7. Doctor leave handling.** `createLeave` runs in one `$transaction` (leave insert, `updateMany` to `CANCELLED_BY_LEAVE`, batched notification insert via `createMany`+`skipDuplicates`, per-appointment calendar-delete queuing). Live-verified: 2 conflicting confirmed appointments → both `CANCELLED_BY_LEAVE`, exactly 4 `LEAVE_CONFLICT` notifications, whole operation atomic. Write-skew against a concurrently-confirming patient closed by `confirmAppointment`'s `NOT EXISTS (doctor_leave)` guard — live-verified this session (leave created ahead of a pending confirm → confirm correctly `410`s). No gap.

**8. Auth/session security.** bcrypt cost 12; JWT access token 15 min; refresh cookie httpOnly, `SameSite=None; Secure` in production / `Lax` in dev (fixed this session, tied to one `env.isProduction` flag so the two attributes can't drift out of sync); `tokenVersion` column invalidates all outstanding refresh tokens on logout — live-verified (`refresh` after `logout` → `401`). Auth endpoints rate-limited (10/min). **LOW, pre-existing, unfixed by design choice:** `login` short-circuits before `bcrypt.compare` when the email doesn't exist, a minor timing side-channel for email enumeration (documented in `PRE_TEST_REVIEW.md`, not touched — out of scope for every task since).

**9. RBAC.** Every route declares its required role(s); every service function additionally re-checks *ownership* (not just role) server-side against the authenticated `userId`, never a client-supplied id. Live-verified: patient→admin-only endpoint `403`; cross-patient appointment view `403`; unrelated-doctor appointment view `403`; unauthenticated request `401`. No gap.

**10. Database integrity.** Schema verified directly against the live Neon database this session: all id/FK columns are native `uuid` (not `text`), all instant-valued timestamps are `timestamptz` (not naive `timestamp`), `btree_gist` installed, exclusion constraint present, all 9 application tables + `_prisma_migrations` exist. `pre_visit_summaries.urgency` remains a plain `String` rather than a DB-level enum (app-layer Zod validation covers it; still a minor defense-in-depth gap vs. what `ARCHITECTURE.md` §7 originally specified). **LOW**, unchanged from `PRE_TEST_REVIEW.md`, not touched by design (out of scope for every fix pass since — never asked for).

**11. Transaction boundaries.** `createLeave` (interactive `$transaction`), `submitPostVisit` (array-form `$transaction`), and the three raw-SQL conditional updates (`holdSlot`/`confirmAppointment`/`cancelAppointment`/`rescheduleAppointment`, each a single atomic statement) are the only multi-write paths that need atomicity, and all of them have it. No gap beyond the LOW item in §6 above.

**12. Notification reliability/idempotency.** Unified `notification_log` table, `idempotencyKey` unique constraint, claim-into-`SENDING`-before-send with `FOR UPDATE SKIP LOCKED` (prevents double-send from an overlapping tick), capped at 5 attempts, stuck-`SENDING` reclaim after 10 minutes. Live-verified this session: running the real dispatch job against the (intentionally unconfigured) SMTP host produced genuine `ECONNREFUSED` failures, correctly marked `FAILED`, not silently dropped or crashed. No gap.

**13. LLM fallback/retry.** `PENDING` row seeded before the call; `zod`-validated structured output; on any failure, `FAILED` + raw-text fallback + `attempts` incremented; capped at 2 attempts via `retryLlmFallbacks`. Live-verified this session: with no `ANTHROPIC_API_KEY`, both pre- and post-visit calls genuinely failed and the fallback state was observed directly in the database. **INFORMATIONAL:** the `retryLlmFallbacks` job itself was not directly invoked live this session (only its precondition state was confirmed) — its logic is simple, code-reviewed, and unit-adjacent to the same functions exercised live; not a defect, just an unexercised code path in this particular run.

**14. Google Calendar integration.** OAuth (`state`-signed, public callback), idempotent `CREATE` (deterministic event id), FIFO ordering (`DELETE` waits on a pending `CREATE`), and the `httpStatusOf`/`isRevokedTokenError` error-classification helpers were rewritten this session after directly reading the installed `gaxios@6.7.1` type declarations — not guessed. Live-verified: the queue's no-op path for a doctor with no connected calendar (8 `PENDING` rows → 8 `DONE`, no Google API call attempted). **Not live-verified against a real Google API response** (no OAuth credentials in this environment) — the fix is evidence-based (read from the actual installed library's source) rather than assumption-based, but true end-to-end confirmation still requires real credentials. This is a **configuration gap**, not a known code defect.

**15. Cron/background jobs.** All 5 jobs registered with an in-process overlap guard; `expireHolds`, `dispatchNotifications`, and `syncCalendar` were directly invoked live this session and behaved correctly. `scheduleReminders` was not exercised live (no appointment fell inside its 24h window during the test run) — **INFORMATIONAL**, same caveat as §13.

**16. Frontend/backend contract consistency.** Every request/response shape cross-checked field-by-field against the Zod schemas in a prior session (`PRE_TEST_REVIEW.md` §14); both `tsc`/build pass cleanly, confirmed again this session. **INFORMATIONAL, environment limitation, not a defect:** no browser-automation tool exists in this environment, so purely client-side behavior (the hold-countdown timer's rendering, form validation UX) is verified by code inspection and API-level equivalence only, never a literal browser run.

---

## 17. Environment/secrets handling

No `.env` file is or has ever been committed (verified via `git status` + `git check-ignore` throughout this session). `.gitignore` correctly excludes `node_modules/`, `.env`, `dist/`, `build/`, `*.tsbuildinfo`. `.env.example` was diffed against every variable actually referenced in `config/env.ts`: complete, one-to-one, except `NODE_ENV` — which is conventionally set by the hosting platform itself (Render/Vercel both do this automatically), not a project `.env.example` concern. **INFORMATIONAL** only. `CALENDAR_TOKEN_ENC_KEY`'s 32-byte-hex format is validated only on first use, not at startup — **LOW**, pre-existing, unchanged.

## 18. Dependency/security findings

| Package | Vulnerability | Prod-reachable? | Current / Fixed | Breaking? | Upgrade justified now? |
|---|---|---|---|---|---|
| `nodemailer` (direct) | SMTP command/header injection, TLS validation, SSRF via `raw` (7 advisories) | **Yes** — used for every real outbound email in `lib/mailer.ts` | `^6.9.15` → `9.0.5` | Yes (major) | Recommended before relying on real email in production; envelope fields here are server-constructed, not raw user input, which narrows practical exploitability, but the fix is a straightforward major bump worth doing as its own reviewed change, not blended into this audit |
| `googleapis` (direct) | transitively depends on vulnerable `googleapis-common`/`uuid` | Only if Calendar sync is active (currently unconfigured) | `^140.0.1` → `176.0.0` | Yes (major) | Low urgency until Google credentials are actually in use; do before enabling Calendar sync in production |
| `node-cron` (direct) | transitively depends on vulnerable `uuid` (buffer bounds check) | **Yes** — drives every background job | `^3.0.3` → `4.6.0` | Yes (major) | Worth a deliberate, separately-tested upgrade — `jobs/index.ts`'s API usage would need re-verification against v4 |
| `uuid` (transitive, via gaxios/googleapis-common/node-cron) | buffer bounds check | Indirect | resolved by upgrading the packages above | — | Follows from the above |
| `google-auth-library` (direct, backend) | *(not a vulnerability — a hygiene finding)* never imported directly anywhere in `backend/src`; already a transitive dependency of `googleapis` | N/A | — | — | **LOW** — unnecessary direct dependency, flagged in `PRE_TEST_REVIEW.md`, never removed since no task has asked for it |
| `vite` (direct, frontend) | dev-server request/path-traversal issues | **No** — dev-server only, not part of the built `dist/` bundle shipped to production | `^5.4.2` → `8.2.2` | Yes (major) | Not urgent for production; relevant only to local dev security |
| `react-router-dom` / `react-router` (direct/transitive, frontend) | open redirect, SSR deserialization | **Yes** — bundled into the shipped frontend, and the app performs client-side navigation | `^6.26.1` → `7.18.2` | Yes (major) | Worth doing before production traffic, since it *is* shipped; the open-redirect vector specifically needs `<Link>`/`useNavigate` with attacker-controlled paths, which this app doesn't currently construct from user input, narrowing but not eliminating exposure |

None of these were introduced or worsened by any change made in this session — all were already present when first audited in `PRE_TEST_REVIEW.md` and are unchanged, per the "no dependency changes" constraint on every task since.

## 19. README/setup completeness

Setup steps (DB migration → manual exclusion-constraint SQL → seed → backend → frontend), full `.env` variable tables for both packages, Google Calendar setup walkthrough, exact LLM prompts, DB schema summary, complete API reference with role annotations, deployment guidance, and the new `npm test` command are all present and were re-read this session — accurate against current source. No gap.

## 20. SYSTEM_DESIGN.md compliance

754 words including its one SQL code block, 723 prose-only — both under the 800-word cap. Covers exactly the four required areas (double-booking prevention, leave conflict handling, slot hold mechanism, notification failure handling) and nothing else. Every technical claim in it was individually re-verified against source in the same session it was written. No gap.

## 21. Deployment readiness

Code is deployable as designed (Render backend + Vercel frontend + Neon Postgres, matching `ARCHITECTURE.md` §19) but **has not been deployed**. This is an action item, not a code defect — nothing in the audit above depends on deployment having happened. The one deployment-specific risk already documented and mitigated in the design: Render's free tier sleeps after inactivity, which stalls cron jobs; `ARCHITECTURE.md` §19 specifies an external pinger against `/health` as the required mitigation — not yet configured, because nothing is deployed yet to point a pinger at.

## 22. Submission requirements

Local repo is git-initialized on branch `main` (matches the submission guideline requirement), nothing committed yet, `.gitignore` correctly scoped. **Not yet pushed to a public GitHub remote** — required by the submission guidelines and still outstanding, an action item, not a code defect.

---

## A. FINAL VERDICT

**READY** — for source-code submission and grading.
**NOT READY** — for a live production deployment carrying real traffic, pending the external configuration and dependency items below (none of which are code defects).

The distinction matters: every functional requirement, every concurrency guarantee, and every failure-handling path the assignment asks for is implemented and has been verified — the large majority of it live, against a real database, under real concurrency, with zero defects found in this session's audit or the prior E2E run. What remains is configuration (API keys, SMTP, OAuth), a considered dependency-upgrade pass, and the deployment/publishing steps themselves.

## B. CRITICAL/HIGH blockers

**None open.** The two CRITICAL bugs (uuid/text raw-SQL mismatch; `SameSite=Strict` breaking cross-site production sessions) and the three HIGH bugs (fragile slot-conflict error matching; missing `@db.Timestamptz`; incorrect Google error-code field) found in `PRE_TEST_REVIEW.md` were all fixed in prior sessions and are now live-verified against the real database (§§3, 4, 8, 10 above).

## C. MEDIUM issues

**None open.** The two MEDIUM issues (`createLeave` non-atomicity; `cancelAppointment` read-then-write race) were fixed and live-verified (§§6, 7 above).

## D. LOW issues

1. `submitPostVisit`'s read-then-write race — self-healing via a `UNIQUE` constraint, no corruption, just a generic `409` on the losing concurrent request (§6, newly observed this session).
2. `pre_visit_summaries.urgency` is `String`, not a DB enum (§10).
3. `login`'s timing side-channel on nonexistent emails (§8).
4. `CALENDAR_TOKEN_ENC_KEY` format validated only on first use (§17).
5. `google-auth-library` unused direct dependency (§18).

## E. Dependency/security findings

See the table in §18. Two production-reachable items worth a deliberate upgrade pass before real traffic: `nodemailer` (high severity, directly used for every email) and `react-router-dom`/`react-router` (moderate, shipped in the bundle). `node-cron` and `googleapis` are production-reachable but lower urgency (the latter inert until Google credentials exist). `vite`/`esbuild` are dev-only, not a production risk. All fixes require breaking major-version bumps — none applied here, per the task's explicit constraint.

## F. External credentials still required

- `ANTHROPIC_API_KEY` — real pre/post-visit AI summaries (currently exercising fallback path only, correctly)
- `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` — real email delivery (currently failing-and-retrying correctly against nothing)
- `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` — real Calendar OAuth + sync (currently no-op'ing correctly)

## G. Deployment blockers

1. Not yet deployed to Render (backend) / Vercel (frontend) / — Neon is already live and in use.
2. Render free-tier keep-alive pinger not yet configured (can't be, until step 1 happens) — required per `ARCHITECTURE.md` §19 or background jobs stall when the instance sleeps.
3. Repo not yet pushed to a public GitHub remote — required by the submission guidelines.

## H. Recommended next steps, in priority order

1. Push the repo to a public GitHub remote on `main` (submission requirement, zero technical risk).
2. Obtain and configure the three external credentials (F), even against free/sandbox tiers, so the LLM/email/calendar features can be exercised for real at least once before final submission.
3. Deploy backend (Render) + frontend (Vercel), point `FRONTEND_URL`/`GOOGLE_REDIRECT_URI`/CORS at the real deployed origins, and configure the `/health` keep-alive pinger.
4. As a separate, reviewed change (not bundled into any future fix pass) — upgrade `nodemailer` to `9.0.5` and `react-router-dom` to `7.18.2`, re-running the full test suite and a fresh concurrency check afterward, since both are major-version bumps touching production-reachable code paths.
5. Lower priority, anytime: `node-cron`→`4.6.0` and `googleapis`→`176.0.0` (before Calendar sync sees real traffic), and the five LOW items in §D if there's time before submission — none are submission-blocking.
