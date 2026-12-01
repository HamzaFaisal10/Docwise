import { eq } from "drizzle-orm";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { db } from "@/db/client";
import { patients } from "@/db/schema";
import { audit } from "@/lib/audit";
import { describeFilters, parseRecordsQuestion, runRecordsQuery } from "@/lib/records";
import { getWorkspace } from "@/lib/session";

const fmt = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
/** The standard PDF fonts only cover Latin-1, so map the few other characters we use. */
const pdfText = (t: string) =>
  t
    .replace(/≥/g, ">=")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/[^\x20-\xFF]/g, "?");

export async function GET(request: Request) {
  const ws = await getWorkspace();
  if (!ws) return new Response("Please log in", { status: 401 });
  const url = new URL(request.url);
  const q = url.searchParams.get("q") ?? "";
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const clinicians = [...new Set((await db.selectDistinct({ c: patients.clinician }).from(patients).where(eq(patients.orgId, ws.org.id))).map((r) => r.c))];
  const filters = parseRecordsQuestion(q, clinicians);
  const chips = describeFilters(filters);
  if (!chips.length) return new Response("No filters", { status: 400 });
  const { rows } = await runRecordsQuery(ws.org.id, filters, 1000);
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: `records.export_${format}`, target: "appointments", payload: { filters: chips.join("; "), rows: rows.length } });

  if (format === "csv") {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [
      ["Patient", "Patient ID", "Clinic", "Insurer", "Matching appointments", "Latest", "Clinician", "Next booked"].map(esc).join(","),
      ...rows.map((r) => [r.name, r.code, r.clinic, r.insurer, r.matches, fmt(r.last), r.clinician, fmt(r.next)].map(esc).join(",")),
    ];
    return new Response(lines.join("\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="docwise-records.csv"` },
    });
  }

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.063, 0.165, 0.263);
  const grey = rgb(0.28, 0.4, 0.5);
  let page = pdf.addPage([842, 595]);
  let y = 545;
  const cols = [40, 200, 290, 380, 480, 560, 640, 750];
  const header = ["Patient", "Patient ID", "Clinic", "Insurer", "Matching", "Latest", "Clinician", "Next booked"];
  page.drawText(pdfText(`${ws.org.name} · Records report`), { x: 40, y, size: 16, font: bold, color: ink });
  y -= 22;
  page.drawText(pdfText(`Question: ${q.slice(0, 120)}`), { x: 40, y, size: 10, font, color: grey });
  y -= 16;
  page.drawText(pdfText(`Filters: ${chips.join(" · ")}`), { x: 40, y, size: 10, font, color: grey });
  y -= 16;
  page.drawText(pdfText(`${rows.length} patients · generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC by ${ws.user.name}`), { x: 40, y, size: 10, font, color: grey });
  y -= 28;
  const drawHeader = () => {
    header.forEach((h, i) => page.drawText(h, { x: cols[i], y, size: 9, font: bold, color: ink }));
    y -= 6;
    page.drawLine({ start: { x: 40, y }, end: { x: 802, y }, thickness: 0.6, color: grey });
    y -= 14;
  };
  drawHeader();
  for (const r of rows) {
    if (y < 50) {
      page = pdf.addPage([842, 595]);
      y = 545;
      drawHeader();
    }
    [r.name, r.code, r.clinic, r.insurer, String(r.matches), fmt(r.last), r.clinician, fmt(r.next)].forEach((v, i) =>
      page.drawText(pdfText(v.slice(0, 24)), { x: cols[i], y, size: 9, font, color: ink }),
    );
    y -= 15;
  }
  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="docwise-records-report.pdf"` },
  });
}
