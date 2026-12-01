import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { evalCases, evalResults, evalRuns, evalSets } from "@/db/schema";
import { composeExtractive } from "./rag/answer";
import { embedOne } from "./rag/embed";
import { retrieve } from "./rag/retrieve";

/**
 * Runs every case of a set in one retrieval mode.
 * Hit: an expected document is among the top 5 passages.
 * Pass: the built-in engine answers and cites an expected document, or correctly says
 * "not found" for a case that the documents do not cover.
 */
export async function runEvalSet(orgId: string, setId: string, mode: "hybrid" | "vector", createdAt?: Date) {
  const [set] = await db.select().from(evalSets).where(and(eq(evalSets.id, setId), eq(evalSets.orgId, orgId))).limit(1);
  if (!set) throw new Error("eval set not found");
  const cases = await db.select().from(evalCases).where(and(eq(evalCases.setId, setId), eq(evalCases.orgId, orgId)));
  const started = Date.now();
  const results: { caseId: string; passed: boolean; rank: number | null; retrieved: string[] }[] = [];
  let hits = 0;
  let answerable = 0;

  for (const c of cases) {
    const qv = await embedOne(c.question);
    const { results: found } = await retrieve({
      orgId,
      question: c.question,
      k: 5,
      mode,
      patientSafeOnly: set.channel === "widget",
      queryVector: qv,
    });
    const retrieved = found.map((r) => r.documentId);
    const idx = retrieved.findIndex((d) => c.expectedDocumentIds.includes(d));
    const rank = idx >= 0 ? idx + 1 : null;
    const answer = await composeExtractive(c.question, qv, found);
    let passed: boolean;
    if (c.expectNotFound) {
      passed = answer.outcome === "not_found";
    } else {
      answerable++;
      if (rank) hits++;
      passed = answer.outcome === "answered" && answer.citations.some((x) => c.expectedDocumentIds.includes(x.documentId));
    }
    results.push({ caseId: c.id, passed, rank, retrieved });
  }

  const passed = results.filter((r) => r.passed).length;
  const [run] = await db
    .insert(evalRuns)
    .values({
      orgId,
      setId,
      mode,
      total: cases.length,
      passed,
      hitRate: answerable ? hits / answerable : 0,
      provider: "builtin",
      durationMs: Date.now() - started,
      ...(createdAt ? { createdAt } : {}),
    })
    .returning();
  if (results.length) {
    await db.insert(evalResults).values(
      results.map((r) => ({ orgId, runId: run.id, caseId: r.caseId, passed: r.passed, rank: r.rank, retrievedDocumentIds: r.retrieved })),
    );
  }
  return run;
}
