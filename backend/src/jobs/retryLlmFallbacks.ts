import { LlmStatus } from "@prisma/client";
import { prisma } from "../db/prisma";
import { generatePreVisitSummary, generatePostVisitSummary } from "../modules/llm/llm.service";

const MAX_ATTEMPTS = 2;

// Re-attempts summaries left PENDING (process died mid-call) or FAILED (validation/API
// error) up to MAX_ATTEMPTS total (ARCHITECTURE.md §12) — after that they stay in the
// fallback state permanently; no infinite retries.
export async function retryLlmFallbacks(): Promise<void> {
  const pendingPreVisit = await prisma.preVisitSummary.findMany({
    where: { llmStatus: { in: [LlmStatus.PENDING, LlmStatus.FAILED] }, attempts: { lt: MAX_ATTEMPTS } },
    include: { appointment: true },
    take: 50,
  });
  for (const summary of pendingPreVisit) {
    if (summary.appointment.symptomsText) {
      await generatePreVisitSummary(summary.appointmentId, summary.appointment.symptomsText);
    }
  }

  const pendingPostVisit = await prisma.postVisitSummary.findMany({
    where: { llmStatus: { in: [LlmStatus.PENDING, LlmStatus.FAILED] }, attempts: { lt: MAX_ATTEMPTS } },
    take: 50,
  });
  for (const summary of pendingPostVisit) {
    await generatePostVisitSummary(summary.appointmentId, summary.doctorNotes, summary.prescription);
  }

  if (pendingPreVisit.length + pendingPostVisit.length > 0) {
    console.log(`[retry-llm-fallbacks] retried ${pendingPreVisit.length} pre-visit, ${pendingPostVisit.length} post-visit`);
  }
}
