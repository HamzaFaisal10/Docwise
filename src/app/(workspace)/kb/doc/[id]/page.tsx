import { and, asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentViewer } from "./viewer";
import { db } from "@/db/client";
import { chunks, collections, documents } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Document — Docwise" };

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const ws = await requireWorkspace();
  const { id } = await params;
  const { page } = await searchParams;
  const [doc] = await db
    .select({
      id: documents.id,
      title: documents.title,
      code: documents.code,
      version: documents.version,
      status: documents.status,
      visibility: documents.visibility,
      pages: documents.pages,
      chunkCount: documents.chunkCount,
      collectionId: documents.collectionId,
      collection: collections.name,
      type: documents.type,
    })
    .from(documents)
    .innerJoin(collections, eq(collections.id, documents.collectionId))
    .where(and(eq(documents.id, id), eq(documents.orgId, ws.org.id)))
    .limit(1);
  if (!doc) notFound();
  const rows = await db
    .select({
      id: chunks.id,
      ordinal: chunks.ordinal,
      page: chunks.page,
      heading: chunks.heading,
      text: chunks.text,
      tokens: chunks.tokens,
      citedCount: chunks.citedCount,
    })
    .from(chunks)
    .where(and(eq(chunks.documentId, id), eq(chunks.orgId, ws.org.id)))
    .orderBy(asc(chunks.ordinal));
  const initialPage = Math.min(Math.max(1, Number(page) || 1), Math.max(1, doc.pages));
  return <DocumentViewer doc={doc} chunks={rows} initialPage={initialPage} />;
}
