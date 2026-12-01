import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AskView } from "../ask-view";
import { loadConversation } from "../data";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Ask — Docwise" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const ws = await requireWorkspace();
  const { id } = await params;
  const data = await loadConversation(ws.org.id, id, ws.user.id);
  if (!data) notFound();
  return (
    <AskView
      key={data.turns.length}
      conversationId={id}
      title={data.conversation.title}
      turns={data.turns}
      sources={data.sources}
      related={data.related}
      starters={[]}
    />
  );
}
