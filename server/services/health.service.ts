import { connectToDatabase, getDbStatus } from "../db/client";
import type { DbStatusInfo } from "../../shared/types";

export interface HealthReport {
  ok: boolean;
  status: "healthy" | "degraded";
  uptimeSeconds: number;
  timestamp: string;
  db: DbStatusInfo;
  dbLatencyMs: number | null;
  memoryMb: {
    rss: number;
    heapUsed: number;
    heapTotal: number;
  };
}

export async function getHealthStatus(): Promise<HealthReport> {
  const start = Date.now();
  let dbLatencyMs: number | null = null;
  let dbHealthy = false;
  try {
    let db = await Promise.race([
      connectToDatabase().catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000))
    ]);
    if (!db && getDbStatus().mode === "atlas") {
      db = await connectToDatabase().catch(() => null);
    }
    if (db) {
      dbHealthy = await Promise.race([
        db.ping().catch(() => false),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2500))
      ]);
      dbLatencyMs = Date.now() - start;
    }
  } catch {
    dbHealthy = false;
  }

  const mem = process.memoryUsage();
  const toMb = (bytes: number) => Math.round((bytes / 1024 / 1024) * 10) / 10;
  const dbStatus = getDbStatus();

  return {
    ok: dbHealthy || dbStatus.mode === "connecting",
    status: dbHealthy ? "healthy" : "degraded",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    db: dbStatus,
    dbLatencyMs,
    memoryMb: {
      rss: toMb(mem.rss),
      heapUsed: toMb(mem.heapUsed),
      heapTotal: toMb(mem.heapTotal)
    }
  };
}
