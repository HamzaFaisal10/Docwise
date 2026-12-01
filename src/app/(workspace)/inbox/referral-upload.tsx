"use client";

import { Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";

/** Referral letters: PDF/Word/text are read on the server; photos and scans are read here with OCR. */
export function ReferralUpload() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<string>();
  const [error, setError] = useState<string>();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialogRef.current?.showModal();
  }, [open]);

  async function handle(file: File) {
    setError(undefined);
    try {
      let res: Response;
      if (file.type.startsWith("image/")) {
        setStatus("Reading the scan with OCR… (first time takes ~10 seconds)");
        const { createWorker } = await import("tesseract.js");
        const worker = await createWorker("eng", 1, {
          logger: (m: { status: string; progress: number }) => {
            if (m.status === "recognizing text") setStatus(`Reading the scan with OCR… ${Math.round(m.progress * 100)}%`);
          },
        });
        const { data } = await worker.recognize(file);
        await worker.terminate();
        setStatus("Extracting fields…");
        res = await fetch("/api/referrals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: data.text, fileName: file.name }),
        });
      } else {
        setStatus("Reading the letter and extracting fields…");
        const form = new FormData();
        form.set("file", file);
        res = await fetch("/api/referrals", { method: "POST", body: form });
      }
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Upload failed");
      router.push(`/inbox/referral/${body.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
      setStatus(undefined);
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Upload referral
      </Button>
      {open ? (
        <dialog
          ref={dialogRef}
          onClose={() => {
            setOpen(false);
            setStatus(undefined);
            setError(undefined);
          }}
          className="m-auto w-[min(560px,calc(100vw-32px))] rounded-[18px] p-0 backdrop:bg-ink/45"
        >
          <div className="flex items-center justify-between border-b border-line px-6 py-5">
            <h2 className="text-lg">Upload a referral letter</h2>
            <button type="button" aria-label="Close" onClick={() => dialogRef.current?.close()} className="rounded p-1 hover:bg-surface">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="flex flex-col gap-4 px-6 py-5">
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-[#BCCCDC] px-6 py-8 text-center hover:bg-surface">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F3F0FF]">
                <Upload size={20} className="text-[#5F3DC4]" aria-hidden="true" />
              </span>
              <span className="font-semibold">Choose a PDF, Word file or a photo of the letter</span>
              <span className="text-xs text-slate">Photos and scans are read with OCR in your browser</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,image/png,image/jpeg"
                className="sr-only"
                disabled={!!status}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handle(f);
                }}
              />
            </label>
            {status ? <p className="animate-pulse text-sm text-slate">{status}</p> : null}
            {error ? (
              <p role="alert" className="rounded-lg bg-[#FFF5F5] px-3 py-2 text-sm text-[#C92A2A]">
                {error}
              </p>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </>
  );
}
