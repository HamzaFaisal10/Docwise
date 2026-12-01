import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Script from "next/script";
import { widgetByKey } from "@/lib/widget";

export const metadata: Metadata = { title: "Website preview with patient chat" };

/** A clinic website with the patient chat installed, exactly as a clinic would embed it. */
export default async function SitePreview({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const w = await widgetByKey(key);
  if (!w) notFound();
  return (
    <div className="min-h-screen bg-white text-[#212529]">
      <div className="bg-[#0B4F4A] text-white">
        <header className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-3 px-8 py-[18px]">
          <span className="text-[19px] font-bold uppercase tracking-wide">{w.displayName}</span>
          <nav className="flex flex-wrap gap-6 text-[15px]">
            <span>Treatments</span>
            <span>Clinics</span>
            <span>Prices</span>
            <span>Insurance</span>
            <span className="rounded-md bg-white px-3.5 py-1.5 font-semibold text-[#0B4F4A]">Book online</span>
          </nav>
        </header>
        <section className="mx-auto flex max-w-[1180px] flex-col gap-5 px-8 pb-28 pt-20">
          <h1 className="max-w-[640px] text-5xl font-extrabold leading-tight">Physiotherapy across five south-west London clinics</h1>
          <p className="max-w-[560px] text-lg leading-relaxed text-[#D3F9D8]">
            Sports injuries, back and neck pain, post-surgery rehab. Self-pay and all major insurers.
          </p>
        </section>
      </div>
      <section className="mx-auto grid max-w-[1180px] grid-cols-1 gap-5 px-8 py-14 md:grid-cols-3">
        {[
          ["Back & neck pain", "Assessment, hands-on treatment and a home exercise plan."],
          ["Sports injuries", "From sprains to ACL rehab, with return-to-sport testing."],
          ["Post-surgery rehab", "Structured programmes agreed with your consultant."],
        ].map(([t, d]) => (
          <div key={t} className="rounded-xl border border-[#DEE2E6] p-6">
            <h2 className="text-lg font-bold">{t}</h2>
            <p className="mt-2 leading-relaxed text-[#495057]">{d}</p>
          </div>
        ))}
      </section>
      <div className="fixed bottom-6 left-6 max-w-[360px] rounded-lg border border-dashed border-[#ADB5BD] bg-[#F8F9FA] px-3 py-2 font-mono text-xs text-[#495057]">
        Website preview · the chat button is the Docwise widget, added with one script tag
      </div>
      <Script src="/widget.js" data-key={key} data-color={w.brandColor} strategy="afterInteractive" />
    </div>
  );
}
