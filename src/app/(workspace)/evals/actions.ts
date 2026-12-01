"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/audit";
import { runEvalSet } from "@/lib/evals";
import { requireAdmin } from "@/lib/session";

export async function runAll(setId: string) {
  const ws = await requireAdmin();
  const hybrid = await runEvalSet(ws.org.id, setId, "hybrid");
  const vector = await runEvalSet(ws.org.id, setId, "vector");
  await audit({
    orgId: ws.org.id,
    actorId: ws.user.id,
    actorLabel: ws.user.name,
    action: "eval.run",
    target: setId,
    payload: {
      pass: `${hybrid.passed}/${hybrid.total}`,
      hybridHit: `${Math.round(hybrid.hitRate * 100)}%`,
      vectorHit: `${Math.round(vector.hitRate * 100)}%`,
    },
  });
  revalidatePath("/evals");
}
