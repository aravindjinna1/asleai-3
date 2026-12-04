export function parseJwtExpiryMs(token: string): number | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf8");
    const payload = JSON.parse(json) as { exp?: unknown };
    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

export function isJwtExpiredOrExpiringSoon(
  token: string,
  nowMs = Date.now(),
  skewMs = 60_000
): boolean {
  if (!token || typeof token !== "string") return true;
  const expMs = parseJwtExpiryMs(token);
  if (expMs === null) return false;
  return expMs - skewMs <= nowMs;
}

export function getWsReconnectDelayMs(attemptIndex: number): number {
  const safeAttempt = Math.max(0, Math.floor(attemptIndex));
  const schedule = [400, 1000, 2200];
  return schedule[Math.min(safeAttempt, schedule.length - 1)];
}

export function hasLiveMediaTrack(
  tracks: Array<{ readyState?: string }> | null | undefined
): boolean {
  if (!Array.isArray(tracks) || tracks.length === 0) return false;
  return tracks.some((t) => t?.readyState === "live");
}
