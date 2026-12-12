import { config } from "./config";
import { getGemini } from "./gemini";
import type { HistoryTurn, JobRef } from "./types";

/**
 * Follow-ups like "what about the other one?" are useless as a search query —
 * they mean nothing without the conversation. Before retrieval we ask the LLM
 * to rewrite the latest message into a standalone question. Only runs when
 * there IS history, so first questions cost no extra call.
 */
export function buildCondensePrompt(question: string, history: HistoryTurn[], jobs: JobRef[]): string {
  const transcript = history
    .slice(-config.chat.condenseHistoryTurns)
    .map((t) => `${t.role === "user" ? "User" : "Assistant"}: ${t.content.slice(0, config.chat.condenseTurnChars)}`)
    .join("\n");
  const jobList = jobs.map((j) => `Job #${j.number}: ${j.title}`).join("\n");

  return `Rewrite the user's latest message as a standalone question that can be understood without the conversation.
- Refer to jobs explicitly as "Job #N" whenever the user means specific jobs (e.g. "the other one", "that role", "the first job").
- If "the other one(s)" could mean several jobs, name all of them.
- Do not answer the question. Do not add new topics. Output only the rewritten question.

Jobs:
${jobList}

Conversation:
${transcript}

Latest message: ${question}

Standalone question:`;
}

export async function condenseQuestion(question: string, history: HistoryTurn[], jobs: JobRef[]): Promise<string> {
  if (history.length === 0) return question;

  const res = await getGemini().models.generateContent({
    model: config.models.chat,
    contents: buildCondensePrompt(question, history, jobs),
    config: { temperature: 0, maxOutputTokens: 200, thinkingConfig: { thinkingBudget: 0 } },
  });
  const rewritten = res.text?.trim().replace(/^"|"$/g, "");
  // Fall back to the original rather than failing the whole answer
  return rewritten && rewritten.length <= config.chat.maxQuestionChars ? rewritten : question;
}
