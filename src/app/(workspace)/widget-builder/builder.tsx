"use client";

import { Check, Copy, ExternalLink, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { saveWidget } from "./actions";
import { Button, Card, Field, PageHeader, buttonStyles, inputStyles } from "@/components/ui";

const SWATCHES = ["#102A43", "#0B4F4A", "#5F3DC4", "#C2255C", "#1864AB"];

type Settings = {
  displayName: string;
  welcome: string;
  brandColor: string;
  suggestedQuestions: string[];
  publicKey: string;
  enabled: boolean;
};

export function WidgetBuilder({ settings, origin }: { settings: Settings; origin: string }) {
  const [s, setS] = useState(settings);
  const [newQ, setNewQ] = useState("");
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const snippet = `<script src="${origin}/widget.js"\n        data-key="${s.publicKey}" data-color="${s.brandColor}" async></script>`;

  function update(patch: Partial<Settings>) {
    setS((x) => ({ ...x, ...patch }));
    setSaved(false);
  }

  return (
    <div className="flex flex-col gap-[18px] px-9 py-7">
      <PageHeader
        title="Patient widget"
        subtitle="Answers only from patient-safe documents · guardrails always on"
        actions={
          <>
            <a href={`/site/${s.publicKey}`} target="_blank" rel="noreferrer" className={buttonStyles.secondary}>
              Preview on a website <ExternalLink size={14} aria-hidden="true" />
            </a>
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  await saveWidget(s);
                  setSaved(true);
                })
              }
            >
              {saved ? "Published" : pending ? "Publishing…" : "Publish changes"}
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_440px] flex-col gap-4">
          <Card className="flex flex-col gap-3.5 p-5">
            <h2 className="text-[15px]">Branding</h2>
            <Field label="Display name">
              <input value={s.displayName} onChange={(e) => update({ displayName: e.target.value })} className={inputStyles} />
            </Field>
            <Field label="Welcome message">
              <input value={s.welcome} onChange={(e) => update({ welcome: e.target.value })} className={inputStyles} />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">Brand colour</legend>
              <div className="flex flex-wrap items-center gap-2.5">
                {SWATCHES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    aria-pressed={s.brandColor === c}
                    onClick={() => update({ brandColor: c })}
                    className="h-9 w-9 rounded-full border-[3px] border-white"
                    style={{ background: c, boxShadow: `0 0 0 2px ${s.brandColor === c ? c : "#D9E2EC"}` }}
                  />
                ))}
                <input
                  type="color"
                  value={s.brandColor}
                  onChange={(e) => update({ brandColor: e.target.value })}
                  aria-label="Custom colour"
                  className="h-9 w-12 cursor-pointer rounded border border-line"
                />
              </div>
            </fieldset>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={s.enabled} onChange={(e) => update({ enabled: e.target.checked })} />
              Widget is live on the website
            </label>
          </Card>
          <Card className="flex flex-col gap-2.5 p-5">
            <h2 className="text-[15px]">Suggested questions</h2>
            {s.suggestedQuestions.map((q, i) => (
              <div key={i} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                <span>{q}</span>
                <button
                  type="button"
                  aria-label={`Remove ${q}`}
                  onClick={() => update({ suggestedQuestions: s.suggestedQuestions.filter((_, j) => j !== i) })}
                  className="text-muted hover:text-[#C92A2A]"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
            {s.suggestedQuestions.length < 5 ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newQ.trim()) return;
                  update({ suggestedQuestions: [...s.suggestedQuestions, newQ.trim()] });
                  setNewQ("");
                }}
                className="flex gap-2"
              >
                <input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Add a question" aria-label="New suggested question" className={inputStyles} />
                <Button type="submit" variant="secondary">
                  Add
                </Button>
              </form>
            ) : null}
          </Card>
          <Card className="flex flex-col gap-2.5 p-5">
            <div className="flex justify-between">
              <h2 className="text-[15px]">Embed code</h2>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(snippet);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1 text-xs hover:bg-surface"
              >
                {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-all rounded-[10px] bg-ink px-4 py-3.5 font-mono text-xs leading-relaxed text-rose-soft">{snippet}</pre>
            <p className="text-xs text-slate">Paste before the closing &lt;/body&gt; tag of the clinic’s website. Publish changes first.</p>
          </Card>
        </div>
        <div className="flex flex-[0_1_390px] flex-col items-center gap-2.5">
          <span className="font-mono text-xs text-slate">LIVE CHAT (uses your published settings)</span>
          <iframe
            key={`${s.publicKey}-${saved}`}
            src={`/widget/${s.publicKey}`}
            title="Patient chat preview"
            className="h-[600px] w-full max-w-[390px] rounded-[18px] border border-line bg-white shadow-[0_20px_40px_-24px_rgba(16,42,67,.45)]"
          />
        </div>
      </div>
    </div>
  );
}
