import { z } from "zod";
import { prisma } from "../../db/prisma";
import { groqChatCompletion } from "../../lib/groq";
import { preVisitPrompt, postVisitPrompt } from "./prompts";
import { LlmStatus, Prisma } from "@prisma/client";

const preVisitSchema = z.object({
  urgency: z.enum(["Low", "Medium", "High"]),
  chiefComplaint: z.string().min(1),
  suggestedQuestions: z.array(z.string().min(1)).max(3),
});

const postVisitSchema = z.object({
  patientSummary: z.string().min(1),
});

const MAX_ATTEMPTS = 2;

function extractJson(text: string): unknown {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("No JSON object found in LLM response");
  return JSON.parse(match[0]);
}

async function callGroq(prompt: string): Promise<unknown> {
  const text = await groqChatCompletion(prompt);
  return extractJson(text);
}

// Generates the pre-visit summary asynchronously — never called synchronously from the
// confirm request handler (ARCHITECTURE.md §12). Booking succeeds regardless of outcome.
export async function generatePreVisitSummary(appointmentId: string, symptoms: string): Promise<void> {
  const existing = await prisma.preVisitSummary.findUnique({ where: { appointmentId } });
  if (!existing || existing.attempts >= MAX_ATTEMPTS) return;

  try {
    const parsed = preVisitSchema.parse(await callGroq(preVisitPrompt(symptoms)));
    await prisma.preVisitSummary.update({
      where: { appointmentId },
      data: {
        urgency: parsed.urgency,
        chiefComplaint: parsed.chiefComplaint,
        suggestedQuestions: parsed.suggestedQuestions,
        llmStatus: LlmStatus.SUCCESS,
        attempts: { increment: 1 },
        rawLlmResponse: parsed as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    console.error(`[llm] pre-visit summary generation failed for appointment ${appointmentId}`, err);
    await prisma.preVisitSummary.update({
      where: { appointmentId },
      data: {
        llmStatus: LlmStatus.FAILED,
        attempts: { increment: 1 },
        urgency: "Unknown",
        chiefComplaint: symptoms.slice(0, 500),
        suggestedQuestions: [],
      },
    });
  }
}

export async function generatePostVisitSummary(appointmentId: string, notes: string, prescription: unknown): Promise<void> {
  const existing = await prisma.postVisitSummary.findUnique({ where: { appointmentId } });
  if (!existing || existing.attempts >= MAX_ATTEMPTS) return;

  try {
    const parsed = postVisitSchema.parse(await callGroq(postVisitPrompt(notes, prescription)));
    await prisma.postVisitSummary.update({
      where: { appointmentId },
      data: {
        patientSummary: parsed.patientSummary,
        llmStatus: LlmStatus.SUCCESS,
        attempts: { increment: 1 },
        rawLlmResponse: parsed as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    console.error(`[llm] post-visit summary generation failed for appointment ${appointmentId}`, err);
    await prisma.postVisitSummary.update({
      where: { appointmentId },
      data: {
        llmStatus: LlmStatus.FAILED,
        attempts: { increment: 1 },
        patientSummary: null,
      },
    });
  }
}
