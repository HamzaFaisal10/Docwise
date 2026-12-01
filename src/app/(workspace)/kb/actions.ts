"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { collections, documents } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/session";

export async function createCollection(form: FormData) {
  const ws = await requireAdmin();
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const description = String(form.get("description") ?? "").trim().slice(0, 240);
  if (!name) return;
  await db.insert(collections).values({ orgId: ws.org.id, name, description });
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "collection.created", target: name });
  revalidatePath("/kb");
}

export async function setVisibility(documentId: string, visibility: "staff" | "patient") {
  const ws = await requireAdmin();
  const [doc] = await db
    .update(documents)
    .set({ visibility, updatedAt: new Date() })
    .where(and(eq(documents.id, documentId), eq(documents.orgId, ws.org.id)))
    .returning({ title: documents.title, collectionId: documents.collectionId });
  if (!doc) return;
  await audit({
    orgId: ws.org.id,
    actorId: ws.user.id,
    actorLabel: ws.user.name,
    action: "document.visibility_changed",
    target: doc.title,
    payload: { visibility },
  });
  revalidatePath(`/kb/${doc.collectionId}`);
}

export async function deleteDocument(documentId: string) {
  const ws = await requireAdmin();
  const [doc] = await db
    .delete(documents)
    .where(and(eq(documents.id, documentId), eq(documents.orgId, ws.org.id)))
    .returning({ title: documents.title, collectionId: documents.collectionId });
  if (!doc) return;
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "document.deleted", target: doc.title });
  revalidatePath(`/kb/${doc.collectionId}`);
}
