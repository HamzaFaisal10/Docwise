import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { db } from "../src/db/client";
import { collections, documents } from "../src/db/schema";
import { ingestDocument } from "../src/lib/rag/ingest";
import { parseText } from "../src/lib/rag/parse";

const COLLECTIONS: Record<string, string> = {
  Policies: "Cancellation, chaperone, safeguarding, complaints, consent and data retention.",
  "Billing & insurance": "Self-pay prices, insurer rules, instalments and refunds.",
  "Clinical protocols": "Assessment pathway, red flags, exercise programmes and discharge standards.",
  "Patient information": "New patient guide, what to wear, online appointments and exercise guidance.",
  "Clinics & hours": "Five locations, opening hours, access and contact details.",
  "Staff handbook": "Clinic manager handbook, dress code and reception procedures.",
};

type Front = { code: string; title: string; collection: string; visibility: "staff" | "patient"; version: string };

function readSeedDocument(file: string): { front: Front; body: string } {
  const raw = readFileSync(file, "utf8");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`missing front matter in ${file}`);
  const front = Object.fromEntries(
    m[1].split("\n").map((l) => {
      const i = l.indexOf(":");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
  ) as Front;
  const body = m[2].replace(/^# /gm, "## ").replace(/<!-- page -->/g, "\f");
  return { front, body };
}

/** Creates the Riverside collections and runs every seed document through the real ingestion pipeline. */
export async function seedKnowledgeBase(orgId: string, uploadedBy: string | null) {
  const colIds: Record<string, string> = {};
  for (const [name, description] of Object.entries(COLLECTIONS)) {
    const found = await db
      .select({ id: collections.id })
      .from(collections)
      .where(and(eq(collections.orgId, orgId), eq(collections.name, name)))
      .limit(1);
    colIds[name] =
      found[0]?.id ??
      (await db.insert(collections).values({ orgId, name, description }).returning({ id: collections.id }))[0].id;
  }

  const dir = path.join(process.cwd(), "seed", "documents");
  let added = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const { front, body } = readSeedDocument(path.join(dir, file));
    const existing = await db
      .select({ id: documents.id, status: documents.status })
      .from(documents)
      .where(and(eq(documents.orgId, orgId), eq(documents.code, front.code)))
      .limit(1);
    if (existing[0]?.status === "ready") continue;

    const documentId =
      existing[0]?.id ??
      (
        await db
          .insert(documents)
          .values({
            orgId,
            collectionId: colIds[front.collection],
            code: front.code,
            title: front.title,
            type: "pdf",
            visibility: front.visibility,
            version: front.version,
            bytes: Buffer.byteLength(body) * 9,
            uploadedBy,
          })
          .returning({ id: documents.id })
      )[0].id;

    const res = await ingestDocument({ orgId, documentId, parse: async () => parseText(body) });
    if (!res) throw new Error(`ingestion failed for ${front.code}`);
    added++;
  }
  console.log(`[seed] knowledge base: ${added} documents indexed`);
}
