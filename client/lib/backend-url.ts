export const PRODUCTION_BACKEND_URL = "https://quickroundai.onrender.com";
export const LOCAL_BACKEND_URL = "http://localhost:3000";
export const PRODUCTION_FRONTEND_HOST = "asleai-3.vercel.app";

const CONFIGURED_PUBLIC_BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "";

export interface BrowserLocationLike {
  protocol: string;
  host: string;
  hostname?: string;
  port?: string;
}

/**
 * Normalizes a configured backend base URL (e.g., https://quickroundai.onrender.com/)
 * to an origin/base without trailing slashes. Returns "" when using same-origin APIs.
 */
export function normalizeBackendBaseUrl(rawUrl?: string | null): string {
  const candidate = String(rawUrl ?? "").trim();
  if (!candidate) return "";
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return candidate.replace(/\/+$/, "");
  }
}

/**
 * Resolves automatic fallback backend URL when NEXT_PUBLIC_BACKEND_URL is not explicitly set:
 * - Vercel hosted frontend (asleai-3.vercel.app / *.vercel.app) -> Render backend
 * - Local Next.js dev server on another port (e.g. localhost:3001) -> http://localhost:3000
 * - Combined local/preview host (localhost:3000, *.run.app) -> "" (same-origin)
 */
export function resolveFallbackBackendBaseUrl(
  loc?: BrowserLocationLike | null
): string {
  const browserLoc =
    loc !== undefined
      ? loc
      : typeof window !== "undefined"
        ? {
            protocol: window.location.protocol,
            host: window.location.host,
            hostname: window.location.hostname,
            port: window.location.port
          }
        : null;

  if (!browserLoc || !browserLoc.host) {
    return "";
  }

  const hostWithoutPort = (browserLoc.hostname || browserLoc.host.split(":")[0] || "").toLowerCase();
  const port =
    browserLoc.port !== undefined
      ? browserLoc.port
      : browserLoc.host.includes(":")
        ? browserLoc.host.split(":")[1]
        : "";

  if (
    hostWithoutPort === PRODUCTION_FRONTEND_HOST ||
    hostWithoutPort.endsWith(".vercel.app")
  ) {
    return PRODUCTION_BACKEND_URL;
  }

  if (
    (hostWithoutPort === "localhost" || hostWithoutPort === "127.0.0.1") &&
    port &&
    port !== "3000"
  ) {
    return LOCAL_BACKEND_URL;
  }

  return "";
}

export function resolveBackendBaseUrl(options?: {
  overrideBaseUrl?: string;
  windowLocation?: BrowserLocationLike | null;
}): string {
  if (options?.overrideBaseUrl !== undefined) {
    return normalizeBackendBaseUrl(options.overrideBaseUrl);
  }
  const configured = normalizeBackendBaseUrl(CONFIGURED_PUBLIC_BACKEND_URL);
  if (configured) {
    return configured;
  }
  return resolveFallbackBackendBaseUrl(options?.windowLocation);
}

/**
 * Resolves an HTTP/SSE endpoint path (like "/api/auth/me" or "/api/pricing/stream")
 * against NEXT_PUBLIC_BACKEND_URL when deployed separately (Vercel -> Render),
 * falls back cleanly for asleai-3.vercel.app and localhost, or stays same-origin on port 3000.
 */
export function apiUrl(pathOrUrl: string, overrideBaseUrl?: string): string {
  const input = String(pathOrUrl || "").trim();
  if (!input) return input;
  if (/^https?:\/\//i.test(input)) {
    return input;
  }
  const base = resolveBackendBaseUrl({ overrideBaseUrl });
  const normalizedPath = input.startsWith("/") ? input : `/${input}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

/**
 * Resolves a WebSocket endpoint path (like "/ws/listen?token=...")
 * against NEXT_PUBLIC_BACKEND_URL (upgrading https -> wss, http -> ws),
 * or falls back to Render/local backend / window.location.
 */
export function wsUrl(
  pathWithQuery: string,
  options?: { overrideBaseUrl?: string; windowLocation?: BrowserLocationLike | null }
): string {
  const input = String(pathWithQuery || "").trim();
  if (/^wss?:\/\//i.test(input)) {
    return input;
  }
  const normalizedPath = input.startsWith("/") ? input : `/${input}`;
  const base = resolveBackendBaseUrl(options);
  if (base) {
    const wsBase = base.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
    return `${wsBase}${normalizedPath}`;
  }

  const loc =
    options?.windowLocation ||
    (typeof window !== "undefined"
      ? { protocol: window.location.protocol, host: window.location.host }
      : null);
  if (!loc || !loc.host) {
    return normalizedPath;
  }
  const protocol = loc.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${loc.host}${normalizedPath}`;
}
