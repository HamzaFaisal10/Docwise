import type { Metadata } from "next";
import { LoginForm } from "./login-form";
import { LogoMark } from "@/components/logo";

export const metadata: Metadata = { title: "Log in — Docwise" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="flex min-h-screen flex-wrap bg-white">
      <div className="flex flex-[1_1_520px] items-center justify-center px-8 py-12">
        <LoginForm next={next ?? "/home"} />
      </div>
      <div className="flex flex-[1_1_520px] items-center justify-center bg-ink p-12 text-white">
        <div className="flex max-w-[460px] flex-col gap-5">
          <div className="flex flex-col gap-3 rounded-[14px] border border-ink-3 bg-ink-2 p-5">
            <div className="text-sm text-[#D9E2EC]">Can a patient bring a family member into the treatment room?</div>
            <div className="text-[15px] leading-relaxed">
              Yes. Patients may bring one companion, and chaperones are offered for every appointment on request{" "}
              <span className="rounded-full bg-rose-soft px-1.5 font-mono text-[11px] text-rose-deep">1</span>
            </div>
            <div className="font-mono text-xs text-[#9FB3C8]">[1] Chaperone &amp; Companion Policy · p.1</div>
          </div>
          <div className="flex items-center gap-3">
            <LogoMark tone="rose" size={28} />
            <h2 className="text-[26px] font-bold leading-snug">Every answer points back to the page it came from.</h2>
          </div>
        </div>
      </div>
    </div>
  );
}
