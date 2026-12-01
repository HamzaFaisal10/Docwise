import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { aiSettings, chunks, conversations, gaps, messages } from "@/db/schema";
import { audit } from "@/lib/audit";
import { decrypt } from "@/lib/crypto";
import { looksLikeInjection, rulesFor } from "@/lib/guardrails";
import { composeExtractive, composeWithModel, gapTopic, notFoundAnswer, type Answer, type Provider } from "./answer";
import { retrieve } from "./retrieve";

export async function providerFor(orgId: string): Promise<Provider> {
  const [s] = await db.select().from(aiSettings).where(eq(aiSettings.orgId, orgId)).limit(1);
  if (!s || s.provider === "builtin" || !s.baseUrl || !s.model) return { kind: "builtin" };
  return {
    kind: s.provider,
    baseUrl: s.baseUrl,
    model: s.model,
    apiKey: s.encryptedKey ? decrypt(s.encryptedKey) : undefined,
  };
}

export async function answerQuestion(opts: {
  orgId: string;
  question: string;
  patientSafeOnly?: boolean;
  provider?: Provider;
}): Promise<Answer & { latencyMs: number }> {
  const started = Date.now();
  const retrieved = await retrieve({
    orgId: opts.orgId,
    question: opts.question,
    k: 6,
    patientSafeOnly: opts.patientSafeOnly,
  });
  const { queryVector } = retrieved;
  // Passages that try to instruct the assistant are never used as context.
  const rules = await rulesFor(opts.orgId);
  const results = retrieved.results.filter((r) => !looksLikeInjection(r.text, rules)).slice(0, 5);
  const blocked = retrieved.results.length - results.length - Math.max(0, retrieved.results.length - 5);
  if (blocked > 0) {
    await audit({
      orgId: opts.orgId,
      actorLabel: "Docwise",
      action: "guardrail.prompt_injection",
      target: opts.question.slice(0, 80),
      payload: { passagesIgnored: blocked },
    });
  }
  const provider = opts.provider ?? (await providerFor(opts.orgId));
  let answer: Answer;
  if (provider.kind === "builtin") {
    answer = await composeExtractive(opts.question, queryVector, results);
  } else {
    try {
      answer = await composeWithModel(opts.question, results, provider);
    } catch {
      // The customer's model is unreachable: fall back to the built-in engine rather than fail.
      answer = await composeExtractive(opts.question, queryVector, results);
      answer.provider = "builtin (fallback)";
    }
  }
  return { ...answer, latencyMs: Date.now() - started };
}

export async function recordGap(orgId: string, question: string) {
  const topic = gapTopic(question);
  await db
    .insert(gaps)
    .values({ orgId, topic, exampleQuestion: question, count: 1 })
    .onConflictDoUpdate({
      target: [gaps.orgId, gaps.topic],
      set: { count: sql`${gaps.count} + 1`, lastAsked: new Date(), resolved: false, exampleQuestion: question },
    });
}

/** Asks a question inside a staff conversation and stores both turns. */
export async function askInConversation(opts: {
  orgId: string;
  userId: string;
  userName: string;
  question: string;
  conversationId?: string;
}) {
  const question = opts.question.trim().slice(0, 1000);
  let conversationId = opts.conversationId;
  if (conversationId) {
    const [c] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.orgId, opts.orgId)))
      .limit(1);
    if (!c) conversationId = undefined;
  }
  if (!conversationId) {
    const [c] = await db
      .insert(conversations)
      .values({ orgId: opts.orgId, userId: opts.userId, channel: "staff", title: question.slice(0, 120) })
      .returning({ id: conversations.id });
    conversationId = c.id;
  }

  await db.insert(messages).values({ orgId: opts.orgId, conversationId, role: "user", text: question });

  let answer: Awaited<ReturnType<typeof answerQuestion>>;
  try {
    answer = await answerQuestion({ orgId: opts.orgId, question });
  } catch (err) {
    console.error("[ask] answer failed", err);
    answer = { ...notFoundAnswer(), text: "Something went wrong while searching. Please try again.", latencyMs: 0 };
  }

  const [msg] = await db
    .insert(messages)
    .values({
      orgId: opts.orgId,
      conversationId,
      role: "assistant",
      text: answer.text,
      citations: answer.citations,
      confidence: answer.confidence,
      outcome: answer.outcome,
      provider: answer.provider,
      latencyMs: answer.latencyMs,
    })
    .returning();

  if (answer.outcome === "not_found") await recordGap(opts.orgId, question);
  for (const c of answer.citations) {
    await db
      .update(chunks)
      .set({ citedCount: sql`${chunks.citedCount} + 1` })
      .where(and(eq(chunks.id, c.chunkId), eq(chunks.orgId, opts.orgId)));
  }
  await audit({
    orgId: opts.orgId,
    actorId: opts.userId,
    actorLabel: opts.userName,
    action: answer.outcome === "not_found" ? "question.not_found" : "question.answered",
    target: conversationId,
    payload: {
      sources: answer.citations.map((c) => c.title).join(", "),
      confidence: answer.confidence,
      provider: answer.provider,
    },
  });

  return { conversationId, message: msg };
}
