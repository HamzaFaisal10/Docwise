import { and, eq } from "drizzle-orm";
import { after, NextResponse } from "next/server";
import { db } from "@/db/client";
import { collections, documents } from "@/db/schema";
import { audit } from "@/lib/audit";
import { ingestDocument } from "@/lib/rag/ingest";
import { parseDocx, parsePdf, parseText, parseUrl } from "@/lib/rag/parse";
import { canAdmin, getWorkspace } from "@/lib/session";

export const maxDuration = 300;

const MAX_BYTES = 4 * 1024 * 1024;

function typeFor(name: string): "pdf" | "docx" | "txt" | null {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "pdf") return "pdf";
  if (ext === "docx") return "docx";
  if (ext === "txt" || ext === "md") return "txt";
  return null;
}

/** Upload a file (or register a web page) and start the ingestion pipeline in the background. */
export async function POST(request: Request) {
  const ws = await getWorkspace();
  if (!ws) return NextResponse.json({ error: "Please log in again." }, { status: 401 });
  if (!canAdmin(ws.role)) return NextResponse.json({ error: "Only admins can add documents." }, { status: 403 });

  const form = await request.formData();
  const collectionId = String(form.get("collectionId") ?? "");
  const visibility = form.get("visibility") === "patient" ? "patient" : "staff";
  const [col] = await db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.id, collectionId), eq(collections.orgId, ws.org.id)))
    .limit(1);
  if (!col) return NextResponse.json({ error: "Choose a collection." }, { status: 400 });

  const url = String(form.get("url") ?? "").trim();
  const file = form.get("file");

  if (url) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
      if (!/^https?:$/.test(parsedUrl.protocol)) throw new Error();
    } catch {
      return NextResponse.json({ error: "Enter a full web address starting with https://" }, { status: 400 });
    }
    const [doc] = await db
      .insert(documents)
      .values({
        orgId: ws.org.id,
        collectionId: col.id,
        title: parsedUrl.hostname + parsedUrl.pathname.replace(/\/$/, ""),
        type: "url",
        visibility,
        sourceUrl: parsedUrl.toString(),
        uploadedBy: ws.user.id,
      })
      .returning();
    after(async () => {
      await ingestDocument({
        orgId: ws.org.id,
        documentId: doc.id,
        pace: true,
        parse: async () => {
          const parsed = await parseUrl(parsedUrl.toString());
          if (parsed.title) {
            await db.update(documents).set({ title: parsed.title.slice(0, 160) }).where(eq(documents.id, doc.id));
          }
          return parsed;
        },
      });
    });
    await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "document.added", target: doc.title, payload: { type: "url", visibility } });
    return NextResponse.json({ id: doc.id });
  }

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose a PDF, Word or text file." }, { status: 400 });
  }
  const type = typeFor(file.name);
  if (!type) return NextResponse.json({ error: "Docwise reads PDF, DOCX, TXT and MD files." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Files up to 4 MB can be uploaded." }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const title = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 160);
  const [doc] = await db
    .insert(documents)
    .values({ orgId: ws.org.id, collectionId: col.id, title, type, visibility, bytes: file.size, uploadedBy: ws.user.id })
    .returning();

  after(async () => {
    await ingestDocument({
      orgId: ws.org.id,
      documentId: doc.id,
      pace: true,
      parse: async () => {
        if (type === "pdf") {
          const parsed = await parsePdf(bytes);
          if (parsed.title && parsed.title.length > 3) {
            await db.update(documents).set({ title: parsed.title.slice(0, 160) }).where(eq(documents.id, doc.id));
          }
          return parsed;
        }
        if (type === "docx") return parseDocx(Buffer.from(bytes));
        return parseText(new TextDecoder().decode(bytes));
      },
    });
  });

  await audit({
    orgId: ws.org.id,
    actorId: ws.user.id,
    actorLabel: ws.user.name,
    action: "document.uploaded",
    target: title,
    payload: { type, bytes: file.size, visibility },
  });
  return NextResponse.json({ id: doc.id });
}
