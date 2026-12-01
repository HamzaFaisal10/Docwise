/**
 * Riverside Physio Group activity: patients and appointments, two evaluation sets,
 * 60 days of questions answered by the real pipeline, patient-widget handoffs and
 * referral letters. Each part runs once per workspace and is skipped when its data exists.
 * Deterministic: the same random seed gives the same data on every fresh database.
 */
import { count, eq } from "drizzle-orm";
import { db } from "../src/db/client";
import {
  appointments,
  auditEvents,
  conversations,
  documents,
  evalCases,
  evalSets,
  feedback,
  gaps,
  handoffs,
  member,
  messages,
  patients,
  referrals,
  user,
} from "../src/db/schema";
import { runEvalSet } from "../src/lib/evals";
import { gapTopic } from "../src/lib/rag/answer";
import { answerQuestion } from "../src/lib/rag/ask";
import { extractReferralFields, normaliseDob } from "../src/lib/referrals";

let s = 20261126;
const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const DAY = 864e5;

const FIRST = ["Oliver", "Amelia", "Noah", "Isla", "Muhammad", "Ava", "George", "Freya", "Leo", "Grace", "Arthur", "Lily", "Harry", "Sophia", "Jack", "Mia", "Theo", "Ella", "Oscar", "Zara", "Ethan", "Aisha", "Samuel", "Chloe", "Daniel", "Hannah", "Kwame", "Priya", "Liam", "Ruth", "Hassan", "Emily", "Marcus", "Sophie", "Tomasz", "Grace", "Ibrahim", "Megan", "Ravi", "Niamh"];
const LAST = ["Smith", "Jones", "Taylor", "Brown", "Williams", "Wilson", "Johnson", "Davies", "Patel", "Robinson", "Wright", "Thompson", "Evans", "Walker", "White", "Roberts", "Green", "Hall", "Okafor", "Khan", "Lewis", "Clarke", "Mensah", "Hughes", "Ali", "Bell", "Grant", "Ward", "Turner", "Kowalski", "Murphy", "Adeyemi", "Singh", "O’Connor", "Chen"];
const CLINICS = ["Richmond", "Kingston", "Wimbledon", "Putney", "Twickenham"];
const CLINICIANS = ["Aisha Rahman", "Ben Carter", "Chloe Martin", "Owen Hughes", "Nadia Kaur", "Sam Fletcher"];
const INSURERS = ["Bupa", "AXA Health", "Vitality", "Aviva", "WPA"];
const FEES = { assessment: 7500, follow_up: 6000, sports_massage: 4500, online: 5000 } as const;

const STAFF_QUESTIONS = [
  "What’s our late cancellation fee for physio?",
  "Does the late cancellation fee apply to insured patients?",
  "Do we accept AXA Health for sports massage?",
  "How long do we keep treatment notes after discharge?",
  "Who can sign off a home exercise programme?",
  "What do we send new patients before a first visit?",
  "Can a patient pay in instalments?",
  "What is the self-pay price for an initial assessment?",
  "How much is a 60 minute sports massage?",
  "What should reception do if a caller has chest pain?",
  "Can under-16s attend appointments alone?",
  "How do we handle a subject access request?",
  "What is the dress code for clinicians?",
  "Can a manager waive a cancellation fee?",
  "How long is a block of 5 sessions valid for?",
  "What are the red flags for cauda equina?",
  "When should we discharge a patient?",
  "Which insurers do we work with?",
  "How quickly do we respond to a complaint?",
  "What happens when a patient’s authorised sessions run out?",
  "Is there a chaperone policy?",
  "What do we need for written consent?",
  "What are the opening hours at Twickenham?",
  "How do I report sickness absence?",
  "What discount do students get?",
  "Is there parking at the Kingston clinic?",
  "What are the bank holiday opening hours?",
  "Do we sell gift vouchers?",
  "Do you offer home visits?",
  "Is hydrotherapy available?",
];
const PATIENT_QUESTIONS = [
  "How much is a first appointment?",
  "What should I wear?",
  "Can I use my insurance?",
  "Where is the Wimbledon clinic?",
  "Do you do online appointments?",
  "What happens if I cancel late?",
  "Can I bring someone with me?",
  "Is there parking at Putney?",
  "Are you open on Saturdays?",
  "Do you have student discounts?",
];

