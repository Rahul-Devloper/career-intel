/**
 * A deliberately tiny markdown subset for model answers: headings, bullets,
 * numbered items, **bold** and [S1] citations. Enough for this app, and
 * avoids pulling a full markdown library (and its HTML-injection surface).
 */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "cite"; ids: string[] };

export type Block =
  | { kind: "heading"; inlines: Inline[] }
  | { kind: "bullet"; inlines: Inline[] }
  | { kind: "numbered"; n: number; inlines: Inline[] }
  | { kind: "paragraph"; inlines: Inline[] };

const INLINE_PATTERN = /(\*\*[^*]+\*\*|\[S\d+(?:\s*,\s*S\d+)*\])/g;

export function parseInline(text: string): Inline[] {
  return text
    .split(INLINE_PATTERN)
    .filter(Boolean)
    .map((part): Inline => {
      if (part.startsWith("**") && part.endsWith("**")) return { kind: "bold", text: part.slice(2, -2) };
      if (/^\[S\d+/.test(part)) return { kind: "cite", ids: part.match(/S\d+/g) ?? [] };
      return { kind: "text", text: part };
    });
}

export function parseBlocks(answer: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of answer.split("\n")) {
    const line = raw.trim();
    if (!line) continue;

    const heading = line.match(/^#{1,4}\s+(.*)$/);
    const bullet = line.match(/^[-*•●]\s+(.*)$/);
    const numbered = line.match(/^(\d+)[.)]\s+(.*)$/);

    if (heading) blocks.push({ kind: "heading", inlines: parseInline(heading[1]) });
    else if (bullet) blocks.push({ kind: "bullet", inlines: parseInline(bullet[1]) });
    else if (numbered) blocks.push({ kind: "numbered", n: Number(numbered[1]), inlines: parseInline(numbered[2]) });
    else blocks.push({ kind: "paragraph", inlines: parseInline(line) });
  }
  return blocks;
}
