import { NotificationType, Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma";
import { sha256 } from "../../lib/crypto";

// Accepts either the global client or a `tx` from prisma.$transaction, so call
// sites that need to queue notifications atomically alongside other writes
// (e.g. admin.service.createLeave) can pass the transaction client through.
type Db = Prisma.TransactionClient | typeof prisma;

interface NotificationInput {
  type: NotificationType;
  recipientId: string;
  appointmentId?: string;
  scheduledAt: Date;
}

// `scheduledAt` MUST be a stable, derived value for anything inserted by a
// recurring job (e.g. appointment.startTime minus the reminder lead time) —
// never `now()` — or the same idempotency key never repeats and the recurring
// tick sends duplicates forever. One-shot request-handler inserts (confirmation,
// cancellation, leave-conflict) are safe with `now()` because they only run once.
function idempotencyKeyFor(params: NotificationInput): string {
  return sha256(`${params.type}:${params.appointmentId ?? "none"}:${params.recipientId}:${params.scheduledAt.toISOString()}`);
}

// Queues a single notification idempotently (ARCHITECTURE.md §13).
export async function queueNotification(params: NotificationInput, db: Db = prisma): Promise<void> {
  try {
    await db.notificationLog.create({
      data: {
        type: params.type,
        recipientId: params.recipientId,
        appointmentId: params.appointmentId,
        scheduledAt: params.scheduledAt,
        idempotencyKey: idempotencyKeyFor(params),
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return; // already queued — idempotent no-op
    }
    throw err;
  }
}

// Batch variant for call sites that queue many notifications inside a single
// transaction (e.g. createLeave cancelling several conflicting appointments at
// once). Uses `skipDuplicates` rather than catching P2002 per row: Postgres
// aborts an ENTIRE transaction on the first statement error, so a caught-and-
// ignored unique-violation on one insert would otherwise poison every later
// statement in the same transaction (including unrelated appointment updates).
// `createMany`+`skipDuplicates` never throws for a duplicate key — it just
// silently skips that row — so it's safe to use inside a `$transaction` callback.
export async function queueNotificationsBatch(items: NotificationInput[], db: Db = prisma): Promise<void> {
  if (items.length === 0) return;
  await db.notificationLog.createMany({
    data: items.map((item) => ({
      type: item.type,
      recipientId: item.recipientId,
      appointmentId: item.appointmentId,
      scheduledAt: item.scheduledAt,
      idempotencyKey: idempotencyKeyFor(item),
    })),
    skipDuplicates: true,
  });
}
