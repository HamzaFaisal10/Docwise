import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WidgetChat } from "./widget-chat";
import { widgetByKey } from "@/lib/widget";

export const metadata: Metadata = { title: "Chat" };

export default async function WidgetPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const w = await widgetByKey(key);
  if (!w) notFound();
  return (
    <WidgetChat
      widgetKey={key}
      name={w.displayName}
      welcome={w.welcome}
      color={w.brandColor}
      suggestions={w.suggestedQuestions}
    />
  );
}
