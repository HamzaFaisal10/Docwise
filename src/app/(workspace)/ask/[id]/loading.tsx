import { LogoMark } from "@/components/logo";

export default function Loading() {
  return (
    <div className="flex min-h-screen flex-wrap">
      <section className="flex min-w-0 flex-[999_1_480px] flex-col border-r border-line bg-white">
        <div className="border-b border-line px-7 py-5">
          <div className="h-5 w-72 animate-pulse rounded bg-line" />
        </div>
        <div className="flex items-center gap-3.5 px-7 py-7 text-sm text-slate">
          <LogoMark tone="rose" size={32} />
          <span className="animate-pulse">Loading the conversation…</span>
        </div>
      </section>
      <aside className="max-w-[480px] flex-[1_1_400px] bg-surface" />
    </div>
  );
}
