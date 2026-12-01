import { NextResponse } from "next/server";
import { db } from "@/db/client";
import { referrals } from "@/db/schema";
import { audit } from "@/lib/audit";
import { parseDocx, parsePdf } from "@/lib/rag/parse";
import { extractReferralFields, findDuplicate, nextReferralRef } from "@/lib/referrals";
import { getWorkspace } from "@/lib/session";

export const maxDuration = 60;

/**
 * Receives a referral letter. PDFs and Word files are read on the server; photos and
 * scans are read in the browser with OCR first and arrive here as text.
 */
export async function POST(request: Request) {
  const ws = await getWorkspace();
  if (!ws) return NextResponse.json({ error: "Please log in again." }, { status: 401 });

  let text = "";
  let fileName = "referral";
  let scanned = false;
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = (await request.json()) as { text?: string; fileName?: string };
    text = (body.text ?? "").slice(0, 20000);
    fileName = (body.fileName ?? "scan").slice(0, 120);
    scanned = true;
  } else {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose a referral file." }, { status: 400 });
    if (file.size > 4 * 1024 * 1024) return NextResponse.json({ error: "Files up to 4 MB can be uploaded." }, { status: 400 });
    fileName = file.name.slice(0, 120);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (/\.pdf$/i.test(file.name)) {
      const parsed = await parsePdf(bytes);
      text = parsed.pages.map((p) => p.text).join("\n\n");
    } else if (/\.docx$/i.test(file.name)) {
      text = (await parseDocx(Buffer.from(bytes))).pages.map((p) => p.text).join("\n\n");
    } else if (/\.txt$/i.test(file.name)) {
      text = new TextDecoder().decode(bytes);
    } else {
      return NextResponse.json({ error: "Upload a PDF, Word or text file, or a photo of the letter." }, { status: 400 });
    }
    if (!text.trim()) {
      return NextResponse.json({ error: "This PDF has no text layer. Upload a photo or image of the letter instead and it will be read with OCR." }, { status: 400 });
    }
  }
  if (text.trim().length < 40) return NextResponse.json({ error: "Not enough readable text was found in this letter." }, { status: 400 });

  const fields = extractReferralFields(text);
  const dup = await findDuplicate(ws.org.id, fields);
  const ref = await nextReferralRef(ws.org.id);
  const [r] = await db
    .insert(referrals)
    .values({
      orgId: ws.org.id,
      ref,
      fileName,
      scanned,
      ocrText: text,
      fields,
      status: "review",
      duplicateOfPatientId: dup?.id ?? null,
    })
    .returning({ id: referrals.id });
  await audit({
    orgId: ws.org.id,
    actorId: ws.user.id,
    actorLabel: ws.user.name,
    action: "referral.received",
    target: ref,
    payload: { fileName, scanned, fieldsFound: fields.filter((f) => f.value).length },
  });
  return NextResponse.json({ id: r.id });
}
