import type { ParsedPage } from "./parse";

export type Chunk = { ordinal: number; page: number; heading: string; text: string; tokens: number };

/**
 * ~240 tokens per chunk with ~15% overlap carried into the next chunk of the same
 * section. all-MiniLM-L6-v2 reads at most 256 word-pieces, so a chunk this size is
 * embedded in full rather than silently truncated.
 */
const MAX_WORDS = 180;
const OVERLAP_WORDS = 27;

export function estimateTokens(text: string) {
  return Math.ceil(text.split(/\s+/).filter(Boolean).length * 1.33);
}

const NUMBERED = /^(\d+(\.\d+)*\.?|[A-Z]\.)\s+\S/;

/** A line is a heading when it is short, has no sentence ending and looks like a title or a numbered section. */
export function isHeading(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 90) return false;
  if (/^#{1,4}\s+/.test(t)) return true;
  if (/[.:;,?]$/.test(t) && !/^\d+(\.\d+)*\.$/.test(t)) return false;
  const words = t.split(/\s+/);
  if (words.length > 12) return false;
  if (NUMBERED.test(t)) return true;
  if (t === t.toUpperCase() && /[A-Z]{3,}/.test(t)) return true;
  const capitalised = words.filter((w) => /^[A-Z0-9&(]/.test(w)).length;
  return words.length <= 8 && capitalised / words.length >= 0.6;
}

function cleanHeading(line: string) {
  return line.replace(/^#{1,4}\s+/, "").trim();
}

function splitSentences(text: string): string[] {
  return text.match(/[^.!?]+(?:[.!?]+["’)]?|$)\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
}

type Para = { page: number; heading: string; text: string };

export function chunkPages(pages: ParsedPage[]): Chunk[] {
  // 1. Paragraphs, each tagged with the heading it sits under and its page.
  const paras: Para[] = [];
  let heading = "";
  for (const { page, text } of pages) {
    for (const block of text.split(/\n{2,}/)) {
      const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
      let body: string[] = [];
      for (const line of lines) {
        if (isHeading(line)) {
          if (body.length) paras.push({ page, heading, text: body.join(" ") });
          body = [];
          heading = cleanHeading(line);
        } else {
          body.push(line.replace(/^[-*•]\s+/, "• "));
        }
      }
      if (body.length) paras.push({ page, heading, text: body.join(" ") });
    }
  }

  // 2. Pack paragraphs into chunks, starting a new chunk at each new heading.
  const chunks: Chunk[] = [];
  type Building = { page: number; heading: string; words: string[] };
  let cur: Building | null = null;

  const flush = () => {
    if (cur && cur.words.length) {
      const text = cur.words.join(" ");
      chunks.push({ ordinal: chunks.length, page: cur.page, heading: cur.heading, text, tokens: estimateTokens(text) });
    }
  };

  for (const p of paras) {
    const pieces = p.text.split(/\s+/).length > MAX_WORDS ? splitSentences(p.text) : [p.text];
    for (const piece of pieces) {
      const words = piece.split(/\s+/).filter(Boolean);
      if (!cur || cur.heading !== p.heading) {
        flush();
        cur = { page: p.page, heading: p.heading, words: [] };
      } else if (cur.words.length + words.length > MAX_WORDS) {
        flush();
        const overlap: string[] = (cur as Building).words.slice(-OVERLAP_WORDS);
        cur = { page: p.page, heading: p.heading, words: overlap };
      }
      cur.words.push(...words);
    }
  }
  flush();
  return chunks;
}
