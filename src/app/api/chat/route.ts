import { z } from "zod";
import { answerQuestion } from "@/lib/chat";
import type { ChatEvent } from "@/lib/types";
import { config } from "@/lib/config";
import { errorResponse } from "@/lib/http";
import { logger } from "@/lib/logger";

const chatSchema = z.object({
  question: z.string().trim().min(1, "Ask a question").max(config.chat.maxQuestionChars, "Question is too long"),
  jobId: z.uuid().nullish(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
    .max(20)
    .optional(),
});

/**
 * Streams the answer as NDJSON: a "meta" line with the retrieved sources,
 * then "delta" lines as text arrives, then a "done" line with citations,
 * token usage and timings.
 */
export async function POST(request: Request) {
  let body: z.infer<typeof chatSchema>;
  try {
    body = chatSchema.parse(await request.json());
  } catch (err) {
    return errorResponse(err, "chat.validate");
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ChatEvent) =>
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        for await (const event of answerQuestion(body)) send(event);
      } catch (err) {
        logger.error({ event: "chat.error", err }, "chat failed");
        send({ type: "error", message: "Something went wrong while answering. Please try again." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
