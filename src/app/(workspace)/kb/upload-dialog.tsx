"use client";

import { Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Chip, Field, buttonStyles, cx, inputStyles } from "@/components/ui";
import { formatBytes } from "@/lib/format";

type Status = "uploaded" | "parsed" | "chunked" | "embedding" | "ready" | "failed";
type DocStatus = {
  id: string;
  title: string;
  status: Status;
  statusDetail: string | null;
  pages: number;
  chunkCount: number;
  bytes: number;
  visibility: "staff" | "patient";
  type: string;
  createdAt: string;
  updatedAt: string;
};

const STAGES: { key: Status; title: string; desc: string }[] = [
  { key: "uploaded", title: "Uploaded", desc: "File received" },
  { key: "parsed", title: "Parsed", desc: "Text extracted with page numbers" },
  { key: "chunked", title: "Chunked", desc: "Split by headings into passages" },
  { key: "embedding", title: "Embedded", desc: "Vectors created by the built-in model" },
  { key: "ready", title: "Ready", desc: "Searchable in Ask" },
];
const ORDER: Status[] = ["uploaded", "parsed", "chunked", "embedding", "ready"];

export function UploadDialog({
  collections,
  defaultCollectionId,
  onClose,
}: {
  collections: { id: string; name: string }[];
  defaultCollectionId?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"file" | "url">("file");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState<DocStatus | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if (!doc || doc.status === "ready" || doc.status === "failed") return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/documents/${doc.id}`, { cache: "no-store" });
      if (res.ok) setDoc(await res.json());
    }, 600);
    return () => clearTimeout(t);
  }, [doc]);

  useEffect(() => {
    if (doc?.status === "ready" || doc?.status === "failed") router.refresh();
  }, [doc?.status, router]);

  async function submit(form: FormData) {
    setError(undefined);
    setBusy(true);
    try {
      const res = await fetch("/api/documents", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      const s = await fetch(`/api/documents/${data.id}`, { cache: "no-store" });
      setDoc(await s.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  const stageIndex = doc ? (doc.status === "failed" ? -1 : ORDER.indexOf(doc.status)) : -1;
  const seconds = doc ? Math.max(1, Math.round((new Date(doc.updatedAt).getTime() - new Date(doc.createdAt).getTime()) / 1000)) : 0;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="m-auto w-[min(720px,calc(100vw-32px))] rounded-[18px] p-0 shadow-[0_30px_60px_-20px_rgba(16,42,67,.5)] backdrop:bg-ink/45"
    >
      <div className="flex items-center justify-between border-b border-line px-6 py-5">
        <h2 className="text-lg">{doc ? "Processing document" : "Add to knowledge base"}</h2>
        <button type="button" aria-label="Close" onClick={() => dialogRef.current?.close()} className="rounded p-1 hover:bg-surface">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      {!doc ? (
        <form action={submit} className="flex flex-col gap-4 px-6 py-5">
          <div className="flex gap-1 rounded-lg bg-surface p-1 text-sm" role="tablist">
            {(["file", "url"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => setMode(m)}
                className={cx("flex-1 rounded-md px-3 py-1.5", mode === m ? "bg-white font-semibold shadow-sm" : "text-slate")}
              >
                {m === "file" ? "Upload a file" : "Add a web page"}
              </button>
            ))}
          </div>
          {mode === "file" ? (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-[#BCCCDC] px-6 py-8 text-center hover:bg-surface">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-soft">
                <Upload size={20} className="text-rose-text" aria-hidden="true" />
              </span>
              <span className="font-semibold">{file ? file.name : "Choose a PDF, Word or text file"}</span>
              <span className="text-xs text-slate">{file ? formatBytes(file.size) : "Up to 4 MB · PDF, DOCX, TXT, MD"}</span>
              <input
                type="file"
                name="file"
                accept=".pdf,.docx,.txt,.md"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          ) : (
            <Field label="Web page address" hint="Docwise reads the page’s text, for example a policy page on your website.">
              <input name="url" type="url" placeholder="https://www.yourclinic.co.uk/policies/cancellations" className={inputStyles} />
            </Field>
          )}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Field label="Collection">
              <select name="collectionId" defaultValue={defaultCollectionId ?? collections[0]?.id} className={inputStyles}>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Who can see answers from it">
              <select name="visibility" defaultValue="staff" className={inputStyles}>
                <option value="staff">Staff only</option>
                <option value="patient">Patient-safe (staff and patient widget)</option>
              </select>
            </Field>
          </div>
          {error ? (
            <p role="alert" className="rounded-lg bg-[#FFF5F5] px-3 py-2 text-sm text-[#C92A2A]">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={() => dialogRef.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || (mode === "file" && !file)}>
              {busy ? "Uploading…" : "Upload and index"}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-5 px-6 py-5">
          <div className="flex items-center gap-3.5 rounded-xl border border-line px-4 py-3.5">
            <span className="rounded-md bg-rose-soft px-2 py-2 font-mono text-[11px] font-semibold uppercase text-rose-deep">{doc.type}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{doc.title}</div>
              <div className="text-xs text-slate">
                {doc.bytes ? `${formatBytes(doc.bytes)} · ` : ""}
                {doc.pages ? `${doc.pages} pages · ` : ""}
                {doc.visibility === "patient" ? "Patient-safe" : "Staff only"}
              </div>
            </div>
            {doc.status === "ready" ? (
              <Chip tone="green">Ready</Chip>
            ) : doc.status === "failed" ? (
              <Chip tone="red">Failed</Chip>
            ) : (
              <Chip tone="amber">Processing</Chip>
            )}
          </div>

          <ol className="flex flex-col">
            {STAGES.map((s, i) => {
              const done = doc.status === "ready" ? true : i < stageIndex;
              const current = doc.status !== "ready" && i === stageIndex;
              const failedHere = doc.status === "failed" && i === 1;
              const count =
                s.key === "parsed" && done ? `${doc.pages} pages` : s.key === "chunked" && done ? `${doc.chunkCount} chunks` : s.key === "embedding" && done ? `${doc.chunkCount} / ${doc.chunkCount}` : s.key === "ready" && done ? `${seconds} s total` : current ? "working…" : "";
              return (
                <li key={s.key} className="flex gap-3.5">
                  <div className="flex flex-col items-center">
                    <span
                      className={cx(
                        "flex h-[30px] w-[30px] items-center justify-center rounded-full text-[13px] font-bold transition-all duration-300",
                        failedHere ? "bg-bad text-white" : done ? "bg-ok text-white" : current ? "border-2 border-warn bg-[#FFF4E6] text-[#B35C00]" : "bg-line-soft text-muted",
                      )}
                    >
                      {failedHere ? "!" : done ? "✓" : i + 1}
                    </span>
                    {i < STAGES.length - 1 ? (
                      <span className={cx("min-h-5 w-0.5 flex-1 transition-all duration-300", done ? "bg-ok" : "bg-line")} />
                    ) : null}
                  </div>
                  <div className="flex flex-1 justify-between gap-3 pb-[18px] pt-1">
                    <div>
                      <div className={cx("font-semibold", done || current ? "text-ink" : "text-muted")}>{s.title}</div>
                      <div className="mt-0.5 text-[13px] text-slate">{failedHere ? doc.statusDetail : s.desc}</div>
                    </div>
                    <span className="whitespace-nowrap font-mono text-xs text-slate">{count}</span>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="rounded-[10px] bg-surface px-3.5 py-3 font-mono text-xs leading-[1.7] text-ink-3">
            <div>model · all-MiniLM-L6-v2 · 384 dims · runs on the server, no API key</div>
            <div>chunking · heading-aware · ~240 tokens · 15% overlap</div>
            <div>index · pgvector cosine (HNSW) + Postgres full-text</div>
          </div>

          <div className="flex justify-end gap-2.5">
            <Button type="button" variant="secondary" onClick={() => setDoc(null)}>
              Add another
            </Button>
            {doc.status === "ready" ? (
              <Link href={`/kb/doc/${doc.id}`} className={buttonStyles.primary}>
                Open document
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </dialog>
  );
}
