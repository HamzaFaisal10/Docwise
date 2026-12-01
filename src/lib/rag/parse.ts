export type ParsedPage = { page: number; text: string };
export type ParsedDocument = { pages: ParsedPage[]; title?: string };

const CHARS_PER_PAGE = 3000;

/** Splits plain text into page-sized pieces on paragraph boundaries, honouring explicit page breaks (\f). */
export function paginate(text: string): ParsedPage[] {
  const explicit = text.split("\f").filter((p) => p.trim());
  if (explicit.length > 1) return explicit.map((t, i) => ({ page: i + 1, text: t.trim() }));
  const paragraphs = text.split(/\n{2,}/);
  const pages: ParsedPage[] = [];
  let buf = "";
  for (const p of paragraphs) {
    if (buf && buf.length + p.length > CHARS_PER_PAGE) {
      pages.push({ page: pages.length + 1, text: buf.trim() });
      buf = "";
    }
    buf += `${p}\n\n`;
  }
  if (buf.trim()) pages.push({ page: pages.length + 1, text: buf.trim() });
  return pages;
}

export async function parsePdf(data: Uint8Array): Promise<ParsedDocument> {
  const { extractText, getDocumentProxy, getMeta } = await import("unpdf");
  const pdf = await getDocumentProxy(data);
  const { text } = await extractText(pdf, { mergePages: false });
  let title: string | undefined;
  try {
    const meta = await getMeta(pdf);
    title = (meta.info as { Title?: string } | undefined)?.Title || undefined;
  } catch {
    title = undefined;
  }
  const pages = (text as string[]).map((t, i) => ({ page: i + 1, text: normalise(t) }));
  return { pages: pages.filter((p) => p.text.length > 0), title };
}

export async function parseDocx(data: Buffer): Promise<ParsedDocument> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.convertToHtml({ buffer: data });
  const text = decode(
    value
      .replace(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi, (_, t) => `\n\n## ${strip(t)}\n\n`)
      .replace(/<li[^>]*>/gi, "\n• ")
      .replace(/<\/p>|<br\s*\/?>/gi, "\n\n")
      .replace(/<[^>]+>/g, " "),
  );
  return { pages: paginate(normalise(text)) };
}

export function parseText(text: string): ParsedDocument {
  return { pages: paginate(normalise(text)) };
}

export async function parseUrl(url: string): Promise<ParsedDocument> {
  const res = await fetch(url, { headers: { "User-Agent": "DocwiseBot/1.0 (+document indexing)" }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`The page answered with status ${res.status}`);
  const html = await res.text();
  const title = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim();
  const body = html
    .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, _l, t) => `\n\n## ${strip(t)}\n\n`)
    .replace(/<(p|li|div|section|article|br|tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return { pages: paginate(normalise(decode(body))), title };
}

function strip(s: string) {
  return decode(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function decode(s: string) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "’")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function normalise(text: string) {
  return text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
