import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { documents } from "@/db/schema";
import { getWorkspace } from "@/lib/session";

/** Pipeline status for the upload screen, polled while a document is processed. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const ws = await getWorkspace();
  if (!ws) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const { id } = await params;
  const [doc] = await db
    .select({
      id: documents.id,
      title: documents.title,
      status: documents.status,
      statusDetail: documents.statusDetail,
      pages: documents.pages,
      chunkCount: documents.chunkCount,
      bytes: documents.bytes,
      visibility: documents.visibility,
      type: documents.type,
      createdAt: documents.createdAt,
      updatedAt: documents.updatedAt,
    })
    .from(documents)
    .where(and(eq(documents.id, id), eq(documents.orgId, ws.org.id)))
    .limit(1);
  if (!doc) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(doc, { headers: { "Cache-Control": "no-store" } });
}
