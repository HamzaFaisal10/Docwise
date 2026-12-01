import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { runAll } from "./actions";
import { RunButton } from "./run-button";
import { db } from "@/db/client";
import { documents, evalCases, evalResults, evalRuns, evalSets } from "@/db/schema";
import { Card, Chip, PageHeader, Stat, cx } from "@/components/ui";
import { relativeTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Evaluations — Docwise" };

export default async function EvalsPage({ searchParams }: { searchParams: Promise<{ set?: string }> }) {
  const ws = await requireAdmin();
  const sets = await db.select().from(evalSets).where(eq(evalSets.orgId, ws.org.id)).orderBy(asc(evalSets.createdAt));
  const { set: setParam } = await searchParams;
  const set = sets.find((s) => s.id === setParam) ?? sets[0];
  if (!set) {
    return (
      <div className="px-9 py-7">
        <PageHeader title="Evaluations" subtitle="No evaluation sets yet." />
      </div>
    );
  }
  const runs = await db
    .select()
    .from(evalRuns)
    .where(and(eq(evalRuns.setId, set.id), eq(evalRuns.orgId, ws.org.id)))
    .orderBy(desc(evalRuns.createdAt))
    .limit(24);
  const hybridRuns = runs.filter((r) => r.mode === "hybrid");
  const latest = hybridRuns[0];
  const prev = hybridRuns[1];
  const latestVector = runs.find((r) => r.mode === "vector");
  const cases = await db.select().from(evalCases).where(and(eq(evalCases.setId, set.id), eq(evalCases.orgId, ws.org.id)));
  const results = latest ? await db.select().from(evalResults).where(eq(evalResults.runId, latest.id)) : [];
  const byCase = new Map(results.map((r) => [r.caseId, r]));
  const docIds = [...new Set(cases.flatMap((c) => c.expectedDocumentIds))];
  const docs = docIds.length
    ? await db.select({ id: documents.id, code: documents.code, title: documents.title }).from(documents).where(inArray(documents.id, docIds))
    : [];
  const docLabel = new Map(docs.map((d) => [d.id, d.code ?? d.title]));
  const pct = (r?: { passed: number; total: number }) => (r && r.total ? Math.round((r.passed / r.total) * 100) : null);
  const chart = [...hybridRuns].reverse().slice(-10);

  return (
    <div className="flex flex-col gap-[18px] px-9 py-7">
      <PageHeader
        title="Evaluations"
        subtitle="Test questions with known answers, rerun after every document change."
        actions={
          <>
            <div className="flex gap-1 rounded-[10px] border border-line bg-white p-1">
              {sets.map((s) => (
                <Link key={s.id} href={`/evals?set=${s.id}`} className={cx("rounded-md px-3 py-1.5 text-[13px]", s.id === set.id ? "bg-ink text-white" : "hover:bg-surface")}>
                  {s.name}
                </Link>
              ))}
            </div>
            <form action={runAll.bind(null, set.id)}>
              <RunButton count={cases.length} />
            </form>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Pass rate"
          value={pct(latest) === null ? "—" : `${pct(latest)}%`}
          note={latest ? `${latest.passed} of ${latest.total} cases${prev ? ` · ${(pct(latest)! - pct(prev)!) >= 0 ? "+" : ""}${pct(latest)! - pct(prev)!} pts vs previous` : ""}` : "Not run yet"}
          noteTone={latest && prev && pct(latest)! >= pct(prev)! ? "green" : undefined}
        />
        <Stat label="Retrieval hit rate · hybrid" value={latest ? <span className="text-rose-text">{Math.round(latest.hitRate * 100)}%</span> : "—"} note="expected source in top 5" />
        <Stat label="Retrieval hit rate · vector only" value={latestVector ? `${Math.round(latestVector.hitRate * 100)}%` : "—"} note="same cases, no keyword search" />
        <Stat label="Last run" value={latest ? relativeTime(latest.createdAt) : "—"} note={latest ? `built-in engine · ${(latest.durationMs / 1000).toFixed(1)} s` : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="text-[15px]">Pass rate by run</h2>
          {chart.length === 0 ? (
            <p className="text-sm text-slate">Run the set to see results.</p>
          ) : (
            <>
              <div className="flex h-[150px] items-end gap-3 border-b border-line">
                {chart.map((r, i) => (
                  <div key={r.id} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="font-mono text-[11px] text-slate">{pct(r)}%</span>
                    <span
                      className={cx("w-full max-w-9 rounded-t-md", i === chart.length - 1 ? "bg-rose" : "bg-[#BCCCDC]")}
                      style={{ height: `${Math.max(4, (pct(r) ?? 0) * 1.1)}px` }}
                    />
                  </div>
                ))}
              </div>
              <div className="flex gap-3 font-mono text-[10px] text-muted">
                {chart.map((r) => (
                  <span key={r.id} className="flex-1 text-center">
                    {new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(r.createdAt)}
                  </span>
                ))}
              </div>
            </>
          )}
        </Card>
        <Card className="overflow-x-auto xl:col-span-2">
          <table className="w-full min-w-[600px] border-collapse text-[13px]">
            <thead>
              <tr className="bg-[#F8FAFC] text-left text-xs text-slate">
                <th className="px-4 py-3 font-semibold">Question</th>
                <th className="px-3 py-3 font-semibold">Expected source</th>
                <th className="px-3 py-3 font-semibold">Rank</th>
                <th className="px-4 py-3 font-semibold">Result</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => {
                const r = byCase.get(c.id);
                return (
                  <tr key={c.id} className="border-t border-line-soft">
                    <td className="px-4 py-2.5">{c.question}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate">
                      {c.expectNotFound ? "not in documents" : c.expectedDocumentIds.map((d) => docLabel.get(d) ?? "?").join(", ")}
                    </td>
                    <td className="px-3 py-2.5 font-mono">{c.expectNotFound ? "—" : (r?.rank ?? "—")}</td>
                    <td className="px-4 py-2.5">{r ? r.passed ? <Chip tone="green">Pass</Chip> : <Chip tone="red">Fail</Chip> : <Chip>Not run</Chip>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
