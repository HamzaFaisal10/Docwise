"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { quickSignIn, signIn, type FormState } from "../actions";
import { Logo } from "@/components/logo";
import { Button, Field, Input } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, undefined);
  const [quickPending, startQuick] = useTransition();
  const [quickError, setQuickError] = useState<string>();

  function quick(role: "admin" | "staff") {
    startQuick(async () => {
      const res = await quickSignIn(role);
      if (res?.error) setQuickError(res.error);
    });
  }

  const error = state?.error ?? quickError;

  return (
    <form action={action} className="flex w-full max-w-[400px] flex-col gap-[18px]">
      <Logo />
      <h1 className="mt-4 text-[30px] font-extrabold">Welcome back</h1>
      <p className="text-slate">Log in to your organisation’s workspace.</p>
      <input type="hidden" name="next" value={next} />
      <Field label="Work email">
        <Input type="email" name="email" autoComplete="email" required placeholder="you@clinic.co.uk" />
      </Field>
      <Field label="Password">
        <Input type="password" name="password" autoComplete="current-password" required />
      </Field>
      {error ? (
        <p role="alert" className="rounded-lg bg-[#FFF5F5] px-3 py-2 text-sm text-[#C92A2A]">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="py-3">
        {pending ? "Logging in…" : "Log in"}
      </Button>
      <div className="flex items-center gap-3 text-[13px] text-muted">
        <span className="h-px flex-1 bg-line" />
        Quick sign-in to Riverside Physio Group
        <span className="h-px flex-1 bg-line" />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => quick("admin")}
          disabled={quickPending}
          className="flex flex-col gap-0.5 rounded-[10px] border border-[#BCCCDC] p-3 text-left hover:bg-surface disabled:opacity-60"
        >
          <span className="font-semibold">Continue as admin</span>
          <span className="text-xs text-slate">Sarah Okafor, Clinical Ops</span>
        </button>
        <button
          type="button"
          onClick={() => quick("staff")}
          disabled={quickPending}
          className="flex flex-col gap-0.5 rounded-[10px] border border-[#BCCCDC] p-3 text-left hover:bg-surface disabled:opacity-60"
        >
          <span className="font-semibold">Continue as staff</span>
          <span className="text-xs text-slate">James Patel, reception</span>
        </button>
      </div>
      <p className="text-center text-sm text-slate">
        New to Docwise?{" "}
        <Link href="/signup" className="font-semibold text-rose-text">
          Create an organisation
        </Link>
      </p>
    </form>
  );
}
