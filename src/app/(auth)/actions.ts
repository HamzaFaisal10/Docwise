"use server";

import { APIError } from "better-auth/api";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { member, user } from "@/db/schema";
import { audit } from "@/lib/audit";
import { auth } from "@/lib/auth";
import { ensureOrgDefaults } from "@/lib/org-defaults";

export type FormState = { error?: string } | undefined;

function safeNext(next: FormDataEntryValue | null) {
  const value = typeof next === "string" ? next : "";
  return value.startsWith("/") && !value.startsWith("//") ? value : "/home";
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your work email and password." };
  try {
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch (err) {
    if (err instanceof APIError) return { error: "That email and password don’t match an account." };
    throw err;
  }
  redirect(safeNext(form.get("next")));
}

const QUICK_ACCOUNTS = {
  admin: "sarah.okafor@riversidephysio.co.uk",
  staff: "james.patel@riversidephysio.co.uk",
} as const;

/** One-click sign-in to the Riverside Physio Group workspace as an admin or staff member. */
export async function quickSignIn(role: keyof typeof QUICK_ACCOUNTS): Promise<FormState> {
  const password = process.env.QUICK_SIGNIN_PASSWORD;
  if (!password) return { error: "Quick sign-in isn’t available right now." };
  try {
    await auth.api.signInEmail({ body: { email: QUICK_ACCOUNTS[role], password }, headers: await headers() });
  } catch (err) {
    if (err instanceof APIError) return { error: "Quick sign-in isn’t available right now." };
    throw err;
  }
  redirect(role === "staff" ? "/ask" : "/home");
}

function slugify(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "clinic"
  );
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const orgName = String(form.get("orgName") ?? "").trim();
  if (!name || !email || !orgName) return { error: "Please fill in every field." };
  if (password.length < 8) return { error: "Use a password of at least 8 characters." };

  const existing = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (existing[0]) return { error: "An account with this email already exists. Log in instead." };

  let userId: string;
  try {
    const res = await auth.api.signUpEmail({ body: { name, email, password }, headers: await headers() });
    userId = res.user.id;
  } catch (err) {
    if (err instanceof APIError) return { error: err.message || "We couldn’t create your account." };
    throw err;
  }

  const slug = `${slugify(orgName)}-${Math.random().toString(36).slice(2, 6)}`;
  const org = await auth.api.createOrganization({ body: { name: orgName, slug, userId } });
  if (!org) return { error: "We couldn’t create your organisation." };
  await ensureOrgDefaults(org.id, orgName);
  await audit({ orgId: org.id, actorId: userId, actorLabel: name, action: "organisation.created", target: orgName });
  redirect("/home?welcome=1");
}

/** Signed in but without an organisation (an earlier sign-up stopped half way). */
export async function createOrganisation(_: FormState, form: FormData): Promise<FormState> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const orgName = String(form.get("orgName") ?? "").trim();
  if (!orgName) return { error: "Enter your organisation name." };
  const has = await db.select({ id: member.id }).from(member).where(eq(member.userId, session.user.id)).limit(1);
  if (has[0]) redirect("/home");
  const slug = `${slugify(orgName)}-${Math.random().toString(36).slice(2, 6)}`;
  const org = await auth.api.createOrganization({ body: { name: orgName, slug, userId: session.user.id } });
  if (!org) return { error: "We couldn’t create your organisation." };
  await ensureOrgDefaults(org.id, orgName);
  redirect("/home?welcome=1");
}

export async function signOut() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

export async function acceptInvite(id: string, _: FormState, form: FormData): Promise<FormState> {
  const { invitation } = await import("@/db/schema");
  const [inv] = await db.select().from(invitation).where(eq(invitation.id, id)).limit(1);
  if (!inv || inv.status !== "pending" || inv.expiresAt < new Date()) return { error: "This invite link has expired." };
  const password = String(form.get("password") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const existing = await db.select({ id: user.id }).from(user).where(eq(user.email, inv.email)).limit(1);
  let userId = existing[0]?.id;
  try {
    if (userId) {
      await auth.api.signInEmail({ body: { email: inv.email, password }, headers: await headers() });
    } else {
      if (!name) return { error: "Enter your name." };
      if (password.length < 8) return { error: "Use a password of at least 8 characters." };
      const res = await auth.api.signUpEmail({ body: { name, email: inv.email, password }, headers: await headers() });
      userId = res.user.id;
    }
  } catch (err) {
    if (err instanceof APIError) return { error: userId ? "That password doesn’t match this account." : err.message };
    throw err;
  }
  const already = await db.select({ id: member.id }).from(member).where(eq(member.userId, userId!)).limit(1);
  if (!already[0]) {
    await db.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: inv.organizationId,
      userId: userId!,
      role: inv.role === "admin" ? "admin" : "member",
      createdAt: new Date(),
    });
  }
  await db.update(invitation).set({ status: "accepted" }).where(eq(invitation.id, id));
  await audit({ orgId: inv.organizationId, actorId: userId, actorLabel: name || inv.email, action: "member.joined", target: inv.email });
  redirect("/home");
}
