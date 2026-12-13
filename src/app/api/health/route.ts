import { connection } from "next/server";
import { getPool } from "@/lib/db";
import { logger } from "@/lib/logger";

/** Liveness + DB readiness, used by the Docker healthcheck (and a load balancer in production). */
export async function GET() {
  await connection();
  try {
    await getPool().query("SELECT 1");
    return Response.json({ status: "ok", db: "up" });
  } catch (err) {
    logger.error({ event: "health.db_down", err }, "health check failed");
    return Response.json({ status: "degraded", db: "down" }, { status: 503 });
  }
}
