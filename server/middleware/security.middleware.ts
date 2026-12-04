import helmet from "helmet";
import cors from "cors";
import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { getConfig } from "../config/env";

export const securityHeadersMiddleware = helmet({
  contentSecurityPolicy: false,
  frameguard: false,
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" }
});

export function permissionsPolicyMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader("Permissions-Policy", "display-capture=*, microphone=*");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
}

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const existing = req.headers["x-request-id"];
  const requestId =
    typeof existing === "string" && existing.trim()
      ? existing.trim().slice(0, 64)
      : crypto.randomUUID();
  req.headers["x-request-id"] = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}

export function createCorsMiddleware() {
  const cfg = getConfig();
  const configuredOrigins = cfg.corsOrigin
    ? cfg.corsOrigin.split(",").map((s) => s.trim()).filter(Boolean)
    : null;

  return cors({
    origin: (origin, callback) => {
      if (!origin || !configuredOrigins) {
        callback(null, true);
        return;
      }
      if (configuredOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("CORS origin not allowed"));
    },
    credentials: true
  });
}
