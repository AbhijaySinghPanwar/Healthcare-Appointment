# System Design Write-Up

## 1. Double-Booking Prevention

Double-booking is prevented at the database layer, not in application code. The `appointments` table carries a PostgreSQL **GiST exclusion constraint**:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE appointments ADD CONSTRAINT no_doctor_overlap
  EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(start_time, end_time) WITH &&
  ) WHERE (status IN ('HELD', 'CONFIRMED'));
```

This says: no two *live* rows (`HELD` or `CONFIRMED`) for the same doctor may have overlapping `[start_time, end_time)` ranges. `btree_gist` is required because a GiST index normally only supports range/geometric types — the extension adds the operator classes needed to combine an equality check on `doctor_id` (a `uuid`) with a range-overlap check in one index. Cancelled, expired, or completed appointments are excluded from the constraint via the partial `WHERE` clause, so a freed slot is immediately re-bookable.

Every write that can touch this constraint — `holdSlot`, `confirmAppointment`, `rescheduleAppointment` — is a raw SQL statement (`$queryRaw`/`$executeRaw`), because Prisma's schema language cannot express `EXCLUDE`. A violation is reported as Postgres SQLSTATE `23P01`, surfaced through Prisma as error code `P2010` with the SQLSTATE in `meta.code`; `isSlotConflict()` checks this structured field first and maps it to HTTP `409`.

Database enforcement is used instead of an application-level lock (mutex, Redis lock, `SELECT ... FOR UPDATE`) because it is correct regardless of how many API instances are running, requires no coordination service, and cannot be bypassed by a code path that forgets to acquire the lock — the constraint is checked by Postgres on every `INSERT`/`UPDATE` unconditionally. Live-tested with 8 concurrent hold requests for the same doctor and time slot: exactly one `201`, the other seven `409`, zero `500`s.

## 2. Doctor Leave Conflict Handling

`createLeave` runs inside a single `prisma.$transaction`: it inserts the `doctor_leave` row, finds every `HELD`/`CONFIRMED` appointment for that doctor overlapping the leave range, cancels them all in one `updateMany` to `CANCELLED_BY_LEAVE`, and queues a `LEAVE_CONFLICT` notification for both patient and doctor plus a calendar-delete for any appointment with a synced Google event — all as part of the same transaction. If any step fails, the entire operation rolls back; the leave record can never exist with only some conflicting appointments actually cancelled.

Notifications inside the transaction are inserted via `createMany` with `skipDuplicates`, not one-by-one: Postgres aborts an entire transaction on the first statement error, so catching a duplicate-key error per row (as the single-notification path does outside a transaction) would poison every later statement, including the appointment cancellations. A separate guard closes the remaining race: `confirmAppointment`'s `UPDATE` includes `NOT EXISTS (SELECT 1 FROM doctor_leave ...)`, so a patient confirming a hold at the exact moment a leave is created for that day cannot slip through. Live-verified: creating leave over two confirmed appointments produced exactly two `CANCELLED_BY_LEAVE` rows and four `LEAVE_CONFLICT` notifications.

## 3. Slot Hold Mechanism

Booking is two-phase. `POST /appointments/hold` inserts a row with `status='HELD'` and `hold_expires_at = now() + HOLD_TTL_MINUTES` (default 5). A `node-cron` job (`expireHolds`, every minute) flips expired holds to `EXPIRED` — not `CANCELLED` — so no cancellation email fires and the row is excluded from the patient's history. `confirmAppointment` re-checks `hold_expires_at > now()` in its own `WHERE` clause, so correctness does not depend on the cron job having run recently; a stalled job only delays the slot's return to availability, it never lets an expired hold be confirmed. Any concurrent hold attempt on an overlapping range is rejected by the exclusion constraint described in §1, independent of hold state.

## 4. Notification Failure Handling

All emails (booking confirmation, reminder, cancellation, leave conflict, medication reminder) are queued as rows in one `notification_log` table with a unique `idempotencyKey` (`sha256(type:appointmentId:recipientId:scheduledAt)`), never sent inline from a request handler. The `dispatchNotifications` job (every 2 minutes) claims a batch atomically — `UPDATE ... SET status='SENDING' ... FOR UPDATE SKIP LOCKED` — before attempting delivery, so an overlapping tick or crash mid-batch cannot re-select and double-send the same rows. On success a row becomes `SENT`; on failure it becomes `FAILED` and is retried on the next tick, up to 5 attempts, after which it stops retrying and surfaces in an admin view. Rows stuck in `SENDING` for over 10 minutes (a crash between claim and send) are reclaimed into the retry pool.

Because notifications are queued strictly *after* the appointment write already committed, and are processed by an entirely separate job on a separate connection, an SMTP outage or delivery failure can never roll back or corrupt appointment state — booking, confirmation, cancellation, and leave processing all succeed or fail independently of whether the resulting email is ever delivered.
