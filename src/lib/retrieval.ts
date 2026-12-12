import { config } from "./config";
import { getPool, toPgVector } from "./db";
import { embedTexts } from "./gemini";

export interface RetrievedChunk {
  id: string;
  documentId: string;
  docType: "resume" | "job";
  docTitle: string;
  section: string;
  content: string;
  /** cosine similarity from the vector search, null if found by keyword only */
  similarity: number | null;
  /** fused RRF score used for final ranking */
  score: number;
  matchedBy: ("vector" | "keyword" | "full-resume")[];
}

export interface RetrievalResult {
  /** "full" = the whole resume was included; "retrieved" = top-k only (very long resumes) */
  resumeMode: "full" | "retrieved";
  resumeChunks: RetrievedChunk[];
  jobChunks: RetrievedChunk[];
  bestSimilarity: number;
  isRelevant: boolean;
}

type Row = Omit<RetrievedChunk, "score" | "matchedBy">;

/**
 * Turns a natural question into an OR keyword query for Postgres full-text search.
 * websearch_to_tsquery ANDs every word, which almost never matches a real question
 * ("what skills am I missing" would need all of those words in one chunk).
 * Only plain alphanumeric tokens survive, so user input can't inject tsquery syntax.
 */
export function buildOrTsQuery(question: string): string | null {
  const tokens = question.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const unique = [...new Set(tokens.filter((t) => t.length >= 2))];
  return unique.length ? unique.join(" | ") : null;
}

/**
 * Reciprocal Rank Fusion: score = Σ 1 / (k + rank) across result lists.
 * Rank-based, so we never have to compare a cosine similarity with a
 * ts_rank score — they live on completely different scales.
 */
export function reciprocalRankFusion(
  lists: { source: "vector" | "keyword"; rows: Row[] }[],
  k: number,
): RetrievedChunk[] {
  const fused = new Map<string, RetrievedChunk>();

  for (const { source, rows } of lists) {
    rows.forEach((row, rank) => {
      const existing = fused.get(row.id);
      const contribution = 1 / (k + rank + 1);
      if (existing) {
        existing.score += contribution;
        existing.matchedBy.push(source);
        existing.similarity = existing.similarity ?? row.similarity;
      } else {
        fused.set(row.id, { ...row, score: contribution, matchedBy: [source] });
      }
    });
  }

  return [...fused.values()].sort((a, b) => b.score - a.score);
}

const SELECT_COLUMNS = `
  c.id, c.document_id AS "documentId", d.doc_type AS "docType", d.title AS "docTitle",
  c.section, c.content`;

async function vectorSearch(
  embedding: number[],
  docType: "resume" | "job",
  documentIds: string[] | null,
): Promise<Row[]> {
  const { rows } = await getPool().query<Row>(
    `SELECT ${SELECT_COLUMNS}, 1 - (c.embedding <=> $1::vector) AS similarity
       FROM chunks c JOIN documents d ON d.id = c.document_id
      WHERE d.doc_type = $2 AND ($3::uuid[] IS NULL OR c.document_id = ANY($3::uuid[]))
      ORDER BY c.embedding <=> $1::vector
      LIMIT $4`,
    [toPgVector(embedding), docType, documentIds, config.retrieval.candidatesPerSearch],
  );
  return rows.map((r) => ({ ...r, similarity: Number(r.similarity) }));
}

async function keywordSearch(
  tsQuery: string,
  docType: "resume" | "job",
  documentIds: string[] | null,
): Promise<Row[]> {
  const { rows } = await getPool().query<Row>(
    `SELECT ${SELECT_COLUMNS}, NULL::float AS similarity
       FROM chunks c JOIN documents d ON d.id = c.document_id,
            to_tsquery('english', $1) q
      WHERE c.content_tsv @@ q
        AND d.doc_type = $2 AND ($3::uuid[] IS NULL OR c.document_id = ANY($3::uuid[]))
      ORDER BY ts_rank_cd(c.content_tsv, q) DESC
      LIMIT $4`,
    [tsQuery, docType, documentIds, config.retrieval.candidatesPerSearch],
  );
  return rows;
}

/**
 * The whole resume in reading order, each chunk still scored against the
 * question (used for the relevance gate and shown in the debug panel).
 * Returns null when the resume is too long to include whole.
 */
async function fullResume(embedding: number[]): Promise<RetrievedChunk[] | null> {
  const { rows } = await getPool().query<Row & { totalChars: string }>(
    `SELECT ${SELECT_COLUMNS}, 1 - (c.embedding <=> $1::vector) AS similarity,
            SUM(length(c.content)) OVER () AS "totalChars"
       FROM chunks c JOIN documents d ON d.id = c.document_id
      WHERE d.doc_type = 'resume'
      ORDER BY c.chunk_index`,
    [toPgVector(embedding)],
  );
  if (rows.length && Number(rows[0].totalChars) > config.retrieval.resumeFullContextMaxChars) return null;
  return rows.map((r) => ({
    id: r.id,
    documentId: r.documentId,
    docType: r.docType,
    docTitle: r.docTitle,
    section: r.section,
    content: r.content,
    similarity: Number(r.similarity),
    score: 0,
    matchedBy: ["full-resume"],
  }));
}

async function hybridSearch(
  embedding: number[],
  tsQuery: string | null,
  docType: "resume" | "job",
  documentIds: string[] | null,
  limit: number,
): Promise<RetrievedChunk[]> {
  const [vectorRows, keywordRows] = await Promise.all([
    vectorSearch(embedding, docType, documentIds),
    tsQuery ? keywordSearch(tsQuery, docType, documentIds) : Promise.resolve([]),
  ]);
  return reciprocalRankFusion(
    [
      { source: "vector", rows: vectorRows },
      { source: "keyword", rows: keywordRows },
    ],
    config.retrieval.rrfK,
  ).slice(0, limit);
}

/** Splits the job-chunk budget across jobs: 1 job gets 4, 2 jobs get 4 each, 4 jobs get 2 each. */
export function chunksPerJob(jobCount: number): number {
  const { jobChunkBudget, minPerJob, maxPerJob } = config.retrieval;
  if (jobCount <= 0) return 0;
  return Math.min(maxPerJob, Math.max(minPerJob, Math.ceil(jobChunkBudget / jobCount)));
}

/**
 * Retrieves the resume and EACH job in scope separately. A fit question needs
 * evidence from both sides, and comparing jobs needs evidence from every job —
 * one combined search could return eight chunks from one verbose posting and
 * nothing from the others.
 */
export async function retrieve(question: string, jobIds: string[]): Promise<RetrievalResult> {
  const [embedding] = await embedTexts([question], "RETRIEVAL_QUERY");
  const tsQuery = buildOrTsQuery(question);
  const perJob = chunksPerJob(jobIds.length);

  const [wholeResume, ...perJobChunks] = await Promise.all([
    fullResume(embedding),
    ...jobIds.map((id) => hybridSearch(embedding, tsQuery, "job", [id], perJob)),
  ]);
  const jobChunks = perJobChunks.flat();
  const resumeMode = wholeResume ? "full" : "retrieved";
  const resumeChunks =
    wholeResume ?? (await hybridSearch(embedding, tsQuery, "resume", null, config.retrieval.resumeTopK));

  const bestSimilarity = Math.max(
    0,
    ...[...resumeChunks, ...jobChunks].map((c) => c.similarity ?? 0),
  );

  return {
    resumeMode,
    resumeChunks,
    jobChunks,
    bestSimilarity,
    isRelevant: bestSimilarity >= config.retrieval.minSimilarity,
  };
}
