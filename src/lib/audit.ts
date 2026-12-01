import { db } from "@/db/client";
import { auditEvents } from "@/db/schema";

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const PHONE = /(\+?44\s?7\d{3}|\b07\d{3})\s?\d{3}\s?\d{3}\b/g;
const DOB = /\b\d{1,2}[/-]\d{1,2}[/-](19|20)\d{2}\b/g;
const POLICY = /\b[A-Z]{2,4}-\d{4,}(-\d+)?\b/g;

/** Masks emails, UK phone numbers, dates of birth and policy numbers before anything is logged. */
export function redact(value: string): string {
  return value
    .replace(EMAIL, "[EMAIL]")
    .replace(PHONE, "[PHONE]")
    .replace(DOB, "[DOB]")
    .replace(POLICY, "[POLICY]");
}

function redactPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    out[k] = typeof v === "string" ? redact(v) : v;
  }
  return out;
}

export async function audit(event: {
  orgId: string;
  actorId?: string | null;
  actorLabel: string;
  action: string;
  target: string;
  payload?: Record<string, unknown>;
}) {
  await db.insert(auditEvents).values({
    orgId: event.orgId,
    actorId: event.actorId ?? null,
    actorLabel: event.actorLabel,
    action: event.action,
    target: redact(event.target),
    payload: redactPayload(event.payload ?? {}),
  });
}
