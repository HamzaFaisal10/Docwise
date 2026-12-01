import type { Metadata } from "next";
import { AskView } from "./ask-view";
import { requireWorkspace } from "@/lib/session";

export const metadata: Metadata = { title: "Ask — Docwise" };

const STARTERS = [
  "What’s our late cancellation fee?",
  "Do we accept AXA Health for sports massage?",
  "How long do we keep treatment notes?",
  "What should a patient do before a first appointment?",
];

export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireWorkspace();
  const { q } = await searchParams;
  return <AskView title="New question" turns={[]} sources={{}} related={[]} starters={STARTERS} initialQuestion={q} />;
}
