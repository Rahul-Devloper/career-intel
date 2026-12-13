import { describe, expect, it } from "vitest";
import { parseNdjson } from "@/lib/client/ndjson";
import { parseBlocks, parseInline } from "@/lib/client/richtext";

describe("parseNdjson", () => {
  it("keeps an unfinished line for the next network chunk", () => {
    const { events, rest } = parseNdjson('{"type":"delta","text":"Hi"}\n{"type":"del');
    expect(events).toEqual([{ type: "delta", text: "Hi" }]);
    expect(rest).toBe('{"type":"del');
  });
});

describe("parseInline", () => {
  it("splits bold text and single or grouped citations", () => {
    expect(parseInline("You know **React** [S1] but not Go [S2, S4].")).toEqual([
      { kind: "text", text: "You know " },
      { kind: "bold", text: "React" },
      { kind: "text", text: " " },
      { kind: "cite", ids: ["S1"] },
      { kind: "text", text: " but not Go " },
      { kind: "cite", ids: ["S2", "S4"] },
      { kind: "text", text: "." },
    ]);
  });
});

describe("parseBlocks", () => {
  it("recognises headings, bullets, numbered items and paragraphs", () => {
    const kinds = parseBlocks("## Gaps\n- Go\n* Kafka\n1. Learn Go\nOverall decent fit.").map((b) => b.kind);
    expect(kinds).toEqual(["heading", "bullet", "bullet", "numbered", "paragraph"]);
  });
});

describe("parseBlocks: answer structure", () => {
  it("promotes plain and bold 'Job #N — title' lines and bold-only lines to headings", () => {
    const blocks = parseBlocks("Job #2 — Backend @ Tidewater\n**Job #3 — Full Stack @ Greenleaf**\n**Skill gaps:**");
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "heading", "heading"]);
    expect(blocks[1]).toEqual({ kind: "heading", inlines: [{ kind: "text", text: "Job #3 — Full Stack @ Greenleaf" }] });
  });

  it("does not treat a sentence that mentions a job as a heading", () => {
    expect(parseBlocks("You fit Job #3 best because of React.")[0].kind).toBe("paragraph");
  });

  it("keeps one level of bullet nesting and turns --- into a divider", () => {
    const blocks = parseBlocks("- **Gaps:**\n  - Kafka\n\t- Go\n---\n- Done");
    expect(blocks.map((b) => (b.kind === "bullet" ? `bullet:${b.nested}` : b.kind))).toEqual([
      "bullet:false",
      "bullet:true",
      "bullet:true",
      "rule",
      "bullet:false",
    ]);
  });
});

describe("parseInline: citation ranges", () => {
  it("turns [S1–S3, S9] into one cite group with every id", () => {
    expect(parseInline("silent [S1–S3, S9].")).toEqual([
      { kind: "text", text: "silent " },
      { kind: "cite", ids: ["S1", "S2", "S3", "S9"] },
      { kind: "text", text: "." },
    ]);
  });
});
