import { config } from "./config";

export interface Chunk {
  section: string;
  index: number;
  content: string;
}

interface Section {
  title: string;
  body: string;
}

/**
 * Headings we expect in resumes and job descriptions. Chunking by section
 * keeps "Skills" and "Experience" apart instead of cutting mid-sentence
 * every N tokens — the retriever can then return a whole, meaningful unit.
 */
const KNOWN_HEADINGS = new Set([
  // resume
  "summary", "profile", "professional summary", "about", "about me", "objective",
  "experience", "work experience", "professional experience", "employment", "employment history",
  "skills", "technical skills", "core skills", "key skills", "tech stack",
  "projects", "personal projects", "key projects",
  "education", "certifications", "certificates", "achievements", "awards", "publications", "languages", "interests",
  // job description
  "about the role", "about the job", "about us", "about the company", "the role", "role overview", "overview",
  "responsibilities", "key responsibilities", "what you'll do", "what you will do", "your responsibilities",
  "requirements", "qualifications", "minimum qualifications", "preferred qualifications",
  "must have", "must-have", "nice to have", "nice-to-have", "good to have", "bonus points",
  "what we're looking for", "what we are looking for", "who you are", "what you bring",
  "benefits", "perks", "what we offer", "compensation", "location", "how to apply",
]);

const MAX_HEADING_LENGTH = 60;
const MAX_HEADING_WORDS = 6;

export function isHeading(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > MAX_HEADING_LENGTH) return false;

  if (/^#{1,6}\s+\S/.test(trimmed)) return true; // markdown heading

  const bare = trimmed.replace(/^#+\s*/, "").replace(/[:\-–—]+$/, "").trim();
  if (KNOWN_HEADINGS.has(bare.toLowerCase())) return true;

  const words = bare.split(/\s+/).length;
  if (words > MAX_HEADING_WORDS) return false;

  const letters = bare.replace(/[^A-Za-z]/g, "");
  const isAllCaps = letters.length >= 3 && letters === letters.toUpperCase();
  const endsWithColon = /:$/.test(trimmed);
  return isAllCaps || endsWithColon;
}

function cleanHeading(line: string): string {
  const bare = line.trim().replace(/^#+\s*/, "").replace(/[:\-–—]+$/, "").trim();
  // "TECHNICAL SKILLS" -> "Technical Skills" for nicer citations
  if (bare === bare.toUpperCase()) {
    return bare.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return bare;
}

export function splitIntoSections(text: string): Section[] {
  const sections: Section[] = [];
  let current: Section = { title: "General", body: "" };

  for (const line of text.split("\n")) {
    if (isHeading(line)) {
      if (current.body.trim()) sections.push(current);
      current = { title: cleanHeading(line), body: "" };
    } else {
      current.body += line + "\n";
    }
  }
  if (current.body.trim()) sections.push(current);

  return sections.map((s) => ({ title: s.title, body: s.body.trim() }));
}

/**
 * Greedily packs paragraphs (then lines, for paragraphs that are too long)
 * into pieces of at most maxChars, carrying a small overlap so a fact split
 * across a boundary is still retrievable from either side.
 */
export function splitLongText(text: string, maxChars: number, overlapChars: number): string[] {
  if (text.length <= maxChars) return [text];

  const units = text
    .split(/\n{2,}/)
    .flatMap((para) => (para.length <= maxChars ? [para] : para.split("\n")))
    .flatMap((unit) => hardWrap(unit, maxChars));

  const pieces: string[] = [];
  let current = "";

  for (const unit of units) {
    const candidate = current ? `${current}\n${unit}` : unit;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) pieces.push(current);
    const overlap = tailAtWordBoundary(current, overlapChars);
    current = overlap && overlap.length + unit.length + 1 <= maxChars ? `${overlap}\n${unit}` : unit;
  }
  if (current) pieces.push(current);

  return pieces;
}

/** Last resort for a single line longer than maxChars: split on spaces. */
function hardWrap(unit: string, maxChars: number): string[] {
  if (unit.length <= maxChars) return [unit];
  const out: string[] = [];
  let line = "";
  for (const word of unit.split(" ")) {
    if (line && line.length + word.length + 1 > maxChars) {
      out.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) out.push(line);
  return out;
}

function tailAtWordBoundary(text: string, maxChars: number): string {
  if (!text || maxChars <= 0) return "";
  if (text.length <= maxChars) return text;
  const tail = text.slice(-maxChars);
  const firstSpace = tail.indexOf(" ");
  return firstSpace === -1 ? tail : tail.slice(firstSpace + 1);
}

export function chunkDocument(
  text: string,
  opts: { maxChars?: number; overlapChars?: number; minChars?: number } = {},
): Chunk[] {
  const maxChars = opts.maxChars ?? config.chunking.maxChars;
  const overlapChars = opts.overlapChars ?? config.chunking.overlapChars;
  const minChars = opts.minChars ?? config.chunking.minChars;

  const pieces: Omit<Chunk, "index">[] = [];
  for (const section of splitIntoSections(text)) {
    for (const content of splitLongText(section.body, maxChars, overlapChars)) {
      pieces.push({ section: section.title, content });
    }
  }

  // Tiny pieces ("Education: UG: Any Graduate", a lone "Job description" line)
  // make noisy search hits — and short generic text gets inflated similarity
  // scores. Fold them into a neighbour, keeping the section name inline.
  const merged: Omit<Chunk, "index">[] = [];
  let carry = ""; // tiny leading piece waiting for a next piece to attach to
  for (const piece of pieces) {
    const prev = merged[merged.length - 1];
    const inline = `${piece.section}: ${piece.content}`;
    const content = carry ? `${carry}\n${piece.content}` : piece.content;
    carry = "";

    if (content.length < minChars) {
      if (prev && prev.content.length + inline.length + 1 <= maxChars) {
        prev.content += `\n${inline}`;
      } else if (!prev) {
        carry = inline;
      } else {
        merged.push({ section: piece.section, content });
      }
    } else {
      merged.push({ section: piece.section, content });
    }
  }
  if (carry) merged.push({ section: "General", content: carry });

  return merged.map((c, index) => ({ ...c, index }));
}
