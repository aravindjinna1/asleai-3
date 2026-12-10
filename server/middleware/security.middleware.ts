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

export function normalizeOriginPattern(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/\/+$/, "")
    .toLowerCase();
}

export function parseAllowedCorsOrigins(
  corsOrigin = "",
  frontendUrl = ""
): string[] | null {
  const rawCombined = [corsOrigin, frontendUrl].filter(Boolean).join(",");
  const list = rawCombined
    .split(",")
    .map(normalizeOriginPattern)
    .filter(Boolean);
  if (list.length === 0 || list.includes("*")) {
    return null;
  }
  return Array.from(new Set(list));
}

export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedPatterns: string[] | null
): boolean {
  if (!origin || !allowedPatterns || allowedPatterns.length === 0) {
    return true;
  }
  const normalizedOrigin = normalizeOriginPattern(origin);
  if (!normalizedOrigin) return true;

  for (const pattern of allowedPatterns) {
    if (pattern === "*") return true;
    if (pattern === normalizedOrigin) return true;

    // Support wildcard subdomain entries such as "https://*.vercel.app"
    if (pattern.includes("*.")) {
      try {
        const parsedOrigin = new URL(normalizedOrigin);
        const [schemePart, hostPattern] = pattern.split("://");
        if (
          schemePart &&
          hostPattern &&
          parsedOrigin.protocol === `${schemePart}:` &&
          hostPattern.startsWith("*.")
        ) {
          const suffix = hostPattern.slice(1); // ".vercel.app"
          const host = parsedOrigin.hostname.toLowerCase();
          if (host.endsWith(suffix) && host.length > suffix.length) {
            return true;
          }
        }
      } catch {
        // Ignore malformed pattern or origin
      }
    }
  }
  return false;
}

export function createCorsMiddleware() {
  const cfg = getConfig();
  const configuredOrigins = parseAllowedCorsOrigins(cfg.corsOrigin, cfg.frontendUrl);

  return cors({
    origin: (origin, callback) => {
      if (isAllowedCorsOrigin(origin, configuredOrigins)) {
        callback(null, true);
        return;
      }
      callback(new Error("CORS origin not allowed"));
    },
    credentials: true
  });
}
