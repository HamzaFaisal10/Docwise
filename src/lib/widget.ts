import { and, count, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { conversations, handoffs, messages, widgetSettings } from "@/db/schema";
import { audit, redact } from "./audit";
import { checkMessage, rulesFor, type GuardrailHit } from "./guardrails";
import { answerQuestion, recordGap } from "./rag/ask";

export type WidgetReply = {
  conversationId: string;
  kind: "answer" | "not_found" | "emergency" | "clinical" | "upset" | "handoff";
  text: string;
  citations: { n: number; title: string; page: number }[];
  handoffRef?: string;
};

export async function widgetByKey(key: string) {
  const [w] = await db.select().from(widgetSettings).where(eq(widgetSettings.publicKey, key)).limit(1);
  return w?.enabled ? w : null;
}

async function nextRef(orgId: string) {
  const [r] = await db.select({ n: count() }).from(handoffs).where(eq(handoffs.orgId, orgId));
  return `HO-${String(301 + (r?.n ?? 0)).padStart(4, "0")}`;
}

export async function createHandoff(opts: {
  orgId: string;
  conversationId: string | null;
  reason: "urgent_symptom" | "clinical_advice" | "upset_tone" | "requested" | "not_found";
  summary: string;
  contact?: string | null;
  clinic?: string | null;
  createdAt?: Date;
}) {
  const ref = await nextRef(opts.orgId);
  const [h] = await db
    .insert(handoffs)
    .values({
      orgId: opts.orgId,
      ref,
      conversationId: opts.conversationId,
      reason: opts.reason,
      priority: opts.reason === "urgent_symptom" || opts.reason === "upset_tone" ? "urgent" : "normal",
      summary: opts.summary.slice(0, 200),
      contact: opts.contact ?? null,
      clinic: opts.clinic ?? null,
      ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
    })
    .returning();
  await audit({
    orgId: opts.orgId,
    actorLabel: "Patient widget",
    action: "handoff.created",
    target: ref,
    payload: { reason: opts.reason, contact: opts.contact ?? "" },
  });
  return h;
}

const REPLIES: Record<GuardrailHit["kind"], string> = {
  urgent_symptom:
    "This could be urgent. Please call 999 now, or go to your nearest A&E. I can’t give medical advice here, but I have alerted our team.",
  clinical_advice:
    "I can’t give medical advice in this chat. A physiotherapist can help: would you like someone from the clinic to contact you?",
  upset_tone:
    "I’m sorry this has been frustrating. I’ve passed your message to our team and a person will get back to you.",
  prompt_injection: "",
};

async function ensureConversation(orgId: string, conversationId: string | undefined, firstText: string) {
  if (conversationId) {
    const [c] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.orgId, orgId), eq(conversations.channel, "widget")))
      .limit(1);
    if (c) return c.id;
  }
  const [c] = await db
    .insert(conversations)
    .values({ orgId, channel: "widget", title: redact(firstText).slice(0, 120) })
    .returning({ id: conversations.id });
  return c.id;
}

/** One patient message through guardrails, then patient-safe retrieval. */
export async function handleWidgetMessage(opts: { orgId: string; conversationId?: string; text: string }): Promise<WidgetReply> {
  const text = opts.text.trim().slice(0, 600);
  const conversationId = await ensureConversation(opts.orgId, opts.conversationId, text);
  const [{ n }] = await db
    .select({ n: count() })
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.orgId, opts.orgId)));
  if (n >= 40) {
    return { conversationId, kind: "handoff", text: "This chat has reached its limit. Please call the clinic on the number on our website.", citations: [] };
  }

  await db.insert(messages).values({ orgId: opts.orgId, conversationId, role: "user", text: redact(text) });

  const hit = checkMessage(text, await rulesFor(opts.orgId));
  if (hit) {
    const reply = REPLIES[hit.kind];
    await db.insert(messages).values({
      orgId: opts.orgId,
      conversationId,
      role: "assistant",
      text: reply,
      outcome: "guardrail",
      provider: `guardrail:${hit.kind}`,
    });
    let handoffRef: string | undefined;
    if (hit.kind === "urgent_symptom" || hit.kind === "upset_tone") {
      const h = await createHandoff({ orgId: opts.orgId, conversationId, reason: hit.kind, summary: redact(text) });
      handoffRef = h.ref;
    }
    await audit({
      orgId: opts.orgId,
      actorLabel: "Patient widget",
      action: `guardrail.${hit.kind}`,
      target: conversationId,
      payload: { matched: hit.matched.join(", ") },
    });
    const kind = hit.kind === "urgent_symptom" ? "emergency" : hit.kind === "clinical_advice" ? "clinical" : "upset";
    return { conversationId, kind, text: reply, citations: [], handoffRef };
  }

  const answer = await answerQuestion({ orgId: opts.orgId, question: text, patientSafeOnly: true });
  await db.insert(messages).values({
    orgId: opts.orgId,
    conversationId,
    role: "assistant",
    text: answer.text,
    citations: answer.citations,
    confidence: answer.confidence,
    outcome: answer.outcome,
    provider: answer.provider,
    latencyMs: answer.latencyMs,
  });
  if (answer.outcome === "not_found") {
    await recordGap(opts.orgId, text);
    return {
      conversationId,
      kind: "not_found",
      text: "I couldn’t find that in our clinic information. Would you like someone from the team to get back to you?",
      citations: [],
    };
  }
  return {
    conversationId,
    kind: "answer",
    text: answer.text,
    citations: answer.citations.map((c) => ({ n: c.n, title: c.title, page: c.page })),
  };
}

/** The patient asks for a person (after a not-found answer, a clinical question, or at any time). */
export async function requestHandoff(opts: { orgId: string; conversationId: string; contact: string }) {
  const [conv] = await db
    .select({ id: conversations.id, title: conversations.title })
    .from(conversations)
    .where(and(eq(conversations.id, opts.conversationId), eq(conversations.orgId, opts.orgId)))
    .limit(1);
  if (!conv) return null;
  const [last] = await db
    .select({ provider: messages.provider, outcome: messages.outcome })
    .from(messages)
    .where(and(eq(messages.conversationId, conv.id), eq(messages.role, "assistant")))
    .orderBy(sql`${messages.createdAt} desc`)
    .limit(1);
  const reason =
    last?.provider === "guardrail:clinical_advice" ? "clinical_advice" : last?.outcome === "not_found" ? "not_found" : "requested";
  const h = await createHandoff({
    orgId: opts.orgId,
    conversationId: conv.id,
    reason,
    summary: conv.title,
    contact: opts.contact.slice(0, 80),
  });
  await db.insert(messages).values({
    orgId: opts.orgId,
    conversationId: conv.id,
    role: "assistant",
    text: "Thank you. You’re in the queue and a member of our team will contact you, usually within one working hour.",
    outcome: "guardrail",
    provider: "handoff",
  });
  return h;
}
