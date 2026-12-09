import fs from "fs";
import http from "http";
import path from "path";
import next from "next";
import express from "express";
import { getConfig } from "./config/env";
import { createApiApp } from "./app";
import { closeDatabase, connectToDatabase } from "./db/client";
import {
  ensureDesktopReleasesSeeded,
  ensurePricingCardsSeeded,
  getProductConfigRepo
} from "./db/admin.repo";
import { closeBrowserBridge } from "./services/ai-providers.service";
import { warmUpLocalWhisper } from "./services/speech.service";
import { terminateOcrWorker } from "./services/ocr.service";
import { createListenWebSocketHandler } from "./ws/listen.ws";
import { logger } from "./utils/logger";

function isServerPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
  } catch {
    return false;
  }
  try {
    const cmdlinePath = `/proc/${pid}/cmdline`;
    if (fs.existsSync(cmdlinePath)) {
      const cmdline = fs.readFileSync(cmdlinePath, "utf8").replace(/\0/g, " ");
      if (cmdline && !/(node|tsx|next)/i.test(cmdline)) {
        return false;
      }
    }
  } catch {
    // Non-Linux or unreadable /proc entry; fall back to kill(pid, 0) result
  }
  return true;
}

function getNextDevLockPath(): string {
  return path.join(process.cwd(), ".next", "dev", "lock");
}

function removeOwnDevLock(): void {
  try {
    const lockPath = getNextDevLockPath();
    if (!fs.existsSync(lockPath)) return;
    const raw = fs.readFileSync(lockPath, "utf8");
    const parsed = JSON.parse(raw) as { pid?: unknown };
    if (!parsed.pid || parsed.pid === process.pid) {
      fs.rmSync(lockPath, { force: true });
    }
  } catch {
    // Best-effort cleanup
  }
}

async function clearStaleNextDevLock(): Promise<void> {
  const lockPath = getNextDevLockPath();
  try {
    if (!fs.existsSync(lockPath)) return;
    const raw = fs.readFileSync(lockPath, "utf8");
    let lockPid = 0;
    try {
      const parsed = JSON.parse(raw) as { pid?: unknown };
      if (typeof parsed.pid === "number") lockPid = parsed.pid;
    } catch {
      // Corrupt lock file — safe to remove
    }

    if (lockPid && isServerPidAlive(lockPid)) {
      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 150));
        if (!isServerPidAlive(lockPid)) break;
      }
    }

    if (!lockPid || !isServerPidAlive(lockPid)) {
      fs.rmSync(lockPath, { force: true });
    }
  } catch {
    // Non-fatal
  }
}

export async function bootstrap(): Promise<void> {
  const cfg = getConfig();
  const dev = cfg.nodeEnv !== "production";

  if (dev) {
    await clearStaleNextDevLock();
  }

  // Begin MongoDB connection early in parallel with Next.js preparation
  connectToDatabase()
    .then(async () => {
      await Promise.all([
        ensurePricingCardsSeeded(),
        getProductConfigRepo(),
        ensureDesktopReleasesSeeded()
      ]);
    })
    .catch((err) =>
      logger.warn("DB init warning", { error: err instanceof Error ? err.message : String(err) })
    );

  const nextApp = next({ dev, dir: process.cwd() });
  const nextHandler = nextApp.getRequestHandler();

  try {
    await nextApp.prepare();
  } catch (err) {
    logger.error("Next.js prepare failed", {
      error: err instanceof Error ? err.stack || err.message : String(err)
    });
    throw err;
  }

  const app = createApiApp();
  app.use("/public", express.static(path.join(process.cwd(), "public")));

  // Delegate all non-API routes to Next.js App Router
  app.all("*", (req, res) => {
    return nextHandler(req, res);
  });

  const httpServer = http.createServer(app);
  const listenWs = createListenWebSocketHandler();
  let whisperWarmupTimer: NodeJS.Timeout | null = null;

  httpServer.on("upgrade", (req, socket, head) => {
    const pathname = req.url?.split("?")[0] || "";
    if (pathname === "/ws/listen" || pathname === "/ws/listen/") {
      listenWs.handleUpgrade(req, socket, head);
      return;
    }
    // Preserve Next.js dev HMR socket upgrades when active
    if (dev) {
      const nextUpgrade = (
        nextApp as unknown as {
          getUpgradeHandler?: () => (req: http.IncomingMessage, socket: unknown, head: Buffer) => void;
        }
      ).getUpgradeHandler?.();
      if (nextUpgrade) {
        nextUpgrade(req, socket, head);
        return;
      }
    }
    socket.destroy();
  });

  let activePort = cfg.port;
  let bindRetries = 0;
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE" && bindRetries < 8) {
      bindRetries += 1;
      logger.warn(`Port ${activePort} busy during restart; retrying (${bindRetries}/8)...`);
      setTimeout(() => {
        httpServer.listen(activePort, "0.0.0.0");
      }, 350);
      return;
    }
    if (err.code === "EADDRINUSE" && activePort !== 3000) {
      logger.warn(`Port ${activePort} is in use; falling back to port 3000.`);
      activePort = 3000;
      httpServer.listen(3000, "0.0.0.0");
      return;
    }
    logger.error("HTTP server failed to bind", {
      port: activePort,
      code: err.code,
      error: err.message
    });
    process.exit(1);
  });

  httpServer.listen(activePort, "0.0.0.0", () => {
    logger.info(`AI Bridge SaaS server running at http://0.0.0.0:${activePort}`, {
      env: cfg.nodeEnv
    });

    if (dev) {
      // Pre-compile homepage immediately so browser / preview probes hit warm SSR
      const warmReq = http.get(`http://127.0.0.1:${activePort}/`, (res) => {
        res.resume();
      });
      warmReq.on("error", () => {});
    }

    const isCloudRunServerless = Boolean(process.env.K_SERVICE);
    if (
      cfg.nodeEnv !== "test" &&
      !isCloudRunServerless &&
      process.env.AI_BRIDGE_WARMUP_WHISPER !== "false"
    ) {
      whisperWarmupTimer = setTimeout(() => {
        warmUpLocalWhisper();
      }, 1500);
      whisperWarmupTimer.unref();
    }
  });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info("Shutting down gracefully...", { signal });

    if (whisperWarmupTimer) {
      clearTimeout(whisperWarmupTimer);
      whisperWarmupTimer = null;
    }

    // Release port 3000 and remove Next.js dev lock immediately before closing workers
    listenWs.closeAll();
    httpServer.closeIdleConnections?.();
    httpServer.closeAllConnections?.();
    httpServer.close();
    if (dev) {
      removeOwnDevLock();
    }

    const forceExit = setTimeout(() => process.exit(0), 1200);
    forceExit.unref();

    await Promise.race([
      Promise.allSettled([
        (nextApp as unknown as { close?: () => Promise<void> }).close?.() ?? Promise.resolve(),
        closeBrowserBridge(),
        terminateOcrWorker(),
        closeDatabase()
      ]),
      new Promise((r) => setTimeout(r, 900))
    ]);

    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}
