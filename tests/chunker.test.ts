import { describe, expect, it } from "vitest";
import { chunkDocument, isHeading, splitIntoSections, splitLongText } from "@/lib/chunker";

const RESUME = `Rahul R
Full Stack Developer

SUMMARY
Full-stack developer with 4 years building React and Node.js products.

TECHNICAL SKILLS
TypeScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker

Experience:
Rezolve.AI — Full Stack Developer
Built a Postman-style API hub for configuring bot integrations.

Education
MSc Web & Mobile Development, Northumbria University`;

describe("isHeading", () => {
  it("recognises known, ALL-CAPS, colon and markdown headings", () => {
    expect(isHeading("Education")).toBe(true);
    expect(isHeading("TECHNICAL SKILLS")).toBe(true);
    expect(isHeading("Experience:")).toBe(true);
    expect(isHeading("## Requirements")).toBe(true);
    expect(isHeading("What you'll do")).toBe(true);
  });

  it("does not treat normal sentences as headings", () => {
    expect(isHeading("Built a Postman-style API hub for configuring bot integrations.")).toBe(false);
    expect(isHeading("TypeScript, React, Next.js")).toBe(false);
    expect(isHeading("")).toBe(false);
  });
});

describe("splitIntoSections", () => {
  it("splits a resume into its sections and keeps the preamble as General", () => {
    const titles = splitIntoSections(RESUME).map((s) => s.title);
    expect(titles).toEqual(["General", "Summary", "Technical Skills", "Experience", "Education"]);
  });

  it("puts content under the right section", () => {
    const skills = splitIntoSections(RESUME).find((s) => s.title === "Technical Skills");
    expect(skills?.body).toContain("PostgreSQL");
    expect(skills?.body).not.toContain("Rezolve");
  });

  it("returns a single General section when there are no headings", () => {
    const sections = splitIntoSections("just some text\nwith two lines");
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe("General");
  });
});

describe("splitLongText", () => {
  it("leaves short text untouched", () => {
    expect(splitLongText("short", 100, 10)).toEqual(["short"]);
  });

  it("never produces a piece longer than maxChars", () => {
    const para = "word ".repeat(400).trim();
    const pieces = splitLongText(`${para}\n\n${para}`, 300, 50);
    expect(pieces.length).toBeGreaterThan(1);
    for (const p of pieces) expect(p.length).toBeLessThanOrEqual(300);
  });

  it("carries overlap from the previous piece", () => {
    const paras = Array.from({ length: 6 }, (_, i) => `Paragraph ${i} ${"x".repeat(80)}`);
    const pieces = splitLongText(paras.join("\n\n"), 200, 60);
    // the tail of piece N should reappear at the start of piece N+1
    const tail = pieces[0].slice(-20);
    expect(pieces[1]).toContain(tail);
  });
});

describe("chunkDocument", () => {
  it("tags every chunk with its section and a sequential index", () => {
    const chunks = chunkDocument(RESUME, { minChars: 0 }); // isolate section tagging from tiny-chunk merging
    expect(chunks.map((c) => c.index)).toEqual(chunks.map((_, i) => i));
    expect(chunks.find((c) => c.content.includes("Redis"))?.section).toBe("Technical Skills");
  });

  it("folds tiny sections into the previous chunk instead of indexing them alone", () => {
    const text = `Requirements\n${"Strong React and TypeScript experience. ".repeat(4)}\nEducation\nUG: Any Graduate`;
    const chunks = chunkDocument(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].content).toContain("Education: UG: Any Graduate");
  });

  it("attaches a tiny leading piece to the next chunk", () => {
    const text = `Job description\n\nRequirements\n${"Strong React and TypeScript experience. ".repeat(4)}`;
    const chunks = chunkDocument(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].content.startsWith("General: Job description")).toBe(true);
  });

  it("returns nothing for empty input", () => {
    expect(chunkDocument("   ")).toEqual([]);
  });
});
