import { prisma } from "../db/prisma";

// Pure idempotent state transition — safe to run concurrently or twice
// (ARCHITECTURE.md §15). EXPIRED (not CANCELLED) so no cancellation email fires
// and the row stays out of the patient's appointment history (§7).
export async function expireHolds(): Promise<void> {
  const result = await prisma.$executeRaw`
    UPDATE appointments SET status = 'EXPIRED', updated_at = now()
    WHERE status = 'HELD' AND hold_expires_at < now()
  `;
  if (result > 0) console.log(`[expire-holds] expired ${result} hold(s)`);
}
