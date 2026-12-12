/**
 * All tunable knobs in one place, so retrieval/LLM behaviour can be
 * changed (and explained) without hunting through the code.
 */
export const config = {
  models: {
    embedding: "gemini-embedding-001",
    chat: "gemini-2.5-flash",
  },
  /** Must match vector(N) in db/schema.sql */
  embeddingDims: 768,
  /** Gemini accepts up to 100 texts per embed call */
  embedBatchSize: 100,
  chunking: {
    maxChars: 1200,
    overlapChars: 150,
  },
  upload: {
    maxBytes: 5 * 1024 * 1024,
    allowedExtensions: [".pdf", ".txt", ".md"],
  },
} as const;