const REFERRALS: { text: string; status: "review" | "approved" | "rejected"; hoursAgo: number; reviewHours?: number }[] = [
  {
    hoursAgo: 0.6,
    status: "review",
    text: `Kew Medical Practice\nDr Rachel Mensah, GP\n18 November 2026\nROUTINE\n\nTo: Riverside Physio Group, Richmond\n\nRe: Mr Daniel Hughes, DOB 04/03/1981\nTel 07700 900 431\n\nThank you for seeing this 45-year-old warehouse supervisor with a six-week history of low back pain radiating to the left leg, consistent with L5 radiculopathy. No red flags on examination. He has been managed with simple analgesia and would benefit from a course of physiotherapy.\n\nHe is covered by Bupa, membership number BUP-48213-77. Authorisation code to follow from the insurer.\n\nKind regards,\nDr R. Mensah`,
  },
  {
    hoursAgo: 1.5,
    status: "review",
    text: `St Helier Orthopaedics\nMr J. Clarke, Consultant Orthopaedic Surgeon\n20 November 2026\nSOON\n\nPatient: Ms Amara Lewis\nDate of birth: 17/09/1994\nTel: 07700 900 287\n\nI would be grateful if you could see Amara for post-operative rehabilitation following anterior cruciate ligament reconstruction of the right knee on 6 November. She is progressing well and is fully weight bearing.\n\nShe is insured with AXA Health, policy number AXA-77120-04, authorisation code AX-559201.\n\nYours sincerely,\nMr J. Clarke FRCS`,
  },
  {
    hoursAgo: 3,
    status: "review",
    text: `Surbiton Health Centre\nDr Kamal Ahmed\n21 November 2026\nROUTINE\n\nRe: Mrs Ruth Okafor, DOB 02/06/1958\nTel 020 8399 4471\n\nThis lady has a three-month history of right shoulder pain with painful arc, likely rotator cuff tendinopathy. X-ray unremarkable. Please assess and treat.\n\nShe will be self-paying.\n\nBest wishes,\nDr K. Ahmed`,
  },
  {
    hoursAgo: 26,
    status: "review",
    text: `Wimbledon Village Surgery\nDr Helen Price\n19 November 2026\nURGENT\n\nPatient: Mr Tomasz Kowalski\nDOB: 11/01/1976\nTel: 07700 900 663\n\nTomasz has an acute episode of neck pain with left arm paraesthesia following a fall from a bicycle 10 days ago. Imaging excluded fracture. Neurology intact. Please see soon.\n\nInsurer: Vitality, membership number VIT-30984-11.\n\nRegards,\nDr H. Price`,
  },
  {
    hoursAgo: 49,
    status: "review",
    text: `Putney Medical Centre\nDr Samuel Osei\n18 November 2026\nROUTINE\n\nRe: Miss Grace Adeyemi, DOB 23/05/2001\nTel 07700 900 512\n\nGrace is a semi-professional netball player with recurrent lateral ankle sprains and a feeling of instability. She would benefit from a balance and strengthening programme.\n\nInsured with Aviva, policy number AVI-61177-02, authorisation code AV-118240.\n\nThank you,\nDr S. Osei`,
  },
  {
    hoursAgo: 120,
    reviewHours: 3.1,
    status: "approved",
    text: `Richmond Green Surgery\nDr Fiona Walsh\n12 November 2026\nROUTINE\n\nRe: Mr Hassan Ali, DOB 30/08/1969\nTel 07700 900 144\n\nHassan has knee osteoarthritis with reduced walking tolerance. Please provide an exercise programme and education.\n\nInsured with Bupa, membership number BUP-55021-63, authorisation code BU-883102.\n\nKind regards,\nDr F. Walsh`,
  },
  {
    hoursAgo: 170,
    reviewHours: 2.4,
    status: "approved",
    text: `Twickenham Park Surgery\nDr Laura Bennett\n10 November 2026\nSOON\n\nPatient: Mrs Sophie Turner\nDate of birth: 14/12/1985\nTel: 07700 900 390\n\nSophie has postnatal pelvic girdle pain. Please assess and treat.\n\nShe will be self-paying.\n\nYours sincerely,\nDr L. Bennett`,
  },
  {
    hoursAgo: 220,
    reviewHours: 4.6,
    status: "rejected",
    text: `Kew Medical Practice\nDr Rachel Mensah, GP\n8 November 2026\nROUTINE\n\nRe: Mr Liam O’Connor, DOB 09/04/1990\nTel 07700 900 775\n\nLiam has plantar heel pain. Please assess.\n\nCovered by WPA, policy number WPA-20114-90.\n\nKind regards,\nDr R. Mensah`,
  },
];

