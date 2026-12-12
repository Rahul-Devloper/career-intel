import pino from "pino";

/** Structured JSON logs — one line per event, easy to ship to any log backend. */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  base: { service: "career-intel" },
});
