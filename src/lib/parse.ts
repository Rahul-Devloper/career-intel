import { extractText, getDocumentProxy } from "unpdf";
import { config } from "./config";
import { AppError } from "./errors";

/** Collapse PDF/whitespace noise while keeping line breaks (headings depend on them). */
export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Strips emails and phone numbers before anything is stored, embedded or sent
 * to the LLM. They never help answer a career question, so there's no reason
 * to ship them to a third-party API (data minimisation).
 */
export function redactContactInfo(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
    .replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}\b/g, (match) =>
      match.replace(/\D/g, "").length >= 10 ? "[phone]" : match,
    );
}

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot === -1 ? "" : filename.slice(dot).toLowerCase();
}

export async function extractTextFromFile(file: File): Promise<string> {
  const ext = extensionOf(file.name);
  if (!(config.upload.allowedExtensions as readonly string[]).includes(ext)) {
    throw new AppError(`Unsupported file type "${ext || "unknown"}". Use PDF, TXT or MD.`, 415);
  }
  if (file.size > config.upload.maxBytes) {
    throw new AppError("File is larger than 5 MB.", 413);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());

  if (ext === ".pdf") {
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractText(pdf, { mergePages: true });
    return normalizeText(text);
  }
  return normalizeText(new TextDecoder().decode(bytes));
}
