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

export const DEFAULT_ALLOWED_CORS_ORIGINS: readonly string[] = [
  "https://asleai-3.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3001"
];

export function normalizeOriginPattern(raw: string): string {
  return String(raw || "")
    .trim()
    .replace(/\/+$/, "")
    .toLowerCase();
}

function splitOriginEntries(raw: string): string[] {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => normalizeOriginPattern(String(item || ""))).filter(Boolean);
      }
    } catch {
      // Fall through to comma-separated parsing
    }
  }
  return trimmed
    .split(",")
    .map(normalizeOriginPattern)
    .filter(Boolean);
}

export function parseAllowedCorsOrigins(
  corsOrigin = "",
  frontendUrl = ""
): string[] | null {
  const configured = [
    ...splitOriginEntries(corsOrigin),
    ...splitOriginEntries(frontendUrl)
  ];
  if (configured.includes("*")) {
    return null;
  }
  return Array.from(
    new Set([
      ...DEFAULT_ALLOWED_CORS_ORIGINS.map(normalizeOriginPattern),
      ...configured
    ])
  );
}

export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedPatterns: string[] | null,
  requestHost?: string
): boolean {
  if (!origin || !allowedPatterns || allowedPatterns.length === 0) {
    return true;
  }
  const normalizedOrigin = normalizeOriginPattern(origin);
  if (!normalizedOrigin) return true;

  if (requestHost) {
    try {
      const parsedOrigin = new URL(normalizedOrigin);
      const cleanReqHost = requestHost.split(",")[0].trim().toLowerCase();
      if (cleanReqHost && parsedOrigin.host.toLowerCase() === cleanReqHost) {
        return true;
      }
    } catch {
      // Ignore malformed origin header
    }
  }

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

  return cors((req, callback) => {
    const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
    const rawHost = req.headers["x-forwarded-host"] || req.headers.host;
    const requestHost = (Array.isArray(rawHost) ? rawHost[0] : rawHost)?.split(",")[0]?.trim();

    if (isAllowedCorsOrigin(origin, configuredOrigins, requestHost)) {
      callback(null, { origin: true, credentials: true });
      return;
    }
    callback(new Error("CORS origin not allowed"));
  });
}
