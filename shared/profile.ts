import type {
  PaymentRecordItem,
  ProductConfigDoc,
  SubscriptionRecordItem
} from "./admin";
import type { UsageAnalyticsPayload } from "./analytics";
import type { PricingPlan } from "./pricing";
import type { ApiKeysMap, PublicUser, TemplateSettings } from "./types";
import type { UsageTimerState } from "./usage-timer";

export interface SubscriptionWindowSummary {
  hasPlan: boolean;
  isActive: boolean;
  isExpired: boolean;
  activatedAt: string | null;
  expiresAt: string | null;
  totalDays: number;
  daysUsed: number;
  daysRemaining: number;
  progressPercent: number;
}

export interface UsageMetricProgress {
  used: number;
  limit: number;
  remaining: number;
  percentUsed: number;
  isOverLimit: boolean;
}

export interface UserUsageSummary {
  listenSecondsUsed: number;
  listenHoursUsed: number;
  audioTranscriptionsCount: number;
  ocrReadsUsed: number;
  totalChats: number;
  totalMessages: number;
  totalBookmarks: number;
  byProvider: Array<{ provider: string; count: number }>;
  lastActivityAt: string | null;
}

export interface UserProfileDashboardPayload {
  user: PublicUser & {
    lastLoginAt: string | null;
    hasPassword: boolean;
  };
  subscription: SubscriptionRecordItem | null;
  subscriptionWindow: SubscriptionWindowSummary;
  activePlan: PricingPlan | null;
  allPlans: PricingPlan[];
  usage: UserUsageSummary;
  usageAnalytics: UsageAnalyticsPayload;
  quotas: {
    listenHours: UsageMetricProgress;
    ocrReads: UsageMetricProgress;
  };
  usageTimer?: UsageTimerState;
  payments: PaymentRecordItem[];
  productConfig: ProductConfigDoc;
  templateSettings: TemplateSettings;
  savedApiKeysMask: Record<keyof ApiKeysMap, boolean>;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function computeSubscriptionWindow(
  subscription: Pick<
    SubscriptionRecordItem,
    "status" | "currentPeriodStart" | "currentPeriodEnd"
  > | null,
  nowMs = Date.now()
): SubscriptionWindowSummary {
  if (!subscription) {
    return {
      hasPlan: false,
      isActive: false,
      isExpired: false,
      activatedAt: null,
      expiresAt: null,
      totalDays: 0,
      daysUsed: 0,
      daysRemaining: 0,
      progressPercent: 0
    };
  }

  const startMs = new Date(subscription.currentPeriodStart).getTime();
  const endMs = new Date(subscription.currentPeriodEnd).getTime();

  const validStart = Number.isFinite(startMs) ? startMs : nowMs;
  const validEnd = Number.isFinite(endMs) ? Math.max(validStart, endMs) : validStart;

  const totalDays = Math.max(1, Math.round((validEnd - validStart) / MS_PER_DAY));
  const rawRemainingMs = validEnd - nowMs;
  const daysRemaining = rawRemainingMs <= 0 ? 0 : Math.ceil(rawRemainingMs / MS_PER_DAY);
  const daysUsed = Math.min(totalDays, Math.max(0, totalDays - daysRemaining));

  const elapsedMs = Math.max(0, Math.min(validEnd - validStart, nowMs - validStart));
  const spanMs = Math.max(1, validEnd - validStart);
  const progressPercent = Math.min(100, Math.max(0, Math.round((elapsedMs / spanMs) * 100)));

  const statusActive = subscription.status === "active" || subscription.status === "trialing";
  const isExpired =
    subscription.status === "expired" ||
    subscription.status === "cancelled" ||
    rawRemainingMs <= 0;

  return {
    hasPlan: true,
    isActive: statusActive && rawRemainingMs > 0,
    isExpired,
    activatedAt: new Date(validStart).toISOString(),
    expiresAt: new Date(validEnd).toISOString(),
    totalDays,
    daysUsed,
    daysRemaining,
    progressPercent
  };
}

export function computeUsageProgress(usedRaw: number, limitRaw: number): UsageMetricProgress {
  const used = Math.max(0, Number.isFinite(usedRaw) ? usedRaw : 0);
  const limit = Math.max(0, Number.isFinite(limitRaw) ? limitRaw : 0);

  if (limit <= 0) {
    return {
      used,
      limit: 0,
      remaining: 0,
      percentUsed: used > 0 ? 100 : 0,
      isOverLimit: used > 0
    };
  }

  const remaining = Math.max(0, Math.round((limit - used) * 100) / 100);
  const percentUsed = Math.min(100, Math.round((used / limit) * 100));
  return {
    used: Math.round(used * 100) / 100,
    limit,
    remaining,
    percentUsed,
    isOverLimit: used > limit
  };
}

export function formatListenDuration(secondsRaw: number): string {
  const totalSec = Math.max(0, Math.round(secondsRaw));
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const remSec = totalSec % 60;
  if (mins < 60) return remSec > 0 ? `${mins}m ${remSec}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}
