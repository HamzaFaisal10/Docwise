import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { AcceptForm } from "./accept-form";
import { db } from "@/db/client";
import { invitation, organization, user } from "@/db/schema";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Join your team — Docwise" };

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [row] = await db
    .select({ inv: invitation, org: organization.name, inviter: user.name })
    .from(invitation)
    .innerJoin(organization, eq(organization.id, invitation.organizationId))
    .innerJoin(user, eq(user.id, invitation.inviterId))
    .where(eq(invitation.id, id))
    .limit(1);
  const valid = row && row.inv.status === "pending" && row.inv.expiresAt > new Date();
  const [existing] = valid ? await db.select({ id: user.id }).from(user).where(eq(user.email, row.inv.email)).limit(1) : [];
  return (
    <div className="flex min-h-screen flex-col items-center gap-7 bg-surface px-6 py-12">
      <Logo />
      <div className="flex w-full max-w-[480px] flex-col gap-4 rounded-2xl border border-line bg-white p-8">
        {valid ? (
          <>
            <h1 className="text-2xl font-extrabold">Join {row.org}</h1>
            <p className="text-[15px] text-slate">
              {row.inviter} invited <b className="text-ink">{row.inv.email}</b> as {row.inv.role === "admin" ? "an admin" : "a staff member"}.
            </p>
            <AcceptForm id={id} hasAccount={!!existing} />
          </>
        ) : (
          <>
            <h1 className="text-2xl font-extrabold">This invite link has expired</h1>
            <p className="text-[15px] text-slate">Ask an admin in your organisation to send a new one.</p>
          </>
        )}
      </div>
    </div>
  );
}
