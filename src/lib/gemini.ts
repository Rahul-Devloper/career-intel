import { GoogleGenAI } from "@google/genai";
import { config } from "./config";
import { getEnv } from "./env";

let client: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI {
  if (!client) client = new GoogleGenAI({ apiKey: getEnv().GEMINI_API_KEY });
  return client;
}

/**
 * Documents and queries are embedded with different task types —
 * Gemini optimises each side of the search differently.
 */
export type EmbedTask = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

export async function embedTexts(texts: string[], taskType: EmbedTask): Promise<number[][]> {
  const vectors: number[][] = [];

  for (let i = 0; i < texts.length; i += config.embedBatchSize) {
    const batch = texts.slice(i, i + config.embedBatchSize);
    const res = await getGemini().models.embedContent({
      model: config.models.embedding,
      contents: batch,
      config: { taskType, outputDimensionality: config.embeddingDims },
    });

    const batchVectors = res.embeddings?.map((e) => e.values ?? []) ?? [];
    if (
      batchVectors.length !== batch.length ||
      batchVectors.some((v) => v.length !== config.embeddingDims)
    ) {
      throw new Error("Embedding response did not match the request (count or dimensions)");
    }
    vectors.push(...batchVectors);
  }

  return vectors;
}
