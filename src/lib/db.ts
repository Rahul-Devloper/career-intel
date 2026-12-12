import { Pool } from "pg";
import { getEnv } from "./env";

// Reuse one pool across hot reloads in dev, otherwise every save leaks connections.
const globalForDb = globalThis as unknown as { pgPool?: Pool };

export function getPool(): Pool {
  if (!globalForDb.pgPool) {
    globalForDb.pgPool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 10 });
  }
  return globalForDb.pgPool;
}

/** pgvector expects the literal form "[0.1,0.2,...]" */
export function toPgVector(values: number[]): string {
  return `[${values.join(",")}]`;
}
