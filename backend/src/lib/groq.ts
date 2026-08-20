import { env } from "../config/env";

// Groq's API is OpenAI-compatible — a plain REST endpoint, no SDK needed. This
// keeps the provider swap dependency-free (unlike Anthropic/Gemini, which each
// needed their own client library).
const GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions";

// llama-3.3-70b-versatile (the original choice) returned 404 model_not_found for
// this key — confirmed via a live GET /v1/models call, not a guess. gpt-oss-120b
// is the closest available match (large, general-purpose) and was one of the
// alternatives already discussed when picking a model.
export const LLM_MODEL = "openai/gpt-oss-120b";

export async function groqChatCompletion(prompt: string): Promise<string> {
  const res = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.groqApiKey}`,
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    throw new Error(`Groq API error ${res.status}: ${await res.text()}`);
  }

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}
