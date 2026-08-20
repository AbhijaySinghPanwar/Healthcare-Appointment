import { prisma } from "../db/prisma";
import { sendEmail } from "../lib/mailer";
import { renderNotification } from "../modules/notifications/templates";
import { env } from "../config/env";

const BATCH_SIZE = 100;
const MAX_ATTEMPTS = 5;

// Claim-then-send (ARCHITECTURE.md §13, §15). node-cron does not skip overlapping
// ticks, and a 100-row SMTP batch can easily outrun the 2-minute interval — a
// select-then-send-then-mark design would let the next tick re-select and double-send.
// Claiming into SENDING first (FOR UPDATE SKIP LOCKED) makes an overlapping tick, a
// second instance, or a redeploy race find nothing left to claim.
export async function dispatchNotifications(): Promise<void> {
  // A process that died between claim and send leaves rows stuck in SENDING forever;
  // reclaim them into the retry pool after 10 minutes.
  await prisma.$executeRaw`
    UPDATE notification_log SET status = 'FAILED'
    WHERE status = 'SENDING' AND created_at < now() - interval '10 minutes'
  `;

  const claimedIds = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM notification_log
      WHERE status IN ('PENDING', 'FAILED') AND attempts < ${MAX_ATTEMPTS} AND scheduled_at <= now()
      ORDER BY scheduled_at
      LIMIT ${BATCH_SIZE}
      FOR UPDATE SKIP LOCKED
    `;
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    await tx.notificationLog.updateMany({
      where: { id: { in: ids } },
      data: { status: "SENDING", attempts: { increment: 1 } },
    });
    return ids;
  });

  if (claimedIds.length === 0) return;

  const claimed = await prisma.notificationLog.findMany({
    where: { id: { in: claimedIds } },
    include: {
      recipient: true,
      appointment: { include: { doctor: { include: { user: true } }, patient: true } },
    },
  });

  for (const row of claimed) {
    try {
      const { subject, html } = renderNotification(row.type, {
        recipientName: row.recipient.name,
        doctorName: row.appointment?.doctor.user.name,
        patientName: row.appointment?.patient.name,
        startTime: row.appointment?.startTime,
        rebookUrl: `${env.frontendUrl}/patient/search`,
      });
      await sendEmail(row.recipient.email, subject, html);
      await prisma.notificationLog.update({ where: { id: row.id }, data: { status: "SENT", sentAt: new Date() } });
    } catch (err) {
      console.error(`[dispatch-notifications] send failed for ${row.id}`, err);
      await prisma.notificationLog.update({ where: { id: row.id }, data: { status: "FAILED" } });
    }
  }
  console.log(`[dispatch-notifications] processed ${claimed.length} notification(s)`);
}
