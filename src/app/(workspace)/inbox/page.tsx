import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { ReferralUpload } from "./referral-upload";
import { db } from "@/db/client";
import { handoffs, referrals, user } from "@/db/schema";
import { Chip, PageHeader, cx } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { fieldValue } from "@/lib/referrals";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Inbox — Docwise" };

const REASON: Record<string, string> = {
  urgent_symptom: "Urgent symptom · emergency guidance shown",
  clinical_advice: "Clinical question · no medical advice given",
  upset_tone: "Upset tone · passed to a person",
  requested: "Asked for a person",
  not_found: "Not in documents · asked for a person",
};

type Row = {
  id: string;
  href: string;
  kind: "handoff" | "referral";
  title: string;
  sub: string;
  priority: "urgent" | "review" | "normal" | "done";
  who: string;
  when: Date;
};

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; done?: string }> }) {
  const ws = await requireWorkspace();
  const { tab = "all", done } = await searchParams;
  const showDone = done === "1";

  const hs = await db
    .select({ h: handoffs, assignee: user.name })
    .from(handoffs)
    .leftJoin(user, eq(user.id, handoffs.assigneeId))
    .where(
      and(eq(handoffs.orgId, ws.org.id), showDone ? eq(handoffs.status, "resolved") : inArray(handoffs.status, ["open", "in_progress"])),
    )
    .orderBy(desc(handoffs.createdAt))
    .limit(50);
  const rs = await db
    .select({ r: referrals, reviewer: user.name })
    .from(referrals)
    .leftJoin(user, eq(user.id, referrals.reviewerId))
    .where(
      and(eq(referrals.orgId, ws.org.id), showDone ? inArray(referrals.status, ["approved", "rejected"]) : eq(referrals.status, "review")),
    )
    .orderBy(desc(referrals.createdAt))
    .limit(50);

  const rows: Row[] = [
    ...hs.map(({ h, assignee }) => ({
      id: h.id,
      href: `/inbox/handoff/${h.id}`,
      kind: "handoff" as const,
      title: h.summary,
      sub: `${h.ref} · Website chat · ${REASON[h.reason]}`,
      priority: (h.status === "resolved" ? "done" : h.priority === "urgent" ? "urgent" : "normal") as Row["priority"],
      who: assignee ?? "Unassigned",
      when: h.createdAt,
    })),
    ...rs.map(({ r, reviewer }) => {
      const name = fieldValue(r.fields, "name") || "Unknown patient";
      const reason = fieldValue(r.fields, "reason");
      return {
        id: r.id,
        href: `/inbox/referral/${r.id}`,
        kind: "referral" as const,
        title: `Referral — ${name}${reason ? `, ${reason.length > 48 ? `${reason.slice(0, 48)}…` : reason}` : ""}`,
        sub: `${r.ref} · ${fieldValue(r.fields, "referrer") || "Referrer unknown"}${fieldValue(r.fields, "practice") ? ` · ${fieldValue(r.fields, "practice")}` : ""} · ${r.fields.filter((f) => f.value).length} fields extracted${r.scanned ? " · OCR" : ""}${r.duplicateOfPatientId ? " · matches an existing patient" : ""}`,
        priority: (r.status === "review" ? "review" : "done") as Row["priority"],
        who: reviewer ?? "Unassigned",
        when: r.createdAt,
      };
    }),
  ].sort((a, b) => b.when.getTime() - a.when.getTime());

  const filtered = rows.filter(
    (r) => tab === "all" || (tab === "handoffs" && r.kind === "handoff") || (tab === "referrals" && r.kind === "referral") || (tab === "urgent" && r.priority === "urgent"),
  );
  const counts = {
    all: rows.length,
    handoffs: rows.filter((r) => r.kind === "handoff").length,
    referrals: rows.filter((r) => r.kind === "referral").length,
    urgent: rows.filter((r) => r.priority === "urgent").length,
  };
  const tabs = [
    ["all", "All"],
    ["handoffs", "Handoffs"],
    ["referrals", "Referrals"],
    ["urgent", "Urgent"],
  ] as const;

  return (
    <div className="flex flex-col gap-5 px-9 py-7">
      <PageHeader
        title="Inbox"
        subtitle="Patient handoffs from the website chat and referral letters waiting for a person."
        actions={<ReferralUpload />}
      />
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line">
        <div role="tablist" className="flex gap-1.5">
          {tabs.map(([key, label]) => (
            <Link
              key={key}
              role="tab"
              aria-selected={tab === key}
              href={`/inbox?tab=${key}${showDone ? "&done=1" : ""}`}
              className={cx(
                "-mb-px border-b-2 px-3 py-2.5 text-sm",
                tab === key ? "border-rose font-semibold" : "border-transparent text-ink-3 hover:text-ink",
              )}
            >
              {label} <span className="font-mono text-xs text-muted">{counts[key]}</span>
            </Link>
          ))}
        </div>
        <Link href={`/inbox?tab=${tab}${showDone ? "" : "&done=1"}`} className="pb-2.5 text-[13px] font-semibold text-rose-text">
          {showDone ? "Show open items" : "Show completed"}
        </Link>
      </div>
      <div className="overflow-hidden rounded-[14px] border border-line bg-white">
        {filtered.length === 0 ? <p className="px-5 py-10 text-center text-sm text-slate">Nothing here right now.</p> : null}
        {filtered.map((r) => (
          <Link key={r.id} href={r.href} className="flex flex-wrap items-center gap-4 border-t border-line-soft px-5 py-4 first:border-t-0 hover:bg-surface">
            {r.kind === "handoff" ? <Chip tone="blue">Handoff</Chip> : <Chip tone="violet">Referral</Chip>}
            <div className="min-w-0 flex-[1_1_320px]">
              <div className="truncate text-sm font-semibold">{r.title}</div>
              <div className="mt-0.5 truncate text-[13px] text-slate">{r.sub}</div>
            </div>
            {r.priority === "urgent" ? (
              <Chip tone="red">Urgent</Chip>
            ) : r.priority === "review" ? (
              <Chip tone="amber">Needs review</Chip>
            ) : r.priority === "done" ? (
              <Chip tone="green">Done</Chip>
            ) : (
              <Chip>Normal</Chip>
            )}
            <span className="w-[120px] truncate text-[13px] text-slate">{r.who}</span>
            <span className="w-[80px] text-right text-[13px] text-slate">{relativeTime(r.when)}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
