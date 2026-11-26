/**
 * Applies every migration to an in-memory Postgres (PGlite + pgvector) and runs
 * a smoke query, so migrations can be checked without touching the real database.
 * Usage: pnpm db:check
 */
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

async function main() {
  const client = new PGlite({ extensions: { vector } });
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "./drizzle" });
  const tables = await client.query<{ n: number }>(
    "select count(*)::int as n from information_schema.tables where table_schema = 'public'",
  );
  await client.query(`insert into "organization" (id, name, slug, created_at) values ('o1','Test','test', now())`);
  await client.query(`insert into collections (id, org_id, name) values ('c1','o1','Policies')`);
  await client.query(
    `insert into documents (id, org_id, collection_id, title, type) values ('d1','o1','c1','Cancellation policy','pdf')`,
  );
  const vec = `[${Array.from({ length: 384 }, (_, i) => (i === 0 ? 1 : 0)).join(",")}]`;
  await client.query(
    `insert into chunks (id, org_id, document_id, ordinal, page, heading, text, tokens, embedding)
     values ('k1','o1','d1',0,2,'Late cancellation','Less than 24 hours notice is charged at 50%',10,$1)`,
    [vec],
  );
  const hit = await client.query<{ id: string; dist: number; rank: number }>(
    `select id, embedding <=> $1 as dist, ts_rank(tsv, plainto_tsquery('english','cancellation notice')) as rank from chunks`,
    [vec],
  );
  console.log(`[db:check] ${tables.rows[0].n} tables; vector+fts query ok:`, hit.rows[0]);
  await client.close();
}

main().catch((err) => {
  console.error("[db:check] failed", err);
  process.exit(1);
});
