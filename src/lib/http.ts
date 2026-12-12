import { ZodError } from "zod";
import { AppError } from "./errors";
import { logger } from "./logger";

/** One place that turns thrown errors into HTTP responses — no stack traces leak to the client. */
export function errorResponse(err: unknown, context: string): Response {
  if (err instanceof AppError) {
    return Response.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return Response.json({ error: err.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  }
  logger.error({ event: `${context}.error`, err }, "unhandled error");
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
