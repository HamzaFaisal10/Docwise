"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

export function RunButton({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      {pending ? `Running ${count} cases…` : "Run all"}
    </Button>
  );
}
