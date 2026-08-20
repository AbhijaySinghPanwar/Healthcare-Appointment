import { fromZonedTime } from "date-fns-tz";
import { addMinutes } from "date-fns";
import { env } from "../../config/env";

type TimeRange = [string, string]; // ["09:00", "13:00"], local clinic time
export type WorkingHours = Partial<Record<WeekdayKey, TimeRange[]>>;

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

export interface SlotWindow {
  start: Date;
  end: Date;
}

interface BusyRange {
  start: Date;
  end: Date;
}

// Slot generation is computed on the fly, never pre-materialized (ARCHITECTURE.md §9):
// working hours minus leave minus any range that OVERLAPS an existing live appointment.
// Overlap (not start-time equality) is what stays correct if slot duration changes later.
export function computeAvailableSlots(params: {
  dateStr: string; // "YYYY-MM-DD", interpreted in CLINIC_TIMEZONE
  workingHours: WorkingHours;
  slotDurationMinutes: number;
  isOnLeave: boolean;
  busyRanges: BusyRange[];
  now?: Date;
}): SlotWindow[] {
  const { dateStr, workingHours, slotDurationMinutes, isOnLeave, busyRanges } = params;
  if (isOnLeave) return [];

  const weekday = weekdayKeyFor(dateStr);
  const ranges = workingHours[weekday] ?? [];
  const now = params.now ?? new Date();

  const slots: SlotWindow[] = [];
  for (const [startStr, endStr] of ranges) {
    const rangeStart = fromZonedTime(`${dateStr} ${startStr}`, env.clinicTimezone);
    const rangeEnd = fromZonedTime(`${dateStr} ${endStr}`, env.clinicTimezone);

    let cursor = rangeStart;
    while (addMinutes(cursor, slotDurationMinutes) <= rangeEnd) {
      const slotEnd = addMinutes(cursor, slotDurationMinutes);
      const candidate = { start: cursor, end: slotEnd };

      const inPast = candidate.start < now;
      const overlapsBusy = busyRanges.some((b) => candidate.start < b.end && b.start < candidate.end);

      if (!inPast && !overlapsBusy) slots.push(candidate);
      cursor = slotEnd;
    }
  }
  return slots;
}

function weekdayKeyFor(dateStr: string): WeekdayKey {
  // Parse as a plain calendar date (no timezone shift) to determine the weekday.
  const [y, m, d] = dateStr.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return WEEKDAY_KEYS[day];
}
