"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Chip, buttonStyles, cx } from "@/components/ui";

type ChunkRow = { id: string; ordinal: number; page: number; heading: string; text: string; tokens: number; citedCount: number };

export function DocumentViewer({
  doc,
  chunks,
  initialPage,
}: {
  doc: {
    id: string;
    title: string;
    code: string | null;
    version: string | null;
    status: string;
    visibility: "staff" | "patient";
    pages: number;
    chunkCount: number;
    collectionId: string;
    collection: string;
  };
  chunks: ChunkRow[];
  initialPage: number;
}) {
  const [page, setPage] = useState(initialPage);
  const [showChunks, setShowChunks] = useState(true);
  const onPage = useMemo(() => chunks.filter((c) => c.page === page), [chunks, page]);
  const [selected, setSelected] = useState<string | null>(onPage[0]?.id ?? null);
  const sel = chunks.find((c) => c.id === selected) ?? onPage[0];
  const pages = Array.from({ length: Math.max(1, doc.pages) }, (_, i) => i + 1);

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-7 py-4">
        <div>
          <div className="text-xs text-slate">
            <Link href={`/kb/${doc.collectionId}`} className="hover:text-ink">
              {doc.collection}
            </Link>{" "}
            / document
          </div>
          <h1 className="mt-0.5 text-lg font-bold">{doc.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {doc.visibility === "patient" ? <Chip tone="rose">Patient-safe</Chip> : <Chip>Staff only</Chip>}
          <Chip tone={doc.status === "ready" ? "green" : "amber"}>
            {doc.status === "ready" ? `Ready · ${doc.chunkCount} chunks` : doc.status}
          </Chip>
          <label className="flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[13px]">
            <input type="checkbox" checked={showChunks} onChange={(e) => setShowChunks(e.target.checked)} />
            Show chunks
          </label>
        </div>
      </div>
      <div className="flex flex-1 flex-wrap">
        <nav aria-label="Pages" className="flex flex-[0_0_120px] flex-col gap-3 border-r border-line px-4 py-5">
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setPage(p);
                setSelected(chunks.find((c) => c.page === p)?.id ?? null);
              }}
              aria-current={p === page ? "page" : undefined}
              className={cx("h-[124px] rounded bg-white pt-3", p === page ? "border-2 border-ink" : "border border-line hover:border-[#BCCCDC]")}
            >
              <div className="mx-2.5 mb-1.5 h-1.5 rounded bg-[#E4E7EB]" />
              <div className="mx-2.5 mb-1 h-1 rounded bg-line-soft" />
              <div className="mx-2.5 h-1 w-3/5 rounded bg-line-soft" />
              <div className="mt-14 text-center font-mono text-[10px] text-slate">p.{p}</div>
            </button>
          ))}
        </nav>
        <div className="flex min-w-0 flex-[999_1_420px] justify-center p-7">
          <article className="flex w-full max-w-[640px] flex-col gap-2.5 border border-line bg-white px-12 py-11 text-[13px] leading-[1.65] text-ink-3 shadow-[0_12px_28px_-18px_rgba(16,42,67,.35)]">
            <div className="font-mono text-[10px] text-muted">
              {[doc.code, doc.version, `page ${page} of ${doc.pages}`].filter(Boolean).join(" · ")}
            </div>
            {onPage.length === 0 ? <p className="text-slate">This page has no text.</p> : null}
            {onPage.map((c) =>
              showChunks ? (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelected(c.id)}
                  className={cx(
                    "relative mt-2 rounded-md px-3 pb-2.5 pt-4 text-left",
                    sel?.id === c.id ? "border-[1.5px] border-rose bg-rose-soft" : "border-[1.5px] border-dashed border-[#BCCCDC] hover:bg-surface",
                  )}
                >
                  <span
                    className={cx(
                      "absolute -top-2.5 left-2.5 rounded px-1.5 font-mono text-[10px]",
                      sel?.id === c.id ? "bg-rose text-white" : "border border-[#BCCCDC] bg-white text-slate",
                    )}
                  >
                    #{String(c.ordinal).padStart(4, "0")}
                  </span>
                  {c.heading ? <span className="mb-1 block font-heading text-sm font-bold text-ink">{c.heading}</span> : null}
                  <span className="block">{c.text}</span>
                </button>
              ) : (
                <div key={c.id}>
                  {c.heading ? <div className="mb-1 font-heading text-sm font-bold text-ink">{c.heading}</div> : null}
                  <p>{c.text}</p>
                </div>
              ),
            )}
          </article>
        </div>
        <aside className="flex max-w-[340px] flex-[1_1_300px] flex-col gap-3.5 border-l border-line bg-white px-5 py-5">
          {sel ? (
            <>
              <h2 className="text-[15px]">Chunk #{String(sel.ordinal).padStart(4, "0")}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 text-[13px]">
                <dt className="text-slate">Page</dt>
                <dd className="font-mono">{sel.page}</dd>
                <dt className="text-slate">Heading</dt>
                <dd>{sel.heading || "—"}</dd>
                <dt className="text-slate">Tokens</dt>
                <dd className="font-mono">{sel.tokens}</dd>
                <dt className="text-slate">Embedding</dt>
                <dd className="font-mono">384-d · indexed</dd>
                <dt className="text-slate">Cited</dt>
                <dd>{sel.citedCount} times</dd>
              </dl>
              <Link href={`/ask?q=${encodeURIComponent(sel.heading ? `${sel.heading.replace(/^[\d.]+\s*/, "")}` : doc.title)}`} className={buttonStyles.primary}>
                Ask about this section
              </Link>
            </>
          ) : (
            <p className="text-sm text-slate">Select a chunk to see its details.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
