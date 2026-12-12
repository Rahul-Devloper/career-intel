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
    /** pieces shorter than this ("UG: Any Graduate") are merged into a neighbour instead of standing alone */
    minChars: 80,
  },
  retrieval: {
    /** candidates pulled from each search (vector / keyword) per side */
    candidatesPerSearch: 20,
    /**
     * A resume is small and bounded, so below this size we send ALL of it
     * instead of retrieving top-k. Retrieving only part of it made the model
     * claim "your resume doesn't mention X" when X was simply not retrieved.
     */
    resumeFullContextMaxChars: 15000,
    /** fallback for unusually long resumes */
    resumeTopK: 6,
    /** total job-chunk budget, split evenly across the jobs in scope so no posting is starved */
    jobChunkBudget: 8,
    minPerJob: 2,
    maxPerJob: 4,
    /** Reciprocal Rank Fusion constant — 60 is the value from the original RRF paper */
    rrfK: 60,
    /**
     * Below this cosine similarity, nothing retrieved is relevant enough and we
     * refuse instead of calling the LLM. Tuned by logging scores on real questions.
     */
    minSimilarity: 0.55,
  },
  chat: {
    /** previous turns sent back to the model, so follow-ups like "what about Job 2?" work */
    maxHistoryTurns: 6,
    /** turns (and chars per turn) given to the follow-up rewriter — it only needs the gist */
    condenseHistoryTurns: 4,
    condenseTurnChars: 600,
    maxQuestionChars: 1000,
    temperature: 0.2,
  },
  upload: {
    /** anything shorter can't be a real resume or job posting (catches empty pastes, stray tokens) */
    minTextChars: 200,
    maxBytes: 5 * 1024 * 1024,
    allowedExtensions: [".pdf", ".txt", ".md"],
  },
} as const;
