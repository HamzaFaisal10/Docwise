import { and, count, desc, eq, ilike, sql, type SQL } from "drizzle-orm";
import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { conversations, feedback, messages, user } from "@/db/schema";
import { Chip, PageHeader, buttonStyles, cx } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "History — Docwise" };

const PAGE_SIZE = 15;
const FILTERS = [
  { key: "all", label: "All" },
  { key: "mine", label: "Mine" },
  { key: "not_found", label: "Not found" },
  { key: "negative", label: "Negative feedback" },
] as const;

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; f?: string; p?: string }>;
}) {
  const ws = await requireWorkspace();
  const { q = "", f = "all", p = "1" } = await searchParams;
  const pageNo = Math.max(1, Number(p) || 1);

  const lastAnswer = sql`(select m.id from ${messages} m where m.conversation_id = ${conversations.id} and m.role = 'assistant' order by m.created_at desc limit 1)`;
  const where: SQL[] = [eq(conversations.orgId, ws.org.id), eq(conversations.channel, "staff")];
  if (q.trim()) where.push(ilike(conversations.title, `%${q.trim()}%`));
  if (f === "mine") where.push(eq(conversations.userId, ws.user.id));
  if (f === "not_found") where.push(sql`exists (select 1 from ${messages} m where m.conversation_id = ${conversations.id} and m.outcome = 'not_found')`);
  if (f === "negative")
    where.push(
      sql`exists (select 1 from ${feedback} fb join ${messages} m on m.id = fb.message_id where m.conversation_id = ${conversations.id} and fb.helpful = false)`,
    );

  const [total] = await db.select({ n: count() }).from(conversations).where(and(...where));
  const rows = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      createdAt: conversations.createdAt,
      who: user.name,
      outcome: sql<string | null>`(select outcome from ${messages} where id = ${lastAnswer})`,
      confidence: sql<number | null>`(select confidence from ${messages} where id = ${lastAnswer})`,
      sources: sql<number>`(select coalesce(jsonb_array_length(citations), 0) from ${messages} where id = ${lastAnswer})`.mapWith(Number),
      helpful: sql<boolean | null>`(select bool_and(fb.helpful) from ${feedback} fb join ${messages} m on m.id = fb.message_id where m.conversation_id = ${conversations.id})`,
    })
    .from(conversations)
    .leftJoin(user, eq(user.id, conversations.userId))
    .where(and(...where))
    .orderBy(desc(conversations.createdAt))
    .limit(PAGE_SIZE)
    .offset((pageNo - 1) * PAGE_SIZE);

  const n = total?.n ?? 0;
  const pages = Math.max(1, Math.ceil(n / PAGE_SIZE));
  const link = (over: Record<string, string>) => {
    const s = new URLSearchParams({ q, f, p: String(pageNo), ...over });
    return `/history?${s.toString()}`;
  };

  return (
    <div className="flex flex-col gap-5 px-9 py-7">
      <PageHeader
        title="Conversation history"
        subtitle="Every question asked in your workspace, with its sources."
        actions={
          <Link href="/ask" className={buttonStyles.primary}>
            New question
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-2.5">
        <form action="/history" className="flex min-w-[280px] flex-1 items-center gap-2 rounded-[10px] border border-line bg-white px-3 py-2">
          <Search size={16} className="text-muted" aria-hidden="true" />
          <input type="hidden" name="f" value={f} />
          <input name="q" defaultValue={q} placeholder="Search questions" aria-label="Search questions" className="min-w-0 flex-1 border-0 outline-none" />
        </form>
        {FILTERS.map((x) => (
          <Link
            key={x.key}
            href={link({ f: x.key, p: "1" })}
            className={cx(
              "rounded-full px-3.5 py-2 text-[13px]",
              f === x.key ? "bg-ink text-white" : "border border-line bg-white hover:bg-surface",
            )}
          >
            {x.label}
          </Link>
        ))}
      </div>
      <div className="overflow-x-auto rounded-[14px] border border-line bg-white">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="bg-[#F8FAFC] text-left text-xs text-slate">
              <th className="px-[18px] py-3 font-semibold">Question</th>
              <th className="px-3 py-3 font-semibold">Asked by</th>
              <th className="px-3 py-3 font-semibold">Sources</th>
              <th className="px-3 py-3 font-semibold">Result</th>
              <th className="px-3 py-3 font-semibold">Feedback</th>
              <th className="px-[18px] py-3 font-semibold">When</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-[18px] py-8 text-center text-slate">
                  No conversations match.
                </td>
              </tr>
            ) : null}
            {rows.map((r) => {
              const c = r.confidence ?? 0;
              return (
                <tr key={r.id} className="border-t border-line-soft">
                  <td className="px-[18px] py-3">
                    <Link href={`/ask/${r.id}`} className="font-medium hover:text-rose-text">
                      {r.title}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-slate">{r.who ?? "—"}</td>
                  <td className="px-3 py-3 font-mono text-xs text-rose-deep">
                    {r.sources ? Array.from({ length: r.sources }, (_, i) => `[${i + 1}]`).join("") : "—"}
                  </td>
                  <td className="px-3 py-3">
                    {r.outcome === "not_found" ? (
                      <Chip>Not found</Chip>
                    ) : (
                      <Chip tone={c >= 0.75 ? "green" : "amber"}>{`${c >= 0.75 ? "High" : "Medium"} ${c.toFixed(2)}`}</Chip>
                    )}
                  </td>
                  <td className="px-3 py-3 text-slate">{r.helpful === null ? "—" : r.helpful ? "Helpful" : "Not helpful"}</td>
                  <td className="whitespace-nowrap px-[18px] py-3 text-slate">{relativeTime(r.createdAt)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex justify-between text-[13px] text-slate">
        <span>
          Showing {rows.length} of {n} conversations
        </span>
        <span className="flex gap-2">
          {pageNo > 1 ? (
            <Link href={link({ p: String(pageNo - 1) })} className="rounded-lg border border-line bg-white px-3 py-1.5">
              Previous
            </Link>
          ) : null}
          {pageNo < pages ? (
            <Link href={link({ p: String(pageNo + 1) })} className="rounded-lg border border-line bg-white px-3 py-1.5">
              Next
            </Link>
          ) : null}
        </span>
      </div>
    </div>
  );
}
