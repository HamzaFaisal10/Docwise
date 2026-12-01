"use client";

import { useActionState, useState, useTransition } from "react";
import { inviteMember, saveProvider, testProvider, type InviteState, type ProviderState } from "./actions";
import { Button, Card, Field, inputStyles, cx } from "@/components/ui";

export function InviteForm() {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteMember, undefined);
  const [copied, setCopied] = useState(false);
  const full = state?.link && typeof window !== "undefined" ? `${window.location.origin}${state.link}` : state?.link;
  return (
    <form action={action} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[240px] flex-[2] flex-col gap-1.5 text-sm font-medium">
          Work email
          <input name="email" type="email" required placeholder="colleague@clinic.co.uk" className={inputStyles} />
        </label>
        <label className="flex min-w-[140px] flex-1 flex-col gap-1.5 text-sm font-medium">
          Role
          <select name="role" defaultValue="member" className={inputStyles}>
            <option value="member">Staff</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create invite link"}
        </Button>
      </div>
      {state?.error ? <p className="text-sm text-[#C92A2A]">{state.error}</p> : null}
      {full ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-surface px-3 py-2 text-[13px]">
          <span className="min-w-0 flex-1 truncate font-mono">{full}</span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(full);
              setCopied(true);
            }}
            className="rounded-md border border-line bg-white px-2.5 py-1 text-xs"
          >
            {copied ? "Copied" : "Copy link"}
          </button>
          <span className="w-full text-xs text-slate">Send this link to your colleague. It works once and expires in 7 days.</span>
        </div>
      ) : null}
    </form>
  );
}

const OPTIONS = [
  { id: "builtin", title: "Built-in engine", desc: "Answers are composed from the retrieved passages with citations. No key needed, nothing leaves Docwise." },
  { id: "openai_compatible", title: "Your own provider key", desc: "Any OpenAI-compatible endpoint: OpenAI, Groq, OpenRouter, Together." },
  { id: "ollama", title: "Local model (Ollama)", desc: "A model on your own server through Ollama’s OpenAI-compatible API." },
] as const;

export function ProviderForm({ provider, baseUrl, model, hasKey }: { provider: string; baseUrl: string; model: string; hasKey: boolean }) {
  const [choice, setChoice] = useState(provider);
  const [state, action, pending] = useActionState<ProviderState, FormData>(saveProvider, undefined);
  const [test, setTest] = useState<ProviderState>();
  const [testing, start] = useTransition();
  const defaults =
    choice === "ollama"
      ? { baseUrl: baseUrl || "http://localhost:11434/v1", model: model || "llama3.1:8b" }
      : { baseUrl: baseUrl || "https://api.groq.com/openai/v1", model: model || "llama-3.3-70b-versatile" };
  return (
    <form action={action} className="flex flex-col gap-3">
      {OPTIONS.map((o) => (
        <label
          key={o.id}
          className={cx(
            "flex cursor-pointer gap-3 rounded-xl bg-white px-[18px] py-4",
            choice === o.id ? "border-2 border-ink" : "border border-line hover:border-[#BCCCDC]",
          )}
        >
          <input type="radio" name="provider" value={o.id} checked={choice === o.id} onChange={() => setChoice(o.id)} className="mt-1" />
          <span>
            <span className="block text-[15px] font-semibold">{o.title}</span>
            <span className="mt-0.5 block text-[13px] text-slate">{o.desc}</span>
          </span>
        </label>
      ))}
      {choice !== "builtin" ? (
        <Card key={choice} className="grid grid-cols-1 gap-3 p-4 md:grid-cols-3">
          <Field label="Base URL">
            <input name="baseUrl" defaultValue={defaults.baseUrl} className={cx(inputStyles, "font-mono text-xs")} />
          </Field>
          <Field label="Model">
            <input name="model" defaultValue={defaults.model} className={cx(inputStyles, "font-mono text-xs")} />
          </Field>
          <Field label="API key" hint={hasKey ? "A key is saved. Leave blank to keep it." : "Stored encrypted, never shown again."}>
            <input name="apiKey" type="password" autoComplete="off" placeholder={choice === "ollama" ? "Not needed" : "sk-…"} className={inputStyles} />
          </Field>
        </Card>
      ) : null}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={testing}
          onClick={() => start(async () => setTest(await testProvider()))}
        >
          {testing ? "Testing…" : "Test connection"}
        </Button>
      </div>
      {state?.ok ? <p className="text-sm text-[#2B8A3E]">{state.ok}</p> : null}
      {state?.error ? <p className="text-sm text-[#C92A2A]">{state.error}</p> : null}
      {test?.ok ? <p className="text-sm text-[#2B8A3E]">{test.ok}</p> : null}
      {test?.error ? <p className="text-sm text-[#C92A2A]">{test.error}</p> : null}
    </form>
  );
}
