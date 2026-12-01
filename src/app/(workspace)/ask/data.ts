import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { chunks, conversations, documents, feedback, messages, type Citation } from "@/db/schema";

export type SourcePage = {
  documentId: string;
  title: string;
  code: string | null;
  version: string | null;
  page: number;
  pages: number;
  /** Every chunk on the cited page, in order; the cited one is marked. */
  blocks: { id: string; heading: string; text: string; cited: boolean }[];
  chunkOrdinal: number;
  quote: string;
};

export type Turn = {
  id: string;
  role: "user" | "assistant";
  text: string;
  citations: Citation[];
  confidence: number | null;
  outcome: string | null;
  provider: string | null;
  latencyMs: number | null;
  helpful: boolean | null;
  createdAt: Date;
};

export async function loadConversation(orgId: string, conversationId: string, userId: string) {
  const [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.orgId, orgId)))
    .limit(1);
  if (!conv) return null;

  const rows = await db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), eq(messages.orgId, orgId)))
    .orderBy(asc(messages.createdAt));
  const fb = rows.length
    ? await db
        .select({ messageId: feedback.messageId, helpful: feedback.helpful })
        .from(feedback)
        .where(and(inArray(feedback.messageId, rows.map((r) => r.id)), eq(feedback.userId, userId)))
    : [];
  const fbMap = new Map(fb.map((f) => [f.messageId, f.helpful]));

  const turns: Turn[] = rows.map((r) => ({
    id: r.id,
    role: r.role,
    text: r.text,
    citations: r.citations ?? [],
    confidence: r.confidence,
    outcome: r.outcome,
    provider: r.provider,
    latencyMs: r.latencyMs,
    helpful: fbMap.get(r.id) ?? null,
    createdAt: r.createdAt,
  }));

  // Source pages for every citation in the conversation, keyed by chunk id.
  const cited = turns.flatMap((t) => t.citations);
  const sources: Record<string, SourcePage> = {};
  for (const c of cited) {
    if (sources[c.chunkId]) continue;
    const [doc] = await db
      .select({ id: documents.id, title: documents.title, code: documents.code, version: documents.version, pages: documents.pages })
      .from(documents)
      .where(and(eq(documents.id, c.documentId), eq(documents.orgId, orgId)))
      .limit(1);
    if (!doc) continue;
    const pageChunks = await db
      .select({ id: chunks.id, heading: chunks.heading, text: chunks.text, ordinal: chunks.ordinal })
      .from(chunks)
      .where(and(eq(chunks.documentId, doc.id), eq(chunks.orgId, orgId), eq(chunks.page, c.page)))
      .orderBy(asc(chunks.ordinal));
    sources[c.chunkId] = {
      documentId: doc.id,
      title: doc.title,
      code: doc.code,
      version: doc.version,
      page: c.page,
      pages: doc.pages,
      blocks: pageChunks.map((p) => ({ id: p.id, heading: p.heading, text: p.text, cited: p.id === c.chunkId })),
      chunkOrdinal: pageChunks.find((p) => p.id === c.chunkId)?.ordinal ?? 0,
      quote: c.quote,
    };
  }

  // Related sections: other headings in the documents this conversation cited.
  const docIds = [...new Set(cited.map((c) => c.documentId))].slice(0, 2);
  const citedHeadings = new Set(cited.map((c) => c.heading));
  const related = docIds.length
    ? (
        await db
          .selectDistinct({ heading: chunks.heading, title: documents.title })
          .from(chunks)
          .innerJoin(documents, eq(documents.id, chunks.documentId))
          .where(and(eq(chunks.orgId, orgId), inArray(chunks.documentId, docIds)))
      )
        .filter((r) => r.heading && !citedHeadings.has(r.heading) && !/purpose|scope|contact/i.test(r.heading))
        .slice(0, 3)
        .map((r) => `${r.heading.replace(/^[\d.]+\s*/, "")} — ${r.title}`)
    : [];

  return { conversation: conv, turns, sources, related };
}
