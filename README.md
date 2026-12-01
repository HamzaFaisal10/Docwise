# Docwise

**AI document assistant for clinic groups.** Docwise answers staff and patients from a clinic’s own policies, price lists and protocols, and every answer cites the exact page it came from. When the documents don’t cover a question, it says so and hands off to a person.

**Live:** https://docwise-one.vercel.app · on the login page choose **Continue as admin** or **Continue as staff** to open the Riverside Physio Group workspace (25 documents, 200 patients and 60 days of activity).

## What it does

| Area | What you can try |
| --- | --- |
| **Ask** | Plain-English questions. Answers cite sources as [1] [2]; click a number to see the passage highlighted on its page. Confidence, latency and feedback on every answer. |
| **Knowledge base** | Upload PDF, Word, text or a web page and watch the pipeline run: parsed → chunked → embedded → ready. Patient-safe or staff-only visibility per document. |
| **Patient widget** | One script tag on a clinic website. Answers only from patient-safe documents. Urgent symptoms get 999 guidance and an urgent handoff; clinical questions are never answered. |
| **Inbox** | Handoffs from the widget, and referral letters turned into draft patient records. Every extracted field is boxed on the letter in the same colour. Photos and scans are read with OCR in the browser. |
| **Ask your records** | “Insured patients at Richmond who missed 2+ appointments since September” becomes validated filters, never raw SQL. CSV and PDF export. |
| **Evaluations** | Question sets with known sources. Run them after any change; compare hybrid search against vector-only search. |
| **Analytics & audit** | Questions per day, answer rate, helpful feedback, gaps (questions the documents don’t answer). A redacted audit trail of every action, exportable as CSV. |
| **Settings** | Guardrail rules, team invites and roles (Owner, Admin, Staff), AI provider, plan and usage. |

## How the RAG pipeline works

1. **Parse**: `unpdf` for PDFs (page numbers kept), `mammoth` for Word, a small HTML reader for web pages.
2. **Chunk**: heading-aware, about 240 tokens with 15% overlap, sized so the embedding model reads every chunk in full.
3. **Embed**: `all-MiniLM-L6-v2` (384 dimensions, int8) runs inside the server function through `transformers.js`. No API key; the model files ship with the app. Each chunk is embedded with its document title and section heading.
4. **Retrieve**: pgvector cosine search and Postgres full-text search run side by side, merged with Reciprocal Rank Fusion. Passages that contain instructions aimed at an AI are dropped (prompt-injection guardrail).
5. **Answer**: the built-in engine is extractive: it scores every sentence of the top passages on meaning, key-term coverage and passage relevance, and returns the best ones with their source numbers. An answerability check returns “not found” instead of a guess and records the gap. An OpenAI-compatible key or a local Ollama model can write the answer instead (Settings → AI provider); citations and guardrails stay the same.

Seeded evaluation results: staff set 25/25, patient widget set 14/15 (the miss is a staff-only question, correctly kept from patients but not yet answered with “not found”).

## Stack

Next.js 16 (App Router, server actions) · TypeScript · Tailwind CSS 4 · Postgres on Neon with pgvector · Drizzle ORM · Better Auth (organisations and roles) · transformers.js + ONNX Runtime · unpdf, mammoth, tesseract.js · pdf-lib · Vercel.

Every query that reads tenant data is scoped by organisation in the data-access layer (`src/lib/session.ts`). Emails, phone numbers, dates of birth and policy numbers are redacted before anything reaches the audit log. Customers’ AI provider keys are encrypted with AES-256-GCM.

## Run it locally

No database server needed: locally Docwise runs Postgres in-process with PGlite (pgvector included).

```bash
pnpm install
cp .env.example .env.local   # then set the values below
# DATABASE_URL=pglite://./.pglite
# BETTER_AUTH_SECRET=any-long-random-string
# BETTER_AUTH_URL=http://localhost:3000
# QUICK_SIGNIN_PASSWORD=any-password-for-the-seeded-team
pnpm db:migrate && pnpm db:seed
pnpm dev
```

On Vercel, `pnpm build` runs migrations and the idempotent seed before `next build`, so a fresh database is ready after the first deploy.

## Project layout

```
src/app/(auth)        log in, sign up, invite acceptance
src/app/(workspace)   home, ask, history, kb, inbox, records, evals, analytics, audit, widget builder, settings
src/app/api           document upload and status, referrals, widget, exports
src/app/widget, site  the patient chat and a clinic website it is embedded in
src/lib/rag           parse, chunk, embed, retrieve, answer, ingest
src/lib               guardrails, referrals, records, evals, audit, session
seed/documents        the 25 Riverside Physio Group documents
scripts               migrate, seed
```
