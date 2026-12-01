import type { Metadata } from "next";
import { SignupForm } from "./signup-form";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Create your organisation — Docwise" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { step } = await searchParams;
  const orgOnly = step === "organisation";
  return (
    <div className="flex min-h-screen flex-col items-center gap-7 bg-surface px-6 py-12">
      <Logo />
      <ol className="flex flex-wrap justify-center gap-2.5 text-[13px]">
        <li className={`flex items-center gap-2 font-semibold ${orgOnly ? "text-[#2B8A3E]" : ""}`}>
          <span
            className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-xs text-white ${orgOnly ? "bg-ok" : "bg-ink"}`}
          >
            {orgOnly ? "✓" : "1"}
          </span>
          Your account
        </li>
        <li className="text-[#BCCCDC]" aria-hidden="true">
          —
        </li>
        <li className={`flex items-center gap-2 ${orgOnly ? "font-semibold" : "text-muted"}`}>
          <span
            className={`flex h-[22px] w-[22px] items-center justify-center rounded-full text-xs ${orgOnly ? "bg-ink text-white" : "border border-[#BCCCDC]"}`}
          >
            2
          </span>
          Organisation
        </li>
        <li className="text-[#BCCCDC]" aria-hidden="true">
          —
        </li>
        <li className="flex items-center gap-2 text-muted">
          <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full border border-[#BCCCDC] text-xs">3</span>
          Add documents
        </li>
      </ol>
      <SignupForm orgOnly={orgOnly} />
    </div>
  );
}
