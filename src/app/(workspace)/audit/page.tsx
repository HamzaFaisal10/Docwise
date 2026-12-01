import { and, count, desc, eq, gte, like, type SQL } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { auditEvents } from "@/db/schema";
import { PageHeader, buttonStyles, inputStyles } from "@/components/ui";
import { daysAgo, shortDateTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Audit log — Docwise" };

const AREAS = [
  ["", "All actions"],
  ["question", "Questions"],
  ["document", "Documents"],
  ["referral", "Referrals"],
  ["handoff", "Handoffs"],
  ["guardrail", "Guardrails"],
  ["records", "Records"],
  ["member", "Team"],
  ["eval", "Evaluations"],
] as const;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ area?: string; days?: string; p?: string }> }) {
  const ws = await requireAdmin();
  const { area = "", days = "30", p = "1" } = await searchParams;
  const page = Math.max(1, Number(p) || 1);
  const where: SQL[] = [eq(auditEvents.orgId, ws.org.id), gte(auditEvents.createdAt, daysAgo(Number(days) || 30))];
  if (area) where.push(like(auditEvents.action, `${area}.%`));
  const [total] = await db.select({ n: count() }).from(auditEvents).where(and(...where));
  const rows = await db.select().from(auditEvents).where(and(...where)).orderBy(desc(auditEvents.createdAt)).limit(25).offset((page - 1) * 25);
  const qs = (over: Record<string, string>) => new URLSearchParams({ area, days, p: String(page), ...over }).toString();

  return (
    <div className="flex flex-col gap-[18px] px-9 py-7">
      <PageHeader
        title="Audit log"
        subtitle="Every question, approval and setting change. Emails, phone numbers, dates of birth and policy numbers are redacted."
        actions={
          <a href={`/api/audit?${qs({})}`} className={buttonStyles.primary}>
            Export CSV
          </a>
        }
      />
      <form action="/audit" className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-[13px] text-slate">
          Action
          <select name="area" defaultValue={area} className={inputStyles}>
            {AREAS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] text-slate">
          Period
          <select name="days" defaultValue={days} className={inputStyles}>
            <option value="1">Last 24 hours</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>
        </label>
        <button type="submit" className={buttonStyles.secondary}>
          Apply
        </button>
      </form>
      <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
        <table className="w-full min-w-[900px] border-collapse text-[13px]">
          <thead>
            <tr className="bg-[#F8FAFC] text-left text-xs text-slate">
              <th className="px-[18px] py-3 font-semibold">Time</th>
              <th className="px-3 py-3 font-semibold">Actor</th>
              <th className="px-3 py-3 font-semibold">Action</th>
              <th className="px-3 py-3 font-semibold">Target</th>
              <th className="px-[18px] py-3 font-semibold">Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-[18px] py-8 text-center text-slate">
                  No events in this period.
                </td>
              </tr>
            ) : null}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line-soft">
                <td className="whitespace-nowrap px-[18px] py-2.5 font-mono text-xs text-slate">{shortDateTime(r.createdAt)}</td>
                <td className="px-3 py-2.5">{r.actorLabel}</td>
                <td className="px-3 py-2.5">
                  <span className="rounded bg-line-soft px-1.5 py-0.5 font-mono text-xs">{r.action}</span>
                </td>
                <td className="max-w-[220px] truncate px-3 py-2.5">{r.target}</td>
                <td className="max-w-[360px] truncate px-[18px] py-2.5 font-mono text-xs text-slate">
                  {Object.entries(r.payload)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between text-[13px] text-slate">
        <span>{total?.n ?? 0} events</span>
        <span className="flex gap-2">
          {page > 1 ? (
            <Link href={`/audit?${qs({ p: String(page - 1) })}`} className="rounded-lg border border-line bg-white px-3 py-1.5">
              Previous
            </Link>
          ) : null}
          {page * 25 < (total?.n ?? 0) ? (
            <Link href={`/audit?${qs({ p: String(page + 1) })}`} className="rounded-lg border border-line bg-white px-3 py-1.5">
              Next
            </Link>
          ) : null}
        </span>
      </div>
    </div>
  );
}
