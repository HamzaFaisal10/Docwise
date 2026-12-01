import path from "node:path";

/**
 * Local sentence embeddings with all-MiniLM-L6-v2 (384 dims, int8-quantised).
 * The model files ship with the app under /models, so no API key and no network
 * call is needed: the model runs inside the server function itself.
 */
export const EMBEDDING_MODEL = "all-MiniLM-L6-v2";

type Extractor = (texts: string[], opts: { pooling: "mean"; normalize: boolean }) => Promise<{ tolist(): number[][] }>;

let extractor: Promise<Extractor> | null = null;

async function load(): Promise<Extractor> {
  const { env, pipeline } = await import("@huggingface/transformers");
  env.localModelPath = path.join(process.cwd(), "models") + path.sep;
  env.allowRemoteModels = false;
  env.cacheDir = "/tmp/transformers-cache";
  const fe = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "q8" });
  return fe as unknown as Extractor;
}

export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  extractor ??= load();
  const fe = await extractor;
  const out: number[][] = [];
  const BATCH = 32;
  for (let i = 0; i < texts.length; i += BATCH) {
    const res = await fe(texts.slice(i, i + BATCH), { pooling: "mean", normalize: true });
    out.push(...res.tolist());
  }
  return out;
}

export async function embedOne(text: string): Promise<number[]> {
  return (await embed([text]))[0];
}

/** Vectors are normalised, so the dot product is the cosine similarity. */
export function cosine(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

export function toPgVector(v: number[]): string {
  return `[${v.map((x) => x.toFixed(6)).join(",")}]`;
}
