import { z } from "zod";

const envSchema = z.object({
  GEMINI_API_KEY: z
    .string()
    .min(1, "GEMINI_API_KEY is required")
    .refine((v) => v !== "your_gemini_api_key", "GEMINI_API_KEY is still the placeholder from .env.example"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  LOG_LEVEL: z.string().default("info"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

/** Validated lazily so pure modules (and their tests) never need real secrets. */
export function getEnv(): Env {
  if (!cached) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      // A config problem is a server error, not a bad request — fail loudly in the logs.
      throw new Error(`Invalid environment: ${result.error.issues.map((i) => i.message).join("; ")}`);
    }
    cached = result.data;
  }
  return cached;
}
