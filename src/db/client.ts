import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

/**
 * Production uses Neon over HTTP. For local development and tests, set
 * DATABASE_URL=pglite://./.pglite to run an embedded Postgres (with pgvector)
 * on disk instead — no database server needed.
 */
type Schema = typeof schema;
export type DB = PgDatabase<PgQueryResultHKT, Schema>;

function createDb(): DB {
  const url = process.env.DATABASE_URL ?? "";
  if (url.startsWith("pglite://")) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PGlite } = require("@electric-sql/pglite");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { vector } = require("@electric-sql/pglite-pgvector");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/pglite");
    const g = globalThis as unknown as { __pglite?: unknown };
    g.__pglite ??= new PGlite(url.replace("pglite://", ""), { extensions: { vector } });
    return drizzle(g.__pglite, { schema }) as DB;
  }
  return drizzleNeon(neon(url || "postgres://placeholder@localhost/placeholder"), { schema }) as unknown as DB;
}

export const db = createDb();
