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
