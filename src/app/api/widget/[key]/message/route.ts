import { NextResponse } from "next/server";
import { handleWidgetMessage, widgetByKey } from "@/lib/widget";

export const maxDuration = 60;

export async function POST(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const widget = await widgetByKey(key);
  if (!widget) return NextResponse.json({ error: "This chat is not available." }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { text?: string; conversationId?: string };
  const text = (body.text ?? "").trim();
  if (text.length < 2) return NextResponse.json({ error: "Type a question." }, { status: 400 });
  const reply = await handleWidgetMessage({ orgId: widget.orgId, conversationId: body.conversationId, text });
  return NextResponse.json(reply);
}
