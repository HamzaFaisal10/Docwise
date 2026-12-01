import { eq } from "drizzle-orm";
import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/db/client";
import { organization, widgetSettings } from "@/db/schema";
import { Logo } from "@/components/logo";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Docwise — AI document assistant for clinic groups",
  description:
    "Answers from your own policies, every one with a source. A staff assistant, a patient website chat and referral intake for clinic groups.",
};

async function liveWidgetKey() {
  try {
    const [w] = await db
      .select({ key: widgetSettings.publicKey })
      .from(widgetSettings)
      .innerJoin(organization, eq(organization.id, widgetSettings.orgId))
      .where(eq(organization.slug, "riverside-physio"))
      .limit(1);
    return w?.key ?? null;
  } catch {
    return null;
  }
}

const Pill = ({ n }: { n: number }) => (
  <span className="mx-0.5 rounded-full bg-rose-soft px-1.5 align-[2px] font-mono text-[11px] text-rose-deep">{n}</span>
);

export default async function Landing() {
  const key = await liveWidgetKey();
  return (
    <div className="bg-white">
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-8 py-[22px]">
        <Logo />
        <nav className="flex flex-wrap gap-7 text-[15px]">
          <a href="#how" className="hover:text-rose-text">How it works</a>
          <a href="#product" className="hover:text-rose-text">Product</a>
          <a href="#security" className="hover:text-rose-text">Security</a>
          <a href="#pricing" className="hover:text-rose-text">Pricing</a>
        </nav>
        <div className="flex gap-2.5">
          <Link href="/login" className="px-4 py-2.5 font-medium hover:text-rose-text">Log in</Link>
          <Link href="/signup" className="rounded-lg bg-ink px-[18px] py-2.5 font-semibold text-white hover:bg-ink-2">Start free</Link>
        </div>
      </header>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-14 px-8 py-[72px]">
          <div className="flex flex-[1_1_420px] flex-col gap-[22px]">
            <span className="self-start rounded-full bg-rose-soft px-3 py-1.5 text-[13px] font-semibold text-rose-deep">AI document assistant for clinic groups</span>
            <h1 className="text-[44px] font-extrabold leading-[1.08] tracking-tight md:text-[54px]">Answers from your own policies. Every one with a source.</h1>
            <p className="text-lg leading-relaxed text-slate">
              Docwise reads your SOPs, billing rules and patient guides, then answers staff and patients with numbered citations to the exact page. When it isn’t sure, it says so and hands off to your team.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/login" className="rounded-[10px] bg-ink px-[22px] py-3.5 font-semibold text-white hover:bg-ink-2">Try the live workspace</Link>
              {key ? (
                <Link href={`/site/${key}`} className="rounded-[10px] border border-[#BCCCDC] bg-white px-[22px] py-3.5 font-semibold hover:bg-line-soft">
                  Chat as a patient
                </Link>
              ) : null}
            </div>
            <p className="text-[13px] text-muted">One-click sign-in to the Riverside Physio Group workspace · 25 policies already indexed</p>
          </div>
          <div className="flex-[1_1_520px] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_48px_-24px_rgba(16,42,67,.25)]">
            <div className="flex gap-1.5 border-b border-line px-3.5 py-3">
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
            </div>
            <div className="flex flex-wrap">
              <div className="flex flex-[1_1_280px] flex-col gap-3.5 p-5">
                <div className="max-w-[85%] self-end rounded-[12px_12px_2px_12px] bg-ink px-3.5 py-2.5 text-sm text-white">What’s our late cancellation fee for physio?</div>
                <div className="text-sm leading-relaxed">
                  Appointments cancelled with less than 24 hours’ notice are charged at <b>50% of the standard session fee</b>
                  <Pill n={1} />. Late cancellation fees are not covered by insurers
                  <Pill n={2} />.
                </div>
                <div className="flex items-center gap-2 text-xs text-slate">
                  <span className="rounded-full bg-[#EBFBEE] px-2 py-0.5 font-semibold text-[#2B8A3E]">High confidence</span>2 sources
                </div>
              </div>
              <div className="flex flex-[1_1_200px] flex-col gap-2 border-l border-line bg-surface p-4 text-[11px] text-slate">
                <div className="font-mono">[1] Cancellation Policy · p.2</div>
                <div className="rounded-md border border-line bg-white p-2.5 leading-normal">
                  … less than 24 hours’ notice <mark className="bg-rose-soft text-ink">will be charged at 50% of the standard session fee</mark> …
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how" className="mx-auto flex max-w-[1200px] flex-col gap-9 px-8 py-20">
        <h2 className="text-4xl font-extrabold">How it works</h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            ["01 · UPLOAD", "Add your documents", "PDF, Word, text or a web page. Docwise reads every page, splits it by heading and indexes it for search in seconds."],
            ["02 · ASK", "Ask in plain English", "Meaning-based and keyword search run together. Every sentence of the answer cites its source; click it to see the page."],
            ["03 · TRUST", "Measure and improve", "Evaluation sets check answers after every change. Gaps show the questions your documents don’t cover yet."],
          ].map(([k, t, d]) => (
            <div key={k} className="flex flex-col gap-2.5 rounded-[14px] border border-line p-6">
              <span className="font-mono text-[13px] text-rose-text">{k}</span>
              <h3 className="text-xl">{t}</h3>
              <p className="text-[15px] leading-relaxed text-slate">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="product" className="bg-ink text-white">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-9 px-8 py-20">
          <h2 className="text-4xl font-extrabold">One assistant, three jobs</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              ["Staff assistant", "Policies, billing and protocols answered with sources, in one workspace for every clinic."],
              ["Patient website chat", "Uses only documents you mark patient-safe. Clinical or urgent questions go straight to a person."],
              ["Referral intake", "Referral letters become draft patient records, every field linked to where it was found. Your team approves."],
            ].map(([t, d]) => (
              <div key={t} className="flex flex-col gap-2.5 rounded-[14px] bg-ink-2 p-6">
                <h3 className="text-[19px]">{t}</h3>
                <p className="text-[15px] leading-relaxed text-[#D9E2EC]">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="security" className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-12 px-8 py-20">
        <div className="flex flex-[1_1_360px] flex-col gap-3.5">
          <h2 className="text-4xl font-extrabold">Built for clinical data</h2>
          <p className="leading-relaxed text-slate">
            Each organisation’s data is isolated. Personal details are redacted from logs. Choose where the AI runs: the built-in engine, your own provider key, or a model on your own server.
          </p>
        </div>
        <div className="grid flex-[1_1_520px] grid-cols-1 gap-3.5 sm:grid-cols-2">
          {[
            ["Tenant isolation", "Every query scoped to your organisation"],
            ["Full audit trail", "Who asked what, with sources, exportable"],
            ["PII redaction", "Emails, phone numbers and dates of birth masked in logs"],
            ["Guardrails", "No diagnosis or dosing advice, urgent symptoms escalated"],
          ].map(([t, d]) => (
            <div key={t} className="rounded-xl border border-line p-[18px]">
              <div className="font-semibold">{t}</div>
              <div className="mt-1 text-sm text-slate">{d}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-9 px-8 py-20">
          <h2 className="text-center text-4xl font-extrabold">Simple plans per organisation</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {[
              { name: "Starter", price: "£49", items: ["1 clinic · 5 staff", "50 documents", "Staff assistant"], cta: "Start free", hi: false },
              { name: "Clinic", price: "£149", items: ["Up to 5 clinics · 25 staff", "Patient widget and referral intake", "Evaluations and analytics"], cta: "Start free", hi: true },
              { name: "Group", price: "£399", items: ["Unlimited clinics", "Your own AI provider or local model", "Priority support"], cta: "Start free", hi: false },
            ].map((p) => (
              <div key={p.name} className={`flex flex-col gap-3.5 rounded-2xl bg-white p-7 ${p.hi ? "border-2 border-ink" : "border border-line"}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-xl">{p.name}</h3>
                  {p.hi ? <span className="rounded-full bg-rose-soft px-2.5 py-1 text-xs font-semibold text-rose-deep">Most chosen</span> : null}
                </div>
                <div className="font-heading text-4xl font-extrabold">
                  {p.price}
                  <span className="text-[15px] font-medium text-muted">/month</span>
                </div>
                <ul className="flex flex-col gap-2 text-sm text-slate">
                  {p.items.map((i) => (
                    <li key={i} className="flex gap-2">
                      <Check size={16} className="mt-0.5 flex-none text-ok" aria-hidden="true" />
                      {i}
                    </li>
                  ))}
                </ul>
                <Link href="/signup" className={`mt-auto rounded-[10px] py-3 text-center font-semibold ${p.hi ? "bg-ink text-white hover:bg-ink-2" : "border border-[#BCCCDC] hover:bg-surface"}`}>
                  {p.cta}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-3 px-8 py-8 text-sm text-muted">
        <span>© 2026 Docwise</span>
        <span className="flex gap-5">
          <a href="#security" className="hover:text-ink">Security</a>
          <Link href="/login" className="hover:text-ink">Log in</Link>
        </span>
      </footer>
    </div>
  );
}
