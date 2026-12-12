import { chunkDocument, type Chunk } from "./chunker";
import { config } from "./config";
import { getPool, toPgVector } from "./db";
import { AppError } from "./errors";
import { embedTexts } from "./gemini";
import { logger } from "./logger";
import { redactContactInfo } from "./parse";

export type DocType = "resume" | "job";

export interface IngestInput {
  docType: DocType;
  title: string;
  filename: string | null;
  text: string;
}

export interface IngestResult {
  documentId: string;
  chunkCount: number;
}

/**
 * What actually gets embedded. Prefixing the document title and section
 * means a chunk like "5 years React" is embedded as
 * "[Resume — Experience] 5 years React", so it carries its context.
 * The stored content stays clean for display.
 */
export function textForEmbedding(docTitle: string, chunk: Chunk): string {
  return `[${docTitle} — ${chunk.section}]\n${chunk.content}`;
}

export async function ingestDocument(input: IngestInput): Promise<IngestResult> {
  const started = Date.now();
  if (input.text.length < config.upload.minTextChars) {
    throw new AppError(
      `This looks too short to be a ${input.docType === "resume" ? "resume" : "job posting"} (under ${config.upload.minTextChars} characters).`,
      422,
    );
  }
  const chunks = chunkDocument(redactContactInfo(input.text));
  if (chunks.length === 0) {
    throw new AppError("No readable text found in this document.", 422);
  }

  // Embed BEFORE opening a transaction — never hold a DB transaction open
  // while waiting on a slow network call.
  const embeddings = await embedTexts(
    chunks.map((c) => textForEmbedding(input.title, c)),
    "RETRIEVAL_DOCUMENT",
  );

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");

    // Product decision: one active resume at a time — a new upload replaces it.
    if (input.docType === "resume") {
      await client.query("DELETE FROM documents WHERE doc_type = 'resume'");
    }

    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO documents (doc_type, title, filename) VALUES ($1, $2, $3) RETURNING id`,
      [input.docType, input.title, input.filename],
    );
    const documentId = rows[0].id;

    for (let i = 0; i < chunks.length; i++) {
      await client.query(
        `INSERT INTO chunks (document_id, section, chunk_index, content, embedding)
         VALUES ($1, $2, $3, $4, $5)`,
        [documentId, chunks[i].section, chunks[i].index, chunks[i].content, toPgVector(embeddings[i])],
      );
    }

    await client.query("COMMIT");
    logger.info(
      { event: "ingest.done", documentId, docType: input.docType, chunkCount: chunks.length, ms: Date.now() - started },
      "document ingested",
    );
    return { documentId, chunkCount: chunks.length };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
