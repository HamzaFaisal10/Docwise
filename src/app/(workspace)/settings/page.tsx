import { and, count, eq, gte } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { changeRole, removeMember, saveGuardrail, switchPlan } from "./actions";
import { InviteForm, ProviderForm } from "./forms";
import { db } from "@/db/client";
import { aiSettings, billing, documents, guardrailRules, invitation, member, messages, user } from "@/db/schema";
import { Card, Chip, PageHeader, cx, inputStyles } from "@/components/ui";
import { shortDateTime } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Settings — Docwise" };

const TABS = [
  ["guardrails", "Guardrails"],
  ["team", "Team & roles"],
  ["ai", "AI provider"],
  ["billing", "Plan & usage"],
] as const;

const PLANS = [
  { id: "starter", name: "Starter", price: "£49", seats: 5, docs: 50, questions: 1000 },
  { id: "clinic", name: "Clinic", price: "£149", seats: 25, docs: 200, questions: 5000 },
  { id: "group", name: "Group", price: "£399", seats: 999, docs: 2000, questions: 50000 },
] as const;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ws = await requireAdmin();
  const { tab = "guardrails" } = await searchParams;
  const orgId = ws.org.id;

  return (
    <div className="flex flex-col gap-[18px] px-9 py-7">
      <PageHeader title="Settings" subtitle={ws.org.name} />
      <div role="tablist" className="flex flex-wrap gap-1.5 border-b border-line">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            role="tab"
            aria-selected={tab === key}
            href={`/settings?tab=${key}`}
            className={cx("-mb-px border-b-2 px-3.5 py-2.5 text-sm", tab === key ? "border-rose font-semibold" : "border-transparent text-ink-3 hover:text-ink")}
          >
            {label}
          </Link>
        ))}
      </div>
      <div className="max-w-[900px]">
        {tab === "guardrails" ? <Guardrails orgId={orgId} /> : null}
        {tab === "team" ? <Team orgId={orgId} me={ws.user.id} /> : null}
        {tab === "ai" ? <AiProvider orgId={orgId} /> : null}
        {tab === "billing" ? <Billing orgId={orgId} /> : null}
      </div>
    </div>
  );
}

async function Guardrails({ orgId }: { orgId: string }) {
  const rules = await db.select().from(guardrailRules).where(eq(guardrailRules.orgId, orgId));
  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-sm text-slate">Checked on every patient message before anything is searched, and on every passage before it is used.</p>
      {rules.map((r) => (
        <Card key={r.id} className="p-5">
          <form action={saveGuardrail.bind(null, r.kind)} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[15px]">{r.title}</h2>
                <p className="mt-1 text-[13px] text-slate">{r.description}</p>
              </div>
              <label className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" name="enabled" defaultChecked={r.enabled} />
                On
              </label>
            </div>
            <label className="flex flex-col gap-1.5 text-[13px] text-slate">
              Trigger phrases (comma separated)
              <textarea name="terms" rows={2} defaultValue={r.terms.join(", ")} className={cx(inputStyles, "font-mono text-xs")} />
            </label>
            <div>
              <button type="submit" className="rounded-lg border border-[#BCCCDC] px-3 py-1.5 text-[13px] font-semibold hover:bg-surface">
                Save rule
              </button>
            </div>
          </form>
        </Card>
      ))}
    </div>
  );
}

