import { describe, expect, it } from "vitest";
import { buildCondensePrompt } from "@/lib/condense";

describe("buildCondensePrompt", () => {
  it("includes the job list, the conversation and the latest message", () => {
    const prompt = buildCondensePrompt(
      "what about the other one?",
      [
        { role: "user", content: "Gaps for Job #1?" },
        { role: "assistant", content: "You're missing MySQL." },
      ],
      [
        { id: "a", title: "Node Backend", number: 1 },
        { id: "b", title: "Frontend Dev", number: 2 },
      ],
    );
    expect(prompt).toContain("Job #2: Frontend Dev");
    expect(prompt).toContain("User: Gaps for Job #1?");
    expect(prompt).toContain("Latest message: what about the other one?");
  });

  it("truncates long assistant turns", () => {
    const prompt = buildCondensePrompt("and?", [{ role: "assistant", content: "x".repeat(5000) }], []);
    expect(prompt.length).toBeLessThan(2000);
  });
});
