import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment } from "react";
import { decideReferral, saveReferral } from "../../referral-actions";
import { db } from "@/db/client";
import { patients, referrals, user, type ReferralField } from "@/db/schema";
import { Chip } from "@/components/ui";
import { shortDateTime } from "@/lib/format";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Referral review — Docwise" };

const COLORS: Record<string, string> = {
  name: "#E64980",
  dob: "#E64980",
  phone: "#1C7ED6",
  referrer: "#5F3DC4",
  practice: "#5F3DC4",
  reason: "#0B7285",
  urgency: "#E8590C",
  insurer: "#2F9E44",
  policy: "#2F9E44",
  auth: "#2F9E44",
};

/** Renders the letter with a coloured box around every span a field was taken from. */
function HighlightedLetter({ text, fields }: { text: string; fields: ReferralField[] }) {
  const spans = fields
    .filter((f) => f.span)
    .map((f) => ({ start: f.span![0], end: f.span![1], color: COLORS[f.key] ?? "#486581", label: f.label }))
    .sort((a, b) => a.start - b.start)
    .filter((s, i, arr) => i === 0 || s.start >= arr[i - 1].end);
  const out: React.ReactNode[] = [];
  let pos = 0;
  spans.forEach((s, i) => {
    if (s.start > pos) out.push(<Fragment key={`t${i}`}>{text.slice(pos, s.start)}</Fragment>);
    out.push(
      <span key={`s${i}`} title={s.label} className="rounded px-0.5" style={{ outline: `2px solid ${s.color}`, outlineOffset: 0 }}>
        {text.slice(s.start, s.end)}
      </span>,
    );
    pos = s.end;
  });
  out.push(<Fragment key="end">{text.slice(pos)}</Fragment>);
  return <>{out}</>;
}

export default async function ReferralPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const ws = await requireWorkspace();
  const { id } = await params;
  const { error } = await searchParams;
  const [row] = await db
    .select({ r: referrals, reviewer: user.name })
    .from(referrals)
    .leftJoin(user, eq(user.id, referrals.reviewerId))
    .where(and(eq(referrals.id, id), eq(referrals.orgId, ws.org.id)))
    .limit(1);
  if (!row) notFound();
  const { r, reviewer } = row;
  const dup = r.duplicateOfPatientId
    ? (await db.select().from(patients).where(and(eq(patients.id, r.duplicateOfPatientId), eq(patients.orgId, ws.org.id))).limit(1))[0]
    : null;
  const found = r.fields.filter((f) => f.value).length;
  const name = r.fields.find((f) => f.key === "name")?.value || "Unknown patient";
  const reason = r.fields.find((f) => f.key === "reason")?.value;
  const open = r.status === "review";

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-7 py-4">
        <div>
          <div className="text-xs text-slate">
            <Link href="/inbox?tab=referrals" className="hover:text-ink">
              Inbox
            </Link>{" "}
            / Referral {r.ref}
          </div>
          <h1 className="mt-0.5 text-lg font-bold">
            {name}
            {reason ? ` — ${reason.length > 60 ? `${reason.slice(0, 60)}…` : reason}` : ""}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="violet">{`${found} of ${r.fields.length} fields extracted`}</Chip>
          {r.scanned ? <Chip tone="blue">Read with OCR</Chip> : null}
          {dup ? <Chip tone="amber">{`Matches ${dup.firstName} ${dup.lastName} · ${dup.code}`}</Chip> : <Chip tone="green">No duplicate found</Chip>}
        </div>
      </div>
      {!open ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-7 py-3 text-sm font-semibold ${r.status === "approved" ? "border-[#B2F2BB] bg-[#EBFBEE] text-[#2B8A3E]" : "border-[#FFC9C9] bg-[#FFF5F5] text-[#C92A2A]"}`}
        >
          <span>
            {r.status === "approved"
              ? dup
                ? `Approved by ${reviewer ?? "a reviewer"} and linked to the existing patient record.`
                : `Approved by ${reviewer ?? "a reviewer"}. Patient record created.`
              : `Rejected by ${reviewer ?? "a reviewer"}.`}
            {r.reviewedAt ? ` ${shortDateTime(r.reviewedAt)} · logged in the audit trail.` : ""}
          </span>
          <Link href="/inbox?tab=referrals">Back to Inbox →</Link>
        </div>
      ) : null}
      {error === "missing" ? (
        <p role="alert" className="border-b border-[#FFC9C9] bg-[#FFF5F5] px-7 py-3 text-sm text-[#C92A2A]">
          Add the patient’s name and date of birth before approving.
        </p>
      ) : null}
      <div className="flex flex-1 flex-wrap">
        <section className="flex min-w-0 flex-[1_1_480px] justify-center bg-[#E4E7EB] p-6">
          <article
            aria-label="Referral letter"
            className="w-full max-w-[580px] whitespace-pre-wrap bg-white px-10 py-9 font-serif text-[13.5px] leading-[1.75] text-[#243B53] shadow-[0_12px_28px_-18px_rgba(16,42,67,.4)]"
          >
            <HighlightedLetter text={r.ocrText} fields={r.fields} />
            <div className="mt-6 border-t border-line pt-2 font-mono text-[10px] text-muted">
              {r.fileName} · {r.scanned ? "text read with OCR" : "text layer"}
            </div>
          </article>
        </section>
        <form className="flex min-w-0 max-w-[540px] flex-[1_1_420px] flex-col border-l border-line bg-white">
          <div className="border-b border-line px-6 py-[18px]">
            <h2 className="text-base">Extracted fields</h2>
            <p className="mt-0.5 text-[13px] text-slate">Each colour matches the box on the letter. Low-confidence and missing fields are highlighted.</p>
          </div>
          <div className="flex flex-1 flex-col gap-3 px-6 py-4">
            {r.fields.map((f) => {
              const low = f.confidence < 0.8;
              return (
                <label key={f.key} className="flex items-center gap-3">
                  <span className="h-[34px] w-1 rounded" style={{ background: f.value ? COLORS[f.key] : "#BCCCDC" }} />
                  <span className="w-[110px] flex-none text-[13px] text-slate">{f.label}</span>
                  <input
                    name={`f_${f.key}`}
                    defaultValue={f.value}
                    readOnly={!open}
                    className={`min-w-0 flex-1 rounded-lg border px-2.5 py-2 text-sm ${low ? "border-warn bg-[#FFF9DB]" : "border-line"}`}
                  />
                  <span className={`w-9 text-right font-mono text-[11px] ${low ? "text-[#B35C00]" : "text-slate"}`}>
                    {f.value ? f.confidence.toFixed(2) : "—"}
                  </span>
                </label>
              );
            })}
          </div>
          {open ? (
            <div className="flex flex-wrap gap-2.5 border-t border-line px-6 py-4">
              <button formAction={decideReferral.bind(null, r.id, "approve")} className="flex-1 rounded-[10px] bg-ok px-4 py-3 text-sm font-semibold text-white hover:bg-[#2B8A3E]">
                {dup ? "Approve & link to patient" : "Approve & create patient"}
              </button>
              <button formAction={saveReferral.bind(null, r.id)} className="rounded-[10px] border border-[#BCCCDC] px-4 py-3 text-sm font-semibold hover:bg-surface">
                Save edits
              </button>
              <button formAction={decideReferral.bind(null, r.id, "reject")} className="rounded-[10px] border border-[#FFC9C9] bg-[#FFF5F5] px-4 py-3 text-sm font-semibold text-[#C92A2A]">
                Reject
              </button>
            </div>
          ) : null}
        </form>
      </div>
    </div>
  );
}
