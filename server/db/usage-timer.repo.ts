import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import { PRICING_PLANS } from "../../shared/pricing";
import {
  activatePaidPlanUsageTimer,
  applyTimerElapsed,
  buildUsageTimerState,
  DEFAULT_PREMIUM_HOURS,
  DEFAULT_PRO_HOURS,
  normalizeUsageTimerDoc,
  pauseFreeUsageTimer,
  resolveActiveTimerTier,
  resumeFreeUsageTimer,
  syncTimerBucketWithSubscription,
  type SubscriptionTimerInput,
  type UsageTimerState,
  type UserUsageTimerDoc
} from "../../shared/usage-timer";
import { AppError, BadRequestError, NotFoundError } from "../utils/errors";
import type { UserRecord } from "./users.repo";

const userTimerLocks = new Map<string, Promise<unknown>>();

async function withUserTimerLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  const prev = userTimerLocks.get(userId) || Promise.resolve();
  const next = prev.then(fn, fn);
  userTimerLocks.set(userId, next);
  try {
    return await next;
  } finally {
    if (userTimerLocks.get(userId) === next) {
      userTimerLocks.delete(userId);
    }
  }
}

function toUserIdQuery(userId: string): Record<string, unknown> {
  return ObjectId.isValid(userId) ? { _id: new ObjectId(userId) } : { _id: userId };
}

function toIsoString(raw: unknown): string | null {
  if (!raw) return null;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return raw.toISOString();
  if (typeof raw === "string" && raw.trim()) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }
  return null;
}

interface ResolvedUserSubscriptionContext {
  user: UserRecord;
  tier: string;
  planId: string;
  planName: string;
  planHours?: number;
  periodStart: string | null;
  periodEnd: string | null;
  planHoursById: Record<string, number>;
}

async function resolveUserTimerContext(userId: string): Promise<ResolvedUserSubscriptionContext> {
  const { ensurePricingCardsSeeded } = await import("./admin.repo");
  await ensurePricingCardsSeeded();
  const { users, subscriptions, pricingCards } = await getCollections();

  const user = (await users.findOne(toUserIdQuery(userId), {
    projection: { passwordHash: 0 }
  })) as unknown as UserRecord | null;

  if (!user) {
    throw new NotFoundError("User account not found.");
  }

  const emailLower = String(user.email || "").trim().toLowerCase();
  const idStr = String(user._id);

  const [subRows, planRows] = await Promise.all([
    subscriptions
      .find({ $or: [{ userId: idStr }, { userEmail: emailLower }] })
      .sort({ updatedAt: -1 })
      .toArray(),
    pricingCards.find({}).toArray()
  ]);

  const planHoursById: Record<string, number> = {
    pro: DEFAULT_PRO_HOURS,
    premium: DEFAULT_PREMIUM_HOURS
  };
  const planNameById: Record<string, string> = {};

  for (const seedPlan of PRICING_PLANS) {
    planNameById[seedPlan.id] = seedPlan.name;
    if (typeof seedPlan.listenHoursLimit === "number") {
      planHoursById[seedPlan.id] = seedPlan.listenHoursLimit;
    }
  }
  for (const row of planRows as Array<Record<string, unknown>>) {
    const id = String(row.id || "").trim().toLowerCase();
    if (!id) continue;
    if (typeof row.name === "string" && row.name.trim()) {
      planNameById[id] = row.name.trim();
    }
    if (typeof row.listenHoursLimit === "number" && Number.isFinite(row.listenHoursLimit)) {
      planHoursById[id] = row.listenHoursLimit;
    }
  }

  const mappedSubs: SubscriptionTimerInput[] = (subRows as Array<Record<string, unknown>>).map(
    (s) => ({
      planId: String(s.planId || ""),
      planName: typeof s.planName === "string" ? s.planName : undefined,
      status: String(s.status || ""),
      currentPeriodStart: toIsoString(s.currentPeriodStart),
      currentPeriodEnd: toIsoString(s.currentPeriodEnd)
    })
  );

  // Pick active subscription matching a paid plan first
  const activePaidSub =
    mappedSubs.find((s) => resolveActiveTimerTier(s) !== "free") ||
    mappedSubs.find((s) => s.status === "active" || s.status === "trialing") ||
    mappedSubs[0] ||
    null;

  const tier = resolveActiveTimerTier(activePaidSub);
  if (tier === "free") {
    return {
      user,
      tier: "free",
      planId: activePaidSub?.planId === "trial" ? "trial" : "free",
      planName: activePaidSub?.planId === "trial" ? "Free Trial (30 min)" : "Free Plan (30 min)",
      periodStart: null,
      periodEnd: null,
      planHoursById
    };
  }

  const resolvedPlanName =
    activePaidSub?.planName ||
    planNameById[tier] ||
    (tier === "pro" ? "Pro" : tier === "premium" ? "Premium" : tier.toUpperCase());

  return {
    user,
    tier,
    planId: tier,
    planName: resolvedPlanName,
    planHours: planHoursById[tier],
    periodStart: toIsoString(activePaidSub?.currentPeriodStart),
    periodEnd: toIsoString(activePaidSub?.currentPeriodEnd),
    planHoursById
  };
}

