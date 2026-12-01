"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { aiSettings, billing, guardrailRules, invitation, member, user } from "@/db/schema";
import { audit } from "@/lib/audit";
import { encrypt } from "@/lib/crypto";
import { composeWithModel } from "@/lib/rag/answer";
import { providerFor } from "@/lib/rag/ask";
import { retrieve } from "@/lib/rag/retrieve";
import { requireAdmin } from "@/lib/session";

export async function saveGuardrail(kind: string, form: FormData) {
  const ws = await requireAdmin();
  const enabled = form.get("enabled") === "on";
  const terms = String(form.get("terms") ?? "")
    .split(/[,\n]/)
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 60);
  await db
    .update(guardrailRules)
    .set({ enabled, terms })
    .where(and(eq(guardrailRules.orgId, ws.org.id), eq(guardrailRules.kind, kind as "urgent_symptom")));
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "guardrail.updated", target: kind, payload: { enabled, terms: terms.length } });
  revalidatePath("/settings");
}

export type InviteState = { link?: string; error?: string } | undefined;

export async function inviteMember(_: InviteState, form: FormData): Promise<InviteState> {
  const ws = await requireAdmin();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = form.get("role") === "admin" ? "admin" : "member";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  const existing = await db
    .select({ id: member.id })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(and(eq(member.organizationId, ws.org.id), eq(user.email, email)))
    .limit(1);
  if (existing[0]) return { error: "This person is already in your team." };
  const id = crypto.randomUUID();
  await db.insert(invitation).values({
    id,
    organizationId: ws.org.id,
    email,
    role,
    status: "pending",
    expiresAt: new Date(Date.now() + 7 * 864e5),
    inviterId: ws.user.id,
  });
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "member.invited", target: email, payload: { role } });
  revalidatePath("/settings");
  return { link: `/invite/${id}` };
}

export async function changeRole(memberId: string, role: "admin" | "member") {
  const ws = await requireAdmin();
  await db
    .update(member)
    .set({ role })
    .where(and(eq(member.id, memberId), eq(member.organizationId, ws.org.id), ne(member.role, "owner")));
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "member.role_changed", target: memberId, payload: { role } });
  revalidatePath("/settings");
}

export async function removeMember(memberId: string) {
  const ws = await requireAdmin();
  await db
    .delete(member)
    .where(and(eq(member.id, memberId), eq(member.organizationId, ws.org.id), ne(member.role, "owner"), ne(member.userId, ws.user.id)));
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "member.removed", target: memberId });
  revalidatePath("/settings");
}

export type ProviderState = { ok?: string; error?: string } | undefined;

export async function saveProvider(_: ProviderState, form: FormData): Promise<ProviderState> {
  const ws = await requireAdmin();
  const provider = String(form.get("provider") ?? "builtin") as "builtin" | "openai_compatible" | "ollama";
  const baseUrl = String(form.get("baseUrl") ?? "").trim();
  const model = String(form.get("model") ?? "").trim();
  const key = String(form.get("apiKey") ?? "").trim();
  if (provider !== "builtin") {
    try {
      const u = new URL(baseUrl);
      if (!/^https?:$/.test(u.protocol)) throw new Error();
    } catch {
      return { error: "Enter the provider’s base URL, for example https://api.groq.com/openai/v1" };
    }
    if (!model) return { error: "Enter the model name." };
  }
  await db
    .update(aiSettings)
    .set({
      provider,
      baseUrl: provider === "builtin" ? null : baseUrl,
      model: provider === "builtin" ? null : model,
      ...(key ? { encryptedKey: encrypt(key) } : {}),
      ...(provider === "builtin" ? { encryptedKey: null } : {}),
    })
    .where(eq(aiSettings.orgId, ws.org.id));
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "ai_provider.changed", target: provider, payload: { model } });
  revalidatePath("/settings");
  return { ok: provider === "builtin" ? "Using the built-in engine." : "Saved. Use “Test connection” to check it." };
}

export async function testProvider(): Promise<ProviderState> {
  const ws = await requireAdmin();
  const provider = await providerFor(ws.org.id);
  if (provider.kind === "builtin") return { ok: "The built-in engine runs inside Docwise and needs no connection." };
  try {
    const question = "What is the late cancellation fee?";
    const { results } = await retrieve({ orgId: ws.org.id, question });
    const a = await composeWithModel(question, results, provider);
    return { ok: `Connected. Sample answer: ${a.text.slice(0, 160)}${a.text.length > 160 ? "…" : ""}` };
  } catch (e) {
    return { error: `Couldn’t reach the provider: ${e instanceof Error ? e.message : "unknown error"}` };
  }
}

export async function switchPlan(plan: "starter" | "clinic" | "group") {
  const ws = await requireAdmin();
  await db
    .update(billing)
    .set({ plan, renewsAt: new Date(Date.now() + 30 * 864e5) })
    .where(eq(billing.orgId, ws.org.id));
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "plan.changed", target: plan });
  revalidatePath("/settings");
}
