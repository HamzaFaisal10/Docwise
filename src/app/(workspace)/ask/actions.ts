"use server";

import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { feedback, messages } from "@/db/schema";
import { audit } from "@/lib/audit";
import { askInConversation } from "@/lib/rag/ask";
import { requireWorkspace } from "@/lib/session";

export type AskState = { error?: string } | undefined;

export async function ask(_: AskState, form: FormData): Promise<AskState> {
  const ws = await requireWorkspace();
  const question = String(form.get("question") ?? "").trim();
  const conversationId = String(form.get("conversationId") ?? "") || undefined;
  if (question.length < 3) return { error: "Type a question first." };
  const { conversationId: id } = await askInConversation({
    orgId: ws.org.id,
    userId: ws.user.id,
    userName: ws.user.name,
    question,
    conversationId,
  });
  redirect(`/ask/${id}`);
}

export async function giveFeedback(messageId: string, helpful: boolean) {
  const ws = await requireWorkspace();
  const [msg] = await db
    .select({ id: messages.id, conversationId: messages.conversationId })
    .from(messages)
    .where(and(eq(messages.id, messageId), eq(messages.orgId, ws.org.id)))
    .limit(1);
  if (!msg) return;
  await db
    .insert(feedback)
    .values({ orgId: ws.org.id, messageId, userId: ws.user.id, helpful })
    .onConflictDoUpdate({ target: [feedback.messageId, feedback.userId], set: { helpful, createdAt: new Date() } });
  await audit({
    orgId: ws.org.id,
    actorId: ws.user.id,
    actorLabel: ws.user.name,
    action: helpful ? "feedback.positive" : "feedback.negative",
    target: msg.conversationId,
  });
}
