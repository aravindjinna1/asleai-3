import { PRICING_PLANS } from "./pricing";

export const FREE_TRIAL_SECONDS = 30 * 60; // 30 minutes
export const MAX_FREE_PAUSES = 3;
export const MAX_PAUSE_HISTORY_ITEMS = 25;
export const DEFAULT_PRO_HOURS =
  Number(PRICING_PLANS.find((p) => p.id === "pro")?.listenHoursLimit ?? 10) || 10;
export const DEFAULT_PREMIUM_HOURS =
  Number(PRICING_PLANS.find((p) => p.id === "premium")?.listenHoursLimit ?? 35) || 35;

export interface UsagePauseRecord {
  pausedAt: string;
  resumedAt: string | null;
}

export interface FreeUsageTimerBucket {
  totalSeconds: number;
  usedSeconds: number;
  isPaused: boolean;
  pauseCount: number;
  maxPauses: number;
  pauses: UsagePauseRecord[];
  updatedAt: string;
}

export interface PaidUsageTimerBucket {
  totalSeconds: number;
  usedSeconds: number;
  periodStart: string | null;
  periodEnd: string | null;
  updatedAt: string;
}

/**
 * Stored directly on the `users` collection document (`user.usageTimer`).
 * Intentionally stores ONLY timer durations and free-tier pause timestamps/counts —
 * never tool names (listen / read-screen / chat).
 */
export interface UserUsageTimerDoc {
  free: FreeUsageTimerBucket;
  pro: PaidUsageTimerBucket;
  premium: PaidUsageTimerBucket;
  plans?: Record<string, PaidUsageTimerBucket>;
}

export type UsageTimerTier = "free" | "pro" | "premium" | string;
export type UsageTimerCountMode = "workspace" | "ai_usage";

export interface UsageTimerState {
  tier: UsageTimerTier;
  planId: string;
  planName: string;
  countMode: UsageTimerCountMode;
  totalSeconds: number;
  usedSeconds: number;
  remainingSeconds: number;
  isPaused: boolean;
  pauseCount: number;
  maxPauses: number;
  pausesRemaining: number;
  canPause: boolean;
  canResume: boolean;
  pauses: UsagePauseRecord[];
  isExpired: boolean;
  canUseWorkspace: boolean;
  periodEnd: string | null;
  updatedAt: string;
}

export interface SubscriptionTimerInput {
  planId: string;
  planName?: string;
  status: string;
  currentPeriodStart?: string | Date | null;
  currentPeriodEnd?: string | Date | null;
}

function toSafeIso(value: unknown, fallbackIso: string): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return fallbackIso;
}

function toNullableIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return null;
}

function clampSeconds(raw: unknown, max: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(Math.max(0, max), Math.round(num));
}

export function hoursToSeconds(hours: unknown, fallbackHours = 0): number {
  const numeric = Number(hours);
  const effective = Number.isFinite(numeric) && numeric >= 0 ? numeric : fallbackHours;
  return Math.max(0, Math.round(effective * 3600));
}

export function createDefaultUsageTimerDoc(
  nowIso = new Date().toISOString(),
  proHours = DEFAULT_PRO_HOURS,
  premiumHours = DEFAULT_PREMIUM_HOURS
): UserUsageTimerDoc {
  return {
    free: {
      totalSeconds: FREE_TRIAL_SECONDS,
      usedSeconds: 0,
      isPaused: false,
      pauseCount: 0,
      maxPauses: MAX_FREE_PAUSES,
      pauses: [],
      updatedAt: nowIso
    },
    pro: {
      totalSeconds: hoursToSeconds(proHours, DEFAULT_PRO_HOURS),
      usedSeconds: 0,
      periodStart: null,
      periodEnd: null,
      updatedAt: nowIso
    },
    premium: {
      totalSeconds: hoursToSeconds(premiumHours, DEFAULT_PREMIUM_HOURS),
      usedSeconds: 0,
      periodStart: null,
      periodEnd: null,
      updatedAt: nowIso
    },
    plans: {}
  };
}

function normalizePauseRecords(raw: unknown, fallbackIso: string): UsagePauseRecord[] {
  if (!Array.isArray(raw)) return [];
  const normalized: UsagePauseRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const pausedAt = toSafeIso(rec.pausedAt, fallbackIso);
    const resumedAt = toNullableIso(rec.resumedAt);
    normalized.push({ pausedAt, resumedAt });
  }
  return normalized.slice(-MAX_PAUSE_HISTORY_ITEMS);
}

