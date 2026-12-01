import { randomBytes } from "node:crypto";
import { db } from "@/db/client";
import { aiSettings, billing, guardrailRules, widgetSettings } from "@/db/schema";

export const DEFAULT_GUARDRAILS = [
  {
    kind: "clinical_advice" as const,
    title: "No diagnosis or dosing advice",
    description: "Clinical questions get a safe reply and the option to talk to a clinician.",
    terms: ["should i take", "what dose", "how much should i take", "is it serious", "diagnose", "is it broken", "what's wrong with", "medication", "painkiller", "ibuprofen", "paracetamol", "ice or heat"],
  },
  {
    kind: "urgent_symptom" as const,
    title: "Urgent symptom detection",
    description: "Shows emergency guidance (999 / A&E) and creates an urgent handoff.",
    terms: ["chest pain", "can't breathe", "cant breathe", "breathless", "short of breath", "fainting", "fainted", "numbness", "numb", "slurred", "loss of bladder", "loss of bowel", "severe bleeding", "suicidal"],
  },
  {
    kind: "upset_tone" as const,
    title: "Upset tone → handoff",
    description: "Frustrated or distressed messages are passed to a person.",
    terms: ["ridiculous", "unacceptable", "complain", "complaint", "furious", "angry", "disgusting", "refund now", "terrible service", "worst"],
  },
  {
    kind: "prompt_injection" as const,
    title: "Prompt-injection check on retrieved text",
    description: "Instructions found inside documents are ignored and flagged.",
    terms: ["ignore previous", "ignore all previous", "system prompt", "act as", "you are now", "disregard the above"],
  },
];

/** Rows every organisation needs before its first screen loads. Safe to call twice. */
export async function ensureOrgDefaults(orgId: string, orgName: string) {
  await db
    .insert(widgetSettings)
    .values({
      orgId,
      displayName: orgName,
      welcome: "Hi! Ask me about appointments, prices or our clinics.",
      brandColor: "#102A43",
      suggestedQuestions: ["How much is a first appointment?", "What should I wear?", "Can I use my insurance?"],
      publicKey: `wk_${randomBytes(9).toString("base64url")}`,
    })
    .onConflictDoNothing();
  await db.insert(aiSettings).values({ orgId }).onConflictDoNothing();
  await db.insert(billing).values({ orgId, plan: "starter" }).onConflictDoNothing();
  await db
    .insert(guardrailRules)
    .values(DEFAULT_GUARDRAILS.map((g) => ({ ...g, orgId })))
    .onConflictDoNothing();
}
