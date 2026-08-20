import cron from "node-cron";
import { expireHolds } from "./expireHolds";
import { dispatchNotifications } from "./dispatchNotifications";
import { scheduleReminders } from "./scheduleReminders";
import { syncCalendar } from "./syncCalendar";
import { retryLlmFallbacks } from "./retryLlmFallbacks";

// In-process cron (ARCHITECTURE.md §6, §15) — no separate worker/queue service.
// Each job is independently idempotent (DB-level claim or conditional state
// transition), so this guard is a cheap first line of defence against overlap,
// not the correctness mechanism itself.
function guarded(name: string, fn: () => Promise<void>) {
  let running = false;
  return async () => {
    if (running) return;
    running = true;
    try {
      await fn();
    } catch (err) {
      console.error(`[job:${name}] unhandled error`, err);
    } finally {
      running = false;
    }
  };
}

export function startBackgroundJobs(): void {
  cron.schedule("* * * * *", guarded("expire-holds", expireHolds));
  cron.schedule("*/2 * * * *", guarded("dispatch-notifications", dispatchNotifications));
  cron.schedule("0 * * * *", guarded("schedule-reminders", scheduleReminders));
  cron.schedule("* * * * *", guarded("sync-calendar", syncCalendar));
  cron.schedule("*/2 * * * *", guarded("retry-llm-fallbacks", retryLlmFallbacks));
  console.log("[jobs] background jobs scheduled");
}