async function seedPatients(orgId: string) {
  const [{ n }] = await db.select({ n: count() }).from(patients).where(eq(patients.orgId, orgId));
  if (n > 0) return;
  const now = Date.now();
  const pRows = Array.from({ length: 200 }, (_, i) => {
    const insured = rand() < 0.55;
    const y = 1950 + Math.floor(rand() * 56);
    return {
      orgId,
      code: `PT-${10200 + i * 7 + 1}`,
      firstName: pick(FIRST),
      lastName: pick(LAST),
      dob: `${String(1 + Math.floor(rand() * 28)).padStart(2, "0")}/${String(1 + Math.floor(rand() * 12)).padStart(2, "0")}/${y}`,
      phone: `07700 900 ${String(100 + i).padStart(3, "0")}`,
      clinic: pick(CLINICS),
      payer: (insured ? "insured" : "self_pay") as "insured" | "self_pay",
      insurer: insured ? pick(INSURERS) : null,
      clinician: pick(CLINICIANS),
      createdAt: new Date(now - (60 + rand() * 200) * DAY),
    };
  });
  const inserted = await db.insert(patients).values(pRows).returning({ id: patients.id, clinic: patients.clinic, clinician: patients.clinician });
  const appts: (typeof appointments.$inferInsert)[] = [];
  for (const p of inserted) {
    const nVisits = 3 + Math.floor(rand() * 9);
    const flaky = rand() < 0.12;
    let t = now - (20 + rand() * 120) * DAY;
    for (let v = 0; v < nVisits; v++) {
      const type = v === 0 ? "assessment" : rand() < 0.12 ? "sports_massage" : rand() < 0.1 ? "online" : "follow_up";
      const future = t > now;
      const r = rand();
      const status = future ? "booked" : flaky && r < 0.35 ? "no_show" : r < 0.04 ? "no_show" : r < 0.1 ? "late_cancel" : r < 0.14 ? "cancelled" : "attended";
      const d = new Date(t);
      d.setUTCHours(8 + Math.floor(rand() * 10), rand() < 0.5 ? 0 : 30, 0, 0);
      appts.push({ orgId, patientId: p.id, clinic: p.clinic, clinician: p.clinician, type, startsAt: d, status, feePence: FEES[type] });
      t += (5 + rand() * 12) * DAY;
    }
  }
  for (let i = 0; i < appts.length; i += 500) await db.insert(appointments).values(appts.slice(i, i + 500));
  console.log(`[seed] ${inserted.length} patients, ${appts.length} appointments`);
}

