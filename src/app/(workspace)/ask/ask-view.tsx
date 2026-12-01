"use client";

import { ArrowRight, Check, Copy, FileText, ThumbsDown, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { Fragment, useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { ask, giveFeedback, type AskState } from "./actions";
import type { SourcePage, Turn } from "./data";
import { LogoMark } from "@/components/logo";
import { Chip, cx } from "@/components/ui";

type Props = {
  conversationId?: string;
  title: string;
  turns: Turn[];
  sources: Record<string, SourcePage>;
  related: string[];
  starters: string[];
  initialQuestion?: string;
};

export function AskView({ conversationId, title, turns, sources, related, starters, initialQuestion }: Props) {
  const lastAssistant = [...turns].reverse().find((t) => t.role === "assistant");
  const [active, setActive] = useState<{ turnId: string; n: number } | null>(
    lastAssistant?.citations[0] ? { turnId: lastAssistant.id, n: 1 } : null,
  );
  const [state, action, isPending] = useActionState<AskState, FormData>(ask, undefined);
  const [pendingQ, setPendingQ] = useState<string>("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [turns.length]);

  const activeTurn = turns.find((t) => t.id === active?.turnId);
  const activeCitation = activeTurn?.citations.find((c) => c.n === active?.n);
  const activeSource = activeCitation ? sources[activeCitation.chunkId] : undefined;

  return (
    <div className="flex min-h-screen flex-wrap">
      <section className="flex min-w-0 flex-[999_1_480px] flex-col border-r border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-7 py-4">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold">{title}</h1>
            <p className="mt-0.5 text-xs text-slate">Searching every ready document in your knowledge base</p>
          </div>
          <div className="flex gap-2">
            <Link href="/history" className="rounded-lg border border-line px-3 py-2 text-[13px] hover:bg-surface">
              History
            </Link>
            <Link href="/ask" className="rounded-lg bg-ink px-3 py-2 text-[13px] font-semibold text-white hover:bg-ink-2">
              New question
            </Link>
          </div>
        </div>

        <div className="flex max-w-[800px] flex-1 flex-col gap-6 px-7 py-7">
          {turns.length === 0 ? (
            <div className="flex flex-col gap-4">
              <h2 className="text-xl">What do you need to know?</h2>
              <p className="text-sm text-slate">
                Ask in plain English. Every answer comes from your own documents, with numbered sources you can open.
              </p>
              <div className="flex flex-wrap gap-2">
                {starters.map((s) => (
                  <StarterChip key={s} question={s} conversationId={conversationId} action={action} onAsk={setPendingQ} />
                ))}
              </div>
            </div>
          ) : null}

          {turns.map((t) =>
            t.role === "user" ? (
              <div
                key={t.id}
                className="max-w-[75%] self-end rounded-[14px_14px_2px_14px] bg-ink px-4 py-3 text-[15px] text-white"
              >
                {t.text}
              </div>
            ) : (
              <AnswerBlock
                key={t.id}
                turn={t}
                activeN={active?.turnId === t.id ? active.n : null}
                onCite={(n) => setActive({ turnId: t.id, n })}
              />
            ),
          )}
          {isPending ? <PendingQuestion question={pendingQ} /> : null}

          {turns.length > 0 && related.length > 0 ? (
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-slate">Related sections</span>
              <div className="flex flex-wrap gap-2">
                {related.map((r) => (
                  <StarterChip key={r} question={r} conversationId={conversationId} action={action} onAsk={setPendingQ} />
                ))}
              </div>
            </div>
          ) : null}
          <div ref={bottomRef} />
        </div>

        <form
          action={action}
          onSubmit={(e) => setPendingQ(String(new FormData(e.currentTarget).get("question") ?? ""))}
          className="sticky bottom-0 border-t border-line bg-white px-7 py-4"
        >
          {conversationId ? <input type="hidden" name="conversationId" value={conversationId} /> : null}
          <QuestionInput initial={initialQuestion} followUp={turns.length > 0} />
          {state?.error ? <p className="mt-2 text-sm text-[#C92A2A]">{state.error}</p> : null}
        </form>
      </section>

      <aside className="flex min-w-0 max-w-[480px] flex-[1_1_400px] flex-col bg-surface">
        <CitationPanel
          turn={activeTurn}
          activeN={active?.n ?? null}
          source={activeSource}
          onPick={(n) => activeTurn && setActive({ turnId: activeTurn.id, n })}
        />
      </aside>
    </div>
  );
}

function StarterChip({
  question,
  conversationId,
  action,
  onAsk,
}: {
  question: string;
  conversationId?: string;
  action: (f: FormData) => void;
  onAsk: (q: string) => void;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(() => {
          onAsk(question);
          const f = new FormData();
          f.set("question", question);
          if (conversationId) f.set("conversationId", conversationId);
          action(f);
        })
      }
      className="rounded-full border border-line px-3 py-1.5 text-left text-[13px] hover:border-[#BCCCDC] hover:bg-surface disabled:opacity-60"
    >
      {question}
    </button>
  );
}

function QuestionInput({ initial, followUp }: { initial?: string; followUp: boolean }) {
  const { pending } = useFormStatus();
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[#BCCCDC] py-2.5 pl-4 pr-2.5 focus-within:border-ink">
      <label htmlFor="question" className="sr-only">
        Ask a question
      </label>
      <input
        id="question"
        name="question"
        defaultValue={initial}
        autoFocus
        autoComplete="off"
        maxLength={1000}
        placeholder={followUp ? "Ask a follow-up…" : "Ask about your policies, billing or protocols…"}
        className="min-w-0 flex-1 border-0 text-[15px] outline-none"
        disabled={pending}
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={pending}
        className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-text text-white hover:bg-rose-deep disabled:opacity-60"
      >
        <ArrowRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function PendingQuestion({ question: q }: { question: string }) {
  return (
    <>
      {q ? (
        <div className="max-w-[75%] self-end rounded-[14px_14px_2px_14px] bg-ink px-4 py-3 text-[15px] text-white">
          {q}
        </div>
      ) : null}
      <div className="flex items-center gap-3.5 text-sm text-slate">
        <LogoMark tone="rose" size={32} />
        <span className="animate-pulse">Searching your documents…</span>
      </div>
    </>
  );
}

function AnswerBlock({ turn, activeN, onCite }: { turn: Turn; activeN: number | null; onCite: (n: number) => void }) {
  const [copied, setCopied] = useState(false);
  const [helpful, setHelpful] = useState(turn.helpful);
  const parts = useMemo(() => turn.text.split(/(\[\d+\])/g), [turn.text]);
  const plain = turn.text.replace(/\s*\[\d+\]/g, "");
  const notFound = turn.outcome === "not_found";
  const conf = turn.confidence ?? 0;
  const confTone = conf >= 0.75 ? "green" : conf >= 0.55 ? "amber" : "grey";
  const confLabel = conf >= 0.75 ? "High confidence" : conf >= 0.55 ? "Medium confidence" : "Low confidence";

  return (
    <div className="flex gap-3.5">
      <LogoMark tone="rose" size={32} />
      <div className="flex min-w-0 flex-col gap-3.5 text-[15px] leading-[1.7]">
        {notFound ? (
          <div className="rounded-xl border border-[#FFD8A8] bg-[#FFF9F0] px-4 py-3">
            <p className="font-semibold text-[#B35C00]">Not found in your documents</p>
            <p className="text-sm text-ink-3">{turn.text}</p>
          </div>
        ) : (
          <p>
            {parts.map((part, i) => {
              const m = part.match(/^\[(\d+)\]$/);
              if (!m) return <Fragment key={i}>{part}</Fragment>;
              const n = Number(m[1]);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => onCite(n)}
                  aria-label={`Open source ${n}`}
                  className={cx(
                    "mx-0.5 rounded-full px-[7px] align-[2px] font-mono text-[11px] font-semibold",
                    activeN === n ? "bg-rose text-white" : "bg-rose-soft text-rose-deep hover:bg-[#FCC2D7]",
                  )}
                >
                  {n}
                </button>
              );
            })}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!notFound ? <Chip tone={confTone}>{`${confLabel} · ${conf.toFixed(2)}`}</Chip> : null}
          <span className="text-slate">
            {notFound ? "Added to gaps" : `${turn.citations.length} source${turn.citations.length === 1 ? "" : "s"}`} ·{" "}
            {turn.provider === "builtin" ? "built-in engine" : turn.provider} · {((turn.latencyMs ?? 0) / 1000).toFixed(1)} s
          </span>
          <span className="flex-1" />
          {!notFound ? (
            <>
              <button
                type="button"
                aria-label="Helpful"
                aria-pressed={helpful === true}
                onClick={() => {
                  setHelpful(true);
                  void giveFeedback(turn.id, true);
                }}
                className={cx("rounded-lg border p-1.5", helpful === true ? "border-ok bg-[#EBFBEE] text-[#2B8A3E]" : "border-line text-slate hover:bg-surface")}
              >
                <ThumbsUp size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Not helpful"
                aria-pressed={helpful === false}
                onClick={() => {
                  setHelpful(false);
                  void giveFeedback(turn.id, false);
                }}
                className={cx("rounded-lg border p-1.5", helpful === false ? "border-bad bg-[#FFF5F5] text-[#C92A2A]" : "border-line text-slate hover:bg-surface")}
              >
                <ThumbsDown size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(plain);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-slate hover:bg-surface"
              >
                {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CitationPanel({
  turn,
  activeN,
  source,
  onPick,
}: {
  turn?: Turn;
  activeN: number | null;
  source?: SourcePage;
  onPick: (n: number) => void;
}) {
  if (!turn || turn.citations.length === 0 || !source) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center text-sm text-slate">
        <FileText size={28} className="text-muted" aria-hidden="true" />
        <p>Sources appear here. Click a number in an answer to see the exact passage on its page.</p>
      </div>
    );
  }
  return (
    <>
      <div className="flex flex-wrap gap-1.5 border-b border-line px-5 py-4">
        {turn.citations.map((c) => (
          <button
            key={c.n}
            type="button"
            onClick={() => onPick(c.n)}
            className={cx(
              "max-w-[200px] truncate rounded-lg border px-2.5 py-1.5 text-xs",
              activeN === c.n ? "border-ink bg-ink text-white" : "border-line bg-white text-ink-3 hover:border-[#BCCCDC]",
            )}
          >
            [{c.n}] {c.title}
          </button>
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-3.5 px-5 py-5">
        <div className="flex items-start justify-between gap-2.5">
          <div>
            <div className="text-[15px] font-semibold">{source.title}</div>
            <div className="mt-1 font-mono text-xs text-slate">
              {[source.code, source.version, `page ${source.page} of ${source.pages}`].filter(Boolean).join(" · ")}
            </div>
          </div>
          <Link
            href={`/kb/doc/${source.documentId}?page=${source.page}`}
            className="whitespace-nowrap text-xs font-semibold text-rose-text"
          >
            Open document →
          </Link>
        </div>
        <article className="flex flex-col gap-3 rounded-[10px] border border-line bg-white px-6 py-6 text-[13px] leading-[1.65] text-ink-3 shadow-[0_8px_20px_-14px_rgba(16,42,67,.3)]">
          {source.blocks.map((b) => (
            <div key={b.id} className="flex flex-col gap-1">
              {b.heading ? (
                <div className="font-heading text-sm font-bold text-ink">{b.heading.replace(/^#+\s*/, "")}</div>
              ) : null}
              <p>{b.cited ? <Highlighted text={b.text} quote={source.quote} /> : b.text}</p>
            </div>
          ))}
        </article>
        <div className="font-mono text-[11px] text-slate">
          chunk #{String(source.chunkOrdinal).padStart(4, "0")} · p.{source.page} · vector + keyword search
        </div>
      </div>
    </>
  );
}

function Highlighted({ text, quote }: { text: string; quote: string }) {
  const q = quote.replace(/[.!?]$/, "").trim();
  const i = q ? text.indexOf(q) : -1;
  if (i < 0) return <span className="rounded bg-rose-soft text-ink">{text}</span>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-rose-soft px-0.5 text-ink">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}
