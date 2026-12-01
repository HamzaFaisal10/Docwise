import { count, eq, max, sql } from "drizzle-orm";
import { FolderOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createCollection } from "./actions";
import { UploadButton } from "./upload-button";
import { db } from "@/db/client";
import { chunks, collections, documents } from "@/db/schema";
import { Card, Chip, Input, PageHeader, buttonStyles } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { canAdmin, requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Knowledge base — Docwise" };

export default async function KnowledgeBasePage() {
  const ws = await requireWorkspace();
  const orgId = ws.org.id;
  const admin = canAdmin(ws.role);

  const cols = await db
    .select({
      id: collections.id,
      name: collections.name,
      description: collections.description,
      docs: count(documents.id),
      patient: sql<number>`count(*) filter (where ${documents.visibility} = 'patient')`.mapWith(Number),
      chunks: sql<number>`coalesce(sum(${documents.chunkCount}), 0)`.mapWith(Number),
      updated: max(documents.updatedAt),
    })
    .from(collections)
    .leftJoin(documents, eq(documents.collectionId, collections.id))
    .where(eq(collections.orgId, orgId))
    .groupBy(collections.id)
    .orderBy(collections.createdAt);

  const [totals] = await db.select({ n: count(), last: max(chunks.id) }).from(chunks).where(eq(chunks.orgId, orgId));
  const docCount = cols.reduce((s, c) => s + c.docs, 0);
  const lastUpdated = cols.map((c) => c.updated).filter(Boolean).sort().pop();

  return (
    <div className="flex flex-col gap-[22px] px-9 py-7">
      <PageHeader
        title="Knowledge base"
        subtitle={`${docCount} documents · ${(totals?.n ?? 0).toLocaleString("en-GB")} chunks${lastUpdated ? ` · last change ${relativeTime(lastUpdated)}` : ""}`}
        actions={
          admin ? (
            <Suspense>
              <UploadButton collections={cols.map((c) => ({ id: c.id, name: c.name }))} />
            </Suspense>
          ) : null
        }
      />

      {cols.length === 0 ? (
        <Card className="p-6 text-sm text-slate">Create a collection to start organising your documents.</Card>
      ) : null}

      <div className="grid grid-cols-1 gap-[18px] md:grid-cols-2 xl:grid-cols-3">
        {cols.map((c) => {
          const vis = c.docs === 0 ? null : c.patient === 0 ? "staff" : c.patient === c.docs ? "patient" : "mixed";
          return (
            <Link
              key={c.id}
              href={`/kb/${c.id}`}
              className="flex flex-col gap-3.5 rounded-[14px] border border-line bg-white p-5 hover:border-[#BCCCDC] hover:shadow-[0_8px_24px_-18px_rgba(16,42,67,.4)]"
            >
              <div className="flex items-start justify-between">
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-surface">
                  <FolderOpen size={20} aria-hidden="true" />
                </span>
                {vis === "patient" ? <Chip tone="rose">Patient-safe</Chip> : vis === "staff" ? <Chip>Staff only</Chip> : vis ? <Chip tone="blue">Mixed</Chip> : null}
              </div>
              <div>
                <h2 className="text-[17px]">{c.name}</h2>
                <p className="mt-1 text-[13px] leading-normal text-slate">{c.description}</p>
              </div>
              <div className="flex gap-4 border-t border-line-soft pt-3 text-[13px] text-slate">
                <span>
                  <b className="text-ink">{c.docs}</b> docs
                </span>
                <span>
                  <b className="text-ink">{c.chunks}</b> chunks
                </span>
                <span className="ml-auto">{c.updated ? relativeTime(c.updated) : "Empty"}</span>
              </div>
            </Link>
          );
        })}
      </div>

      {admin ? (
        <Card className="p-5">
          <form action={createCollection} className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[200px] flex-1 flex-col gap-1.5 text-sm font-medium">
              New collection
              <Input name="name" placeholder="e.g. Pelvic health" required />
            </label>
            <label className="flex min-w-[260px] flex-[2] flex-col gap-1.5 text-sm font-medium">
              Description
              <Input name="description" placeholder="What goes in it" />
            </label>
            <button type="submit" className={buttonStyles.secondary}>
              Create collection
            </button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
