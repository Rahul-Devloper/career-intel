import { describe, expect, it } from "vitest";
import { buildOrTsQuery, chunksPerJob, reciprocalRankFusion } from "@/lib/retrieval";

const row = (id: string, similarity: number | null = null) => ({
  id,
  documentId: "d1",
  docType: "job" as const,
  docTitle: "Job",
  section: "Requirements",
  content: id,
  similarity,
});

describe("buildOrTsQuery", () => {
  it("ORs unique lowercase tokens", () => {
    expect(buildOrTsQuery("Do I know React and react?")).toBe("do | know | react | and");
  });

  it("strips characters that would be tsquery syntax", () => {
    expect(buildOrTsQuery("node.js & (docker) | !k8s")).toBe("node | js | docker | k8s");
  });

  it("returns null when nothing searchable is left", () => {
    expect(buildOrTsQuery("? ! a")).toBeNull();
  });
});

describe("reciprocalRankFusion", () => {
  it("ranks a chunk found by both searches above chunks found by one", () => {
    const fused = reciprocalRankFusion(
      [
        { source: "vector", rows: [row("a", 0.9), row("b", 0.8)] },
        { source: "keyword", rows: [row("b"), row("c")] },
      ],
      60,
    );
    expect(fused[0].id).toBe("b");
    expect(fused[0].matchedBy).toEqual(["vector", "keyword"]);
  });

  it("keeps the vector similarity when a chunk also matched by keyword", () => {
    const fused = reciprocalRankFusion(
      [
        { source: "keyword", rows: [row("x")] },
        { source: "vector", rows: [row("x", 0.71)] },
      ],
      60,
    );
    expect(fused[0].similarity).toBe(0.71);
  });

  it("handles an empty list", () => {
    expect(reciprocalRankFusion([{ source: "vector", rows: [] }], 60)).toEqual([]);
  });
});

describe("chunksPerJob", () => {
  it("splits the budget so every job is represented, within bounds", () => {
    expect(chunksPerJob(1)).toBe(4);
    expect(chunksPerJob(2)).toBe(4);
    expect(chunksPerJob(3)).toBe(3);
    expect(chunksPerJob(10)).toBe(2);
    expect(chunksPerJob(0)).toBe(0);
  });
});