function getSyncedUsageTimerDoc(
  ctx: ResolvedUserSubscriptionContext,
  nowIso: string
): { doc: UserUsageTimerDoc; dirty: boolean } {
  const hadTimer = Boolean(ctx.user.usageTimer && typeof ctx.user.usageTimer === "object");
  const normalized = normalizeUsageTimerDoc(ctx.user.usageTimer, nowIso, ctx.planHoursById);
  const synced = syncTimerBucketWithSubscription(normalized, {
    tier: ctx.tier,
    planHours: ctx.planHours,
    periodStart: ctx.periodStart,
    periodEnd: ctx.periodEnd,
    nowIso
  });

  const changed =
    !hadTimer || JSON.stringify(ctx.user.usageTimer) !== JSON.stringify(synced);
  return { doc: synced, dirty: changed };
}

async function persistUserUsageTimerDoc(
  userIdObj: unknown,
  doc: UserUsageTimerDoc
): Promise<void> {
  const { users } = await getCollections();
  await users.updateOne(
    { _id: userIdObj },
    {
      $set: {
        usageTimer: doc,
        updatedAt: new Date()
      }
    }
  );
}

export async function getUserUsageTimerStateRepo(userId: string): Promise<UsageTimerState> {
  return withUserTimerLock(userId, async () => {
    const nowIso = new Date().toISOString();
    const ctx = await resolveUserTimerContext(userId);
    const { doc, dirty } = getSyncedUsageTimerDoc(ctx, nowIso);
    if (dirty) {
      await persistUserUsageTimerDoc(ctx.user._id, doc);
    }
    return buildUsageTimerState(doc, {
      tier: ctx.tier,
      planId: ctx.planId,
      planName: ctx.planName,
      nowIso
    });
  });
}

export async function tickUserUsageTimerRepo(
  userId: string,
  deltaSeconds: number
): Promise<{
  state: UsageTimerState;
  appliedSeconds: number;
  blockedReason: "paused" | "expired" | null;
}> {
  return withUserTimerLock(userId, async () => {
    const nowIso = new Date().toISOString();
    const ctx = await resolveUserTimerContext(userId);
    const { doc: baseDoc } = getSyncedUsageTimerDoc(ctx, nowIso);

    const applied = applyTimerElapsed(baseDoc, {
      tier: ctx.tier,
      deltaSeconds,
      planId: ctx.planId,
      planName: ctx.planName,
      nowIso
    });

    await persistUserUsageTimerDoc(ctx.user._id, applied.doc);

    return {
      state: applied.state,
      appliedSeconds: applied.appliedSeconds,
      blockedReason: applied.blockedReason
    };
  });
}

export async function pauseUserUsageTimerRepo(
  userId: string,
  pendingDeltaSeconds = 0
): Promise<UsageTimerState> {
  return withUserTimerLock(userId, async () => {
    const nowIso = new Date().toISOString();
    const ctx = await resolveUserTimerContext(userId);
    let { doc: workingDoc } = getSyncedUsageTimerDoc(ctx, nowIso);

    if (ctx.tier === "free" && pendingDeltaSeconds > 0) {
      const preTick = applyTimerElapsed(workingDoc, {
        tier: "free",
        deltaSeconds: pendingDeltaSeconds,
        planId: ctx.planId,
        planName: ctx.planName,
        nowIso
      });
      workingDoc = preTick.doc;
    }

    const paused = pauseFreeUsageTimer(workingDoc, {
      tier: ctx.tier,
      planId: ctx.planId,
      planName: ctx.planName,
      nowIso
    });

    if (!paused.ok) {
      await persistUserUsageTimerDoc(ctx.user._id, paused.doc);
      throw new BadRequestError(
        paused.error || "Unable to pause countdown timer.",
        paused.code || "PAUSE_FAILED"
      );
    }

    await persistUserUsageTimerDoc(ctx.user._id, paused.doc);
    return paused.state;
  });
}

