export const DEFAULT_BRIDGE_SESSION_KEY = "default";
export const MAX_ACTIVE_BRIDGE_SESSIONS = 16;
export const PREWARMED_PAGE_FAST_TTL_MS = 10 * 60 * 1000;

export function shouldRunHeadlessBridge(
  env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}
): boolean {
  const explicit = env.AI_BRIDGE_HEADLESS?.trim().toLowerCase();
  if (explicit === "false" || explicit === "0" || explicit === "no") {
    return false;
  }
  return true;
}

export function doesBridgeModeConflictWithHeadless(
  connectionMode: string | null | undefined,
  wantHeadless: boolean
): boolean {
  if (!connectionMode || connectionMode === "cdp") return false;
  const isCurrentlyHeadless =
    connectionMode === "background-headless" ||
    connectionMode === "cloud-headless" ||
    connectionMode === "cloud-fallback";
  const isCurrentlyVisible =
    connectionMode === "default-profile" ||
    connectionMode === "desktop-custom" ||
    connectionMode === "bridge-profile";
  if (wantHeadless && isCurrentlyVisible) return true;
  if (!wantHeadless && isCurrentlyHeadless) return true;
  return false;
}

export function resolveBridgeSessionKey(opts?: {
  userId?: string | null;
  assistantSessionId?: string | null;
  explicitKey?: string | null;
}): string {
  const explicit = String(opts?.explicitKey || "").trim();
  if (explicit) return explicit.slice(0, 140);

  const userId = String(opts?.userId || "").trim();
  if (userId) return `user:${userId.slice(0, 120)}`;

  const assistantId = String(opts?.assistantSessionId || "").trim();
  if (assistantId) return `assistant:${assistantId.slice(0, 120)}`;

  return DEFAULT_BRIDGE_SESSION_KEY;
}

export function isPrewarmedPageFresh(
  readyAtMs: number | undefined | null,
  nowMs: number = Date.now(),
  ttlMs: number = PREWARMED_PAGE_FAST_TTL_MS
): boolean {
  if (typeof readyAtMs !== "number" || !Number.isFinite(readyAtMs) || readyAtMs <= 0) {
    return false;
  }
  const age = nowMs - readyAtMs;
  return age >= 0 && age <= ttlMs;
}

export interface EvictableBridgeSession {
  key: string;
  lastUsedAt: number;
  busy: boolean;
  prewarming: boolean;
}

export function pickIdleSessionKeyToEvict(
  sessions: readonly EvictableBridgeSession[],
  protectedKey: string,
  maxSessions: number = MAX_ACTIVE_BRIDGE_SESSIONS
): string | null {
  if (sessions.length < maxSessions) return null;
  let oldest: EvictableBridgeSession | null = null;
  for (const s of sessions) {
    if (s.key === protectedKey || s.busy || s.prewarming) continue;
    if (!oldest || s.lastUsedAt < oldest.lastUsedAt) {
      oldest = s;
    }
  }
  return oldest ? oldest.key : null;
}