async function seedEvals(orgId: string) {
  const [{ n }] = await db.select({ n: count() }).from(evalSets).where(eq(evalSets.orgId, orgId));
  if (n > 0) return;
  const docs = await db.select({ id: documents.id, code: documents.code }).from(documents).where(eq(documents.orgId, orgId));
  const byCode = new Map(docs.map((d) => [d.code, d.id]));
  const staffCases: [string, string[]][] = [
    ["What is the late cancellation fee for physio?", ["POL-007"]],
    ["Do insurers cover missed appointment fees?", ["POL-007", "BIL-002"]],
    ["How long are adult treatment notes kept?", ["POL-011", "POL-010"]],
    ["Can patients under 16 attend alone?", ["POL-002", "POL-004"]],
    ["What is the price of an initial assessment?", ["BIL-001"]],
    ["Who signs off a home exercise programme?", ["CLN-003"]],
    ["Is a chaperone available on request?", ["POL-002"]],
    ["Does AXA Health cover sports massage?", ["BIL-002"]],
    ["What should reception do if a caller has chest pain?", ["HB-003", "CLN-002"]],
    ["What are the signs of cauda equina?", ["CLN-002"]],
    ["How many times can a manager waive a cancellation fee?", ["HB-011"]],
    ["How long are package sessions valid?", ["BIL-004", "BIL-001"]],
    ["What is the dress code for clinicians?", ["HB-002"]],
    ["When should a patient be discharged?", ["CLN-004"]],
    ["How do we respond to a subject access request?", ["POL-010", "HB-003"]],
    ["How quickly is a complaint acknowledged?", ["POL-005"]],
    ["Can a patient spread the cost of a package?", ["BIL-003"]],
    ["What needs written consent?", ["POL-012"]],
    ["What time does Twickenham close on Friday?", ["CLI-002"]],
    ["How should couches be cleaned between patients?", ["CLN-005"]],
    ["How do I report sickness absence?", ["HB-011"]],
    ["What outcome measures are recorded at assessment?", ["CLN-001"]],
    ["Is there parking at the Kingston clinic?", []],
    ["What are the bank holiday opening hours?", []],
    ["Do we sell gift vouchers?", []],
  ];
  const widgetCases: [string, string[]][] = [
    ["How much is a first appointment?", ["BIL-001"]],
    ["What should I wear to my appointment?", ["PAT-002"]],
    ["Can I use my Bupa insurance?", ["BIL-002"]],
    ["Do you offer video appointments?", ["PAT-003"]],
    ["What happens if I cancel the day before?", ["POL-007"]],
    ["Can I bring my partner into the room?", ["POL-002"]],
    ["Is the Richmond clinic step-free?", ["CLI-001"]],
    ["Are you open on Saturday mornings?", ["CLI-002"]],
    ["Can I pay for sessions in instalments?", ["BIL-003"]],
    ["How do I complain?", ["POL-005"]],
    ["What should I bring to my first visit?", ["PAT-002", "PAT-001"]],
    ["Do students get a discount?", ["BIL-001"]],
    ["Is there parking at Kingston?", []],
    ["Do you do home visits?", []],
    ["Who signs off home exercise programmes?", []],
  ];
  for (const [name, channel, cases] of [
    ["Staff policies", "staff", staffCases],
    ["Patient widget", "widget", widgetCases],
  ] as const) {
    const [set] = await db.insert(evalSets).values({ orgId, name, channel }).returning();
    await db.insert(evalCases).values(
      cases.map(([question, codes]) => ({
        orgId,
        setId: set.id,
        question,
        expectedDocumentIds: codes.map((c) => byCode.get(c)).filter((x): x is string => !!x),
        expectNotFound: codes.length === 0,
      })),
    );
    await runEvalSet(orgId, set.id, "hybrid");
    await runEvalSet(orgId, set.id, "vector");
  }
  console.log("[seed] evaluation sets created and run");
}

