import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { expandQuery } from "./answer";
import { embedOne, toPgVector } from "./embed";

export type Retrieved = {
  chunkId: string;
  documentId: string;
  title: string;
  code: string | null;
  page: number;
  heading: string;
  text: string;
  /** Cosine similarity between question and chunk (0..1). */
  similarity: number;
  /** Keyword rank from Postgres full-text search (0 when no keyword match). */
  keyword: number;
  /** Reciprocal-rank-fusion score used for the final order. */
  score: number;
};

const CANDIDATES = 20;
const RRF_K = 60;

/**
 * Hybrid retrieval: pgvector cosine search and Postgres full-text search run side by
 * side, then Reciprocal Rank Fusion merges the two rankings. Exact terms (codes,
 * insurer names, prices) come from keyword search; paraphrases come from vectors.
 */
export async function retrieve(opts: {
  orgId: string;
  question: string;
  k?: number;
  mode?: "hybrid" | "vector";
  patientSafeOnly?: boolean;
  queryVector?: number[];
}): Promise<{ results: Retrieved[]; queryVector: number[] }> {
  const { orgId, question, k = 5, mode = "hybrid", patientSafeOnly = false } = opts;
  const qv = opts.queryVector ?? (await embedOne(question));
  const vec = toPgVector(qv);
  const visibility = patientSafeOnly ? sql`and d.visibility = 'patient'` : sql``;

  const vectorRows = await db.execute<{ id: string; sim: number }>(sql`
    select c.id, 1 - (c.embedding <=> ${vec}::vector) as sim
    from chunks c join documents d on d.id = c.document_id
    where c.org_id = ${orgId} and d.status = 'ready' ${visibility}
    order by c.embedding <=> ${vec}::vector
    limit ${CANDIDATES}`);

  let keywordRows: { id: string; rank: number }[] = [];
  if (mode === "hybrid") {
    const res = await db.execute<{ id: string; rank: number }>(sql`
      with q as (select nullif(replace(plainto_tsquery('english', ${expandQuery(question)})::text, '&', '|'), '')::tsquery as tsq)
      select c.id, ts_rank_cd(c.tsv, q.tsq) as rank
      from chunks c join documents d on d.id = c.document_id, q
      where c.org_id = ${orgId} and d.status = 'ready' ${visibility} and q.tsq is not null and c.tsv @@ q.tsq
      order by rank desc
      limit ${CANDIDATES}`);
    keywordRows = rowsOf<{ id: string; rank: number }>(res);
  }

  const scores = new Map<string, { score: number; sim: number; kw: number }>();
  rowsOf<{ id: string; sim: number }>(vectorRows).forEach((r, i) => {
    scores.set(r.id, { score: 1 / (RRF_K + i + 1), sim: Number(r.sim), kw: 0 });
  });
  keywordRows.forEach((r, i) => {
    const prev = scores.get(r.id) ?? { score: 0, sim: 0, kw: 0 };
    scores.set(r.id, { score: prev.score + 1 / (RRF_K + i + 1), sim: prev.sim, kw: Number(r.rank) });
  });

  const top = [...scores.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, k);
  if (top.length === 0) return { results: [], queryVector: qv };

  const ids = top.map(([id]) => id);
  type DetailRow = {
    id: string;
    document_id: string;
    title: string;
    code: string | null;
    page: number;
    heading: string;
    text: string;
    sim: number;
  };
  const detail = rowsOf<DetailRow>(
    await db.execute<DetailRow>(sql`
      select c.id, c.document_id, d.title, d.code, c.page, c.heading, c.text,
             1 - (c.embedding <=> ${vec}::vector) as sim
      from chunks c join documents d on d.id = c.document_id
      where c.org_id = ${orgId} and c.id in (${sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      )})`),
  );
  const byId = new Map(detail.map((d) => [d.id, d]));

  const results = top
    .map(([id, s]) => {
      const d = byId.get(id);
      if (!d) return null;
      return {
        chunkId: id,
        documentId: d.document_id,
        title: d.title,
        code: d.code,
        page: d.page,
        heading: d.heading,
        text: d.text,
        similarity: Number(d.sim),
        keyword: s.kw,
        score: s.score,
      } satisfies Retrieved;
    })
    .filter((r): r is Retrieved => r !== null);

  return { results, queryVector: qv };
}

/** neon-http returns { rows }, PGlite returns { rows } too; keep one accessor. */
function rowsOf<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  return ((res as { rows?: T[] }).rows ?? []) as T[];
}
