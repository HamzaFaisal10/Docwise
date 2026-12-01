import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { WidgetBuilder } from "./builder";
import { db } from "@/db/client";
import { widgetSettings } from "@/db/schema";
import { ensureOrgDefaults } from "@/lib/org-defaults";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Patient widget — Docwise" };

export default async function WidgetBuilderPage() {
  const ws = await requireAdmin();
  let [w] = await db.select().from(widgetSettings).where(eq(widgetSettings.orgId, ws.org.id)).limit(1);
  if (!w) {
    await ensureOrgDefaults(ws.org.id, ws.org.name);
    [w] = await db.select().from(widgetSettings).where(eq(widgetSettings.orgId, ws.org.id)).limit(1);
  }
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  return (
    <WidgetBuilder
      origin={origin}
      settings={{
        displayName: w.displayName,
        welcome: w.welcome,
        brandColor: w.brandColor,
        suggestedQuestions: w.suggestedQuestions,
        publicKey: w.publicKey,
        enabled: w.enabled,
      }}
    />
  );
}
