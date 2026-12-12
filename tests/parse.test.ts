import { describe, expect, it } from "vitest";
import { normalizeText, redactContactInfo } from "@/lib/parse";

describe("normalizeText", () => {
  it("collapses spaces, trims lines and caps blank lines, but keeps line breaks", () => {
    const raw = "SKILLS  \r\n\tReact,   Node\n\n\n\n  Experience  ";
    expect(normalizeText(raw)).toBe("SKILLS\nReact, Node\n\nExperience");
  });
});

describe("redactContactInfo", () => {
  it("removes emails and phone numbers", () => {
    expect(redactContactInfo("Chennai • +91-9176033882 • rahul.r+jobs@yahoo.co.in • LinkedIn")).toBe(
      "Chennai • [phone] • [email] • LinkedIn",
    );
  });

  it("leaves dates, years and metrics alone", () => {
    const text = "Nov 2025 – Feb 2026 · 500+ daily transactions · 2017 – 2021 · cut load time by 25%";
    expect(redactContactInfo(text)).toBe(text);
  });
});
