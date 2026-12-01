"use client";

import { useActionState } from "react";
import { acceptInvite } from "../../actions";
import { Button, Field, Input } from "@/components/ui";

export function AcceptForm({ id, hasAccount }: { id: string; hasAccount: boolean }) {
  const [state, action, pending] = useActionState(acceptInvite.bind(null, id), undefined);
  return (
    <form action={action} className="flex flex-col gap-4">
      {!hasAccount ? (
        <Field label="Your name">
          <Input name="name" required autoComplete="name" />
        </Field>
      ) : null}
      <Field label={hasAccount ? "Your password" : "Choose a password"} hint={hasAccount ? undefined : "At least 8 characters."}>
        <Input name="password" type="password" required minLength={8} autoComplete={hasAccount ? "current-password" : "new-password"} />
      </Field>
      {state?.error ? <p role="alert" className="rounded-lg bg-[#FFF5F5] px-3 py-2 text-sm text-[#C92A2A]">{state.error}</p> : null}
      <Button type="submit" disabled={pending} className="py-3">
        {pending ? "Joining…" : "Join the team"}
      </Button>
    </form>
  );
}