async function Team({ orgId, me }: { orgId: string; me: string }) {
  const members = await db
    .select({ id: member.id, userId: user.id, name: user.name, email: user.email, role: member.role })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, orgId));
  const invites = await db
    .select()
    .from(invitation)
    .where(and(eq(invitation.organizationId, orgId), eq(invitation.status, "pending")));
  const order = { owner: 0, admin: 1, member: 2 } as Record<string, number>;
  return (
    <div className="flex flex-col gap-4">
      <Card className="overflow-x-auto">
        <div className="px-5 py-4">
          <h2 className="text-[15px]">Team · {members.length} members</h2>
        </div>
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <tbody>
            {members
              .sort((a, b) => (order[a.role] ?? 3) - (order[b.role] ?? 3))
              .map((m) => (
                <tr key={m.id} className="border-t border-line-soft">
                  <td className="px-5 py-3 font-medium">{m.name}</td>
                  <td className="px-3 py-3 text-slate">{m.email}</td>
                  <td className="px-3 py-3">
                    <Chip tone={m.role === "owner" ? "rose" : m.role === "admin" ? "blue" : "grey"}>
                      {m.role === "owner" ? "Owner" : m.role === "admin" ? "Admin" : "Staff"}
                    </Chip>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {m.role !== "owner" && m.userId !== me ? (
                      <span className="flex justify-end gap-2">
                        <form action={changeRole.bind(null, m.id, m.role === "admin" ? "member" : "admin")}>
                          <button className="rounded-md border border-line px-2.5 py-1 text-xs hover:bg-surface">
                            {m.role === "admin" ? "Make staff" : "Make admin"}
                          </button>
                        </form>
                        <form action={removeMember.bind(null, m.id)}>
                          <button className="rounded-md border border-[#FFC9C9] px-2.5 py-1 text-xs text-[#C92A2A] hover:bg-[#FFF5F5]">Remove</button>
                        </form>
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </Card>
      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-[15px]">Invite a team member</h2>
        <InviteForm />
        {invites.length ? (
          <div className="flex flex-col gap-1.5 border-t border-line-soft pt-3 text-[13px]">
            <span className="font-semibold text-slate">Pending invitations</span>
            {invites.map((i) => (
              <span key={i.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {i.email} · {i.role === "admin" ? "Admin" : "Staff"}
                </span>
                <Link href={`/invite/${i.id}`} className="font-mono text-xs text-rose-text">
                  /invite/{i.id.slice(0, 8)}… · expires {shortDateTime(i.expiresAt)}
                </Link>
              </span>
            ))}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

async function AiProvider({ orgId }: { orgId: string }) {
  const [s] = await db.select().from(aiSettings).where(eq(aiSettings.orgId, orgId)).limit(1);
  return (
    <div className="flex flex-col gap-3.5">
      <p className="text-sm text-slate">
        Search, citations and guardrails always run inside Docwise. This setting chooses what writes the final answer.
      </p>
      <ProviderForm
        provider={s?.provider ?? "builtin"}
        baseUrl={s?.baseUrl ?? ""}
        model={s?.model ?? ""}
        hasKey={!!s?.encryptedKey}
      />
    </div>
  );
}

async function Billing({ orgId }: { orgId: string }) {
  const [b] = await db.select().from(billing).where(eq(billing.orgId, orgId)).limit(1);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [q] = await db
    .select({ n: count() })
    .from(messages)
    .where(and(eq(messages.orgId, orgId), eq(messages.role, "assistant"), gte(messages.createdAt, monthStart)));
  const [d] = await db.select({ n: count() }).from(documents).where(eq(documents.orgId, orgId));
  const [m] = await db.select({ n: count() }).from(member).where(eq(member.organizationId, orgId));
  const current = PLANS.find((p) => p.id === (b?.plan ?? "starter")) ?? PLANS[0];
  const usage = [
    ["Questions this month", q?.n ?? 0, current.questions],
    ["Documents", d?.n ?? 0, current.docs],
    ["Seats", m?.n ?? 0, current.seats],
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {usage.map(([label, used, limit]) => (
          <Card key={label} className="p-4">
            <div className="text-[13px] text-slate">{label}</div>
            <div className="mt-1 font-heading text-[22px] font-extrabold">
              {used.toLocaleString("en-GB")}{" "}
              <span className="text-[13px] font-medium text-muted">/ {limit >= 999 ? "unlimited" : limit.toLocaleString("en-GB")}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded bg-line-soft">
              <div className="h-full rounded bg-ink" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
            </div>
          </Card>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {PLANS.map((p) => (
          <Card key={p.id} className={cx("flex flex-col gap-2.5 p-5", p.id === current.id && "border-2 border-ink")}>
            <div className="flex items-center justify-between">
              <h2 className="text-[17px]">{p.name}</h2>
              {p.id === current.id ? <Chip tone="rose">Current plan</Chip> : null}
            </div>
            <div className="font-heading text-[26px] font-extrabold">
              {p.price}
              <span className="text-[13px] font-medium text-muted">/month</span>
            </div>
            <p className="text-[13px] text-slate">
              {p.seats >= 999 ? "Unlimited" : p.seats} seats · {p.docs.toLocaleString("en-GB")} documents · {p.questions.toLocaleString("en-GB")} questions a month
            </p>
            {p.id !== current.id ? (
              <form action={switchPlan.bind(null, p.id)} className="mt-auto">
                <button className="w-full rounded-[10px] border border-[#BCCCDC] px-3 py-2 text-sm font-semibold hover:bg-surface">Switch to {p.name}</button>
              </form>
            ) : null}
          </Card>
        ))}
      </div>
      {b?.renewsAt ? <p className="text-[13px] text-slate">Plan period ends {shortDateTime(b.renewsAt)}.</p> : null}
    </div>
  );
}
