import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  vector,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth-schema";

export * from "./auth-schema";

/** Postgres full-text search vector. Filled by a generated column. */
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const orgId = () =>
  text("org_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();

export const EMBEDDING_DIMS = 384;

// ---------------------------------------------------------------- knowledge base

export const collections = pgTable(
  "collections",
  {
    id: id(),
    orgId: orgId(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("collections_org_idx").on(t.orgId)],
);

export const documents = pgTable(
  "documents",
  {
    id: id(),
    orgId: orgId(),
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    code: text("code"), // short reference such as POL-007
    title: text("title").notNull(),
    type: text("type", { enum: ["pdf", "docx", "txt", "url"] }).notNull(),
    visibility: text("visibility", { enum: ["staff", "patient"] }).notNull().default("staff"),
    status: text("status", {
      enum: ["uploaded", "parsed", "chunked", "embedding", "ready", "failed"],
    })
      .notNull()
      .default("uploaded"),
    statusDetail: text("status_detail"),
    pages: integer("pages").notNull().default(0),
    chunkCount: integer("chunk_count").notNull().default(0),
    bytes: integer("bytes").notNull().default(0),
    blobUrl: text("blob_url"),
    sourceUrl: text("source_url"),
    version: text("version"),
    uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("documents_org_idx").on(t.orgId), index("documents_collection_idx").on(t.collectionId)],
);

export const chunks = pgTable(
  "chunks",
  {
    id: id(),
    orgId: orgId(),
    documentId: text("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    ordinal: integer("ordinal").notNull(),
    page: integer("page").notNull(),
    heading: text("heading").notNull().default(""),
    text: text("text").notNull(),
    tokens: integer("tokens").notNull(),
    embedding: vector("embedding", { dimensions: EMBEDDING_DIMS }),
    tsv: tsvector("tsv").generatedAlwaysAs(
      sql`to_tsvector('english', coalesce(heading, '') || ' ' || text)`,
    ),
    citedCount: integer("cited_count").notNull().default(0),
  },
  (t) => [
    index("chunks_org_idx").on(t.orgId),
    index("chunks_document_idx").on(t.documentId),
    index("chunks_embedding_idx").using("hnsw", t.embedding.op("vector_cosine_ops")),
    index("chunks_tsv_idx").using("gin", t.tsv),
  ],
);

// ---------------------------------------------------------------- ask

export type Citation = {
  n: number;
  chunkId: string;
  documentId: string;
  title: string;
  page: number;
  heading: string;
  quote: string;
  score: number;
};

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    orgId: orgId(),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    channel: text("channel", { enum: ["staff", "widget"] }).notNull().default("staff"),
    title: text("title").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("conversations_org_idx").on(t.orgId, t.createdAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    orgId: orgId(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    text: text("text").notNull(),
    citations: jsonb("citations").$type<Citation[]>().notNull().default([]),
    confidence: real("confidence"),
    outcome: text("outcome", { enum: ["answered", "not_found", "guardrail"] }),
    provider: text("provider"),
    latencyMs: integer("latency_ms"),
    createdAt: createdAt(),
  },
  (t) => [index("messages_conversation_idx").on(t.conversationId), index("messages_org_idx").on(t.orgId, t.createdAt)],
);

export const feedback = pgTable(
  "feedback",
  {
    id: id(),
    orgId: orgId(),
    messageId: text("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    helpful: boolean("helpful").notNull(),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("feedback_message_user_idx").on(t.messageId, t.userId)],
);

export const gaps = pgTable(
  "gaps",
  {
    id: id(),
    orgId: orgId(),
    topic: text("topic").notNull(),
    exampleQuestion: text("example_question").notNull(),
    count: integer("count").notNull().default(1),
    lastAsked: timestamp("last_asked", { withTimezone: true }).defaultNow().notNull(),
    resolved: boolean("resolved").notNull().default(false),
  },
  (t) => [uniqueIndex("gaps_org_topic_idx").on(t.orgId, t.topic)],
);

// ---------------------------------------------------------------- patient widget & guardrails

export const widgetSettings = pgTable("widget_settings", {
  orgId: text("org_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull(),
  welcome: text("welcome").notNull(),
  brandColor: text("brand_color").notNull().default("#102A43"),
  suggestedQuestions: jsonb("suggested_questions").$type<string[]>().notNull().default([]),
  publicKey: text("public_key").notNull().unique(),
  enabled: boolean("enabled").notNull().default(true),
});

export const guardrailRules = pgTable(
  "guardrail_rules",
  {
    id: id(),
    orgId: orgId(),
    kind: text("kind", { enum: ["clinical_advice", "urgent_symptom", "upset_tone", "prompt_injection"] }).notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    terms: jsonb("terms").$type<string[]>().notNull().default([]),
    enabled: boolean("enabled").notNull().default(true),
  },
  (t) => [uniqueIndex("guardrail_org_kind_idx").on(t.orgId, t.kind)],
);

export const handoffs = pgTable(
  "handoffs",
  {
    id: id(),
    orgId: orgId(),
    ref: text("ref").notNull(),
    conversationId: text("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
    reason: text("reason", { enum: ["urgent_symptom", "clinical_advice", "upset_tone", "requested", "not_found"] }).notNull(),
    priority: text("priority", { enum: ["urgent", "normal"] }).notNull().default("normal"),
    summary: text("summary").notNull(),
    clinic: text("clinic"),
    contact: text("contact"),
    status: text("status", { enum: ["open", "in_progress", "resolved"] }).notNull().default("open"),
    assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
    notes: text("notes").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("handoffs_org_idx").on(t.orgId, t.status)],
);

// ---------------------------------------------------------------- referrals & records (synthetic)

export type ReferralField = {
  key: string;
  label: string;
  value: string;
  confidence: number;
  /** Character span in the extracted text this value came from. */
  span: [number, number] | null;
  page: number;
};

export const referrals = pgTable(
  "referrals",
  {
    id: id(),
    orgId: orgId(),
    ref: text("ref").notNull(),
    fileName: text("file_name").notNull(),
    blobUrl: text("blob_url"),
    scanned: boolean("scanned").notNull().default(false),
    ocrText: text("ocr_text").notNull().default(""),
    fields: jsonb("fields").$type<ReferralField[]>().notNull().default([]),
    status: text("status", { enum: ["processing", "review", "approved", "rejected"] }).notNull().default("review"),
    duplicateOfPatientId: text("duplicate_of_patient_id"),
    reviewerId: text("reviewer_id").references(() => user.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    patientId: text("patient_id"),
    createdAt: createdAt(),
  },
  (t) => [index("referrals_org_idx").on(t.orgId, t.status)],
);

export const patients = pgTable(
  "patients",
  {
    id: id(),
    orgId: orgId(),
    code: text("code").notNull(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    dob: text("dob").notNull(),
    phone: text("phone"),
    clinic: text("clinic").notNull(),
    payer: text("payer", { enum: ["self_pay", "insured"] }).notNull(),
    insurer: text("insurer"),
    clinician: text("clinician").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("patients_org_idx").on(t.orgId), uniqueIndex("patients_org_code_idx").on(t.orgId, t.code)],
);

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    orgId: orgId(),
    patientId: text("patient_id")
      .notNull()
      .references(() => patients.id, { onDelete: "cascade" }),
    clinic: text("clinic").notNull(),
    clinician: text("clinician").notNull(),
    type: text("type", { enum: ["assessment", "follow_up", "sports_massage", "online"] }).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    status: text("status", { enum: ["booked", "attended", "late_cancel", "no_show", "cancelled"] }).notNull(),
    feePence: integer("fee_pence").notNull(),
  },
  (t) => [index("appointments_org_idx").on(t.orgId, t.startsAt), index("appointments_patient_idx").on(t.patientId)],
);

// ---------------------------------------------------------------- evaluations

export const evalSets = pgTable("eval_sets", {
  id: id(),
  orgId: orgId(),
  name: text("name").notNull(),
  channel: text("channel", { enum: ["staff", "widget"] }).notNull().default("staff"),
  createdAt: createdAt(),
});

export const evalCases = pgTable(
  "eval_cases",
  {
    id: id(),
    orgId: orgId(),
    setId: text("set_id")
      .notNull()
      .references(() => evalSets.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    expectedDocumentIds: jsonb("expected_document_ids").$type<string[]>().notNull().default([]),
    expectNotFound: boolean("expect_not_found").notNull().default(false),
  },
  (t) => [index("eval_cases_set_idx").on(t.setId)],
);

export const evalRuns = pgTable(
  "eval_runs",
  {
    id: id(),
    orgId: orgId(),
    setId: text("set_id")
      .notNull()
      .references(() => evalSets.id, { onDelete: "cascade" }),
    mode: text("mode", { enum: ["hybrid", "vector"] }).notNull(),
    total: integer("total").notNull(),
    passed: integer("passed").notNull(),
    hitRate: real("hit_rate").notNull(),
    provider: text("provider").notNull(),
    durationMs: integer("duration_ms").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("eval_runs_set_idx").on(t.setId, t.createdAt)],
);

export const evalResults = pgTable("eval_results", {
  id: id(),
  orgId: orgId(),
  runId: text("run_id")
    .notNull()
    .references(() => evalRuns.id, { onDelete: "cascade" }),
  caseId: text("case_id")
    .notNull()
    .references(() => evalCases.id, { onDelete: "cascade" }),
  passed: boolean("passed").notNull(),
  rank: integer("rank"), // rank of the first expected document in retrieval, null if missing
  retrievedDocumentIds: jsonb("retrieved_document_ids").$type<string[]>().notNull().default([]),
});

// ---------------------------------------------------------------- audit & settings

export const auditEvents = pgTable(
  "audit_events",
  {
    id: id(),
    orgId: orgId(),
    actorId: text("actor_id"),
    actorLabel: text("actor_label").notNull(),
    action: text("action").notNull(),
    target: text("target").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("audit_org_idx").on(t.orgId, t.createdAt)],
);

export const aiSettings = pgTable("ai_settings", {
  orgId: text("org_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  provider: text("provider", { enum: ["builtin", "openai_compatible", "ollama"] }).notNull().default("builtin"),
  baseUrl: text("base_url"),
  model: text("model"),
  encryptedKey: text("encrypted_key"),
  retentionMonths: integer("retention_months").notNull().default(12),
});

export const billing = pgTable("billing", {
  orgId: text("org_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  plan: text("plan", { enum: ["starter", "clinic", "group"] }).notNull().default("starter"),
  stripeCustomerId: text("stripe_customer_id"),
  renewsAt: timestamp("renews_at", { withTimezone: true }),
});
