import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db/client";
import { member, organization } from "@/db/schema";
import { auth } from "./auth";

export type Role = "owner" | "admin" | "staff";

export type Workspace = {
  user: { id: string; name: string; email: string };
  org: { id: string; name: string; slug: string };
  role: Role;
};

/** Better Auth stores the built-in "member" role; in Docwise that person is Staff. */
function toRole(raw: string): Role {
  if (raw.includes("owner")) return "owner";
  if (raw.includes("admin")) return "admin";
  return "staff";
}

/**
 * The Data Access Layer entry point: who is signed in and which organisation they
 * work in. Every page, action and route that reads tenant data starts here, and
 * every query it makes is scoped by `org.id`.
 */
export const getWorkspace = cache(async (): Promise<Workspace | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const rows = await db
    .select({ role: member.role, id: organization.id, name: organization.name, slug: organization.slug })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(
      session.session.activeOrganizationId
        ? and(eq(member.userId, session.user.id), eq(member.organizationId, session.session.activeOrganizationId))
        : eq(member.userId, session.user.id),
    )
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    user: { id: session.user.id, name: session.user.name, email: session.user.email },
    org: { id: row.id, name: row.name, slug: row.slug },
    role: toRole(row.role),
  };
});

export async function requireWorkspace(): Promise<Workspace> {
  const ws = await getWorkspace();
  if (!ws) {
    const session = await auth.api.getSession({ headers: await headers() });
    redirect(session ? "/signup?step=organisation" : "/login");
  }
  return ws;
}

/** Owner and Admin manage the knowledge base, widget, guardrails, evals and settings. */
export async function requireAdmin(): Promise<Workspace> {
  const ws = await requireWorkspace();
  if (ws.role === "staff") redirect("/home?denied=1");
  return ws;
}

export function canAdmin(role: Role) {
  return role === "owner" || role === "admin";
}
