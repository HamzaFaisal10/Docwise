import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { MessageSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { chunks, conversations, documents, gaps, messages, user } from "@/db/schema";
import { Card, Chip, PageHeader, Stat, buttonStyles } from "@/components/ui";
import { canAdmin, requireWorkspace } from "@/lib/session";
import { daysAgo, relativeTime } from "@/lib/format";
import { inboxCounts } from "@/lib/inbox";

export const metadata: Metadata = { title: "Home — Docwise" };

export default async function HomePage({ searchParams }: { searchParams: Promise<{ welcome?: string; denied?: string }> }) {
  const ws = await requireWorkspace();
  const { welcome, denied } = await searchParams;
  const orgId = ws.org.id;
  const weekAgo = daysAgo(7);
  const twoWeeksAgo = daysAgo(14);

  const [weekly, lastWeek, openGaps, docStats, chunkCount, recent, topGaps, inbox] = await Promise.all([
    db
      .select({
        total: count(),
        answered: sql<number>`count(*) filter (where ${messages.outcome} = 'answered')`.mapWith(Number),
        notFound: sql<number>`count(*) filter (where ${messages.outcome} = 'not_found')`.mapWith(Number),
      })
      .from(messages)
      .where(and(eq(messages.orgId, orgId), eq(messages.role, "assistant"), gte(messages.createdAt, weekAgo))),
    db
      .select({ total: count() })
      .from(messages)
      .where(
        and(
          eq(messages.orgId, orgId),
          eq(messages.role, "assistant"),
          gte(messages.createdAt, twoWeeksAgo),
          sql`${messages.createdAt} < ${weekAgo}`,
        ),
      ),
    db
      .select({ n: count() })
      .from(gaps)
      .where(and(eq(gaps.orgId, orgId), eq(gaps.resolved, false))),
    db
      .select({
        total: count(),
        ready: sql<number>`count(*) filter (where ${documents.status} = 'ready')`.mapWith(Number),
        failed: sql<number>`count(*) filter (where ${documents.status} = 'failed')`.mapWith(Number),
      })
      .from(documents)
      .where(eq(documents.orgId, orgId)),
    db.select({ n: count() }).from(chunks).where(eq(chunks.orgId, orgId)),
    db
      .select({
        id: conversations.id,
        title: conversations.title,
        createdAt: conversations.createdAt,
        who: user.name,
        outcome: sql<string | null>`(select outcome from ${messages} m where m.conversation_id = ${conversations.id} and m.role = 'assistant' order by m.created_at desc limit 1)`,
      })
      .from(conversations)
      .leftJoin(user, eq(user.id, conversations.userId))
      .where(and(eq(conversations.orgId, orgId), eq(conversations.channel, "staff")))
      .orderBy(desc(conversations.createdAt))
      .limit(6),
    db
      .select()
      .from(gaps)
      .where(and(eq(gaps.orgId, orgId), eq(gaps.resolved, false)))
      .orderBy(desc(gaps.count))
      .limit(4),
    inboxCounts(orgId),
  ]);

  const w = weekly[0];
  const answeredPct = w && w.total ? Math.round((w.answered / w.total) * 100) : null;
  const prev = lastWeek[0]?.total ?? 0;
  const change = prev ? Math.round(((w.total - prev) / prev) * 100) : null;
  const docs = docStats[0];
  const processing = (docs?.total ?? 0) - (docs?.ready ?? 0) - (docs?.failed ?? 0);
  const firstName = ws.user.name.split(" ")[0];
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/London" }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" }).format(new Date());
  const isEmpty = (docs?.total ?? 0) === 0;

  return (
    <div className="flex flex-col gap-[22px] px-9 py-7">
      {denied ? (
        <p role="status" className="rounded-lg bg-[#FFF4E6] px-4 py-2.5 text-sm text-[#B35C00]">
          That page is for admins. Ask an admin in your organisation if you need access.
        </p>
      ) : null}
      <PageHeader
        title={`${greeting}, ${firstName}`}
        subtitle={`${today} · ${ws.org.name}`}
        actions={
          canAdmin(ws.role) ? (
            <Link href="/kb?upload=1" className={buttonStyles.secondary}>
              Upload document
            </Link>
          ) : null
        }
      />

      {welcome || isEmpty ? (
        <Card className="flex flex-col gap-3 border-rose-soft bg-white p-5">
          <h2 className="text-lg font-bold">Set up your knowledge base</h2>
          <p className="text-sm text-slate">
            Upload your policies, price lists and patient guides. Docwise parses every page, indexes it, and starts
            answering with citations in under a minute.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/kb?upload=1" className={buttonStyles.primary}>
              Upload your first document
            </Link>
            <Link href="/widget-builder" className={buttonStyles.secondary}>
              Set up the patient widget
            </Link>
          </div>
        </Card>
      ) : null}

      <Link
        href="/ask"
        className="flex items-center gap-3 rounded-[14px] border border-line bg-white px-[18px] py-4 shadow-[0_8px_24px_-16px_rgba(16,42,67,.3)] hover:border-[#BCCCDC]"
      >
        <MessageSquare size={20} className="text-rose-text" aria-hidden="true" />
        <span className="flex-1 text-base text-muted">Ask anything about your policies, billing or protocols…</span>
      </Link>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Questions this week"
          value={w?.total ?? 0}
          note={change === null ? "First week" : `${change >= 0 ? "+" : ""}${change}% vs last week`}
          noteTone={change !== null && change >= 0 ? "green" : undefined}
        />
        <Stat
          label="Answered from documents"
          value={answeredPct === null ? "—" : `${answeredPct}%`}
          note={`${w?.notFound ?? 0} not found`}
        />
        <Link href={canAdmin(ws.role) ? "/analytics" : "/history"} className="block">
          <Stat label="Open gaps" value={openGaps[0]?.n ?? 0} note="Review topics →" noteTone="rose" />
        </Link>
        <Link href="/inbox" className="block">
          <Stat
            label="Inbox"
            value={inbox.total}
            note={inbox.urgent ? `${inbox.urgent} urgent handoff${inbox.urgent > 1 ? "s" : ""}` : "Handoffs and referrals →"}
            noteTone="amber"
          />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="flex flex-col p-5 lg:col-span-2">
          <div className="mb-2 flex justify-between">
            <h2 className="text-base">Recent questions</h2>
            <Link href="/history" className="text-[13px] font-semibold text-rose-text">
              View all
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="py-6 text-sm text-slate">No questions yet. Ask the first one.</p>
          ) : (
            recent.map((q) => (
              <Link
                key={q.id}
                href={`/ask/${q.id}`}
                className="flex items-center gap-3 border-t border-line-soft py-2.5 hover:text-rose-text"
              >
                <span className="min-w-0 flex-1 truncate text-sm">{q.title}</span>
                <span className="whitespace-nowrap text-xs text-slate">
                  {q.who ?? "Patient"} · {relativeTime(q.createdAt)}
                </span>
                {q.outcome === "not_found" ? (
                  <Chip tone="amber">Not found</Chip>
                ) : q.outcome === "guardrail" ? (
                  <Chip tone="blue">Handed off</Chip>
                ) : (
                  <Chip tone="green">Answered</Chip>
                )}
              </Link>
            ))
          )}
        </Card>
        <Card className="flex flex-col gap-2.5 p-5">
          <h2 className="text-base">Gaps to fill</h2>
          <p className="text-[13px] text-slate">Questions your documents don’t answer yet.</p>
          {topGaps.length === 0 ? (
            <p className="text-sm text-slate">No gaps right now.</p>
          ) : (
            topGaps.map((g) => (
              <Link
                key={g.id}
                href={`/ask?q=${encodeURIComponent(g.exampleQuestion)}`}
                className="flex justify-between gap-2.5 rounded-lg bg-surface px-3 py-2.5 text-[13px] hover:bg-line-soft"
              >
                <span>{g.topic}</span>
                <span className="font-mono text-rose-text">×{g.count}</span>
              </Link>
            ))
          )}
        </Card>
      </div>

      <Card className="flex flex-wrap items-center gap-6 p-5">
        <h2 className="text-base">Knowledge base</h2>
        <span className="text-sm text-slate">
          <b className="text-ink">{docs?.total ?? 0}</b> documents
        </span>
        <span className="text-sm text-slate">
          <b className="text-ink">{(chunkCount[0]?.n ?? 0).toLocaleString("en-GB")}</b> chunks indexed
        </span>
        <Chip tone="green" dot>
          {docs?.ready ?? 0} ready
        </Chip>
        {processing > 0 ? (
          <Chip tone="amber" dot>
            {processing} processing
          </Chip>
        ) : null}
        {docs?.failed ? (
          <Chip tone="red" dot>
            {docs.failed} failed
          </Chip>
        ) : null}
        <Link href="/kb" className="ml-auto text-[13px] font-semibold text-rose-text">
          Open knowledge base →
        </Link>
      </Card>
    </div>
  );
}
