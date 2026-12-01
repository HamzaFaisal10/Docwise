"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { handoffs, member, user } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireWorkspace } from "@/lib/session";

export async function updateHandoff(id: string, form: FormData) {
  const ws = await requireWorkspace();
  const status = String(form.get("status") ?? "");
  const assigneeId = String(form.get("assigneeId") ?? "") || null;
  const note = String(form.get("note") ?? "").trim().slice(0, 1000);
  const [h] = await db.select().from(handoffs).where(and(eq(handoffs.id, id), eq(handoffs.orgId, ws.org.id))).limit(1);
  if (!h) return;
  if (assigneeId) {
    const ok = await db
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.organizationId, ws.org.id), eq(member.userId, assigneeId)))
      .limit(1);
    if (!ok[0]) return;
  }
  const stamp = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" }).format(new Date());
  const notes = note ? `${h.notes}${h.notes ? "\n" : ""}${ws.user.name} · ${stamp}: ${note}` : h.notes;
  await db
    .update(handoffs)
    .set({
      status: ["open", "in_progress", "resolved"].includes(status) ? (status as "open") : h.status,
      assigneeId,
      notes,
    })
    .where(and(eq(handoffs.id, id), eq(handoffs.orgId, ws.org.id)));
  const [who] = assigneeId ? await db.select({ name: user.name }).from(user).where(eq(user.id, assigneeId)).limit(1) : [];
  await audit({
    orgId: ws.org.id,
    actorId: ws.user.id,
    actorLabel: ws.user.name,
    action: status === "resolved" && h.status !== "resolved" ? "handoff.resolved" : "handoff.updated",
    target: h.ref,
    payload: { status, assignee: who?.name ?? "", noteAdded: !!note },
  });
  revalidatePath(`/inbox/handoff/${id}`);
  revalidatePath("/inbox");
}