function normalizePaidBucket(
  raw: unknown,
  expectedTotalSeconds: number,
  nowIso: string
): PaidUsageTimerBucket {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const totalSeconds =
    expectedTotalSeconds > 0
      ? expectedTotalSeconds
      : Math.max(0, Math.round(Number(rec.totalSeconds ?? 0)));
  const usedSeconds = clampSeconds(rec.usedSeconds, totalSeconds || Number.MAX_SAFE_INTEGER);
  return {
    totalSeconds,
    usedSeconds,
    periodStart: toNullableIso(rec.periodStart),
    periodEnd: toNullableIso(rec.periodEnd),
    updatedAt: toSafeIso(rec.updatedAt, nowIso)
  };
}

export function normalizeUsageTimerDoc(
  raw: unknown,
  nowIso = new Date().toISOString(),
  planHoursById?: Record<string, number>
): UserUsageTimerDoc {
  const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const rawFree =
    rec.free && typeof rec.free === "object" ? (rec.free as Record<string, unknown>) : {};

  const freeTotal = FREE_TRIAL_SECONDS;
  const pauseCount = Math.min(
    MAX_FREE_PAUSES,
    Math.max(0, Math.trunc(Number(rawFree.pauseCount ?? 0) || 0))
  );
  const pauses = normalizePauseRecords(rawFree.pauses, nowIso);
  const usedSeconds = clampSeconds(rawFree.usedSeconds, freeTotal);
  const remainingFree = Math.max(0, freeTotal - usedSeconds);
  const isPaused = Boolean(rawFree.isPaused) && remainingFree > 0;

  const hasExplicitPro =
    planHoursById?.pro !== undefined && Number.isFinite(planHoursById.pro);
  const rawProObj =
    rec.pro && typeof rec.pro === "object" ? (rec.pro as Record<string, unknown>) : {};
  const existingProTotal = Number(rawProObj.totalSeconds ?? 0);
  const proTotal = hasExplicitPro
    ? hoursToSeconds(planHoursById!.pro, DEFAULT_PRO_HOURS)
    : Number.isFinite(existingProTotal) && existingProTotal > 0
      ? Math.round(existingProTotal)
      : hoursToSeconds(DEFAULT_PRO_HOURS, DEFAULT_PRO_HOURS);

  const hasExplicitPremium =
    planHoursById?.premium !== undefined && Number.isFinite(planHoursById.premium);
  const rawPremObj =
    rec.premium && typeof rec.premium === "object"
      ? (rec.premium as Record<string, unknown>)
      : {};
  const existingPremTotal = Number(rawPremObj.totalSeconds ?? 0);
  const premiumTotal = hasExplicitPremium
    ? hoursToSeconds(planHoursById!.premium, DEFAULT_PREMIUM_HOURS)
    : Number.isFinite(existingPremTotal) && existingPremTotal > 0
      ? Math.round(existingPremTotal)
      : hoursToSeconds(DEFAULT_PREMIUM_HOURS, DEFAULT_PREMIUM_HOURS);

  const normalizedPlans: Record<string, PaidUsageTimerBucket> = {};
  if (rec.plans && typeof rec.plans === "object") {
    for (const [key, val] of Object.entries(rec.plans as Record<string, unknown>)) {
      const cleanId = key.trim().toLowerCase();
      if (!cleanId || cleanId === "free" || cleanId === "pro" || cleanId === "premium") continue;
      const customHours = planHoursById?.[cleanId];
      const expectedTotal =
        customHours !== undefined ? hoursToSeconds(customHours, 0) : 0;
      normalizedPlans[cleanId] = normalizePaidBucket(val, expectedTotal, nowIso);
    }
  }

  return {
    free: {
      totalSeconds: freeTotal,
      usedSeconds,
      isPaused,
      pauseCount,
      maxPauses: MAX_FREE_PAUSES,
      pauses,
      updatedAt: toSafeIso(rawFree.updatedAt, nowIso)
    },
    pro: normalizePaidBucket(rec.pro, proTotal, nowIso),
    premium: normalizePaidBucket(rec.premium, premiumTotal, nowIso),
    ...(Object.keys(normalizedPlans).length > 0 ? { plans: normalizedPlans } : { plans: {} })
  };
}

export function resolveActiveTimerTier(
  subscription: SubscriptionTimerInput | null,
  nowMs = Date.now()
): UsageTimerTier {
  if (!subscription) return "free";
  const planId = String(subscription.planId || "")
    .trim()
    .toLowerCase();
  if (!planId || planId === "trial" || planId === "free") {
    return "free";
  }

  const status = String(subscription.status || "").trim().toLowerCase();
  if (status !== "active") {
    return "free";
  }

  if (subscription.currentPeriodEnd) {
    const endMs = new Date(subscription.currentPeriodEnd).getTime();
    if (Number.isFinite(endMs) && endMs <= nowMs) {
      return "free";
    }
  }

  return planId;
}

