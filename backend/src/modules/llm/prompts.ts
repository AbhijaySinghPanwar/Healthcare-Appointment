export function preVisitPrompt(symptoms: string): string {
  return `Analyse these symptoms and return: urgency level (Low / Medium / High), chief complaint, and three suggested questions for the doctor. Symptoms: ${symptoms}

Respond with ONLY a JSON object, no other text, in exactly this shape:
{"urgency": "Low" | "Medium" | "High", "chiefComplaint": string, "suggestedQuestions": [string, string, string]}`;
}

export function postVisitPrompt(notes: string, prescription: unknown): string {
  return `Convert these clinical notes into a patient-friendly summary with medication schedule and follow-up steps: ${notes}

The prescribed medications (structured data, for reference so your wording matches it exactly): ${JSON.stringify(prescription)}

Respond with ONLY a JSON object, no other text, in exactly this shape:
{"patientSummary": string}

Write patientSummary in plain, reassuring language a non-medical person can understand. Do not invent any medication, dosage, or diagnosis not present in the notes or the structured medication list above.`;
}
