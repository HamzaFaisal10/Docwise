import { and, count, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { feedback, gaps, handoffs, messages, referrals } from "@/db/schema";
import { Card, PageHeader, Stat, cx } from "@/components/ui";
import { daysAgo } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Analytics — Docwise" };

type Day = { day: string; answered: number; not_found: number };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const ws = await requireAdmin();
  const orgId = ws.org.id;
  const { d } = await searchParams;
  const days = [7, 30, 60].includes(Number(d)) ? Number(d) : 60;
  const from = daysAgo(days);

  const [totals] = await db
    .select({
      total: count(),
      answered: sql<number>`count(*) filter (where ${messages.outcome} = 'answered')`.mapWith(Number),
      notFound: sql<number>`count(*) filter (where ${messages.outcome} = 'not_found')`.mapWith(Number),
      widget: sql<number>`count(*) filter (where exists (select 1 from conversations c where c.id = ${messages.conversationId} and c.channel = 'widget'))`.mapWith(Number),
    })
    .from(messages)
    .where(and(eq(messages.orgId, orgId), eq(messages.role, "assistant"), gte(messages.createdAt, from)));
  const [fb] = await db
    .select({ total: count(), helpful: sql<number>`count(*) filter (where ${feedback.helpful})`.mapWith(Number) })
    .from(feedback)
    .where(and(eq(feedback.orgId, orgId), gte(feedback.createdAt, from)));
  const [ho] = await db.select({ n: count() }).from(handoffs).where(and(eq(handoffs.orgId, orgId), gte(handoffs.createdAt, from)));
  const [ref] = await db
    .select({ hours: sql<number | null>`avg(extract(epoch from (${referrals.reviewedAt} - ${referrals.createdAt})) / 3600)`.mapWith((v) => (v === null ? null : Number(v))) })
    .from(referrals)
    .where(and(eq(referrals.orgId, orgId), eq(referrals.status, "approved"), isNotNull(referrals.reviewedAt), gte(referrals.createdAt, from)));

  const perDay = (await db.execute<Day>(sql`
    select to_char(d.day, 'YYYY-MM-DD') as day,
      coalesce(sum(case when m.outcome = 'answered' then 1 else 0 end), 0)::int as answered,
      coalesce(sum(case when m.outcome = 'not_found' then 1 else 0 end), 0)::int as not_found
    from generate_series(date_trunc('day', ${from.toISOString()}::timestamptz), date_trunc('day', now()), interval '1 day') as d(day)
    left join messages m on m.org_id = ${orgId} and m.role = 'assistant' and date_trunc('day', m.created_at) = d.day
    group by d.day order by d.day`)) as unknown as { rows?: Day[] } | Day[];
  const series: Day[] = Array.isArray(perDay) ? perDay : (perDay.rows ?? []);

  const topDocs = (await db.execute<{ title: string; n: number }>(sql`
    select c->>'title' as title, count(*)::int as n
    from messages m, jsonb_array_elements(m.citations) c
    where m.org_id = ${orgId} and m.created_at >= ${from.toISOString()}::timestamptz
    group by 1 order by 2 desc limit 7`)) as unknown as { rows?: { title: string; n: number }[] } | { title: string; n: number }[];
  const topics = Array.isArray(topDocs) ? topDocs : (topDocs.rows ?? []);
  const openGaps = await db.select().from(gaps).where(and(eq(gaps.orgId, orgId), eq(gaps.resolved, false))).orderBy(desc(gaps.count)).limit(6);

  const max = Math.max(4, ...series.map((s) => s.answered + s.not_found));
  const W = 960;
  const H = 200;
  const x = (i: number) => 24 + (i * (W - 48)) / Math.max(1, series.length - 1);
  const y = (v: number) => H - (v / max) * (H - 20);
  const line = (k: "answered" | "not_found") => series.map((s, i) => `${x(i).toFixed(1)},${y(s[k]).toFixed(1)}`).join(" ");
  const topMax = Math.max(1, ...topics.map((t) => t.n));
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  return (
    <div className="flex flex-col gap-[18px] px-9 py-7">
      <PageHeader
        title="Analytics"
        subtitle={`Last ${days} days · staff assistant and patient widget`}
        actions={
          <div className="flex gap-1 rounded-[10px] border border-line bg-white p-1">
            {[7, 30, 60].map((n) => (
              <Link key={n} href={`/analytics?d=${n}`} className={cx("rounded-md px-3 py-1.5 text-[13px]", n === days ? "bg-ink text-white" : "hover:bg-surface")}>
                {n} d
              </Link>
            ))}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-5">
        <Stat label="Questions" value={totals?.total ?? 0} note={`${totals?.widget ?? 0} from patients`} />
        <Stat label="Answered" value={pct(totals?.answered ?? 0, totals?.total ?? 0)} note={`${totals?.notFound ?? 0} not found`} />
        <Stat label="Helpful feedback" value={pct(fb?.helpful ?? 0, fb?.total ?? 0)} note={`${fb?.total ?? 0} ratings`} />
        <Stat label="Handoffs" value={ho?.n ?? 0} note="from the patient widget" />
        <Stat label="Referral approval" value={ref?.hours == null ? "—" : `${ref.hours.toFixed(1)} h`} note="average time to approve" />
      </div>
      <Card className="flex flex-col gap-2.5 p-5">
        <div className="flex flex-wrap justify-between gap-2.5">
          <h2 className="text-[15px]">Questions per day</h2>
          <div className="flex gap-4 text-xs text-slate">
            <span className="flex items-center gap-1.5">
              <span className="h-[3px] w-3.5 bg-ink" />
              Answered
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-[3px] w-3.5 bg-rose" />
              Not found
            </span>
          </div>
        </div>
        <svg viewBox={`0 0 ${W} ${H + 20}`} role="img" aria-label="Line chart of answered and not-found questions per day" className="h-auto w-full">
          <line x1="0" y1={H} x2={W} y2={H} stroke="#D9E2EC" />
          <line x1="0" y1={y(max / 2)} x2={W} y2={y(max / 2)} stroke="#F0F4F8" />
          <text x="0" y={y(max / 2) - 4} fontSize="11" fill="#627D98" fontFamily="IBM Plex Mono">
            {Math.round(max / 2)}
          </text>
          <polyline points={line("answered")} fill="none" stroke="#102A43" strokeWidth="2.5" strokeLinejoin="round" />
          <polyline points={line("not_found")} fill="none" stroke="#E64980" strokeWidth="2.5" strokeLinejoin="round" />
          {series.length ? (
            <>
              <text x="24" y={H + 16} fontSize="11" fill="#627D98" fontFamily="IBM Plex Mono">
                {series[0].day.slice(5)}
              </text>
              <text x={W - 70} y={H + 16} fontSize="11" fill="#627D98" fontFamily="IBM Plex Mono">
                {series[series.length - 1].day.slice(5)}
              </text>
            </>
          ) : null}
        </svg>
      </Card>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="text-[15px]">Most cited documents</h2>
          {topics.length === 0 ? <p className="text-sm text-slate">No answers yet.</p> : null}
          {topics.map((t) => (
            <div key={t.title} className="flex items-center gap-3 text-[13px]">
              <span className="w-[190px] truncate">{t.title}</span>
              <span className="flex h-2.5 flex-1 overflow-hidden rounded bg-line-soft">
                <span className="h-full rounded bg-ink" style={{ width: `${(t.n / topMax) * 100}%` }} />
              </span>
              <span className="w-8 text-right font-mono">{t.n}</span>
            </div>
          ))}
        </Card>
        <Card className="flex flex-col gap-2 p-5">
          <h2 className="text-[15px]">Unanswered topics (gaps)</h2>
          <p className="text-[13px] text-slate">Add a document that covers these, then rerun evaluations.</p>
          {openGaps.length === 0 ? <p className="text-sm text-slate">No gaps right now.</p> : null}
          {openGaps.map((g) => (
            <Link key={g.id} href={`/ask?q=${encodeURIComponent(g.exampleQuestion)}`} className="flex justify-between gap-3 border-t border-line-soft py-2 text-[13px] hover:text-rose-text">
              <span>{g.topic}</span>
              <span className="font-mono text-rose-text">asked {g.count}×</span>
            </Link>
          ))}
        </Card>
      </div>
    </div>
  );
}
