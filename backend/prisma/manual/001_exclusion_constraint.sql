-- Run this AFTER `npx prisma migrate dev --name init` has created the base tables.
-- Prisma's schema language cannot express EXCLUDE USING gist, so this constraint
-- is applied as a manual follow-up step (see README "Database Setup").
--
-- This is the core double-booking prevention mechanism (ARCHITECTURE.md §7, §9):
-- two live (HELD/CONFIRMED) appointments for the same doctor can never have
-- overlapping [start_time, end_time) ranges, enforced atomically by Postgres.
--
-- doctor_id is a native `uuid` column (schema.prisma uses @db.Uuid on every id/FK
-- field); btree_gist supplies the gist equality support for `uuid` so this works
-- the same as it would for any other btree-comparable type.

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE appointments ADD CONSTRAINT no_doctor_overlap
  EXCLUDE USING gist (
    doctor_id WITH =,
    tstzrange(start_time, end_time) WITH &&
  ) WHERE (status IN ('HELD', 'CONFIRMED'));
