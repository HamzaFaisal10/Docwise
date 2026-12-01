import { NextResponse } from "next/server";
import { requestHandoff, widgetByKey } from "@/lib/widget";

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const widget = await widgetByKey(key);
  if (!widget) return NextResponse.json({ error: "This chat is not available." }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { conversationId?: string; contact?: string };
  const contact = (body.contact ?? "").trim();
  if (!body.conversationId) return NextResponse.json({ error: "Ask a question first." }, { status: 400 });
  if (contact.length < 6) return NextResponse.json({ error: "Add a phone number or email so we can reach you." }, { status: 400 });
  const h = await requestHandoff({ orgId: widget.orgId, conversationId: body.conversationId, contact });
  if (!h) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  return NextResponse.json({ ref: h.ref });
}
