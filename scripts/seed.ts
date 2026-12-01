/**
 * Seeds the Riverside Physio Group workspace. Runs on every deploy and is
 * idempotent: each step checks what already exists before it writes.
 * Skips quietly without DATABASE_URL or QUICK_SIGNIN_PASSWORD.
 */
import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "../src/db/client";
import { conversations, gaps, member, messages, organization, user } from "../src/db/schema";
import { auth } from "../src/lib/auth";
import { ensureOrgDefaults } from "../src/lib/org-defaults";
import { seedActivity } from "./seed-activity";
import { seedKnowledgeBase } from "./seed-kb";

export const SEED_ORG = { name: "Riverside Physio Group", slug: "riverside-physio" };

export const SEED_TEAM = [
  { name: "Daniel Price", email: "daniel.price@riversidephysio.co.uk", role: "owner" },
  { name: "Sarah Okafor", email: "sarah.okafor@riversidephysio.co.uk", role: "admin" },
  { name: "James Patel", email: "james.patel@riversidephysio.co.uk", role: "member" },
  { name: "Tom Walsh", email: "tom.walsh@riversidephysio.co.uk", role: "member" },
] as const;

async function ensureUser(name: string, email: string, password: string) {
  const found = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (found[0]) return found[0].id;
  const res = await auth.api.signUpEmail({ body: { name, email, password } });
  return res.user.id;
}

/** Conversations whose answer failed while the search service was being set up are not history. */
async function removeFailedRuns(orgId: string) {
  const failed = await db
    .select({ id: messages.conversationId })
    .from(messages)
    .where(and(eq(messages.orgId, orgId), like(messages.text, "Something went wrong while searching%")));
  if (failed.length) {
    await db.delete(conversations).where(and(eq(conversations.orgId, orgId), inArray(conversations.id, failed.map((f) => f.id))));
    console.log(`[seed] removed ${failed.length} failed conversations`);
  }
  // Gap labels written before labels kept proper nouns capitalised.
  await db.update(gaps).set({ topic: "Parking Kingston" }).where(and(eq(gaps.orgId, orgId), eq(gaps.topic, "Parking kingston")));
}

export async function seedWorkspace(): Promise<string | null> {
  const password = process.env.QUICK_SIGNIN_PASSWORD;
  if (!process.env.DATABASE_URL || !password) {
    console.log("[seed] DATABASE_URL or QUICK_SIGNIN_PASSWORD not set, skipping");
    return null;
  }

  const ids: Record<string, string> = {};
  for (const m of SEED_TEAM) ids[m.email] = await ensureUser(m.name, m.email, password);

  let org = (await db.select().from(organization).where(eq(organization.slug, SEED_ORG.slug)).limit(1))[0];
  if (!org) {
    const created = await auth.api.createOrganization({
      body: { name: SEED_ORG.name, slug: SEED_ORG.slug, userId: ids[SEED_TEAM[0].email] },
    });
    if (!created) throw new Error("could not create organisation");
    org = (await db.select().from(organization).where(eq(organization.id, created.id)).limit(1))[0];
    console.log("[seed] created organisation", SEED_ORG.name);
  }

  for (const m of SEED_TEAM) {
    const has = await db
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.organizationId, org.id), eq(member.userId, ids[m.email])))
      .limit(1);
    if (!has[0]) {
      await db.insert(member).values({
        id: crypto.randomUUID(),
        organizationId: org.id,
        userId: ids[m.email],
        role: m.role,
        createdAt: new Date(),
      });
    }
  }

  await ensureOrgDefaults(org.id, "Riverside Physio");
  await seedKnowledgeBase(org.id, ids[SEED_TEAM[1].email]);
  await seedActivity(org.id);
  await removeFailedRuns(org.id);
  console.log("[seed] workspace ready:", SEED_ORG.name, `(${SEED_TEAM.length} members)`);
  return org.id;
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seedWorkspace()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[seed] failed", err);
      process.exit(1);
    });
}
