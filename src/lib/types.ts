/**
 * Types shared by the API and the browser. Kept free of server imports
 * (pg, Gemini) so client components can use them safely.
 */
export type DocType = "resume" | "job";

export interface DocumentSummary {
  id: string;
  docType: DocType;
  title: string;
  filename: string | null;
  createdAt: string;
  chunkCount: number;
}

export interface JobRef {
  id: string;
  title: string;
  /** 1-based position in upload order — what the user calls "Job #2" */
  number: number;
}

export interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface PublicSource {
  sourceId: string;
  docType: DocType;
  docTitle: string;
  section: string;
  content: string;
  similarity: number | null;
  matchedBy: string[];
}

export interface RetrievalDebug {
  bestSimilarity: number;
  threshold: number;
  resumeChunks: number;
  resumeMode: "full" | "retrieved";
  jobChunks: number;
}

export interface Usage {
  promptTokens: number;
  outputTokens: number;
}

export interface Timings {
  retrievalMs: number;
  llmMs: number;
  totalMs: number;
}

/** Events streamed by /api/chat as NDJSON, one per line. */
export type ChatEvent =
  | {
      type: "meta";
      /** jobs the question was scoped to; empty = all jobs */
      focusJobs: JobRef[];
      /** the standalone question used for retrieval, when a follow-up was rewritten */
      searchedFor: string | null;
      sources: PublicSource[];
      retrieval: RetrievalDebug;
    }
  | { type: "delta"; text: string }
  | { type: "done"; citedSourceIds: string[]; usage: Usage; timings: Timings }
  | { type: "refusal"; reason: string; retrieval?: RetrievalDebug }
  | { type: "error"; message: string };
