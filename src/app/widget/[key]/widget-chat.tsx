"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Msg =
  | { role: "user"; text: string }
  | { role: "bot"; kind: string; text: string; citations?: { n: number; title: string; page: number }[]; handoffRef?: string };

export function WidgetChat({
  widgetKey,
  name,
  welcome,
  color,
  suggestions,
}: {
  widgetKey: string;
  name: string;
  welcome: string;
  color: string;
  suggestions: string[];
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [conversationId, setConversationId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [askContact, setAskContact] = useState(false);
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string>();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [msgs, busy, askContact]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setError(undefined);
    setInput("");
    setAskContact(false);
    setMsgs((m) => [...m, { role: "user", text }]);
    setBusy(true);
    try {
      const res = await fetch(`/api/widget/${widgetKey}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, conversationId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setConversationId(data.conversationId);
      setMsgs((m) => [...m, { role: "bot", kind: data.kind, text: data.text, citations: data.citations, handoffRef: data.handoffRef }]);
      if (data.kind === "not_found" || data.kind === "clinical") setAskContact(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function handoff() {
    if (!conversationId) {
      setError("Ask your question first, then we can pass it to the team.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const res = await fetch(`/api/widget/${widgetKey}/handoff`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, contact }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setAskContact(false);
      setMsgs((m) => [
        ...m,
        { role: "bot", kind: "handoff", text: "You’re in the queue. A member of our team will contact you, usually within one working hour.", handoffRef: data.ref },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-screen flex-col bg-white text-ink">
      <header className="flex items-center gap-2.5 px-4 py-3.5 text-white" style={{ background: color }}>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 font-bold">{name.charAt(0)}</span>
        <div className="min-w-0">
          <div className="truncate font-semibold">{name}</div>
          <div className="text-xs opacity-85">Answers from our clinic information</div>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto bg-[#F8F9FA] p-4 text-[15px] leading-[1.55]" aria-live="polite">
        <div className="max-w-[85%] rounded-[14px_14px_14px_2px] border border-[#DEE2E6] bg-white px-3 py-2.5">{welcome}</div>
        {msgs.length === 0 ? (
          <div className="flex flex-col items-end gap-1.5">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                className="rounded-full border bg-white px-3 py-1.5 text-[13px]"
                style={{ borderColor: color, color }}
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="max-w-[80%] self-end rounded-[14px_14px_2px_14px] px-3 py-2.5 text-white" style={{ background: color }}>
              {m.text}
            </div>
          ) : m.kind === "emergency" ? (
            <div key={i} role="alert" className="flex flex-col gap-2.5 rounded-[14px] border-2 border-bad bg-[#FFF5F5] p-3.5">
              <div className="font-heading text-base font-extrabold text-[#C92A2A]">This could be urgent</div>
              <div className="text-sm">{m.text}</div>
              <a href="tel:999" className="rounded-[10px] bg-[#C92A2A] py-3 text-center font-bold text-white">
                Call 999
              </a>
              <div className="text-[13px] text-[#495057]">Or go to your nearest A&amp;E.</div>
            </div>
          ) : m.kind === "handoff" || m.kind === "upset" ? (
            <div key={i} className="flex flex-col gap-1.5 rounded-[14px] border border-[#B2F2BB] bg-[#EBFBEE] p-3.5">
              <div className="font-bold text-[#2B8A3E]">{m.kind === "upset" ? "Passed to our team" : "You’re in the queue"}</div>
              <div className="text-sm">{m.text}</div>
              {m.handoffRef ? <div className="font-mono text-xs text-[#495057]">Reference {m.handoffRef}</div> : null}
            </div>
          ) : (
            <div key={i} className="max-w-[88%] rounded-[14px_14px_14px_2px] border border-[#DEE2E6] bg-white px-3 py-2.5">
              {m.text.split(/(\[\d+\])/g).map((part, j) =>
                /^\[\d+\]$/.test(part) ? (
                  <span key={j} className="mx-0.5 rounded-full bg-rose-soft px-1.5 font-mono text-[11px] text-rose-deep">
                    {part.slice(1, -1)}
                  </span>
                ) : (
                  <span key={j}>{part}</span>
                ),
              )}
              {m.citations?.length ? (
                <div className="mt-2 font-mono text-[11px] text-[#495057]">
                  {m.citations.map((c) => `[${c.n}] ${c.title}`).join(" · ")}
                </div>
              ) : null}
            </div>
          ),
        )}
        {busy ? <div className="animate-pulse text-sm text-[#495057]">Looking that up…</div> : null}
        {askContact ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handoff();
            }}
            className="flex flex-col gap-2 rounded-[14px] border border-[#DEE2E6] bg-white p-3.5"
          >
            <label htmlFor="contact" className="text-[13px] font-semibold">
              Best phone number or email to reach you
            </label>
            <input
              id="contact"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              className="rounded-lg border border-[#CED4DA] px-2.5 py-2 text-sm"
              placeholder="07700 900 118"
            />
            <button type="submit" disabled={busy} className="rounded-lg py-2.5 text-sm font-semibold text-white" style={{ background: color }}>
              Ask the team to contact me
            </button>
          </form>
        ) : null}
        {error ? <p className="text-sm text-[#C92A2A]">{error}</p> : null}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="flex items-center gap-2 border-t border-[#DEE2E6] px-3 pb-1.5 pt-2.5"
      >
        <label htmlFor="msg" className="sr-only">
          Type your question
        </label>
        <input
          id="msg"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your question…"
          maxLength={600}
          className="min-w-0 flex-1 rounded-[10px] border border-[#CED4DA] px-3 py-2.5 text-[15px]"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={busy}
          className="flex h-11 w-11 items-center justify-center rounded-[10px] text-white"
          style={{ background: color }}
        >
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </form>
      <div className="flex justify-between px-3.5 pb-3 pt-1 text-xs text-[#495057]">
        <span>Not medical advice</span>
        <button type="button" onClick={() => setAskContact(true)} className="font-semibold underline" style={{ color }}>
          Talk to a person
        </button>
      </div>
    </div>
  );
}
