import { and, count, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { handoffs, referrals } from "@/db/schema";

export async function inboxCounts(orgId: string) {
  const [h] = await db
    .select({ n: count() })
    .from(handoffs)
    .where(and(eq(handoffs.orgId, orgId), inArray(handoffs.status, ["open", "in_progress"])));
  const [u] = await db
    .select({ n: count() })
    .from(handoffs)
    .where(and(eq(handoffs.orgId, orgId), inArray(handoffs.status, ["open", "in_progress"]), eq(handoffs.priority, "urgent")));
  const [r] = await db
    .select({ n: count() })
    .from(referrals)
    .where(and(eq(referrals.orgId, orgId), eq(referrals.status, "review")));
  return { total: (h?.n ?? 0) + (r?.n ?? 0), urgent: u?.n ?? 0 };
}
