import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { chunks, documents } from "@/db/schema";
import { chunkPages } from "./chunk";
import { embed, toPgVector } from "./embed";
import type { ParsedDocument } from "./parse";

type Status = (typeof documents.$inferSelect)["status"];

async function setStatus(orgId: string, documentId: string, status: Status, patch: Partial<typeof documents.$inferInsert> = {}) {
  await db
    .update(documents)
    .set({ status, updatedAt: new Date(), ...patch })
    .where(and(eq(documents.id, documentId), eq(documents.orgId, orgId)));
}

/**
 * The ingestion pipeline: parse → chunk → embed → store. Each stage writes the
 * document's status so the upload screen can show progress as it happens.
 * Re-running it replaces the document's chunks (re-index).
 */
export async function ingestDocument(opts: {
  orgId: string;
  documentId: string;
  parse: () => Promise<ParsedDocument>;
  /** Small pauses between stages so a person watching sees each step. */
  pace?: boolean;
}) {
  const { orgId, documentId, parse } = opts;
  const pause = (ms: number) => (opts.pace ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());
  try {
    const parsed = await parse();
    const [doc] = await db
      .select({ title: documents.title })
      .from(documents)
      .where(and(eq(documents.id, documentId), eq(documents.orgId, orgId)))
      .limit(1);
    const pageCount = parsed.pages.length;
    if (pageCount === 0 || parsed.pages.every((p) => !p.text.trim())) {
      throw new Error("No readable text found. If this is a scan, upload a text-based PDF or Word file.");
    }
    await setStatus(orgId, documentId, "parsed", { pages: pageCount, statusDetail: null });
    await pause(500);

    const pieces = chunkPages(parsed.pages);
    await setStatus(orgId, documentId, "chunked", { chunkCount: pieces.length });
    await pause(500);

    await setStatus(orgId, documentId, "embedding");
    // Each chunk is embedded with its document title and section heading in front,
    // so "Initial assessment: £75" is found for "how much is a first appointment".
    const vectors = await embed(
      pieces.map((c) => `${doc?.title ?? ""}${c.heading ? ` — ${c.heading}` : ""}\n${c.text}`),
    );

    await db.delete(chunks).where(and(eq(chunks.documentId, documentId), eq(chunks.orgId, orgId)));
    const rows = pieces.map((c, i) => ({
      orgId,
      documentId,
      ordinal: c.ordinal,
      page: c.page,
      heading: c.heading,
      text: c.text,
      tokens: c.tokens,
      embedding: vectors[i],
    }));
    for (let i = 0; i < rows.length; i += 100) {
      await db.insert(chunks).values(rows.slice(i, i + 100));
    }
    await pause(300);
    await setStatus(orgId, documentId, "ready", { chunkCount: pieces.length });
    return { pages: pageCount, chunks: pieces.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Processing failed";
    await setStatus(orgId, documentId, "failed", { statusDetail: message.slice(0, 300) });
    return null;
  }
}

export { toPgVector };
