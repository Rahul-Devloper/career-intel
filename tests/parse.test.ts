import { describe, expect, it } from "vitest";
import { normalizeText } from "@/lib/parse";

describe("normalizeText", () => {
  it("collapses spaces, trims lines and caps blank lines, but keeps line breaks", () => {
    const raw = "SKILLS  \r\n\tReact,   Node\n\n\n\n  Experience  ";
    expect(normalizeText(raw)).toBe("SKILLS\nReact, Node\n\nExperience");
  });
});
