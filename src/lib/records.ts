import { and, count, desc, eq, gte, ilike, lt, max, sql, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { appointments, patients } from "@/db/schema";

export const CLINICS = ["Richmond", "Kingston", "Wimbledon", "Putney", "Twickenham"];
export const INSURERS = ["Bupa", "AXA Health", "Vitality", "Aviva", "WPA", "Simplyhealth"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export type Status = "booked" | "attended" | "late_cancel" | "no_show" | "cancelled";

export type RecordFilters = {
  clinic?: string;
  payer?: "insured" | "self_pay";
  insurer?: string;
  status?: Status;
  type?: "assessment" | "follow_up" | "sports_massage" | "online";
  clinician?: string;
  minCount?: number;
  since?: string; // YYYY-MM-DD
  until?: string;
};

export const STATUS_LABEL: Record<Status, string> = {
  booked: "booked",
  attended: "attended",
  late_cancel: "late cancellation",
  no_show: "missed (no-show)",
  cancelled: "cancelled",
};

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

/**
 * Turns a plain-English question into a small set of validated filters. The filters,
 * not the text, are what reach the database, so a question can never become SQL.
 */
export function parseRecordsQuestion(q: string, clinicians: string[], now = new Date()): RecordFilters {
  const t = q.toLowerCase();
  const f: RecordFilters = {};
  f.clinic = CLINICS.find((c) => t.includes(c.toLowerCase()));
  f.insurer = INSURERS.find((i) => t.includes(i.toLowerCase()) || (i === "AXA Health" && /\baxa\b/.test(t)));
  if (f.insurer || /\binsured|insurance|insurer/.test(t)) f.payer = "insured";
  if (/self[- ]?pay/.test(t)) f.payer = "self_pay";
  if (/no[- ]?shows?|missed|did not attend|\bdna\b|didn.t (turn up|attend)/.test(t)) f.status = "no_show";
  else if (/late cancel/.test(t)) f.status = "late_cancel";
  else if (/cancell?ed|cancellations/.test(t)) f.status = "cancelled";
  else if (/attended|seen\b/.test(t)) f.status = "attended";
  else if (/upcoming|booked|future/.test(t)) f.status = "booked";
  if (/sports massage/.test(t)) f.type = "sports_massage";
  else if (/online|video/.test(t)) f.type = "online";
  else if (/assessment|new patient/.test(t)) f.type = "assessment";
  else if (/follow[- ]?up/.test(t)) f.type = "follow_up";
  f.clinician = clinicians.find((c) => t.includes(c.toLowerCase()) || t.includes(c.split(" ")[0].toLowerCase() + " "));

  const m = t.match(/(\d+)\s*\+|at least (\d+)|(\d+) or more|more than (\d+)|over (\d+)/);
  if (m) f.minCount = m[1] ? +m[1] : m[2] ? +m[2] : m[3] ? +m[3] : m[4] ? +m[4] + 1 : +m[5] + 1;
  else if (/\btwice\b|two or more/.test(t)) f.minCount = 2;

  const since = t.match(/(?:since|from)\s+(january|february|march|april|may|june|july|august|september|october|november|december)/);
  const inMonth = t.match(/\bin\s+(january|february|march|april|may|june|july|august|september|october|november|december)/);
  const lastN = t.match(/(?:last|past)\s+(\d+)\s+(day|week|month)s?/);
  if (since || inMonth) {
    const mi = MONTHS.indexOf((since ?? inMonth)![1]);
    const year = mi > now.getUTCMonth() ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
    f.since = iso(new Date(Date.UTC(year, mi, 1)));
    if (inMonth) f.until = iso(new Date(Date.UTC(year, mi + 1, 1)));
  } else if (lastN) {
    const n = +lastN[1];
    const days = lastN[2] === "day" ? n : lastN[2] === "week" ? n * 7 : n * 30;
    f.since = iso(new Date(now.getTime() - days * 864e5));
  } else if (/this month/.test(t)) {
    f.since = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  } else if (/last month/.test(t)) {
    f.since = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
    f.until = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
  }
  for (const k of Object.keys(f) as (keyof RecordFilters)[]) if (f[k] === undefined) delete f[k];
  return f;
}

export function describeFilters(f: RecordFilters): string[] {
  const chips: string[] = [];
  if (f.clinic) chips.push(`clinic = ${f.clinic}`);
  if (f.payer) chips.push(`payer = ${f.payer === "insured" ? "insured" : "self-pay"}`);
  if (f.insurer) chips.push(`insurer = ${f.insurer}`);
  if (f.status) chips.push(`status = ${f.status}`);
  if (f.type) chips.push(`type = ${f.type}`);
  if (f.clinician) chips.push(`clinician = ${f.clinician}`);
  if (f.minCount) chips.push(`count ≥ ${f.minCount}`);
  if (f.since) chips.push(`date ≥ ${f.since}`);
  if (f.until) chips.push(`date < ${f.until}`);
  return chips;
}

export type RecordRow = {
  patientId: string;
  name: string;
  code: string;
  clinic: string;
  insurer: string;
  clinician: string;
  matches: number;
  last: Date | null;
  next: Date | null;
};

export async function runRecordsQuery(orgId: string, f: RecordFilters, limit = 200): Promise<{ rows: RecordRow[]; appointmentCount: number }> {
  const appt: SQL[] = [eq(appointments.orgId, orgId)];
  if (f.status) appt.push(eq(appointments.status, f.status));
  if (f.type) appt.push(eq(appointments.type, f.type));
  if (f.clinic) appt.push(eq(appointments.clinic, f.clinic));
  if (f.clinician) appt.push(eq(appointments.clinician, f.clinician));
  if (f.since) appt.push(gte(appointments.startsAt, new Date(`${f.since}T00:00:00Z`)));
  if (f.until) appt.push(lt(appointments.startsAt, new Date(`${f.until}T00:00:00Z`)));
  const pat: SQL[] = [eq(patients.orgId, orgId)];
  if (f.payer) pat.push(eq(patients.payer, f.payer));
  if (f.insurer) pat.push(ilike(patients.insurer, `${f.insurer.split(" ")[0]}%`));

  const nextBooked = sql<Date | null>`(select min(a2.starts_at) from ${appointments} a2 where a2.patient_id = ${patients.id} and a2.status = 'booked' and a2.starts_at > now())`;
  const rows = await db
    .select({
      patientId: patients.id,
      first: patients.firstName,
      lastName: patients.lastName,
      code: patients.code,
      clinic: patients.clinic,
      insurer: patients.insurer,
      clinician: patients.clinician,
      matches: count(appointments.id),
      last: max(appointments.startsAt),
      next: nextBooked,
    })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .where(and(...appt, ...pat))
    .groupBy(patients.id)
    .having(f.minCount ? sql`count(${appointments.id}) >= ${f.minCount}` : undefined)
    .orderBy(desc(count(appointments.id)), desc(max(appointments.startsAt)))
    .limit(limit);

  return {
    rows: rows.map((r) => ({
      patientId: r.patientId,
      name: `${r.first} ${r.lastName}`,
      code: r.code,
      clinic: r.clinic,
      insurer: r.insurer ?? "Self-pay",
      clinician: r.clinician,
      matches: Number(r.matches),
      last: r.last ? new Date(r.last) : null,
      next: r.next ? new Date(r.next) : null,
    })),
    appointmentCount: rows.reduce((s, r) => s + Number(r.matches), 0),
  };
}
