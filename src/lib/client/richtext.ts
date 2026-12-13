import { CITATION_GROUP, expandCitationIds } from "@/lib/citations";

/**
 * A deliberately tiny markdown subset for model answers: headings, bullets
 * (one nesting level), numbered items, dividers, **bold** and [S1] citations. Enough for this app, and
 * avoids pulling a full markdown library (and its HTML-injection surface).
 */
export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "cite"; ids: string[] };

export type Block =
  | { kind: "heading"; inlines: Inline[] }
  | { kind: "bullet"; nested: boolean; inlines: Inline[] }
  | { kind: "numbered"; n: number; nested: boolean; inlines: Inline[] }
  | { kind: "rule" }
  | { kind: "paragraph"; inlines: Inline[] };

const INLINE_PATTERN = new RegExp(`(\\*\\*[^*]+\\*\\*|${CITATION_GROUP.source})`, "g");

export function parseInline(text: string): Inline[] {
  return text
    .split(INLINE_PATTERN)
    .filter(Boolean)
    .map((part): Inline => {
      if (part.startsWith("**") && part.endsWith("**")) return { kind: "bold", text: part.slice(2, -2) };
      if (/^\[S\d+/.test(part)) return { kind: "cite", ids: expandCitationIds(part) };
      return { kind: "text", text: part };
    });
}

// The model labels each job "Job #N — title" on a line of its own (prompt rule 9),
// usually without markdown, so those lines are promoted to headings here.
const JOB_LABEL = /^(?:\*\*)?Job #\d+\s*[—–-]\s*.+$/;
const BOLD_ONLY = /^\*\*([^*]+)\*\*:?$/;

export function parseBlocks(answer: string): Block[] {
  const blocks: Block[] = [];
  for (const raw of answer.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    // Models indent sub-bullets with 2–4 spaces or a tab; one level is enough to keep "Gaps:" lists readable.
    const nested = /^(?: {2,}|\t)/.test(raw);

    const heading = line.match(/^#{1,4}\s+(.*)$/);
    const bullet = line.match(/^[-*•●]\s+(.*)$/);
    const numbered = line.match(/^(\d+)[.)]\s+(.*)$/);
    const boldOnly = line.match(BOLD_ONLY);

    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) blocks.push({ kind: "rule" });
    else if (heading) blocks.push({ kind: "heading", inlines: parseInline(heading[1]) });
    else if (JOB_LABEL.test(line)) blocks.push({ kind: "heading", inlines: parseInline(line.replace(/\*\*/g, "")) });
    else if (boldOnly) blocks.push({ kind: "heading", inlines: parseInline(boldOnly[1]) });
    else if (bullet) blocks.push({ kind: "bullet", nested, inlines: parseInline(bullet[1]) });
    else if (numbered) blocks.push({ kind: "numbered", n: Number(numbered[1]), nested, inlines: parseInline(numbered[2]) });
    else blocks.push({ kind: "paragraph", inlines: parseInline(line) });
  }
  return blocks;
}
