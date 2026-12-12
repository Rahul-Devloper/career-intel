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
