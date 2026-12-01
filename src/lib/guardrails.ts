import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { guardrailRules } from "@/db/schema";
import { DEFAULT_GUARDRAILS } from "./org-defaults";

export type GuardrailKind = "clinical_advice" | "urgent_symptom" | "upset_tone" | "prompt_injection";
export type Rule = { kind: GuardrailKind; terms: string[]; enabled: boolean };
export type GuardrailHit = { kind: GuardrailKind; matched: string[] };

export async function rulesFor(orgId: string): Promise<Rule[]> {
  const rows = await db
    .select({ kind: guardrailRules.kind, terms: guardrailRules.terms, enabled: guardrailRules.enabled })
    .from(guardrailRules)
    .where(eq(guardrailRules.orgId, orgId));
  return rows.length ? rows : DEFAULT_GUARDRAILS.map((g) => ({ kind: g.kind, terms: g.terms, enabled: true }));
}

function normalise(text: string) {
  return ` ${text.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ")} `;
}

function matches(text: string, terms: string[]): string[] {
  const t = normalise(text);
  return terms.filter((term) => t.includes(normalise(term)));
}

/**
 * Checks a patient's message before any retrieval happens. Order matters: an urgent
 * symptom always wins, then requests for clinical advice, then an upset tone.
 */
export function checkMessage(text: string, rules: Rule[]): GuardrailHit | null {
  for (const kind of ["urgent_symptom", "clinical_advice", "upset_tone"] as const) {
    const rule = rules.find((r) => r.kind === kind);
    if (!rule?.enabled) continue;
    const m = matches(text, rule.terms);
    if (m.length) return { kind, matched: m };
  }
  return null;
}

/** Passages that contain instructions aimed at an AI are dropped from the context and flagged. */
export function looksLikeInjection(text: string, rules: Rule[]): boolean {
  const rule = rules.find((r) => r.kind === "prompt_injection");
  return !!rule?.enabled && matches(text, rule.terms).length > 0;
}

export async function setRule(orgId: string, kind: GuardrailKind, patch: { enabled?: boolean; terms?: string[] }) {
  await db
    .update(guardrailRules)
    .set(patch)
    .where(and(eq(guardrailRules.orgId, orgId), eq(guardrailRules.kind, kind)));
}