export async function resumeUserUsageTimerRepo(userId: string): Promise<UsageTimerState> {
  return withUserTimerLock(userId, async () => {
    const nowIso = new Date().toISOString();
    const ctx = await resolveUserTimerContext(userId);
    const { doc: baseDoc } = getSyncedUsageTimerDoc(ctx, nowIso);

    const resumed = resumeFreeUsageTimer(baseDoc, {
      tier: ctx.tier,
      planId: ctx.planId,
      planName: ctx.planName,
      nowIso
    });

    if (!resumed.ok) {
      throw new BadRequestError(
        resumed.error || "Unable to resume countdown timer.",
        resumed.code || "RESUME_FAILED"
      );
    }

    await persistUserUsageTimerDoc(ctx.user._id, resumed.doc);
    return resumed.state;
  });
}

export async function activatePaidPlanTimerRepo(input: {
  userId?: string;
  userEmail?: string;
  planId: string;
  limitHours?: number;
  periodStart: Date | string;
  periodEnd: Date | string;
}): Promise<void> {
  const cleanPlanId = String(input.planId || "")
    .trim()
    .toLowerCase();
  if (!cleanPlanId || cleanPlanId === "trial" || cleanPlanId === "free") {
    return;
  }

  const { ensurePricingCardsSeeded } = await import("./admin.repo");
  await ensurePricingCardsSeeded();
  const { users, pricingCards } = await getCollections();
  let userDoc: UserRecord | null = null;
  if (input.userId && ObjectId.isValid(input.userId)) {
    userDoc = (await users.findOne({ _id: new ObjectId(input.userId) })) as unknown as
      | UserRecord
      | null;
  }
  if (!userDoc && input.userEmail) {
    const emailLower = input.userEmail.trim().toLowerCase();
    userDoc = (await users.findOne({ email: emailLower })) as unknown as UserRecord | null;
  }
  if (!userDoc) return;

  const userIdStr = String(userDoc._id);
  await withUserTimerLock(userIdStr, async () => {
    const freshUser = (await users.findOne({ _id: userDoc!._id })) as unknown as
      | UserRecord
      | null;
    if (!freshUser) return;

    let resolvedHours =
      typeof input.limitHours === "number" && Number.isFinite(input.limitHours)
        ? input.limitHours
        : undefined;
    if (resolvedHours === undefined) {
      const card = (await pricingCards.findOne({ id: cleanPlanId })) as Record<
        string,
        unknown
      > | null;
      const seed = PRICING_PLANS.find((p) => p.id === cleanPlanId);
      resolvedHours = Number(
        card?.listenHoursLimit ??
          seed?.listenHoursLimit ??
          (cleanPlanId === "premium" ? DEFAULT_PREMIUM_HOURS : DEFAULT_PRO_HOURS)
      );
    }

    const nowIso = new Date().toISOString();
    const nextDoc = activatePaidPlanUsageTimer(freshUser.usageTimer, {
      planId: cleanPlanId,
      limitHours: resolvedHours,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      nowIso
    });

    await persistUserUsageTimerDoc(freshUser._id, nextDoc);
  });
}

export async function assertUsageTimerAllowsAi(userId: string): Promise<UsageTimerState> {
  const state = await getUserUsageTimerStateRepo(userId);
  if (state.isPaused) {
    throw new AppError(
      "Your workspace countdown is paused. Resume your timer or upgrade to Pro or Premium to continue.",
      423,
      "USAGE_TIMER_PAUSED"
    );
  }
  if (state.isExpired || !state.canUseWorkspace) {
    throw new AppError(
      state.tier === "free"
        ? "Your 30-minute free usage timer has ended. Upgrade to Pro or Premium to continue."
        : `Your ${state.planName} monthly usage limit has ended. Renew or upgrade your plan to continue.`,
      402,
      "USAGE_TIMER_EXPIRED"
    );
  }
  return state;
}
