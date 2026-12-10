import type { UsageAnalyticsPayload } from "./analytics";

export const SUPER_ADMIN_EMAIL = "aravindjinna1@gmail.com";

export function isStrictAdminEmail(email: unknown): boolean {
  return String(email || "").trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export const ASSIGNABLE_USER_ROLES = [
  "user",
  "beta_tester",
  "vip",
  "moderator"
] as const;

export type AssignableUserRole = (typeof ASSIGNABLE_USER_ROLES)[number];
export type UserAccountRole = "admin" | AssignableUserRole;
export type UserAccountStatus = "active" | "suspended";

export const BETA_FEATURE_CATALOG = [
  {
    key: "realtime_pricing_v2",
    label: "Live Pricing Sync",
    description: "Instant real-time plan & coupon updates without reload"
  },
  {
    key: "experimental_voice_vad",
    label: "Low-Latency Voice VAD",
    description: "Faster end-of-speech turn detection during live interviews"
  },
  {
    key: "priority_ocr_crop",
    label: "Smart Region Auto-Crop",
    description: "Pre-filters IDE & coding prompt bounds before OCR"
  },
  {
    key: "teleprompter_v2",
    label: "Teleprompter Key Anchors",
    description: "Highlights spoken summary anchors inline during answers"
  }
] as const;

export type BetaFeatureKey = (typeof BETA_FEATURE_CATALOG)[number]["key"];

export interface CouponItem {
  id: string;
  code: string;
  description: string;
  discountType: "percent" | "flat_inr";
  discountValue: number;
  applicablePlanIds: string[];
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PaymentStatus = "succeeded" | "failed" | "refunded" | "pending";

export interface PaymentRecordItem {
  id: string;
  transactionId: string;
  invoiceNumber: string;
  userId: string;
  userEmail: string;
  userName: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  amountInr: number;
  amountUsd: number;
  couponCode?: string;
  discountInr?: number;
  gateway: "razorpay" | "stripe" | "manual";
  status: PaymentStatus;
  failureReason?: string;
  refundReason?: string;
  refundedAt?: string | null;
  createdAt: string;
}

export type SubscriptionStatus = "active" | "trialing" | "past_due" | "cancelled" | "expired";

export interface SubscriptionRecordItem {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  amountInr: number;
  amountUsd: number;
  status: SubscriptionStatus;
  autoRenew: boolean;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookLogItem {
  id: string;
  gateway: "razorpay" | "stripe";
  eventType: string;
  eventId: string;
  httpStatus: number;
  signatureVerified: boolean;
  status: "processed" | "failed" | "ignored";
  message: string;
  createdAt: string;
}

export interface ProductConfigDoc {
  key: "global";
  features: {
    audioListenEnabled: boolean;
    outsideMicEnabled: boolean;
    screenOcrEnabled: boolean;
    browserBridgeEnabled: boolean;
    homeAssistantEnabled: boolean;
    googleOAuthEnabled: boolean;
    publicRegistrationEnabled: boolean;
  };
  limits: {
    defaultTrialHours: number;
    defaultTrialDays: number;
    maxAttachmentsPerMessage: number;
    maxChatsPerUser: number;
    freeDailyOcrLimit: number;
  };
  maintenance: {
    enabled: boolean;
    message: string;
  };
  announcement: {
    enabled: boolean;
    text: string;
    tone: "info" | "promo" | "warning";
  };
  defaults: {
    defaultProvider: string;
    defaultAnswerStyle: string;
    defaultPreferredBrowser: string;
    defaultAutoSendOnSilence: boolean;
  };
  enabledGlobalBetaFeatures: string[];
  updatedAt: string;
}

export type DesktopReleaseChannel = "stable" | "beta";
export type DesktopPlatform = "windows" | "macos" | "linux";

export interface DesktopReleaseItem {
  id: string;
  version: string;
  title: string;
  channel: DesktopReleaseChannel;
  platforms: DesktopPlatform[];
  releaseNotes: string;
  downloadUrl: string;
  checksumSha256?: string;
  isLatest: boolean;
  mandatory: boolean;
  minSupportedVersion: string;
  isActive: boolean;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DesktopUpdateCheckResult {
  currentVersion: string;
  updateAvailable: boolean;
  mandatory: boolean;
  latestRelease: DesktopReleaseItem | null;
}

export interface AdminActivityItem {
  id: string;
  actorEmail: string;
  action: string;
  category: "users" | "pricing" | "subscriptions" | "payments" | "config" | "desktop" | "auth";
  summary: string;
  targetId?: string;
  createdAt: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  newRegistrations7d: number;
  newRegistrations30d: number;
  totalRevenueInr: number;
  totalRevenueUsd: number;
  mrrInr: number;
  mrrUsd: number;
  activeSubscriptions: number;
  failedPayments: number;
  refundedPayments: number;
  activePlansCount: number;
  recentActivity: AdminActivityItem[];
  usageAnalytics?: UsageAnalyticsPayload;
}

export interface AdminUserSummary {
  id: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  authProvider: "local" | "google";
  role: UserAccountRole;
  isAdmin: boolean;
  status: UserAccountStatus;
  suspendReason?: string;
  betaFeatures: string[];
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminUserDetail extends AdminUserSummary {
  chatCount: number;
  bookmarkCount: number;
  subscriptions: SubscriptionRecordItem[];
  payments: PaymentRecordItem[];
}

export function resolveAssignableRole(requestedRole: string, targetEmail: string): AssignableUserRole {
  const clean = String(requestedRole || "").trim().toLowerCase();
  if (clean === "admin") {
    throw new Error(
      `Admin access is strictly locked to ${SUPER_ADMIN_EMAIL} and cannot be assigned to ${targetEmail || "other users"}.`
    );
  }
  if ((ASSIGNABLE_USER_ROLES as readonly string[]).includes(clean)) {
    return clean as AssignableUserRole;
  }
  throw new Error(`Unsupported customer role: ${requestedRole}`);
}

export function compareSemver(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || "0.0.0")
      .trim()
      .replace(/^v/i, "")
      .split("-")[0]
      .split(".")
      .slice(0, 3)
      .map((n) => {
        const parsed = Number.parseInt(n, 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function evaluateDesktopUpdate(
  currentVersion: string,
  latestRelease: DesktopReleaseItem | null
): DesktopUpdateCheckResult {
  const cleanCurrent = String(currentVersion || "0.0.0").trim().replace(/^v/i, "") || "0.0.0";
  if (!latestRelease || !latestRelease.isActive) {
    return {
      currentVersion: cleanCurrent,
      updateAvailable: false,
      mandatory: false,
      latestRelease: null
    };
  }
  const updateAvailable = compareSemver(latestRelease.version, cleanCurrent) > 0;
  const belowMinSupported =
    Boolean(latestRelease.minSupportedVersion) &&
    compareSemver(cleanCurrent, latestRelease.minSupportedVersion) < 0;
  return {
    currentVersion: cleanCurrent,
    updateAvailable,
    mandatory: updateAvailable && (latestRelease.mandatory || belowMinSupported),
    latestRelease
  };
}