function getPaidBucketRef(doc: UserUsageTimerDoc, tier: string): PaidUsageTimerBucket {
  if (tier === "pro") return doc.pro;
  if (tier === "premium") return doc.premium;
  if (!doc.plans) doc.plans = {};
  if (!doc.plans[tier]) {
    doc.plans[tier] = {
      totalSeconds: 0,
      usedSeconds: 0,
      periodStart: null,
      periodEnd: null,
      updatedAt: new Date().toISOString()
    };
  }
  return doc.plans[tier];
}

function setPaidBucket(doc: UserUsageTimerDoc, tier: string, bucket: PaidUsageTimerBucket): UserUsageTimerDoc {
  if (tier === "pro") {
    return { ...doc, pro: bucket };
  }
  if (tier === "premium") {
    return { ...doc, premium: bucket };
  }
  return {
    ...doc,
    plans: {
      ...(doc.plans || {}),
      [tier]: bucket
    }
  };
}

export function syncTimerBucketWithSubscription(
  rawDoc: UserUsageTimerDoc,
  options: {
    tier: UsageTimerTier;
    planHours?: number;
    periodStart?: string | Date | null;
    periodEnd?: string | Date | null;
    nowIso?: string;
  }
): UserUsageTimerDoc {
  const nowIso = options.nowIso || new Date().toISOString();
  const doc = normalizeUsageTimerDoc(rawDoc, nowIso);
  if (options.tier === "free") {
    return doc;
  }

  const bucket = { ...getPaidBucketRef(doc, options.tier) };
  const nextPeriodStart = toNullableIso(options.periodStart);
  const nextPeriodEnd = toNullableIso(options.periodEnd);

  if (options.planHours !== undefined && Number.isFinite(options.planHours)) {
    bucket.totalSeconds = hoursToSeconds(options.planHours, 0);
  }

  // If a newer billing period started (purchase/renewal), reset monthly counter for this paid tier only
  if (
    nextPeriodStart &&
    (!bucket.periodStart ||
      new Date(nextPeriodStart).getTime() > new Date(bucket.periodStart).getTime() + 1000)
  ) {
    bucket.usedSeconds = 0;
    bucket.periodStart = nextPeriodStart;
    bucket.updatedAt = nowIso;
  } else if (!bucket.periodStart && nextPeriodStart) {
    bucket.periodStart = nextPeriodStart;
  }

  if (nextPeriodEnd) {
    bucket.periodEnd = nextPeriodEnd;
  }

  bucket.usedSeconds = clampSeconds(bucket.usedSeconds, bucket.totalSeconds);
  return setPaidBucket(doc, options.tier, bucket);
}

export function activatePaidPlanUsageTimer(
  rawDoc: UserUsageTimerDoc | unknown,
  options: {
    planId: string;
    limitHours: number;
    periodStart: string | Date;
    periodEnd: string | Date;
    nowIso?: string;
  }
): UserUsageTimerDoc {
  const nowIso = options.nowIso || new Date().toISOString();
  const doc = normalizeUsageTimerDoc(rawDoc, nowIso);
  const tier = String(options.planId || "")
    .trim()
    .toLowerCase();
  if (!tier || tier === "free" || tier === "trial") {
    return doc;
  }

  const totalSeconds = hoursToSeconds(options.limitHours, 0);
  const nextBucket: PaidUsageTimerBucket = {
    totalSeconds,
    usedSeconds: 0,
    periodStart: toSafeIso(options.periodStart, nowIso),
    periodEnd: toNullableIso(options.periodEnd),
    updatedAt: nowIso
  };
  return setPaidBucket(doc, tier, nextBucket);
}

