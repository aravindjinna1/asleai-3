const CONFIGURED_PUBLIC_BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || "";

/**
 * Normalizes a configured backend base URL (e.g., https://quickround-api.onrender.com/)
 * to an origin/base without trailing slashes. Returns "" when using same-origin APIs.
 */
export function normalizeBackendBaseUrl(rawUrl?: string | null): string {
  const candidate = String(rawUrl ?? CONFIGURED_PUBLIC_BACKEND_URL).trim();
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
 * Resolves an HTTP/SSE endpoint path (like "/api/auth/me" or "/api/pricing/stream")
 * against NEXT_PUBLIC_BACKEND_URL when deployed separately (Vercel -> Render),
 * or keeps a same-origin relative path when hosted on a single server.
 */
export function apiUrl(pathOrUrl: string, overrideBaseUrl?: string): string {
  const input = String(pathOrUrl || "").trim();
  if (!input) return input;
  if (/^https?:\/\//i.test(input)) {
    return input;
  }
  const base = normalizeBackendBaseUrl(overrideBaseUrl);
  const normalizedPath = input.startsWith("/") ? input : `/${input}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

/**
 * Resolves a WebSocket endpoint path (like "/ws/listen?token=...")
 * against NEXT_PUBLIC_BACKEND_URL (upgrading https -> wss, http -> ws),
 * or falls back to window.location when same-origin.
 */
export function wsUrl(
  pathWithQuery: string,
  options?: { overrideBaseUrl?: string; windowLocation?: { protocol: string; host: string } }
): string {
  const input = String(pathWithQuery || "").trim();
  if (/^wss?:\/\//i.test(input)) {
    return input;
  }
  const normalizedPath = input.startsWith("/") ? input : `/${input}`;
  const base = normalizeBackendBaseUrl(options?.overrideBaseUrl);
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