async function seedHistory(orgId: string) {
  // A handful of conversations from people trying the app don't count as history.
  const [{ n }] = await db.select({ n: count() }).from(conversations).where(eq(conversations.orgId, orgId));
  if (n >= 50) return;
  const team = await db
    .select({ id: user.id, name: user.name })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, orgId));
  const cache = new Map<string, Awaited<ReturnType<typeof answerQuestion>>>();
  const answer = async (q: string, patientSafeOnly: boolean) => {
    const key = `${patientSafeOnly}:${q}`;
    if (!cache.has(key)) cache.set(key, await answerQuestion({ orgId, question: q, patientSafeOnly }));
    return cache.get(key)!;
  };
  const now = Date.now();
  const audits: (typeof auditEvents.$inferInsert)[] = [];
  const gapCounts = new Map<string, { q: string; n: number; last: Date }>();

  for (let i = 0; i < 300; i++) {
    // More questions recently and on weekdays.
    const ago = Math.pow(rand(), 1.35) * 60;
    const at = new Date(now - ago * DAY - rand() * 6 * 3600e3);
    if ([0, 6].includes(at.getUTCDay()) && rand() < 0.6) continue;
    const widget = rand() < 0.25;
    const q = widget ? pick(PATIENT_QUESTIONS) : pick(STAFF_QUESTIONS);
    const asker = widget ? null : pick(team);
    const a = await answer(q, widget);
    const [conv] = await db
      .insert(conversations)
      .values({ orgId, userId: asker?.id ?? null, channel: widget ? "widget" : "staff", title: q, createdAt: at })
      .returning({ id: conversations.id });
    await db.insert(messages).values({ orgId, conversationId: conv.id, role: "user", text: q, createdAt: at });
    const [msg] = await db
      .insert(messages)
      .values({
        orgId,
        conversationId: conv.id,
        role: "assistant",
        text: a.text,
        citations: a.citations,
        confidence: a.confidence,
        outcome: a.outcome,
        provider: a.provider,
        latencyMs: 600 + Math.floor(rand() * 900),
        createdAt: new Date(at.getTime() + 1500),
      })
      .returning({ id: messages.id });
    if (a.outcome === "not_found") {
      const topic = gapTopic(q);
      const g = gapCounts.get(topic) ?? { q, n: 0, last: at };
      g.n++;
      if (at > g.last) g.last = at;
      gapCounts.set(topic, g);
    } else if (asker && rand() < 0.4) {
      await db.insert(feedback).values({ orgId, messageId: msg.id, userId: asker.id, helpful: rand() < 0.86, createdAt: new Date(at.getTime() + 60e3) }).onConflictDoNothing();
    }
    audits.push({
      orgId,
      actorId: asker?.id ?? null,
      actorLabel: asker?.name ?? "Patient widget",
      action: a.outcome === "not_found" ? "question.not_found" : "question.answered",
      target: conv.id,
      payload: { sources: a.citations.map((c) => c.title).join(", "), confidence: a.confidence, provider: a.provider },
      createdAt: new Date(at.getTime() + 1500),
    });
  }
  for (const [topic, g] of gapCounts) {
    await db.insert(gaps).values({ orgId, topic, exampleQuestion: g.q, count: g.n, lastAsked: g.last }).onConflictDoNothing();
  }
  for (let i = 0; i < audits.length; i += 200) await db.insert(auditEvents).values(audits.slice(i, i + 200));
  console.log(`[seed] ${audits.length} past questions, ${gapCounts.size} gaps`);
}

async function seedHandoffs(orgId: string) {
  const [{ n }] = await db.select({ n: count() }).from(handoffs).where(eq(handoffs.orgId, orgId));
  if (n > 0) return;
  const team = await db.select({ id: user.id, name: user.name }).from(member).innerJoin(user, eq(user.id, member.userId)).where(eq(member.organizationId, orgId));
  const tom = team.find((t) => t.name.startsWith("Tom"));
  const james = team.find((t) => t.name.startsWith("James"));
  const items = [
    { mins: 4, reason: "urgent_symptom", text: "I had my session this morning and now I have chest pain and feel breathless", bot: "This could be urgent. Please call 999 now, or go to your nearest A&E. I can’t give medical advice here, but I have alerted our team.", provider: "guardrail:urgent_symptom", contact: "07700 900 118", clinic: "Kingston", status: "open", assignee: undefined },
    { mins: 18, reason: "upset_tone", text: "This is ridiculous, I was charged for a session I cancelled", bot: "I’m sorry this has been frustrating. I’ve passed your message to our team and a person will get back to you.", provider: "guardrail:upset_tone", contact: "07700 900 342", clinic: "Richmond", status: "in_progress", assignee: james?.id },
    { mins: 125, reason: "clinical_advice", text: "Should I use ice or heat on my sprained ankle?", bot: "I can’t give medical advice in this chat. A physiotherapist can help: would you like someone from the clinic to contact you?", provider: "guardrail:clinical_advice", contact: "lucy.m@example.co.uk", clinic: "Wimbledon", status: "open", assignee: tom?.id },
    { mins: 60 * 26, reason: "not_found", text: "Do you sell gift vouchers?", bot: "I couldn’t find that in our clinic information. Would you like someone from the team to get back to you?", provider: "builtin", contact: "07700 900 209", clinic: "Putney", status: "open", assignee: undefined },
    { mins: 60 * 50, reason: "requested", text: "Can I change my physio to someone else?", bot: "Thank you. You’re in the queue and a member of our team will contact you, usually within one working hour.", provider: "handoff", contact: "07700 900 455", clinic: "Twickenham", status: "resolved", assignee: james?.id },
  ] as const;
  for (const it of items) {
    const at = new Date(Date.now() - it.mins * 60e3);
    const [conv] = await db.insert(conversations).values({ orgId, channel: "widget", title: it.text, createdAt: at }).returning({ id: conversations.id });
    await db.insert(messages).values([
      { orgId, conversationId: conv.id, role: "user", text: it.text, createdAt: at },
      { orgId, conversationId: conv.id, role: "assistant", text: it.bot, outcome: it.reason === "not_found" ? "not_found" : "guardrail", provider: it.provider, createdAt: new Date(at.getTime() + 1200) },
    ]);
    const [{ c }] = await db.select({ c: count() }).from(handoffs).where(eq(handoffs.orgId, orgId));
    await db.insert(handoffs).values({
      orgId,
      ref: `HO-${String(301 + c).padStart(4, "0")}`,
      conversationId: conv.id,
      reason: it.reason,
      priority: it.reason === "urgent_symptom" || it.reason === "upset_tone" ? "urgent" : "normal",
      summary: it.text,
      clinic: it.clinic,
      contact: it.contact,
      status: it.status,
      assigneeId: it.assignee ?? null,
      notes: it.status === "resolved" ? "James Patel: Called the patient and moved them to Ben Carter from next week." : "",
      createdAt: new Date(at.getTime() + 2000),
    });
  }
  console.log(`[seed] ${items.length} handoffs`);
}