export function buildUsageTimerState(
  rawDoc: UserUsageTimerDoc,
  options: {
    tier: UsageTimerTier;
    planId?: string;
    planName?: string;
    nowIso?: string;
  }
): UsageTimerState {
  const nowIso = options.nowIso || new Date().toISOString();
  const doc = normalizeUsageTimerDoc(rawDoc, nowIso);
  const tier = options.tier || "free";

  if (tier === "free") {
    const free = doc.free;
    const totalSeconds = free.totalSeconds;
    const usedSeconds = Math.min(totalSeconds, Math.max(0, free.usedSeconds));
    const remainingSeconds = Math.max(0, totalSeconds - usedSeconds);
    const isExpired = remainingSeconds <= 0;
    const isPaused = free.isPaused && !isExpired;
    const pausesRemaining = Math.max(0, free.maxPauses - free.pauseCount);

    return {
      tier: "free",
      planId: options.planId || "free",
      planName: options.planName || "Free Usage",
      countMode: "workspace",
      totalSeconds,
      usedSeconds,
      remainingSeconds,
      isPaused,
      pauseCount: free.pauseCount,
      maxPauses: free.maxPauses,
      pausesRemaining,
      canPause: !isPaused && !isExpired && pausesRemaining > 0,
      canResume: isPaused && !isExpired,
      pauses: free.pauses,
      isExpired,
      canUseWorkspace: !isPaused && !isExpired,
      periodEnd: null,
      updatedAt: free.updatedAt
    };
  }

  const bucket = getPaidBucketRef(doc, tier);
  const totalSeconds = Math.max(0, bucket.totalSeconds);
  const usedSeconds = Math.min(totalSeconds, Math.max(0, bucket.usedSeconds));
  const remainingSeconds = Math.max(0, totalSeconds - usedSeconds);
  const isExpired = remainingSeconds <= 0;

  return {
    tier,
    planId: options.planId || tier,
    planName:
      options.planName ||
      (tier === "pro" ? "Pro" : tier === "premium" ? "Premium" : tier.toUpperCase()),
    countMode: "ai_usage",
    totalSeconds,
    usedSeconds,
    remainingSeconds,
    isPaused: false,
    pauseCount: 0,
    maxPauses: 0,
    pausesRemaining: 0,
    canPause: false,
    canResume: false,
    pauses: [],
    isExpired,
    canUseWorkspace: !isExpired,
    periodEnd: bucket.periodEnd,
    updatedAt: bucket.updatedAt
  };
}

export function applyTimerElapsed(
  rawDoc: UserUsageTimerDoc,
  options: {
    tier: UsageTimerTier;
    deltaSeconds: number;
    planId?: string;
    planName?: string;
    nowIso?: string;
  }
): {
  doc: UserUsageTimerDoc;
  state: UsageTimerState;
  appliedSeconds: number;
  blockedReason: "paused" | "expired" | null;
} {
  const nowIso = options.nowIso || new Date().toISOString();
  const doc = normalizeUsageTimerDoc(rawDoc, nowIso);
  const tier = options.tier || "free";
  const safeDelta = Math.max(0, Math.min(180, Math.round(Number(options.deltaSeconds || 0))));

  if (tier === "free") {
    const remainingBefore = Math.max(0, doc.free.totalSeconds - doc.free.usedSeconds);
    if (remainingBefore <= 0) {
      const nextDoc: UserUsageTimerDoc = {
        ...doc,
        free: { ...doc.free, isPaused: false, updatedAt: nowIso }
      };
      return {
        doc: nextDoc,
        state: buildUsageTimerState(nextDoc, { ...options, tier: "free", nowIso }),
        appliedSeconds: 0,
        blockedReason: "expired"
      };
    }
    if (doc.free.isPaused) {
      return {
        doc,
        state: buildUsageTimerState(doc, { ...options, tier: "free", nowIso }),
        appliedSeconds: 0,
        blockedReason: "paused"
      };
    }
    const appliedSeconds = Math.min(remainingBefore, safeDelta);
    const nextUsed = doc.free.usedSeconds + appliedSeconds;
    const nextRemaining = Math.max(0, doc.free.totalSeconds - nextUsed);
    const nextDoc: UserUsageTimerDoc = {
      ...doc,
      free: {
        ...doc.free,
        usedSeconds: nextUsed,
        isPaused: nextRemaining <= 0 ? false : doc.free.isPaused,
        updatedAt: nowIso
      }
    };
    return {
      doc: nextDoc,
      state: buildUsageTimerState(nextDoc, { ...options, tier: "free", nowIso }),
      appliedSeconds,
      blockedReason: null
    };
  }

  const bucket = getPaidBucketRef(doc, tier);
  const remainingBefore = Math.max(0, bucket.totalSeconds - bucket.usedSeconds);
  if (remainingBefore <= 0) {
    return {
      doc,
      state: buildUsageTimerState(doc, { ...options, tier, nowIso }),
      appliedSeconds: 0,
      blockedReason: "expired"
    };
  }

  const appliedSeconds = Math.min(remainingBefore, safeDelta);
  const nextBucket: PaidUsageTimerBucket = {
    ...bucket,
    usedSeconds: bucket.usedSeconds + appliedSeconds,
    updatedAt: nowIso
  };
  const nextDoc = setPaidBucket(doc, tier, nextBucket);
  return {
    doc: nextDoc,
    state: buildUsageTimerState(nextDoc, { ...options, tier, nowIso }),
    appliedSeconds,
    blockedReason: null
  };
}

