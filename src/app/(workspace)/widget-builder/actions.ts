"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { widgetSettings } from "@/db/schema";
import { audit } from "@/lib/audit";
import { requireAdmin } from "@/lib/session";

export async function saveWidget(input: {
  displayName: string;
  welcome: string;
  brandColor: string;
  suggestedQuestions: string[];
  enabled: boolean;
}) {
  const ws = await requireAdmin();
  const color = /^#[0-9a-fA-F]{6}$/.test(input.brandColor) ? input.brandColor : "#102A43";
  await db
    .update(widgetSettings)
    .set({
      displayName: input.displayName.trim().slice(0, 60) || ws.org.name,
      welcome: input.welcome.trim().slice(0, 200),
      brandColor: color,
      suggestedQuestions: input.suggestedQuestions.map((q) => q.trim().slice(0, 100)).filter(Boolean).slice(0, 5),
      enabled: input.enabled,
    })
    .where(eq(widgetSettings.orgId, ws.org.id));
  await audit({ orgId: ws.org.id, actorId: ws.user.id, actorLabel: ws.user.name, action: "widget.published", target: "Patient widget" });
  revalidatePath("/widget-builder");
  return { ok: true };
}
