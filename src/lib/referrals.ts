import { and, count, eq, ilike } from "drizzle-orm";
import { db } from "@/db/client";
import { patients, referrals, type ReferralField } from "@/db/schema";

const INSURERS = ["Bupa", "AXA Health", "AXA", "Vitality", "Aviva", "WPA", "Simplyhealth"];

type Found = { value: string; span: [number, number]; confidence: number } | null;

function find(text: string, re: RegExp, group = 1, confidence = 0.95): Found {
  const m = re.exec(text);
  if (!m || m[group] === undefined) return null;
  const value = m[group].trim().replace(/[,.;]$/, "");
  const start = m.index + m[0].indexOf(m[group]);
  return { value, span: [start, start + m[group].trim().length], confidence };
}

/**
 * Field extraction from referral letter text. Each value keeps the character span it
 * came from, so the review screen can highlight exactly where it was found.
 * Labelled values ("DOB:", "Tel") get high confidence; inferred ones lower.
 */
export function extractReferralFields(text: string, page = 1): ReferralField[] {
  const name =
    find(text, /\b(?:Re|Patient|Name)\s*:\s*(?:Mr|Mrs|Ms|Miss|Mx|Dr)?\.?\s*([A-Z][a-z'’-]+(?:\s+[A-Z][a-z'’-]+){1,2})/) ??
    find(text, /\b(?:Mr|Mrs|Ms|Miss|Mx)\.?\s+([A-Z][a-z'’-]+\s+[A-Z][a-z'’-]+)/, 1, 0.7);
  const dob =
    find(text, /\b(?:DOB|D\.O\.B\.?|Date of birth)\s*:?\s*(\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d{2})/i) ??
    find(text, /\b(\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)\d{2})\b/, 1, 0.6);
  const phone = find(text, /((?:\+44\s?|0)7\d{3}\s?\d{3}\s?\d{3}|0(?:1|2)\d{2,3}\s?\d{3,4}\s?\d{3,4})/, 1, 0.92);
  const referrer = find(text, /\b(Dr\.?\s+[A-Z][a-z]?\.?\s*[A-Z][a-z'’-]+|Dr\.?\s+[A-Z][a-z'’-]+(?:\s+[A-Z][a-z'’-]+)?|(?:Mr|Ms)\s+[A-Z]\.?\s+[A-Z][a-z'’-]+(?=,?\s*(?:Consultant|FRCS|Orthopaedic)))/);
  const practice = find(text, /([A-Z][A-Za-z'’ -]{2,40}(?:Medical Practice|Medical Centre|Health Centre|Surgery|Orthopaedics|Hospital|Clinic))/, 1, 0.9);
  const reason =
    find(text, /(?:with an?|with)\s+((?:\w+[- ]){1,6}(?:history|year history)[^.]{5,160})\./i, 1, 0.85) ??
    find(text, /(?:referr(?:al|ing)(?: him| her| them)? for|regarding|diagnosis\s*:?)\s+([^.]{8,160})\./i, 1, 0.8);
  const urgency = find(text, /\b(URGENT|SOON|ROUTINE|Urgent|Routine|Soon)\b/, 1, 0.92);
  const insurerRe = new RegExp(`\\b(${INSURERS.map((i) => i.replace(/\s/g, "\\s")).join("|")})\\b`);
  const insurer = find(text, insurerRe, 1, 0.93) ?? find(text, /\b(self[- ]pay(?:ing)?)\b/i, 1, 0.85);
  const policy = find(text, /(?:membership|policy|member)\s*(?:number|no\.?)?\s*:?\s*([A-Z]{2,4}[-\s]?\d{4,}[-\d]*)/i, 1, 0.71);
  const auth = find(text, /(?:authori[sz]ation|pre-authori[sz]ation|auth)\s*(?:code|number|no\.?)\s*:?\s*([A-Z0-9-]{5,})/i, 1, 0.9);

  const field = (key: string, label: string, f: Found): ReferralField => ({
    key,
    label,
    value: f?.value ?? "",
    confidence: f?.confidence ?? 0,
    span: f?.span ?? null,
    page,
  });

  return [
    field("name", "Patient name", name),
    field("dob", "Date of birth", dob),
    field("phone", "Phone", phone),
    field("referrer", "Referrer", referrer),
    field("practice", "Practice", practice),
    field("reason", "Reason", reason ? { ...reason, value: reason.value.charAt(0).toUpperCase() + reason.value.slice(1) } : null),
    field("urgency", "Urgency", urgency ? { ...urgency, value: urgency.value.charAt(0).toUpperCase() + urgency.value.slice(1).toLowerCase() } : null),
    field("insurer", "Insurer", insurer ? { ...insurer, value: /self/i.test(insurer.value) ? "Self-pay" : insurer.value } : null),
    field("policy", "Policy no.", policy),
    field("auth", "Auth code", auth),
  ];
}

export function fieldValue(fields: ReferralField[], key: string) {
  return fields.find((f) => f.key === key)?.value.trim() ?? "";
}

/** A patient with the same surname and date of birth is probably the same person. */
export async function findDuplicate(orgId: string, fields: ReferralField[]) {
  const name = fieldValue(fields, "name");
  const dob = fieldValue(fields, "dob").replace(/[.-]/g, "/");
  const last = name.split(/\s+/).pop();
  if (!last || !dob) return null;
  const [p] = await db
    .select({ id: patients.id, code: patients.code, firstName: patients.firstName, lastName: patients.lastName })
    .from(patients)
    .where(and(eq(patients.orgId, orgId), ilike(patients.lastName, last), eq(patients.dob, normaliseDob(dob))))
    .limit(1);
  return p ?? null;
}

export function normaliseDob(dob: string) {
  const m = dob.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (!m) return dob;
  return `${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}/${m[3]}`;
}

export async function nextReferralRef(orgId: string) {
  const [r] = await db.select({ n: count() }).from(referrals).where(eq(referrals.orgId, orgId));
  return `REF-2026-${String(180 + (r?.n ?? 0)).padStart(4, "0")}`;
}

export async function nextPatientCode(orgId: string) {
  const [r] = await db.select({ n: count() }).from(patients).where(eq(patients.orgId, orgId));
  return `PT-${10200 + (r?.n ?? 0) * 7 + 1}`;
}
