import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;

/**
 * Single shared Drizzle client. Every query in the app that touches tenant data
 * must filter by orgId — see src/lib/tenant.ts.
 */
export const db = drizzle(neon(url ?? "postgres://placeholder@localhost/placeholder"), { schema });

export type DB = typeof db;
