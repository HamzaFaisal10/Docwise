"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { patients, referrals, type ReferralField } from "@/db/schema";
import { audit } from "@/lib/audit";
import { fieldValue, nextPatientCode, normaliseDob } from "@/lib/referrals";
import { requireWorkspace } from "@/lib/session";

function applyEdits(fields: ReferralField[], form: FormData): ReferralField[] {
  return fields.map((f) => {
    const v = form.get(`f_${f.key}`);
    if (typeof v !== "string") return f;
    const value = v.trim().slice(0, 300);
    return value === f.value ? f : { ...f, value, confidence: value ? 1 : 0 };
  });
}

async function load(id: string, orgId: string) {
  const [r] = await db.select().from(referrals).where(and(eq(referrals.id, id), eq(referrals.orgId, orgId))).limit(1);
  return r;
}

export async function saveReferral(id: string, form: FormData) {
  const ws = await requireWorkspace();
  const r = await load(id, ws.org.id);
  if (!r || r.status !== "review") return;
  const fields = applyEdits(r.fields, form);
  await db.update(referrals).set({ fields }).where(eq(referrals.id, id));
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "referral.edited", target: r.ref });
  revalidatePath(`/inbox/referral/${id}`);
}

export async function decideReferral(id: string, decision: "approve" | "reject", form: FormData) {
  const ws = await requireWorkspace();
  const r = await load(id, ws.org.id);
  if (!r || r.status !== "review") return;
  const fields = applyEdits(r.fields, form);
  let patientId: string | null = null;

  if (decision === "approve") {
    const name = fieldValue(fields, "name");
    const dob = normaliseDob(fieldValue(fields, "dob"));
    if (!name || !dob) redirect(`/inbox/referral/${id}?error=missing`);
    const parts = name.split(/\s+/);
    const insurer = fieldValue(fields, "insurer");
    if (r.duplicateOfPatientId) {
      patientId = r.duplicateOfPatientId;
    } else {
      const [p] = await db
        .insert(patients)
        .values({
          orgId: ws.org.id,
          code: await nextPatientCode(ws.org.id),
          firstName: parts.slice(0, -1).join(" ") || parts[0],
          lastName: parts.length > 1 ? parts[parts.length - 1] : "",
          dob,
          phone: fieldValue(fields, "phone") || null,
          clinic: "Richmond",
          payer: insurer && !/self/i.test(insurer) ? "insured" : "self_pay",
          insurer: insurer && !/self/i.test(insurer) ? insurer : null,
          clinician: "Unassigned",
        })
        .returning({ id: patients.id });
      patientId = p.id;
    }
  }

  await db
    .update(referrals)
    .set({
      fields,
      status: decision === "approve" ? "approved" : "rejected",
      reviewerId: ws.user.id,
      reviewedAt: new Date(),
      patientId,
    })
    .where(eq(referrals.id, id));
  await audit({
    orgId: ws.org.id,
    actorId: ws.user.id,
    actorLabel: ws.user.name,
    action: decision === "approve" ? "referral.approved" : "referral.rejected",
    target: r.ref,
    payload: {
      patient: fieldValue(fields, "name"),
      dob: fieldValue(fields, "dob"),
      edits: fields.filter((f, i) => f.value !== r.fields[i]?.value).length,
      linkedToExisting: !!r.duplicateOfPatientId,
    },
  });
  revalidatePath("/inbox");
  redirect(`/inbox/referral/${id}`);
}
