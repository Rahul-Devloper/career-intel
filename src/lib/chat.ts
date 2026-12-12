import { config } from "./config";
import { getGemini } from "./gemini";
import { condenseQuestion } from "./condense";
import { hasResume, listJobs, resolveJobReferences } from "./jobs";
import { logger } from "./logger";
import { buildUserPrompt, extractCitations, numberSources, SYSTEM_PROMPT, type NumberedSource } from "./prompt";
import { retrieve } from "./retrieval";
import type { ChatEvent, HistoryTurn, PublicSource, RetrievalDebug, Timings, Usage } from "./types";

export interface ChatRequest {
  question: string;
  /** job picked in the UI; overrides anything parsed from the question */
  jobId?: string | null;
  history?: HistoryTurn[];
}

function toPublicSource(s: NumberedSource): PublicSource {
  return {
    sourceId: s.sourceId,
    docType: s.docType,
    docTitle: s.docTitle,
    section: s.section,
    content: s.content,
    similarity: s.similarity === null ? null : Number(s.similarity.toFixed(3)),
    matchedBy: s.matchedBy,
  };
}

export async function* answerQuestion(req: ChatRequest): AsyncGenerator<ChatEvent> {
  const started = Date.now();
  const log = logger.child({ requestId: crypto.randomUUID() });

  const [resumeExists, jobs] = await Promise.all([hasResume(), listJobs()]);
  if (!resumeExists || jobs.length === 0) {
    yield { type: "refusal", reason: "Upload your resume and at least one job posting first." };
    return;
  }

  const history = (req.history ?? []).slice(-config.chat.maxHistoryTurns);
  const standalone = await condenseQuestion(req.question, history, jobs);
  const searchedFor = standalone !== req.question ? standalone : null;

  // A job picked in the UI wins; otherwise look for "Job #2" etc. in the (rewritten) question
  const picked = req.jobId ? jobs.filter((j) => j.id === req.jobId) : [];
  const focusJobs = picked.length ? picked : resolveJobReferences(standalone, jobs);
  const jobScope = (focusJobs.length ? focusJobs : jobs).map((j) => j.id);

  const retrieval = await retrieve(standalone, jobScope);
  const retrievalMs = Date.now() - started;
  const debug: RetrievalDebug = {
    bestSimilarity: Number(retrieval.bestSimilarity.toFixed(3)),
    threshold: config.retrieval.minSimilarity,
    resumeChunks: retrieval.resumeChunks.length,
    resumeMode: retrieval.resumeMode,
    jobChunks: retrieval.jobChunks.length,
  };

  log.info({
    event: "chat.retrieval",
    question: req.question,
    searchedFor,
    focusJobs: focusJobs.map((j) => j.number),
    ...debug,
    retrievalMs,
  });

  // Guardrail: nothing relevant retrieved -> don't call the LLM at all,
  // so it can't fall back on general knowledge and make things up.
  if (!retrieval.isRelevant) {
    yield {
      type: "refusal",
      reason: "I couldn't find anything in your resume or the job postings related to that. Try asking about skills, experience, fit or interview prep.",
      retrieval: debug,
    };
    return;
  }

  const sources = numberSources(retrieval.resumeChunks, retrieval.jobChunks);
  yield { type: "meta", focusJobs, searchedFor, sources: sources.map(toPublicSource), retrieval: debug };

  const historyContents = history.map((t) => ({
    role: t.role === "assistant" ? "model" : "user",
    parts: [{ text: t.content }],
  }));

  const llmStarted = Date.now();
  const stream = await getGemini().models.generateContentStream({
    model: config.models.chat,
    contents: [
      ...historyContents,
      { role: "user", parts: [{ text: buildUserPrompt(req.question, sources, focusJobs, jobs, searchedFor, retrieval.resumeMode) }] },
    ],
    config: {
      systemInstruction: SYSTEM_PROMPT,
      temperature: config.chat.temperature,
      // 2.5 Flash otherwise spends output tokens on hidden "thinking" before answering
      thinkingConfig: { thinkingBudget: 0 },
    },
  });

  let answer = "";
  const usage: Usage = { promptTokens: 0, outputTokens: 0 };
  for await (const chunk of stream) {
    const text = chunk.text ?? "";
    if (text) {
      answer += text;
      yield { type: "delta", text };
    }
    if (chunk.usageMetadata) {
      usage.promptTokens = chunk.usageMetadata.promptTokenCount ?? usage.promptTokens;
      usage.outputTokens = chunk.usageMetadata.candidatesTokenCount ?? usage.outputTokens;
    }
  }

  const citedSourceIds = extractCitations(answer, sources.map((s) => s.sourceId));
  const timings: Timings = { retrievalMs, llmMs: Date.now() - llmStarted, totalMs: Date.now() - started };

  log.info({ event: "chat.done", citedSourceIds, uncited: citedSourceIds.length === 0, ...usage, ...timings });
  yield { type: "done", citedSourceIds, usage, timings };
}
