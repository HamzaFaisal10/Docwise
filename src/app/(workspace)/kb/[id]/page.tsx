import { and, asc, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UploadButton } from "../upload-button";
import { DocumentRowActions } from "./row-actions";
import { db } from "@/db/client";
import { collections, documents } from "@/db/schema";
import { Chip, PageHeader } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { canAdmin, requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Collection — Docwise" };

const STATUS: Record<string, { label: string; tone: "green" | "amber" | "red" }> = {
  ready: { label: "Ready", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  uploaded: { label: "Uploaded", tone: "amber" },
  parsed: { label: "Parsing", tone: "amber" },
  chunked: { label: "Chunking", tone: "amber" },
  embedding: { label: "Embedding", tone: "amber" },
};

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const ws = await requireWorkspace();
  const { id } = await params;
  const [col] = await db
    .select()
    .from(collections)
    .where(and(eq(collections.id, id), eq(collections.orgId, ws.org.id)))
    .limit(1);
  if (!col) notFound();
  const docs = await db
    .select()
    .from(documents)
    .where(and(eq(documents.collectionId, id), eq(documents.orgId, ws.org.id)))
    .orderBy(desc(documents.updatedAt), asc(documents.title));
  const allCols = await db
    .select({ id: collections.id, name: collections.name })
    .from(collections)
    .where(eq(collections.orgId, ws.org.id));
  const admin = canAdmin(ws.role);
  const totalChunks = docs.reduce((s, d) => s + d.chunkCount, 0);

  return (
    <div className="flex flex-col gap-5 px-9 py-7">
      <nav aria-label="Breadcrumb" className="text-[13px] text-slate">
        <Link href="/kb" className="hover:text-ink">
          Knowledge base
        </Link>{" "}
        / <span className="text-ink">{col.name}</span>
      </nav>
      <PageHeader
        title={col.name}
        subtitle={`${docs.length} documents · ${totalChunks} chunks`}
        actions={
          admin ? (
            <Suspense>
              <UploadButton collections={allCols} defaultCollectionId={col.id} label="Upload" />
            </Suspense>
          ) : null
        }
      />
      <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
        <table className="w-full min-w-[860px] border-collapse text-sm">
          <thead>
            <tr className="bg-[#F8FAFC] text-left text-xs text-slate">
              <th className="px-[18px] py-3 font-semibold">Document</th>
              <th className="px-3 py-3 font-semibold">Visibility</th>
              <th className="px-3 py-3 font-semibold">Status</th>
              <th className="px-3 py-3 font-semibold">Pages</th>
              <th className="px-3 py-3 font-semibold">Chunks</th>
              <th className="px-3 py-3 font-semibold">Updated</th>
              <th className="px-[18px] py-3 font-semibold">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {docs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-[18px] py-8 text-center text-slate">
                  No documents yet.
                </td>
              </tr>
            ) : null}
            {docs.map((d) => {
              const st = STATUS[d.status];
              return (
                <tr key={d.id} className="border-t border-line-soft">
                  <td className="px-[18px] py-3">
                    <Link href={`/kb/doc/${d.id}`} className="flex items-center gap-2.5 font-medium hover:text-rose-text">
                      <span className="rounded bg-line-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-ink-3">
                        {d.type}
                      </span>
                      {d.title}
                      {d.code ? <span className="font-mono text-xs text-muted">{d.code}</span> : null}
                    </Link>
                    {d.status === "failed" && d.statusDetail ? (
                      <div className="mt-1 text-xs text-[#C92A2A]">{d.statusDetail}</div>
                    ) : null}
                  </td>
                  <td className="px-3 py-3">
                    {d.visibility === "patient" ? <Chip tone="rose">Patient-safe</Chip> : <Chip>Staff only</Chip>}
                  </td>
                  <td className="px-3 py-3">
                    <Chip tone={st.tone} dot>
                      {st.label}
                    </Chip>
                  </td>
                  <td className="px-3 py-3 font-mono text-[13px]">{d.pages || "—"}</td>
                  <td className="px-3 py-3 font-mono text-[13px]">{d.chunkCount || "—"}</td>
                  <td className="px-3 py-3 text-slate">{relativeTime(d.updatedAt)}</td>
                  <td className="px-[18px] py-3 text-right">
                    {admin ? <DocumentRowActions id={d.id} visibility={d.visibility} title={d.title} /> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-slate">
        Staff-only documents are never used by the patient widget. Change visibility from the row menu.
      </p>
    </div>
  );
}
