import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { patients } from "@/db/schema";
import { Card, PageHeader, buttonStyles } from "@/components/ui";
import { audit } from "@/lib/audit";
import { describeFilters, parseRecordsQuestion, runRecordsQuery, STATUS_LABEL } from "@/lib/records";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Ask your records — Docwise" };

const EXAMPLES = [
  "Insured patients at Richmond who missed 2+ appointments since September",
  "Late cancellations at Kingston last month",
  "Sports massage no-shows in the last 60 days",
  "Bupa patients with upcoming appointments",
];

const fmt = (d: Date | null) =>
  d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(d) : "—";

export default async function RecordsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ws = await requireWorkspace();
  const { q = "" } = await searchParams;
  const clinicians = q
    ? [...new Set((await db.selectDistinct({ c: patients.clinician }).from(patients).where(eq(patients.orgId, ws.org.id))).map((r) => r.c))]
    : [];
  const filters = q ? parseRecordsQuestion(q, clinicians) : null;
  const chips = filters ? describeFilters(filters) : [];
  const result = filters && chips.length ? await runRecordsQuery(ws.org.id, filters) : null;
  if (q && result) {
    await audit({
      orgId: ws.org.id,
      actorId: ws.user.id,
      actorLabel: ws.user.name,
      action: "records.query",
      target: "appointments",
      payload: { filters: chips.join("; "), rows: result.rows.length },
    });
  }
  const exportQs = `q=${encodeURIComponent(q)}`;

  return (
    <div className="flex flex-col gap-[18px] px-9 py-7">
      <PageHeader
        title="Ask your records"
        subtitle="Plain-language search over patients and appointments. Questions become validated filters, never raw database queries."
      />
      <form action="/records" className="flex items-center gap-2.5 rounded-xl border border-[#BCCCDC] bg-white py-2.5 pl-4 pr-2.5">
        <label htmlFor="rq" className="sr-only">
          Question about your records
        </label>
        <input id="rq" name="q" defaultValue={q} placeholder="e.g. Insured patients at Richmond who missed 2+ appointments since September" className="min-w-0 flex-1 border-0 text-[15px] outline-none" />
        <button type="submit" className={buttonStyles.primary}>
          Search
        </button>
      </form>

      {!q ? (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <Link key={e} href={`/records?q=${encodeURIComponent(e)}`} className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px] hover:bg-surface">
              {e}
            </Link>
          ))}
        </div>
      ) : null}

      {q && chips.length === 0 ? (
        <Card className="p-5 text-sm text-slate">
          I couldn’t turn that into filters. Mention a clinic, insurer, appointment status (missed, late cancellation, booked), a count like “2+” or a period like “since September”.
        </Card>
      ) : null}

      {chips.length ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] text-slate">Filters understood:</span>
          {chips.map((c) => (
            <span key={c} className="rounded-full bg-rose-soft px-2.5 py-1 font-mono text-xs text-rose-deep">
              {c}
            </span>
          ))}
        </div>
      ) : null}

      {result ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="text-sm">
              <b>{result.rows.length} patients</b>{" "}
              <span className="text-slate">
                · {result.appointmentCount} {filters?.status ? STATUS_LABEL[filters.status] : "matching"} appointments
              </span>
            </span>
            <div className="flex gap-2">
              <a href={`/api/records/export?format=csv&${exportQs}`} className={buttonStyles.secondary}>
                Export CSV
              </a>
              <a href={`/api/records/export?format=pdf&${exportQs}`} className={buttonStyles.rose}>
                Export PDF report
              </a>
            </div>
          </div>
          <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
            <table className="w-full min-w-[820px] border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8FAFC] text-left text-xs text-slate">
                  <th className="px-[18px] py-3 font-semibold">Patient</th>
                  <th className="px-3 py-3 font-semibold">Patient ID</th>
                  <th className="px-3 py-3 font-semibold">Clinic</th>
                  <th className="px-3 py-3 font-semibold">Insurer</th>
                  <th className="px-3 py-3 font-semibold">Matching</th>
                  <th className="px-3 py-3 font-semibold">Latest</th>
                  <th className="px-3 py-3 font-semibold">Clinician</th>
                  <th className="px-[18px] py-3 font-semibold">Next booked</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-[18px] py-8 text-center text-slate">
                      No patients match these filters.
                    </td>
                  </tr>
                ) : null}
                {result.rows.map((r) => (
                  <tr key={r.patientId} className="border-t border-line-soft">
                    <td className="px-[18px] py-3 font-medium">{r.name}</td>
                    <td className="px-3 py-3 font-mono text-xs text-slate">{r.code}</td>
                    <td className="px-3 py-3">{r.clinic}</td>
                    <td className="px-3 py-3">{r.insurer}</td>
                    <td className="px-3 py-3 font-mono">{r.matches}</td>
                    <td className="px-3 py-3 text-slate">{fmt(r.last)}</td>
                    <td className="px-3 py-3">{r.clinician}</td>
                    <td className="px-[18px] py-3 text-slate">{fmt(r.next)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">Query logged in the audit trail · personal details are redacted in logs.</p>
        </>
      ) : null}
    </div>
  );
}