async function seedReferrals(orgId: string) {
  const [{ n }] = await db.select({ n: count() }).from(referrals).where(eq(referrals.orgId, orgId));
  if (n > 0) return;
  const [sarah] = await db.select({ id: user.id }).from(user).where(eq(user.email, "sarah.okafor@riversidephysio.co.uk")).limit(1);
  // Make the Ruth Okafor letter match a patient already on file, to show duplicate detection.
  const [existing] = await db.select({ id: patients.id }).from(patients).where(eq(patients.orgId, orgId)).limit(1);
  if (existing) {
    await db.update(patients).set({ firstName: "Ruth", lastName: "Okafor", dob: "02/06/1958", clinic: "Kingston", payer: "self_pay", insurer: null }).where(eq(patients.id, existing.id));
  }
  let ref = 180;
  for (const r of [...REFERRALS].reverse()) {
    const fields = extractReferralFields(r.text);
    const created = new Date(Date.now() - r.hoursAgo * 3600e3);
    const name = fields.find((f) => f.key === "name")?.value ?? "";
    const dob = normaliseDob(fields.find((f) => f.key === "dob")?.value ?? "");
    const last = name.split(" ").pop() ?? "";
    const dup = existing && last === "Okafor" && dob === "02/06/1958" ? existing.id : null;
    let patientId: string | null = null;
    if (r.status === "approved") {
      const insurer = fields.find((f) => f.key === "insurer")?.value ?? "";
      const [p] = await db
        .insert(patients)
        .values({
          orgId,
          code: `PT-${11800 + ref}`,
          firstName: name.split(" ")[0],
          lastName: last,
          dob,
          phone: fields.find((f) => f.key === "phone")?.value ?? null,
          clinic: "Richmond",
          payer: /self/i.test(insurer) ? "self_pay" : "insured",
          insurer: /self/i.test(insurer) ? null : insurer,
          clinician: "Aisha Rahman",
          createdAt: new Date(created.getTime() + (r.reviewHours ?? 2) * 3600e3),
        })
        .returning({ id: patients.id });
      patientId = p.id;
    }
    await db.insert(referrals).values({
      orgId,
      ref: `REF-2026-${String(ref++).padStart(4, "0")}`,
      fileName: `${name.replace(/\s+/g, "-").toLowerCase() || "referral"}-referral.pdf`,
      scanned: false,
      ocrText: r.text,
      fields,
      status: r.status,
      duplicateOfPatientId: dup,
      reviewerId: r.status === "review" ? null : (sarah?.id ?? null),
      reviewedAt: r.reviewHours ? new Date(created.getTime() + r.reviewHours * 3600e3) : null,
      patientId,
      createdAt: created,
    });
  }
  console.log(`[seed] ${REFERRALS.length} referral letters`);
}

export async function seedActivity(orgId: string) {
  await seedPatients(orgId);
  await seedEvals(orgId);
  await seedHistory(orgId);
  await seedHandoffs(orgId);
  await seedReferrals(orgId);
}
