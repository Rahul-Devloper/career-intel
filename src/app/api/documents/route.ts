import { connection } from "next/server";
import { z } from "zod";
import { getPool } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { ingestDocument } from "@/lib/ingest";
import { extractTextFromFile, normalizeText } from "@/lib/parse";

const uploadSchema = z.object({
  docType: z.enum(["resume", "job"], { message: "docType must be 'resume' or 'job'" }),
  title: z.string().trim().max(120).optional(),
  text: z.string().optional(),
});

/** List uploaded documents with their chunk counts. */
export async function GET() {
  // Always run at request time — never prerender a DB read at build time
  await connection();
  try {
    const { rows } = await getPool().query(
      `SELECT d.id, d.doc_type AS "docType", d.title, d.filename, d.created_at AS "createdAt",
              COUNT(c.id)::int AS "chunkCount"
         FROM documents d
         LEFT JOIN chunks c ON c.document_id = d.id
        GROUP BY d.id
        ORDER BY d.doc_type DESC, d.created_at ASC`,
    );
    return Response.json({ documents: rows });
  } catch (err) {
    return errorResponse(err, "documents.list");
  }
}

/**
 * Upload a resume or a job posting — either as a file (PDF/TXT/MD)
 * or as pasted text (most JDs are copied from a web page).
 */
export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const fields = uploadSchema.parse({
      docType: form.get("docType"),
      title: form.get("title") || undefined,
      text: form.get("text") || undefined,
    });
    const file = form.get("file");

    let text: string;
    let filename: string | null = null;
    if (file instanceof File && file.size > 0) {
      text = await extractTextFromFile(file);
      filename = file.name;
    } else if (fields.text?.trim()) {
      text = normalizeText(fields.text);
    } else {
      throw new AppError("Provide a file or paste the text.", 400);
    }

    const title =
      fields.title || (fields.docType === "resume" ? "My Resume" : filename?.replace(/\.[^.]+$/, "") || "Job posting");

    const result = await ingestDocument({ docType: fields.docType, title, filename, text });
    return Response.json(result, { status: 201 });
  } catch (err) {
    return errorResponse(err, "documents.upload");
  }
}
