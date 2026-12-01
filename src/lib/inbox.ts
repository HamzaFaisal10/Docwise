import { and, count, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { handoffs, referrals } from "@/db/schema";

export async function inboxCounts(orgId: string) {
  const open = and(eq(handoffs.orgId, orgId), inArray(handoffs.status, ["open", "in_progress"]));
  const [[h], [u], [r]] = await Promise.all([
    db.select({ n: count() }).from(handoffs).where(open),
    db.select({ n: count() }).from(handoffs).where(and(open, eq(handoffs.priority, "urgent"))),
    db.select({ n: count() }).from(referrals).where(and(eq(referrals.orgId, orgId), eq(referrals.status, "review"))),
  ]);
  return { total: (h?.n ?? 0) + (r?.n ?? 0), urgent: u?.n ?? 0 };
}
