import { and, desc, eq, gte, like, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { auditEvents } from "@/db/schema";
import { audit } from "@/lib/audit";
import { daysAgo } from "@/lib/format";
import { canAdmin, getWorkspace } from "@/lib/session";

export async function GET(request: Request) {
  const ws = await getWorkspace();
  if (!ws || !canAdmin(ws.role)) return new Response("Forbidden", { status: 403 });
  const url = new URL(request.url);
  const area = url.searchParams.get("area") ?? "";
  const days = Number(url.searchParams.get("days")) || 30;
  const where: SQL[] = [eq(auditEvents.orgId, ws.org.id), gte(auditEvents.createdAt, daysAgo(days))];
  if (area) where.push(like(auditEvents.action, `${area}.%`));
  const rows = await db.select().from(auditEvents).where(and(...where)).orderBy(desc(auditEvents.createdAt)).limit(5000);
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const csv = [
    ["time_utc", "actor", "action", "target", "details"].join(","),
    ...rows.map((r) =>
      [r.createdAt.toISOString(), r.actorLabel, r.action, r.target, JSON.stringify(r.payload)].map(esc).join(","),
    ),
  ].join("\n");
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "audit.exported", target: `${rows.length} events` });
  return new Response(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="docwise-audit-log.csv"` },
  });
}
