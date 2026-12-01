import { and, asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { updateHandoff } from "../../actions";
import { db } from "@/db/client";
import { handoffs, member, messages, user } from "@/db/schema";
import { Chip, inputStyles } from "@/components/ui";
import { shortDateTime } from "@/lib/format";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Handoff — Docwise" };

const WHY: Record<string, [string, string]> = {
  urgent_symptom: ["#E03131", "Urgent symptom rule matched: emergency guidance (999 / A&E) was shown"],
  clinical_advice: ["#F08C00", "Clinical question: no medical advice given, patient asked for a clinician"],
  upset_tone: ["#F08C00", "Upset tone detected: passed to a person"],
  requested: ["#1C7ED6", "Patient asked to talk to a person"],
  not_found: ["#1C7ED6", "Answer not in the clinic’s documents: patient asked for a person"],
};

export default async function HandoffPage({ params }: { params: Promise<{ id: string }> }) {
  const ws = await requireWorkspace();
  const { id } = await params;
  const [h] = await db.select().from(handoffs).where(and(eq(handoffs.id, id), eq(handoffs.orgId, ws.org.id))).limit(1);
  if (!h) notFound();
  const transcript = h.conversationId
    ? await db
        .select()
        .from(messages)
        .where(and(eq(messages.conversationId, h.conversationId), eq(messages.orgId, ws.org.id)))
        .orderBy(asc(messages.createdAt))
    : [];
  const team = await db
    .select({ id: user.id, name: user.name })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, ws.org.id));
  const [color, why] = WHY[h.reason];

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-7 py-4">
        <div className="min-w-0">
          <div className="text-xs text-slate">
            <Link href="/inbox?tab=handoffs" className="hover:text-ink">
              Inbox
            </Link>{" "}
            / Handoff {h.ref}
          </div>
          <h1 className="mt-0.5 truncate text-lg font-bold">{h.summary}</h1>
        </div>
        <div className="flex gap-2">
          {h.priority === "urgent" ? <Chip tone="red">Urgent</Chip> : <Chip>Normal</Chip>}
          <Chip tone="blue">Website chat</Chip>
          {h.status === "resolved" ? <Chip tone="green">Resolved</Chip> : null}
        </div>
      </div>
      <div className="flex flex-1 flex-wrap">
        <section className="flex min-w-0 flex-[999_1_480px] flex-col gap-4 px-7 py-6">
          <h2 className="text-[15px]">Conversation</h2>
          <div className="flex flex-col gap-3.5 rounded-[14px] border border-line bg-white p-5 text-sm leading-relaxed">
            {transcript.length === 0 ? <p className="text-slate">No transcript.</p> : null}
            {transcript.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="max-w-[75%] self-start rounded-[12px_12px_12px_2px] bg-surface px-3.5 py-2.5">
                  {m.text}
                </div>
              ) : (
                <div
                  key={m.id}
                  className={`max-w-[80%] self-end rounded-[12px_12px_2px_12px] px-3.5 py-2.5 ${m.provider === "guardrail:urgent_symptom" ? "border border-[#FFC9C9] bg-[#FFF5F5]" : "border border-line bg-white"}`}
                >
                  {m.provider?.startsWith("guardrail:") ? (
                    <div className="mb-1 text-xs font-bold text-[#C92A2A]">Guardrail · {m.provider.replace("guardrail:", "").replace("_", " ")}</div>
                  ) : null}
                  {m.text}
                </div>
              ),
            )}
            <div className="self-center font-mono text-xs text-slate">— handed off to staff · {shortDateTime(h.createdAt)} —</div>
          </div>
          {h.notes ? (
            <div className="flex flex-col gap-1.5">
              <h2 className="text-[15px]">Notes</h2>
              <div className="whitespace-pre-line rounded-[10px] bg-white px-4 py-3 text-[13px] leading-relaxed">{h.notes}</div>
            </div>
          ) : null}
        </section>
        <aside className="flex max-w-[380px] flex-[1_1_300px] flex-col gap-5 border-l border-line bg-white p-6">
          <div>
            <h2 className="text-[15px]">Why it was handed off</h2>
            <p className="mt-2.5 flex gap-2 text-[13px]">
              <span className="mt-1.5 h-2 w-2 flex-none rounded-full" style={{ background: color }} />
              {why}
            </p>
          </div>
          <div>
            <div className="mb-1 text-[13px] text-slate">Patient contact</div>
            <div className="font-mono text-[13px]">{h.contact ?? "Not given"}</div>
          </div>
          <form action={updateHandoff.bind(null, h.id)} className="flex flex-col gap-3.5">
            <label className="flex flex-col gap-1.5 text-[13px] text-slate">
              Assignee
              <select name="assigneeId" defaultValue={h.assigneeId ?? ""} className={inputStyles}>
                <option value="">Unassigned</option>
                {team.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-slate">
              Status
              <select name="status" defaultValue={h.status} className={inputStyles}>
                <option value="open">Open</option>
                <option value="in_progress">In progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] text-slate">
              Add a note
              <textarea name="note" rows={3} placeholder="e.g. Called the patient, rebooked for Thursday." className={inputStyles} />
            </label>
            <button type="submit" className="rounded-[10px] bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-2">
              Save
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
