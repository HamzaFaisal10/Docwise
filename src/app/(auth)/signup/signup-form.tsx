"use client";

import Link from "next/link";
import { useActionState } from "react";
import { createOrganisation, signUp, type FormState } from "../actions";
import { Button, Field, Input } from "@/components/ui";

export function SignupForm({ orgOnly }: { orgOnly: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(orgOnly ? createOrganisation : signUp, undefined);

  return (
    <form
      action={action}
      className="flex w-full max-w-[560px] flex-col gap-[18px] rounded-2xl border border-line bg-white p-8"
    >
      <h1 className="text-[26px] font-extrabold">{orgOnly ? "Create your organisation" : "Start with Docwise"}</h1>
      <p className="text-[15px] text-slate">
        Your documents, team and patient widget live inside your organisation. Data is never shared between
        organisations.
      </p>
      {!orgOnly ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Your name">
            <Input name="name" autoComplete="name" required placeholder="Priya Shah" />
          </Field>
          <Field label="Work email">
            <Input name="email" type="email" autoComplete="email" required placeholder="you@clinic.co.uk" />
          </Field>
        </div>
      ) : null}
      {!orgOnly ? (
        <Field label="Password" hint="At least 8 characters.">
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
      ) : null}
      <Field label="Organisation name">
        <Input name="orgName" required placeholder="Northside Dental Group" />
      </Field>
      {state?.error ? (
        <p role="alert" className="rounded-lg bg-[#FFF5F5] px-3 py-2 text-sm text-[#C92A2A]">
          {state.error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending} className="py-3">
        {pending ? "Creating…" : "Create organisation"}
      </Button>
      <p className="text-center text-[13px] text-muted">
        Already have a workspace?{" "}
        <Link href="/login" className="font-semibold text-rose-text">
          Log in
        </Link>
      </p>
    </form>
  );
}