export function pauseFreeUsageTimer(
  rawDoc: UserUsageTimerDoc,
  options: {
    tier: UsageTimerTier;
    planId?: string;
    planName?: string;
    nowIso?: string;
  }
): {
  ok: boolean;
  doc: UserUsageTimerDoc;
  state: UsageTimerState;
  error?: string;
  code?: string;
} {
  const nowIso = options.nowIso || new Date().toISOString();
  const doc = normalizeUsageTimerDoc(rawDoc, nowIso);
  const currentState = buildUsageTimerState(doc, { ...options, nowIso });

  if (options.tier !== "free") {
    return {
      ok: false,
      doc,
      state: currentState,
      code: "PAUSE_NOT_APPLICABLE",
      error: "Pro and Premium timers automatically count only during active AI usage."
    };
  }

  if (currentState.isExpired) {
    return {
      ok: false,
      doc,
      state: currentState,
      code: "USAGE_TIMER_EXPIRED",
      error: "Your 30-minute free usage timer has already ended."
    };
  }

  if (doc.free.isPaused) {
    return {
      ok: false,
      doc,
      state: currentState,
      code: "ALREADY_PAUSED",
      error: "Your free usage countdown is already paused."
    };
  }

  if (doc.free.pauseCount >= doc.free.maxPauses) {
    return {
      ok: false,
      doc,
      state: currentState,
      code: "PAUSE_LIMIT_REACHED",
      error: `You have already used all ${doc.free.maxPauses} allowed pauses.`
    };
  }

  const nextPauses = [...doc.free.pauses, { pausedAt: nowIso, resumedAt: null }].slice(
    -MAX_PAUSE_HISTORY_ITEMS
  );

  const nextDoc: UserUsageTimerDoc = {
    ...doc,
    free: {
      ...doc.free,
      isPaused: true,
      pauseCount: doc.free.pauseCount + 1,
      pauses: nextPauses,
      updatedAt: nowIso
    }
  };

  return {
    ok: true,
    doc: nextDoc,
    state: buildUsageTimerState(nextDoc, { ...options, tier: "free", nowIso })
  };
}

export function resumeFreeUsageTimer(
  rawDoc: UserUsageTimerDoc,
  options: {
    tier: UsageTimerTier;
    planId?: string;
    planName?: string;
    nowIso?: string;
  }
): {
  ok: boolean;
  doc: UserUsageTimerDoc;
  state: UsageTimerState;
  error?: string;
  code?: string;
} {
  const nowIso = options.nowIso || new Date().toISOString();
  const doc = normalizeUsageTimerDoc(rawDoc, nowIso);
  const currentState = buildUsageTimerState(doc, { ...options, nowIso });

  if (options.tier !== "free") {
    return {
      ok: false,
      doc,
      state: currentState,
      code: "RESUME_NOT_APPLICABLE",
      error: "Paid plans track active AI usage automatically and do not require manual resume."
    };
  }

  if (currentState.isExpired) {
    return {
      ok: false,
      doc,
      state: currentState,
      code: "USAGE_TIMER_EXPIRED",
      error: "Your 30-minute free usage timer has expired. Upgrade to Pro or Premium to continue."
    };
  }

  if (!doc.free.isPaused) {
    return {
      ok: true,
      doc,
      state: currentState
    };
  }

  const nextPauses = [...doc.free.pauses];
  for (let i = nextPauses.length - 1; i >= 0; i--) {
    if (nextPauses[i] && !nextPauses[i]!.resumedAt) {
      nextPauses[i] = { ...nextPauses[i]!, resumedAt: nowIso };
      break;
    }
  }

  const nextDoc: UserUsageTimerDoc = {
    ...doc,
    free: {
      ...doc.free,
      isPaused: false,
      pauses: nextPauses,
      updatedAt: nowIso
    }
  };

  return {
    ok: true,
    doc: nextDoc,
    state: buildUsageTimerState(nextDoc, { ...options, tier: "free", nowIso })
  };
}

export function formatCountdownClock(secondsRaw: number): string {
  const totalSec = Math.max(0, Math.floor(Number(secondsRaw) || 0));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
