import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import {
  PRICING_PLANS,
  resolvePlanYearlyInr,
  resolvePlanYearlyUsd,
  type PricingPlan
} from "../../shared/pricing";
import {
  compareSemver,
  isStrictAdminEmail,
  resolveAssignableRole,
  SUPER_ADMIN_EMAIL,
  type AdminActivityItem,
  type AdminOverviewStats,
  type AdminUserDetail,
  type AdminUserSummary,
  type CouponItem,
  type DesktopPlatform,
  type DesktopReleaseChannel,
  type DesktopReleaseItem,
  type PaymentRecordItem,
  type ProductConfigDoc,
  type SubscriptionRecordItem,
  type SubscriptionStatus,
  type WebhookLogItem
} from "../../shared/admin";
import {
  buildDailyUsageSeries,
  buildProviderUsagePoints,
  buildUsageActivityMix,
  type RawDailyUsageBucket
} from "../../shared/analytics";
import { getDetailedChatAnalyticsRepo } from "./chats.repo";
import { findUserByEmail, resolveEffectiveUserRole, type UserRecord } from "./users.repo";
import { activatePaidPlanTimerRepo } from "./usage-timer.repo";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../utils/errors";

let pricingSeedPromise: Promise<void> | null = null;
let legacyPlanQuotasSynced = false;

export function docToPricingPlan(doc: Record<string, unknown>): PricingPlan {
  const isTrial = Boolean(doc.isTrial);
  const regularInr = Number(doc.regularInr ?? 0);
  const regularUsd = Number(doc.regularUsd ?? 0);
  const launchInr = Number(doc.launchInr ?? 0);
  const basePlan: PricingPlan = {
    id: String(doc.id || ""),
    name: String(doc.name || ""),
    tagline: String(doc.tagline || ""),
    tierHighlight: typeof doc.tierHighlight === "string" ? doc.tierHighlight : "",
    isTrial,
    trialDurationLabel: typeof doc.trialDurationLabel === "string" ? doc.trialDurationLabel : "",
    trialValidityLabel: typeof doc.trialValidityLabel === "string" ? doc.trialValidityLabel : "",
    trialDays: typeof doc.trialDays === "number" ? doc.trialDays : isTrial ? 10 : 0,
    regularUsd,
    regularInr,
    launchInr,
    listenQuota: String(doc.listenQuota || ""),
    ocrQuota: String(doc.ocrQuota || ""),
    listenHoursLimit: Number(doc.listenHoursLimit ?? (isTrial ? 0.5 : 5)),
    ocrLimit: Number(doc.ocrLimit ?? (isTrial ? 20 : 50)),
    features: Array.isArray(doc.features) ? doc.features.map((f) => String(f)) : [],
    ctaLabel: String(doc.ctaLabel || "Select Plan"),
    discountPercent: Number(doc.discountPercent ?? 0),
    isActive: doc.isActive !== false,
    sortOrder: Number(doc.sortOrder ?? 0),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || "")
  };

  basePlan.yearlyInr =
    typeof doc.yearlyInr === "number" && Number.isFinite(doc.yearlyInr)
      ? doc.yearlyInr
      : resolvePlanYearlyInr(basePlan);
  basePlan.yearlyUsd =
    typeof doc.yearlyUsd === "number" && Number.isFinite(doc.yearlyUsd)
      ? doc.yearlyUsd
      : resolvePlanYearlyUsd(basePlan);

  return basePlan;
}

async function syncLegacyPricingAndUsageTimers(): Promise<void> {
  if (legacyPlanQuotasSynced) return;
  const { pricingCards, users } = await getCollections();
  const now = new Date();

  const trialSeed = PRICING_PLANS.find((p) => p.id === "trial");
  if (trialSeed) {
    const trialDoc = (await pricingCards.findOne({ id: "trial" })) as Record<string, unknown> | null;
    if (
      trialDoc &&
      (Number(trialDoc.listenHoursLimit) === 1 ||
        String(trialDoc.trialDurationLabel || "").trim() === "1 hour total")
    ) {
      await pricingCards.updateOne(
        { id: "trial" },
        {
          $set: {
            tagline: trialSeed.tagline,
            trialDurationLabel: trialSeed.trialDurationLabel,
            listenQuota: trialSeed.listenQuota,
            ocrQuota: trialSeed.ocrQuota,
            listenHoursLimit: trialSeed.listenHoursLimit,
            features: [...trialSeed.features],
            updatedAt: now
          }
        }
      );
    }
  }

  const proSeed = PRICING_PLANS.find((p) => p.id === "pro");
  if (proSeed) {
    const proDoc = (await pricingCards.findOne({ id: "pro" })) as Record<string, unknown> | null;
    if (proDoc && Number(proDoc.listenHoursLimit) === 10) {
      const updatedFeatures = Array.isArray(proDoc.features)
        ? proDoc.features.map((f) => String(f).replace(/\b10\s*hrs?\b/gi, "5 hrs"))
        : [...proSeed.features];
      await pricingCards.updateOne(
        { id: "pro" },
        {
          $set: {
            listenQuota: String(proDoc.listenQuota || proSeed.listenQuota).replace(
              /\b10\s*hrs?\b/gi,
              "5 hrs"
            ),
            listenHoursLimit: proSeed.listenHoursLimit,
            features: updatedFeatures,
            updatedAt: now
          }
        }
      );
    }
  }

  const premSeed = PRICING_PLANS.find((p) => p.id === "premium");
  if (premSeed) {
    const premDoc = (await pricingCards.findOne({ id: "premium" })) as Record<string, unknown> | null;
    if (premDoc && Number(premDoc.listenHoursLimit) === 35) {
      const updatedFeatures = Array.isArray(premDoc.features)
        ? premDoc.features.map((f) => String(f).replace(/\b35\s*hrs?\b/gi, "20 hrs"))
        : [...premSeed.features];
      await pricingCards.updateOne(
        { id: "premium" },
        {
          $set: {
            listenQuota: String(premDoc.listenQuota || premSeed.listenQuota).replace(
              /\b35\s*hrs?\b/gi,
              "20 hrs"
            ),
            listenHoursLimit: premSeed.listenHoursLimit,
            features: updatedFeatures,
            updatedAt: now
          }
        }
      );
    }
  }

  // Bring existing user usageTimer buckets in line with 30m Free / 5h Pro / 20h Premium limits
  await Promise.all([
    users.updateMany(
      { "usageTimer.free.totalSeconds": { $gt: 1800 } },
      {
        $set: { "usageTimer.free.totalSeconds": 1800, "usageTimer.free.updatedAt": now.toISOString(), updatedAt: now },
        $min: { "usageTimer.free.usedSeconds": 1800 }
      }
    ),
    users.updateMany(
      { "usageTimer.pro.totalSeconds": 36000 },
      {
        $set: { "usageTimer.pro.totalSeconds": 18000, "usageTimer.pro.updatedAt": now.toISOString(), updatedAt: now },
        $min: { "usageTimer.pro.usedSeconds": 18000 }
      }
    ),
    users.updateMany(
      { "usageTimer.premium.totalSeconds": 126000 },
      {
        $set: { "usageTimer.premium.totalSeconds": 72000, "usageTimer.premium.updatedAt": now.toISOString(), updatedAt: now },
        $min: { "usageTimer.premium.usedSeconds": 72000 }
      }
    )
  ]);

  legacyPlanQuotasSynced = true;
}

export async function ensurePricingCardsSeeded(): Promise<void> {
  if (legacyPlanQuotasSynced) return;
  if (pricingSeedPromise) return pricingSeedPromise;
  pricingSeedPromise = (async () => {
    try {
      const { pricingCards } = await getCollections();
      const count = await pricingCards.countDocuments({});
      if (count === 0) {
        const now = new Date();
        for (const plan of PRICING_PLANS) {
          const existing = await pricingCards.findOne({ id: plan.id });
          if (!existing) {
            await pricingCards.insertOne({
              id: plan.id,
              name: plan.name,
              tagline: plan.tagline,
              tierHighlight: plan.tierHighlight || "",
              isTrial: Boolean(plan.isTrial),
              trialDurationLabel: plan.trialDurationLabel || "",
              trialValidityLabel: plan.trialValidityLabel || "",
              trialDays: plan.trialDays ?? (plan.isTrial ? 10 : 0),
              regularUsd: plan.regularUsd,
              regularInr: plan.regularInr,
              launchInr: plan.launchInr,
              yearlyInr: resolvePlanYearlyInr(plan),
              yearlyUsd: resolvePlanYearlyUsd(plan),
              listenQuota: plan.listenQuota,
              ocrQuota: plan.ocrQuota,
              listenHoursLimit: plan.listenHoursLimit ?? (plan.isTrial ? 0.5 : 5),
              ocrLimit: plan.ocrLimit ?? (plan.isTrial ? 20 : 50),
              features: [...plan.features],
              ctaLabel: plan.ctaLabel,
              discountPercent: plan.discountPercent ?? 0,
              isActive: plan.isActive !== false,
              sortOrder: plan.sortOrder ?? 0,
              createdAt: now,
              updatedAt: now
            });
          }
        }
      }
      await syncLegacyPricingAndUsageTimers();
    } finally {
      pricingSeedPromise = null;
    }
  })();
  return pricingSeedPromise;
}

export async function listPricingCardsRepo(activeOnly = false): Promise<PricingPlan[]> {
  await ensurePricingCardsSeeded();
  const { pricingCards } = await getCollections();
  const query = activeOnly ? { isActive: { $in: [true, undefined] } } : {};
  const docs = await pricingCards
    .find(query)
    .sort({ sortOrder: 1, createdAt: 1 })
    .toArray();

  return docs
    .filter((d) => !activeOnly || d.isActive !== false)
    .map((d) => docToPricingPlan(d as Record<string, unknown>));
}

export async function createPricingCardRepo(input: Partial<PricingPlan> & { name: string }): Promise<PricingPlan> {
  await ensurePricingCardsSeeded();
  const { pricingCards } = await getCollections();
  const slugBase = String(input.id || input.name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const id = slugBase || `plan-${Date.now().toString(36)}`;

  const existing = await pricingCards.findOne({ id });
  if (existing) {
    throw new ConflictError(`A pricing plan with ID "${id}" already exists.`);
  }

  const now = new Date();
  const isTrial = Boolean(input.isTrial);
  const regularInr = Number(input.regularInr ?? 0);
  const regularUsd = Number(input.regularUsd ?? 0);
  const yearlyInr =
    typeof input.yearlyInr === "number"
      ? Math.round(input.yearlyInr)
      : isTrial
        ? 0
        : Math.round(regularInr * 12 * 0.8);
  const yearlyUsd =
    typeof input.yearlyUsd === "number"
      ? Math.round(input.yearlyUsd * 100) / 100
      : isTrial
        ? 0
        : Math.round((yearlyInr / 90) * 100) / 100;

  const doc = {
    id,
    name: input.name.trim(),
    tagline: String(input.tagline || "").trim(),
    tierHighlight: String(input.tierHighlight || "").trim(),
    isTrial,
    trialDurationLabel: String(input.trialDurationLabel || (isTrial ? "30 minutes total" : "")).trim(),
    trialValidityLabel: String(
      input.trialValidityLabel || (isTrial ? `Valid ${input.trialDays ?? 10} days` : "")
    ).trim(),
    trialDays: Number(input.trialDays ?? (isTrial ? 10 : 0)),
    regularUsd,
    regularInr,
    launchInr: Number(input.launchInr ?? 0),
    yearlyInr,
    yearlyUsd,
    listenQuota: String(input.listenQuota || "").trim(),
    ocrQuota: String(input.ocrQuota || "").trim(),
    listenHoursLimit: Number(input.listenHoursLimit ?? (isTrial ? 0.5 : 5)),
    ocrLimit: Number(input.ocrLimit ?? 50),
    features: Array.isArray(input.features) ? input.features.map((f) => f.trim()).filter(Boolean) : [],
    ctaLabel: String(input.ctaLabel || `Choose ${input.name}`).trim(),
    discountPercent: Number(input.discountPercent ?? 0),
    isActive: input.isActive !== false,
    sortOrder: Number(input.sortOrder ?? 10),
    createdAt: now,
    updatedAt: now
  };

  await pricingCards.insertOne(doc);
  return docToPricingPlan(doc);
}

export async function updatePricingCardRepo(
  planId: string,
  patch: Partial<PricingPlan>
): Promise<PricingPlan> {
  await ensurePricingCardsSeeded();
  const { pricingCards } = await getCollections();
  const existing = (await pricingCards.findOne({ id: planId })) as Record<string, unknown> | null;
  if (!existing) {
    throw new NotFoundError(`Pricing plan "${planId}" was not found.`);
  }

  const updateSet: Record<string, unknown> = { updatedAt: new Date() };
  const scalarFields: Array<keyof PricingPlan> = [
    "name",
    "tagline",
    "tierHighlight",
    "isTrial",
    "trialDurationLabel",
    "trialValidityLabel",
    "trialDays",
    "regularUsd",
    "regularInr",
    "launchInr",
    "yearlyInr",
    "yearlyUsd",
    "listenQuota",
    "ocrQuota",
    "listenHoursLimit",
    "ocrLimit",
    "ctaLabel",
    "discountPercent",
    "isActive",
    "sortOrder"
  ];

  for (const field of scalarFields) {
    if (patch[field] !== undefined) {
      updateSet[field] = patch[field];
    }
  }
  if (Array.isArray(patch.features)) {
    updateSet.features = patch.features.map((f) => String(f).trim()).filter(Boolean);
  }
  if (patch.trialDays !== undefined && patch.trialValidityLabel === undefined && existing.isTrial) {
    updateSet.trialValidityLabel = `Valid ${patch.trialDays} days`;
  }

  await pricingCards.updateOne({ id: planId }, { $set: updateSet });
  const updated = (await pricingCards.findOne({ id: planId })) as Record<string, unknown>;
  return docToPricingPlan(updated);
}

export async function deletePricingCardRepo(planId: string): Promise<void> {
  await ensurePricingCardsSeeded();
  const { pricingCards } = await getCollections();
  const res = await pricingCards.deleteOne({ id: planId });
  if (res.deletedCount === 0) {
    throw new NotFoundError(`Pricing plan "${planId}" was not found.`);
  }
}

function docToCoupon(doc: Record<string, unknown>): CouponItem {
  return {
    id: String(doc._id),
    code: String(doc.code || ""),
    description: String(doc.description || ""),
    discountType: doc.discountType === "flat_inr" ? "flat_inr" : "percent",
    discountValue: Number(doc.discountValue ?? 0),
    applicablePlanIds: Array.isArray(doc.applicablePlanIds)
      ? doc.applicablePlanIds.map((p) => String(p))
      : [],
    maxUses: Number(doc.maxUses ?? 0),
    usedCount: Number(doc.usedCount ?? 0),
    expiresAt:
      doc.expiresAt instanceof Date
        ? doc.expiresAt.toISOString()
        : typeof doc.expiresAt === "string" && doc.expiresAt
          ? doc.expiresAt
          : null,
    isActive: doc.isActive !== false,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || "")
  };
}

export async function listCouponsRepo(activeOnly = false): Promise<CouponItem[]> {
  const { coupons } = await getCollections();
  const rows = await coupons.find({}).sort({ createdAt: -1 }).toArray();
  const nowMs = Date.now();
  return rows
    .map((d) => docToCoupon(d as Record<string, unknown>))
    .filter((c) => {
      if (!activeOnly) return true;
      if (!c.isActive) return false;
      if (c.expiresAt && new Date(c.expiresAt).getTime() < nowMs) return false;
      if (c.maxUses > 0 && c.usedCount >= c.maxUses) return false;
      return true;
    });
}

export async function createCouponRepo(input: {
  code: string;
  description?: string;
  discountType: "percent" | "flat_inr";
  discountValue: number;
  applicablePlanIds?: string[];
  maxUses?: number;
  expiresAt?: string | null;
  isActive?: boolean;
}): Promise<CouponItem> {
  const { coupons } = await getCollections();
  const code = input.code.trim().toUpperCase();
  const existing = await coupons.findOne({ code });
  if (existing) {
    throw new ConflictError(`Coupon code "${code}" already exists.`);
  }
  if (input.discountType === "percent" && input.discountValue > 100) {
    throw new BadRequestError("Percentage discount cannot exceed 100%.");
  }

  const now = new Date();
  const parsedExpiry = input.expiresAt ? new Date(input.expiresAt) : null;
  const doc = {
    code,
    description: String(input.description || "").trim(),
    discountType: input.discountType,
    discountValue: Number(input.discountValue),
    applicablePlanIds: Array.isArray(input.applicablePlanIds) ? input.applicablePlanIds : [],
    maxUses: Number(input.maxUses ?? 0),
    usedCount: 0,
    expiresAt: parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
    isActive: input.isActive !== false,
    createdAt: now,
    updatedAt: now
  };
  const res = await coupons.insertOne(doc);
  return docToCoupon({ ...doc, _id: res.insertedId });
}

export async function updateCouponRepo(
  couponId: string,
  patch: Partial<{
    description: string;
    discountType: "percent" | "flat_inr";
    discountValue: number;
    applicablePlanIds: string[];
    maxUses: number;
    expiresAt: string | null;
    isActive: boolean;
  }>
): Promise<CouponItem> {
  const { coupons } = await getCollections();
  const query = ObjectId.isValid(couponId) ? { _id: new ObjectId(couponId) } : { _id: couponId };
  const existing = (await coupons.findOne(query)) as Record<string, unknown> | null;
  if (!existing) throw new NotFoundError("Coupon not found.");

  const updateSet: Record<string, unknown> = { updatedAt: new Date() };
  if (patch.description !== undefined) updateSet.description = patch.description.trim();
  if (patch.discountType !== undefined) updateSet.discountType = patch.discountType;
  if (patch.discountValue !== undefined) updateSet.discountValue = Number(patch.discountValue);
  if (patch.applicablePlanIds !== undefined) updateSet.applicablePlanIds = patch.applicablePlanIds;
  if (patch.maxUses !== undefined) updateSet.maxUses = Number(patch.maxUses);
  if (patch.expiresAt !== undefined) {
    const parsed = patch.expiresAt ? new Date(patch.expiresAt) : null;
    updateSet.expiresAt = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
  }
  if (patch.isActive !== undefined) updateSet.isActive = Boolean(patch.isActive);

  await coupons.updateOne(query, { $set: updateSet });
  const updated = (await coupons.findOne(query)) as Record<string, unknown>;
  return docToCoupon(updated);
}

export async function deleteCouponRepo(couponId: string): Promise<void> {
  const { coupons } = await getCollections();
  const query = ObjectId.isValid(couponId) ? { _id: new ObjectId(couponId) } : { _id: couponId };
  const res = await coupons.deleteOne(query);
  if (res.deletedCount === 0) throw new NotFoundError("Coupon not found.");
}

export async function findActiveCouponByCodeRepo(code: string, planId: string): Promise<CouponItem | null> {
  const { coupons } = await getCollections();
  const cleanCode = String(code || "").trim().toUpperCase();
  if (!cleanCode) return null;
  const doc = (await coupons.findOne({ code: cleanCode })) as Record<string, unknown> | null;
  if (!doc) return null;
  const coupon = docToCoupon(doc);
  if (!coupon.isActive) return null;
  if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) return null;
  if (coupon.maxUses > 0 && coupon.usedCount >= coupon.maxUses) return null;
  if (coupon.applicablePlanIds.length > 0 && !coupon.applicablePlanIds.includes(planId)) {
    return null;
  }
  return coupon;
}

export function buildDefaultProductConfig(): ProductConfigDoc {
  return {
    key: "global",
    features: {
      audioListenEnabled: true,
      outsideMicEnabled: true,
      screenOcrEnabled: true,
      browserBridgeEnabled: true,
      homeAssistantEnabled: true,
      googleOAuthEnabled: true,
      publicRegistrationEnabled: true
    },
    limits: {
      defaultTrialHours: 1,
      defaultTrialDays: 10,
      maxAttachmentsPerMessage: 6,
      maxChatsPerUser: 250,
      freeDailyOcrLimit: 25
    },
    maintenance: {
      enabled: false,
      message: "Quick Round AI is performing scheduled maintenance and will be back momentarily."
    },
    announcement: {
      enabled: false,
      text: "",
      tone: "info"
    },
    defaults: {
      defaultProvider: "gemini",
      defaultAnswerStyle: "deep_technical",
      defaultPreferredBrowser: "chrome",
      defaultAutoSendOnSilence: false
    },
    enabledGlobalBetaFeatures: [],
    updatedAt: new Date().toISOString()
  };
}

function docToProductConfig(doc: Record<string, unknown> | null): ProductConfigDoc {
  const base = buildDefaultProductConfig();
  if (!doc) return base;
  return {
    key: "global",
    features: { ...base.features, ...((doc.features as Record<string, boolean>) || {}) },
    limits: { ...base.limits, ...((doc.limits as Record<string, number>) || {}) },
    maintenance: { ...base.maintenance, ...((doc.maintenance as ProductConfigDoc["maintenance"]) || {}) },
    announcement: { ...base.announcement, ...((doc.announcement as ProductConfigDoc["announcement"]) || {}) },
    defaults: { ...base.defaults, ...((doc.defaults as ProductConfigDoc["defaults"]) || {}) },
    enabledGlobalBetaFeatures: Array.isArray(doc.enabledGlobalBetaFeatures)
      ? doc.enabledGlobalBetaFeatures.map((x) => String(x))
      : [],
    updatedAt:
      doc.updatedAt instanceof Date
        ? doc.updatedAt.toISOString()
        : String(doc.updatedAt || base.updatedAt)
  };
}

export async function getProductConfigRepo(): Promise<ProductConfigDoc> {
  const { productConfig } = await getCollections();
  const doc = (await productConfig.findOne({ key: "global" })) as Record<string, unknown> | null;
  if (doc) return docToProductConfig(doc);

  const initial = buildDefaultProductConfig();
  await productConfig.insertOne({
    ...initial,
    updatedAt: new Date()
  });
  return initial;
}

export async function updateProductConfigRepo(
  patch: Partial<{
    features: Partial<ProductConfigDoc["features"]>;
    limits: Partial<ProductConfigDoc["limits"]>;
    maintenance: Partial<ProductConfigDoc["maintenance"]>;
    announcement: Partial<ProductConfigDoc["announcement"]>;
    defaults: Partial<ProductConfigDoc["defaults"]>;
    enabledGlobalBetaFeatures: string[];
  }>
): Promise<ProductConfigDoc> {
  const current = await getProductConfigRepo();
  const next: ProductConfigDoc = {
    key: "global",
    features: { ...current.features, ...(patch.features || {}) },
    limits: { ...current.limits, ...(patch.limits || {}) },
    maintenance: { ...current.maintenance, ...(patch.maintenance || {}) },
    announcement: { ...current.announcement, ...(patch.announcement || {}) },
    defaults: { ...current.defaults, ...(patch.defaults || {}) },
    enabledGlobalBetaFeatures:
      patch.enabledGlobalBetaFeatures !== undefined
        ? patch.enabledGlobalBetaFeatures
        : current.enabledGlobalBetaFeatures,
    updatedAt: new Date().toISOString()
  };

  const { productConfig } = await getCollections();
  await productConfig.updateOne(
    { key: "global" },
    { $set: { ...next, updatedAt: new Date() } },
    { upsert: true }
  );
  return next;
}

export async function logAdminActivityRepo(input: {
  actorEmail: string;
  action: string;
  category: AdminActivityItem["category"];
  summary: string;
  targetId?: string;
}): Promise<void> {
  try {
    const { adminActivity } = await getCollections();
    await adminActivity.insertOne({
      actorEmail: input.actorEmail,
      action: input.action,
      category: input.category,
      summary: input.summary,
      ...(input.targetId ? { targetId: input.targetId } : {}),
      createdAt: new Date()
    });
  } catch {
    // Non-fatal audit logging
  }
}

function docToAdminUserSummary(doc: UserRecord): AdminUserSummary {
  const isAdmin = isStrictAdminEmail(doc.email);
  return {
    id: String(doc._id),
    fullName: doc.fullName || "Unnamed User",
    email: doc.email,
    emailVerified: Boolean(doc.emailVerified),
    authProvider: doc.authProvider === "google" ? "google" : "local",
    role: resolveEffectiveUserRole(doc.email, doc.role),
    isAdmin,
    status: doc.status === "suspended" && !isAdmin ? "suspended" : "active",
    ...(doc.suspendReason ? { suspendReason: doc.suspendReason } : {}),
    betaFeatures: Array.isArray(doc.betaFeatures) ? doc.betaFeatures : [],
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    lastLoginAt:
      doc.lastLoginAt instanceof Date
        ? doc.lastLoginAt.toISOString()
        : typeof doc.lastLoginAt === "string"
          ? doc.lastLoginAt
          : null
  };
}

export async function listAdminUsersRepo(params: {
  q?: string;
  status?: string;
  role?: string;
  page?: number;
  limit?: number;
}): Promise<{ users: AdminUserSummary[]; total: number }> {
  const { users } = await getCollections();
  const rows = (await users
    .find({}, { projection: { passwordHash: 0 } })
    .sort({ createdAt: -1 })
    .toArray()) as unknown as UserRecord[];

  const q = String(params.q || "").trim().toLowerCase();
  const statusFilter = String(params.status || "all").trim().toLowerCase();
  const roleFilter = String(params.role || "all").trim().toLowerCase();

  let mapped = rows.map(docToAdminUserSummary);
  if (q) {
    mapped = mapped.filter(
      (u) => u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }
  if (statusFilter === "active" || statusFilter === "suspended") {
    mapped = mapped.filter((u) => u.status === statusFilter);
  }
  if (roleFilter && roleFilter !== "all") {
    mapped = mapped.filter((u) => u.role === roleFilter);
  }

  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
  const start = (page - 1) * limit;
  return {
    users: mapped.slice(start, start + limit),
    total: mapped.length
  };
}

export function docToPaymentItem(doc: Record<string, unknown>): PaymentRecordItem {
  return {
    id: String(doc._id),
    transactionId: String(doc.transactionId || ""),
    invoiceNumber: String(doc.invoiceNumber || ""),
    userId: String(doc.userId || ""),
    userEmail: String(doc.userEmail || ""),
    userName: String(doc.userName || ""),
    planId: String(doc.planId || ""),
    planName: String(doc.planName || ""),
    billingCycle: doc.billingCycle === "yearly" ? "yearly" : "monthly",
    amountInr: Number(doc.amountInr ?? 0),
    amountUsd: Number(doc.amountUsd ?? 0),
    ...(doc.couponCode ? { couponCode: String(doc.couponCode) } : {}),
    ...(typeof doc.discountInr === "number" ? { discountInr: doc.discountInr } : {}),
    gateway:
      doc.gateway === "stripe" ? "stripe" : doc.gateway === "manual" ? "manual" : "razorpay",
    status:
      doc.status === "failed"
        ? "failed"
        : doc.status === "refunded"
          ? "refunded"
          : doc.status === "pending"
            ? "pending"
            : "succeeded",
    ...(doc.failureReason ? { failureReason: String(doc.failureReason) } : {}),
    ...(doc.refundReason ? { refundReason: String(doc.refundReason) } : {}),
    refundedAt:
      doc.refundedAt instanceof Date
        ? doc.refundedAt.toISOString()
        : typeof doc.refundedAt === "string"
          ? doc.refundedAt
          : null,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || "")
  };
}

export function docToSubscriptionItem(doc: Record<string, unknown>): SubscriptionRecordItem {
  return {
    id: String(doc._id),
    userId: String(doc.userId || ""),
    userEmail: String(doc.userEmail || ""),
    userName: String(doc.userName || ""),
    planId: String(doc.planId || ""),
    planName: String(doc.planName || ""),
    billingCycle: doc.billingCycle === "yearly" ? "yearly" : "monthly",
    amountInr: Number(doc.amountInr ?? 0),
    amountUsd: Number(doc.amountUsd ?? 0),
    status:
      doc.status === "trialing" ||
      doc.status === "past_due" ||
      doc.status === "cancelled" ||
      doc.status === "expired"
        ? doc.status
        : "active",
    autoRenew: doc.autoRenew !== false,
    currentPeriodStart:
      doc.currentPeriodStart instanceof Date
        ? doc.currentPeriodStart.toISOString()
        : String(doc.currentPeriodStart || ""),
    currentPeriodEnd:
      doc.currentPeriodEnd instanceof Date
        ? doc.currentPeriodEnd.toISOString()
        : String(doc.currentPeriodEnd || ""),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || "")
  };
}

export async function getAdminUserDetailRepo(userId: string): Promise<AdminUserDetail> {
  const { users, chats, bookmarks, payments, subscriptions } = await getCollections();
  const userQuery = ObjectId.isValid(userId) ? { _id: new ObjectId(userId) } : { _id: userId };
  const doc = (await users.findOne(userQuery, { projection: { passwordHash: 0 } })) as unknown as
    | UserRecord
    | null;
  if (!doc) throw new NotFoundError("User not found.");

  const idVariants = ObjectId.isValid(userId) ? [new ObjectId(userId), userId] : [userId];
  const [chatCount, bookmarkCount, userPayments, userSubs] = await Promise.all([
    chats.countDocuments({ userId: { $in: idVariants } }),
    bookmarks.countDocuments({ userId: { $in: idVariants } }),
    payments.find({ userId: { $in: [userId, doc.email] } }).sort({ createdAt: -1 }).toArray(),
    subscriptions.find({ userId: { $in: [userId, doc.email] } }).sort({ createdAt: -1 }).toArray()
  ]);

  return {
    ...docToAdminUserSummary(doc),
    chatCount,
    bookmarkCount,
    payments: userPayments.map((p) => docToPaymentItem(p as Record<string, unknown>)),
    subscriptions: userSubs.map((s) => docToSubscriptionItem(s as Record<string, unknown>))
  };
}

export async function updateAdminUserStatusRepo(input: {
  userId: string;
  status: "active" | "suspended";
  reason?: string;
}): Promise<AdminUserSummary> {
  const { users, refreshTokens } = await getCollections();
  const query = ObjectId.isValid(input.userId) ? { _id: new ObjectId(input.userId) } : { _id: input.userId };
  const doc = (await users.findOne(query, { projection: { passwordHash: 0 } })) as unknown as
    | UserRecord
    | null;
  if (!doc) throw new NotFoundError("User not found.");

  if (isStrictAdminEmail(doc.email) && input.status === "suspended") {
    throw new ForbiddenError(`The primary admin account (${SUPER_ADMIN_EMAIL}) cannot be suspended.`);
  }

  const now = new Date();
  await users.updateOne(query, {
    $set: {
      status: input.status,
      suspendReason: input.status === "suspended" ? String(input.reason || "Suspended by admin").trim() : "",
      suspendedAt: input.status === "suspended" ? now : null,
      updatedAt: now
    }
  });

  if (input.status === "suspended") {
    const idVariants = ObjectId.isValid(input.userId)
      ? [new ObjectId(input.userId), input.userId]
      : [input.userId];
    await refreshTokens.updateMany(
      { userId: { $in: idVariants }, revoked: false },
      { $set: { revoked: true, revokedAt: now } }
    );
  }

  const updated = (await users.findOne(query, { projection: { passwordHash: 0 } })) as unknown as UserRecord;
  return docToAdminUserSummary(updated);
}

export async function updateAdminUserRoleRepo(input: {
  userId: string;
  role: string;
}): Promise<AdminUserSummary> {
  const { users } = await getCollections();
  const query = ObjectId.isValid(input.userId) ? { _id: new ObjectId(input.userId) } : { _id: input.userId };
  const doc = (await users.findOne(query, { projection: { passwordHash: 0 } })) as unknown as
    | UserRecord
    | null;
  if (!doc) throw new NotFoundError("User not found.");

  if (isStrictAdminEmail(doc.email)) {
    throw new ForbiddenError(`The primary owner (${SUPER_ADMIN_EMAIL}) permanently holds the sole admin role.`);
  }

  let validatedRole;
  try {
    validatedRole = resolveAssignableRole(input.role, doc.email);
  } catch (err) {
    throw new ForbiddenError(err instanceof Error ? err.message : "Invalid role assignment.");
  }

  await users.updateOne(query, {
    $set: { role: validatedRole, updatedAt: new Date() }
  });
  const updated = (await users.findOne(query, { projection: { passwordHash: 0 } })) as unknown as UserRecord;
  return docToAdminUserSummary(updated);
}

export async function updateAdminUserBetaRepo(input: {
  userId: string;
  betaFeatures: string[];
}): Promise<AdminUserSummary> {
  const { users } = await getCollections();
  const query = ObjectId.isValid(input.userId) ? { _id: new ObjectId(input.userId) } : { _id: input.userId };
  const doc = (await users.findOne(query, { projection: { passwordHash: 0 } })) as unknown as
    | UserRecord
    | null;
  if (!doc) throw new NotFoundError("User not found.");

  const unique = Array.from(new Set(input.betaFeatures.map((f) => f.trim()).filter(Boolean)));
  await users.updateOne(query, { $set: { betaFeatures: unique, updatedAt: new Date() } });
  const updated = (await users.findOne(query, { projection: { passwordHash: 0 } })) as unknown as UserRecord;
  return docToAdminUserSummary(updated);
}

export async function listPaymentsRepo(params: {
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{ payments: PaymentRecordItem[]; total: number }> {
  const { payments } = await getCollections();
  const rows = await payments.find({}).sort({ createdAt: -1 }).toArray();
  const q = String(params.q || "").trim().toLowerCase();
  const statusFilter = String(params.status || "all").trim().toLowerCase();

  let mapped = rows.map((d) => docToPaymentItem(d as Record<string, unknown>));
  if (statusFilter !== "all" && statusFilter) {
    mapped = mapped.filter((p) => p.status === statusFilter);
  }
  if (q) {
    mapped = mapped.filter(
      (p) =>
        p.transactionId.toLowerCase().includes(q) ||
        p.invoiceNumber.toLowerCase().includes(q) ||
        p.userEmail.toLowerCase().includes(q) ||
        p.planName.toLowerCase().includes(q)
    );
  }

  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
  const start = (page - 1) * limit;
  return {
    payments: mapped.slice(start, start + limit),
    total: mapped.length
  };
}

export async function findPaymentByIdRepo(paymentId: string): Promise<PaymentRecordItem> {
  const { payments } = await getCollections();
  const query = ObjectId.isValid(paymentId) ? { _id: new ObjectId(paymentId) } : { _id: paymentId };
  const doc = (await payments.findOne(query)) as Record<string, unknown> | null;
  if (!doc) throw new NotFoundError("Payment record not found.");
  return docToPaymentItem(doc);
}

export async function createPaymentRepo(input: {
  userEmail: string;
  planId: string;
  billingCycle: "monthly" | "yearly";
  amountInr: number;
  gateway: "razorpay" | "stripe" | "manual";
  status: "succeeded" | "failed" | "pending";
  couponCode?: string;
  failureReason?: string;
}): Promise<{ payment: PaymentRecordItem; subscription?: SubscriptionRecordItem }> {
  const { payments, subscriptions, pricingCards, coupons } = await getCollections();
  await ensurePricingCardsSeeded();

  const user = await findUserByEmail(input.userEmail.trim().toLowerCase());
  if (!user) {
    throw new NotFoundError(`No registered user found with email ${input.userEmail}.`);
  }

  const planDoc = (await pricingCards.findOne({ id: input.planId })) as Record<string, unknown> | null;
  const planName = planDoc ? String(planDoc.name) : input.planId;
  const now = new Date();
  const txId = `txn_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`.toUpperCase();
  const invoiceNo = `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const amountInr = Math.max(0, Math.round(input.amountInr));
  const amountUsd = Math.round((amountInr / 90) * 100) / 100;

  let appliedCoupon = "";
  if (input.couponCode) {
    const cleanCode = input.couponCode.trim().toUpperCase();
    const couponDoc = (await coupons.findOne({ code: cleanCode })) as Record<string, unknown> | null;
    if (couponDoc && couponDoc.isActive !== false) {
      appliedCoupon = cleanCode;
      await coupons.updateOne(
        { code: cleanCode },
        { $set: { usedCount: Number(couponDoc.usedCount ?? 0) + 1, updatedAt: now } }
      );
    }
  }

  const paymentDoc = {
    transactionId: txId,
    invoiceNumber: invoiceNo,
    userId: String(user._id),
    userEmail: user.email,
    userName: user.fullName || user.email,
    planId: input.planId,
    planName,
    billingCycle: input.billingCycle,
    amountInr,
    amountUsd,
    ...(appliedCoupon ? { couponCode: appliedCoupon } : {}),
    gateway: input.gateway,
    status: input.status,
    ...(input.status === "failed" && input.failureReason ? { failureReason: input.failureReason } : {}),
    refundedAt: null,
    createdAt: now
  };
  const payRes = await payments.insertOne(paymentDoc);
  const payment = docToPaymentItem({ ...paymentDoc, _id: payRes.insertedId });

  let subscription: SubscriptionRecordItem | undefined;
  if (input.status === "succeeded") {
    const periodDays = input.billingCycle === "yearly" ? 365 : 30;
    const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);
    const existingSub = (await subscriptions.findOne({ userId: String(user._id) })) as Record<
      string,
      unknown
    > | null;

    if (existingSub) {
      await subscriptions.updateOne(
        { _id: existingSub._id },
        {
          $set: {
            planId: input.planId,
            planName,
            billingCycle: input.billingCycle,
            amountInr,
            amountUsd,
            status: planDoc?.isTrial ? "trialing" : "active",
            autoRenew: !planDoc?.isTrial,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            updatedAt: now
          }
        }
      );
      const updated = (await subscriptions.findOne({ _id: existingSub._id })) as Record<
        string,
        unknown
      >;
      subscription = docToSubscriptionItem(updated);
    } else {
      const subDoc = {
        userId: String(user._id),
        userEmail: user.email,
        userName: user.fullName || user.email,
        planId: input.planId,
        planName,
        billingCycle: input.billingCycle,
        amountInr,
        amountUsd,
        status: planDoc?.isTrial ? "trialing" : "active",
        autoRenew: !planDoc?.isTrial,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        createdAt: now,
        updatedAt: now
      };
      const subRes = await subscriptions.insertOne(subDoc);
      subscription = docToSubscriptionItem({ ...subDoc, _id: subRes.insertedId });
    }

    if (!planDoc?.isTrial) {
      await activatePaidPlanTimerRepo({
        userId: String(user._id),
        userEmail: user.email,
        planId: input.planId,
        limitHours:
          typeof planDoc?.listenHoursLimit === "number" ? planDoc.listenHoursLimit : undefined,
        periodStart: now,
        periodEnd
      }).catch(() => {});
    }
  }

  return { payment, subscription };
}

export async function refundPaymentRepo(paymentId: string, reason: string): Promise<PaymentRecordItem> {
  const { payments } = await getCollections();
  const query = ObjectId.isValid(paymentId) ? { _id: new ObjectId(paymentId) } : { _id: paymentId };
  const doc = (await payments.findOne(query)) as Record<string, unknown> | null;
  if (!doc) throw new NotFoundError("Payment record not found.");
  if (doc.status !== "succeeded") {
    throw new BadRequestError("Only succeeded payments can be refunded.");
  }

  const now = new Date();
  await payments.updateOne(query, {
    $set: { status: "refunded", refundReason: reason.trim(), refundedAt: now }
  });
  const updated = (await payments.findOne(query)) as Record<string, unknown>;
  return docToPaymentItem(updated);
}

export async function listSubscriptionsRepo(params?: {
  status?: string;
  q?: string;
}): Promise<SubscriptionRecordItem[]> {
  const { subscriptions } = await getCollections();
  const rows = await subscriptions.find({}).sort({ updatedAt: -1 }).toArray();
  let mapped = rows.map((d) => docToSubscriptionItem(d as Record<string, unknown>));

  const statusFilter = String(params?.status || "all").trim().toLowerCase();
  const q = String(params?.q || "").trim().toLowerCase();

  if (statusFilter && statusFilter !== "all") {
    if (statusFilter === "expired") {
      const nowMs = Date.now();
      mapped = mapped.filter(
        (s) => s.status === "expired" || new Date(s.currentPeriodEnd).getTime() < nowMs
      );
    } else {
      mapped = mapped.filter((s) => s.status === statusFilter);
    }
  }
  if (q) {
    mapped = mapped.filter(
      (s) =>
        s.userEmail.toLowerCase().includes(q) ||
        s.userName.toLowerCase().includes(q) ||
        s.planName.toLowerCase().includes(q)
    );
  }
  return mapped;
}

export async function createSubscriptionRepo(input: {
  userEmail: string;
  planId: string;
  billingCycle: "monthly" | "yearly";
  status: SubscriptionStatus;
  durationDays?: number;
  autoRenew?: boolean;
}): Promise<SubscriptionRecordItem> {
  const { subscriptions, pricingCards } = await getCollections();
  await ensurePricingCardsSeeded();

  const user = await findUserByEmail(input.userEmail.trim().toLowerCase());
  if (!user) {
    throw new NotFoundError(`No registered user found with email ${input.userEmail}.`);
  }

  const planDoc = (await pricingCards.findOne({ id: input.planId })) as Record<string, unknown> | null;
  if (!planDoc) {
    throw new NotFoundError(`Pricing plan "${input.planId}" not found.`);
  }

  const now = new Date();
  const defaultDays =
    input.durationDays ??
    (input.billingCycle === "yearly"
      ? 365
      : planDoc.isTrial
        ? Number(planDoc.trialDays ?? 10)
        : 30);
  const periodEnd =
    input.status === "expired"
      ? new Date(now.getTime() - 24 * 60 * 60 * 1000)
      : new Date(now.getTime() + defaultDays * 24 * 60 * 60 * 1000);

  const amountInr =
    input.billingCycle === "yearly"
      ? Number(planDoc.yearlyInr ?? 0)
      : Number(planDoc.regularInr ?? 0);
  const amountUsd =
    input.billingCycle === "yearly"
      ? Number(planDoc.yearlyUsd ?? 0)
      : Number(planDoc.regularUsd ?? 0);

  const subDoc = {
    userId: String(user._id),
    userEmail: user.email,
    userName: user.fullName || user.email,
    planId: String(planDoc.id),
    planName: String(planDoc.name),
    billingCycle: input.billingCycle,
    amountInr,
    amountUsd,
    status: input.status,
    autoRenew: input.autoRenew !== undefined ? input.autoRenew : input.status === "active",
    currentPeriodStart: now,
    currentPeriodEnd: periodEnd,
    createdAt: now,
    updatedAt: now
  };

  const res = await subscriptions.insertOne(subDoc);
  if (input.status === "active" && !planDoc.isTrial) {
    await activatePaidPlanTimerRepo({
      userId: String(user._id),
      userEmail: user.email,
      planId: String(planDoc.id),
      limitHours:
        typeof planDoc.listenHoursLimit === "number" ? planDoc.listenHoursLimit : undefined,
      periodStart: now,
      periodEnd
    }).catch(() => {});
  }
  return docToSubscriptionItem({ ...subDoc, _id: res.insertedId });
}

export async function updateSubscriptionRepo(input: {
  subscriptionId: string;
  action:
    | "renew_month"
    | "renew_year"
    | "extend_days"
    | "cancel"
    | "reactivate"
    | "expire"
    | "set_status"
    | "toggle_auto_renew"
    | "change_plan";
  planId?: string;
  autoRenew?: boolean;
  days?: number;
  status?: SubscriptionStatus;
}): Promise<SubscriptionRecordItem> {
  const { subscriptions, pricingCards } = await getCollections();
  const query = ObjectId.isValid(input.subscriptionId)
    ? { _id: new ObjectId(input.subscriptionId) }
    : { _id: input.subscriptionId };
  const doc = (await subscriptions.findOne(query)) as Record<string, unknown> | null;
  if (!doc) throw new NotFoundError("Subscription not found.");

  const now = new Date();
  const currentEnd =
    doc.currentPeriodEnd instanceof Date && doc.currentPeriodEnd.getTime() > now.getTime()
      ? doc.currentPeriodEnd
      : now;

  const updateSet: Record<string, unknown> = { updatedAt: now };

  if (input.action === "renew_month") {
    updateSet.status = "active";
    updateSet.currentPeriodEnd = new Date(currentEnd.getTime() + 30 * 24 * 60 * 60 * 1000);
  } else if (input.action === "renew_year") {
    updateSet.status = "active";
    updateSet.billingCycle = "yearly";
    updateSet.currentPeriodEnd = new Date(currentEnd.getTime() + 365 * 24 * 60 * 60 * 1000);
  } else if (input.action === "extend_days") {
    const days = Math.max(1, Math.min(3650, Number(input.days || 15)));
    updateSet.status = "active";
    updateSet.currentPeriodEnd = new Date(currentEnd.getTime() + days * 24 * 60 * 60 * 1000);
  } else if (input.action === "cancel") {
    updateSet.status = "cancelled";
    updateSet.autoRenew = false;
  } else if (input.action === "expire") {
    updateSet.status = "expired";
    updateSet.autoRenew = false;
    updateSet.currentPeriodEnd = now;
  } else if (input.action === "reactivate") {
    updateSet.status = "active";
    if (!(doc.currentPeriodEnd instanceof Date) || doc.currentPeriodEnd.getTime() <= now.getTime()) {
      updateSet.currentPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    }
  } else if (input.action === "set_status" && input.status) {
    updateSet.status = input.status;
    if (input.status === "cancelled" || input.status === "expired") {
      updateSet.autoRenew = false;
    }
  } else if (input.action === "toggle_auto_renew") {
    updateSet.autoRenew = input.autoRenew !== undefined ? input.autoRenew : !(doc.autoRenew !== false);
  } else if (input.action === "change_plan" && input.planId) {
    const planDoc = (await pricingCards.findOne({ id: input.planId })) as Record<string, unknown> | null;
    if (!planDoc) throw new NotFoundError("Selected plan not found.");
    updateSet.planId = String(planDoc.id);
    updateSet.planName = String(planDoc.name);
    const cycle = doc.billingCycle === "yearly" ? "yearly" : "monthly";
    updateSet.amountInr =
      cycle === "yearly" ? Number(planDoc.yearlyInr ?? 0) : Number(planDoc.regularInr ?? 0);
    updateSet.amountUsd =
      cycle === "yearly" ? Number(planDoc.yearlyUsd ?? 0) : Number(planDoc.regularUsd ?? 0);
  }

  await subscriptions.updateOne(query, { $set: updateSet });
  const updated = (await subscriptions.findOne(query)) as Record<string, unknown>;
  const item = docToSubscriptionItem(updated);
  if (
    item.status === "active" &&
    (input.action === "renew_month" ||
      input.action === "renew_year" ||
      input.action === "change_plan" ||
      input.action === "reactivate")
  ) {
    await activatePaidPlanTimerRepo({
      userId: item.userId,
      userEmail: item.userEmail,
      planId: item.planId,
      periodStart:
        input.action === "change_plan" || input.action === "renew_month" || input.action === "renew_year"
          ? now
          : item.currentPeriodStart,
      periodEnd: item.currentPeriodEnd
    }).catch(() => {});
  }
  return item;
}

function docToWebhookLog(doc: Record<string, unknown>): WebhookLogItem {
  return {
    id: String(doc._id),
    gateway: doc.gateway === "stripe" ? "stripe" : "razorpay",
    eventType: String(doc.eventType || ""),
    eventId: String(doc.eventId || ""),
    httpStatus: Number(doc.httpStatus ?? 200),
    signatureVerified: doc.signatureVerified !== false,
    status:
      doc.status === "failed" ? "failed" : doc.status === "ignored" ? "ignored" : "processed",
    message: String(doc.message || ""),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || "")
  };
}

export async function listWebhookLogsRepo(limit = 30): Promise<WebhookLogItem[]> {
  const { webhookLogs } = await getCollections();
  const rows = await webhookLogs.find({}).sort({ createdAt: -1 }).limit(limit).toArray();
  return rows.map((d) => docToWebhookLog(d as Record<string, unknown>));
}

export async function createWebhookLogRepo(input: {
  gateway: "razorpay" | "stripe";
  eventType: string;
  signatureVerified: boolean;
  status: "processed" | "failed" | "ignored";
  message: string;
}): Promise<WebhookLogItem> {
  const { webhookLogs } = await getCollections();
  const now = new Date();
  const doc = {
    gateway: input.gateway,
    eventType: input.eventType,
    eventId: `evt_${crypto.randomBytes(6).toString("hex")}`,
    httpStatus: input.status === "failed" ? 400 : 200,
    signatureVerified: input.signatureVerified,
    status: input.status,
    message: input.message,
    createdAt: now
  };
  const res = await webhookLogs.insertOne(doc);
  return docToWebhookLog({ ...doc, _id: res.insertedId });
}

export async function getAdminOverviewRepo(): Promise<AdminOverviewStats> {
  await ensurePricingCardsSeeded();
  const { users, payments, subscriptions, pricingCards, adminActivity, userUsage, bookmarks } =
    await getCollections();
  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

  const [
    allUsers,
    allPayments,
    allSubs,
    allPlans,
    activityRows,
    platformChatAnalytics,
    allUserUsageRows,
    totalBookmarksCount
  ] = await Promise.all([
    users.find({}, { projection: { passwordHash: 0 } }).toArray() as unknown as Promise<UserRecord[]>,
    payments.find({}).toArray(),
    subscriptions.find({}).toArray(),
    pricingCards.find({}).toArray(),
    adminActivity.find({}).sort({ createdAt: -1 }).limit(20).toArray(),
    getDetailedChatAnalyticsRepo(null),
    userUsage.find({}).toArray(),
    bookmarks.countDocuments({})
  ]);

  let activeUsers = 0;
  let suspendedUsers = 0;
  let newRegistrations7d = 0;
  let newRegistrations30d = 0;

  for (const u of allUsers) {
    const isAdmin = isStrictAdminEmail(u.email);
    if (u.status === "suspended" && !isAdmin) {
      suspendedUsers += 1;
    } else {
      activeUsers += 1;
    }
    const createdMs = u.createdAt instanceof Date ? u.createdAt.getTime() : new Date(u.createdAt).getTime();
    if (Number.isFinite(createdMs)) {
      if (createdMs >= sevenDaysAgo) newRegistrations7d += 1;
      if (createdMs >= thirtyDaysAgo) newRegistrations30d += 1;
    }
  }

  let totalRevenueInr = 0;
  let totalRevenueUsd = 0;
  let failedPayments = 0;
  let refundedPayments = 0;

  for (const p of allPayments) {
    if (p.status === "succeeded") {
      totalRevenueInr += Number(p.amountInr ?? 0);
      totalRevenueUsd += Number(p.amountUsd ?? 0);
    } else if (p.status === "failed") {
      failedPayments += 1;
    } else if (p.status === "refunded") {
      refundedPayments += 1;
    }
  }

  let activeSubscriptions = 0;
  let mrrInr = 0;
  let mrrUsd = 0;
  for (const s of allSubs) {
    if (s.status === "active" || s.status === "trialing") {
      activeSubscriptions += 1;
      if (s.status === "active") {
        const amtInr = Number(s.amountInr ?? 0);
        const amtUsd = Number(s.amountUsd ?? 0);
        if (s.billingCycle === "yearly") {
          mrrInr += Math.round(amtInr / 12);
          mrrUsd += amtUsd / 12;
        } else {
          mrrInr += amtInr;
          mrrUsd += amtUsd;
        }
      }
    }
  }

  const activePlansCount = allPlans.filter((p) => p.isActive !== false).length;

  const recentActivity: AdminActivityItem[] = activityRows.map((a) => ({
    id: String(a._id),
    actorEmail: String(a.actorEmail || SUPER_ADMIN_EMAIL),
    action: String(a.action || ""),
    category:
      a.category === "users" ||
      a.category === "pricing" ||
      a.category === "subscriptions" ||
      a.category === "payments" ||
      a.category === "desktop" ||
      a.category === "config"
        ? a.category
        : "auth",
    summary: String(a.summary || ""),
    ...(a.targetId ? { targetId: String(a.targetId) } : {}),
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt || "")
  }));

  let platformListenSeconds = 0;
  let platformOcrOperations = 0;
  let platformAudioTranscriptions = 0;
  const platformDailyUsage: Record<string, RawDailyUsageBucket> = {};

  for (const row of allUserUsageRows) {
    platformListenSeconds += Math.max(0, Number(row.listenSecondsUsed ?? 0));
    platformOcrOperations += Math.max(0, Math.trunc(Number(row.ocrReadsUsed ?? 0)));
    platformAudioTranscriptions += Math.max(
      0,
      Math.trunc(Number(row.audioTranscriptionsCount ?? 0))
    );
    if (row.daily && typeof row.daily === "object") {
      for (const [dateKey, bucketRaw] of Object.entries(
        row.daily as Record<string, RawDailyUsageBucket>
      )) {
        if (!platformDailyUsage[dateKey]) {
          platformDailyUsage[dateKey] = {
            audioTranscriptions: 0,
            listenSeconds: 0,
            ocrReads: 0
          };
        }
        platformDailyUsage[dateKey].audioTranscriptions =
          (platformDailyUsage[dateKey].audioTranscriptions || 0) +
          Math.max(0, Math.trunc(Number(bucketRaw?.audioTranscriptions || 0)));
        platformDailyUsage[dateKey].listenSeconds =
          (platformDailyUsage[dateKey].listenSeconds || 0) +
          Math.max(0, Number(bucketRaw?.listenSeconds || 0));
        platformDailyUsage[dateKey].ocrReads =
          (platformDailyUsage[dateKey].ocrReads || 0) +
          Math.max(0, Math.trunc(Number(bucketRaw?.ocrReads || 0)));
      }
    }
  }

  return {
    totalUsers: allUsers.length,
    activeUsers,
    suspendedUsers,
    newRegistrations7d,
    newRegistrations30d,
    totalRevenueInr: Math.round(totalRevenueInr),
    totalRevenueUsd: Math.round(totalRevenueUsd * 100) / 100,
    mrrInr: Math.round(mrrInr),
    mrrUsd: Math.round(mrrUsd * 100) / 100,
    activeSubscriptions,
    failedPayments,
    refundedPayments,
    activePlansCount,
    recentActivity,
    usageAnalytics: {
      daysRange: 30,
      totals: {
        totalChats: platformChatAnalytics.totalChats,
        totalMessages: platformChatAnalytics.totalMessages,
        audioTranscriptions: platformAudioTranscriptions,
        listenSeconds: Math.round(platformListenSeconds * 100) / 100,
        ocrOperations: platformOcrOperations,
        totalBookmarks: totalBookmarksCount
      },
      dailySeries: buildDailyUsageSeries({
        days: 30,
        chatDailyMap: platformChatAnalytics.dailyChatMap,
        usageDailyMap: platformDailyUsage
      }),
      providerBreakdown: buildProviderUsagePoints(platformChatAnalytics.providerRows),
      activityMix: buildUsageActivityMix({
        totalChats: platformChatAnalytics.totalChats,
        audioTranscriptions: platformAudioTranscriptions,
        ocrOperations: platformOcrOperations,
        totalBookmarks: totalBookmarksCount
      })
    }
  };
}

export async function listAdminActivityRepo(params?: {
  category?: string;
  q?: string;
  limit?: number;
}): Promise<AdminActivityItem[]> {
  const { adminActivity } = await getCollections();
  const limit = Math.min(200, Math.max(1, Number(params?.limit) || 100));
  const rows = await adminActivity.find({}).sort({ createdAt: -1 }).limit(limit).toArray();
  const categoryFilter = String(params?.category || "all").trim().toLowerCase();
  const q = String(params?.q || "").trim().toLowerCase();

  let mapped: AdminActivityItem[] = rows.map((a) => ({
    id: String(a._id),
    actorEmail: String(a.actorEmail || SUPER_ADMIN_EMAIL),
    action: String(a.action || ""),
    category:
      a.category === "users" ||
      a.category === "pricing" ||
      a.category === "subscriptions" ||
      a.category === "payments" ||
      a.category === "desktop" ||
      a.category === "config"
        ? a.category
        : "auth",
    summary: String(a.summary || ""),
    ...(a.targetId ? { targetId: String(a.targetId) } : {}),
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt || "")
  }));

  if (categoryFilter && categoryFilter !== "all") {
    mapped = mapped.filter((item) => item.category === categoryFilter);
  }
  if (q) {
    mapped = mapped.filter(
      (item) =>
        item.action.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.actorEmail.toLowerCase().includes(q)
    );
  }
  return mapped;
}

let desktopSeedPromise: Promise<void> | null = null;

function docToDesktopRelease(doc: Record<string, unknown>): DesktopReleaseItem {
  const channel: DesktopReleaseChannel = doc.channel === "beta" ? "beta" : "stable";
  const platforms: DesktopPlatform[] = Array.isArray(doc.platforms)
    ? doc.platforms
        .map((p) => String(p))
        .filter((p): p is DesktopPlatform => p === "windows" || p === "macos" || p === "linux")
    : ["windows", "macos", "linux"];

  return {
    id: String(doc._id),
    version: String(doc.version || "1.0.0"),
    title: String(doc.title || ""),
    channel,
    platforms: platforms.length > 0 ? platforms : ["windows", "macos", "linux"],
    releaseNotes: String(doc.releaseNotes || ""),
    downloadUrl: String(doc.downloadUrl || ""),
    ...(doc.checksumSha256 ? { checksumSha256: String(doc.checksumSha256) } : {}),
    isLatest: Boolean(doc.isLatest),
    mandatory: Boolean(doc.mandatory),
    minSupportedVersion: String(doc.minSupportedVersion || ""),
    isActive: doc.isActive !== false,
    publishedAt:
      doc.publishedAt instanceof Date
        ? doc.publishedAt.toISOString()
        : String(doc.publishedAt || doc.createdAt || ""),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || "")
  };
}

export async function ensureDesktopReleasesSeeded(): Promise<void> {
  if (desktopSeedPromise) return desktopSeedPromise;
  desktopSeedPromise = (async () => {
    try {
      const { desktopReleases } = await getCollections();
      const count = await desktopReleases.countDocuments({});
      if (count > 0) return;

      const now = new Date();
      await desktopReleases.insertOne({
        version: "1.0.0",
        title: "Quick Round AI Desktop — Initial Release",
        channel: "stable",
        platforms: ["windows", "macos", "linux"],
        releaseNotes:
          "• Dual-source Audio Listen (system speaker & external mic)\n• Transparent always-on-top interview companion window\n• Instant Screen OCR & Vision capture\n• Live pricing & account synchronization",
        downloadUrl: "https://quickround.ai/downloads/QuickRoundAI-1.0.0",
        checksumSha256: "",
        isLatest: true,
        mandatory: false,
        minSupportedVersion: "1.0.0",
        isActive: true,
        publishedAt: now,
        createdAt: now,
        updatedAt: now
      });
    } finally {
      desktopSeedPromise = null;
    }
  })();
  return desktopSeedPromise;
}

export async function listDesktopReleasesRepo(): Promise<DesktopReleaseItem[]> {
  await ensureDesktopReleasesSeeded();
  const { desktopReleases } = await getCollections();
  const rows = await desktopReleases.find({}).sort({ createdAt: -1 }).toArray();
  return rows
    .map((d) => docToDesktopRelease(d as Record<string, unknown>))
    .sort((a, b) => compareSemver(b.version, a.version));
}

export async function createDesktopReleaseRepo(input: {
  version: string;
  title: string;
  channel?: DesktopReleaseChannel;
  platforms?: DesktopPlatform[];
  releaseNotes: string;
  downloadUrl?: string;
  checksumSha256?: string;
  isLatest?: boolean;
  mandatory?: boolean;
  minSupportedVersion?: string;
  isActive?: boolean;
}): Promise<DesktopReleaseItem> {
  await ensureDesktopReleasesSeeded();
  const { desktopReleases } = await getCollections();
  const cleanVersion = input.version.trim().replace(/^v/i, "");
  const channel: DesktopReleaseChannel = input.channel === "beta" ? "beta" : "stable";

  const duplicate = await desktopReleases.findOne({ version: cleanVersion, channel });
  if (duplicate) {
    throw new ConflictError(`Desktop release v${cleanVersion} (${channel}) already exists.`);
  }

  const now = new Date();
  const shouldBeLatest = Boolean(input.isLatest);
  if (shouldBeLatest) {
    await desktopReleases.updateMany({ channel }, { $set: { isLatest: false, updatedAt: now } });
  }

  const doc = {
    version: cleanVersion,
    title: input.title.trim(),
    channel,
    platforms:
      Array.isArray(input.platforms) && input.platforms.length > 0
        ? input.platforms
        : ["windows", "macos", "linux"],
    releaseNotes: input.releaseNotes.trim(),
    downloadUrl: String(input.downloadUrl || "").trim(),
    checksumSha256: String(input.checksumSha256 || "").trim(),
    isLatest: shouldBeLatest,
    mandatory: Boolean(input.mandatory),
    minSupportedVersion: String(input.minSupportedVersion || "").trim().replace(/^v/i, ""),
    isActive: input.isActive !== false,
    publishedAt: now,
    createdAt: now,
    updatedAt: now
  };

  const res = await desktopReleases.insertOne(doc);
  return docToDesktopRelease({ ...doc, _id: res.insertedId });
}

export async function updateDesktopReleaseRepo(
  releaseId: string,
  patch: Partial<{
    version: string;
    title: string;
    channel: DesktopReleaseChannel;
    platforms: DesktopPlatform[];
    releaseNotes: string;
    downloadUrl: string;
    checksumSha256: string;
    isLatest: boolean;
    mandatory: boolean;
    minSupportedVersion: string;
    isActive: boolean;
  }>
): Promise<DesktopReleaseItem> {
  await ensureDesktopReleasesSeeded();
  const { desktopReleases } = await getCollections();
  const query = ObjectId.isValid(releaseId) ? { _id: new ObjectId(releaseId) } : { _id: releaseId };
  const existing = (await desktopReleases.findOne(query)) as Record<string, unknown> | null;
  if (!existing) throw new NotFoundError("Desktop release not found.");

  const now = new Date();
  const targetChannel: DesktopReleaseChannel =
    patch.channel ?? (existing.channel === "beta" ? "beta" : "stable");

  if (patch.isLatest === true) {
    await desktopReleases.updateMany(
      { channel: targetChannel },
      { $set: { isLatest: false, updatedAt: now } }
    );
  }

  const updateSet: Record<string, unknown> = { updatedAt: now };
  if (patch.version !== undefined) updateSet.version = patch.version.trim().replace(/^v/i, "");
  if (patch.title !== undefined) updateSet.title = patch.title.trim();
  if (patch.channel !== undefined) updateSet.channel = patch.channel;
  if (patch.platforms !== undefined) updateSet.platforms = patch.platforms;
  if (patch.releaseNotes !== undefined) updateSet.releaseNotes = patch.releaseNotes.trim();
  if (patch.downloadUrl !== undefined) updateSet.downloadUrl = patch.downloadUrl.trim();
  if (patch.checksumSha256 !== undefined) updateSet.checksumSha256 = patch.checksumSha256.trim();
  if (patch.isLatest !== undefined) updateSet.isLatest = Boolean(patch.isLatest);
  if (patch.mandatory !== undefined) updateSet.mandatory = Boolean(patch.mandatory);
  if (patch.minSupportedVersion !== undefined) {
    updateSet.minSupportedVersion = patch.minSupportedVersion.trim().replace(/^v/i, "");
  }
  if (patch.isActive !== undefined) updateSet.isActive = Boolean(patch.isActive);

  await desktopReleases.updateOne(query, { $set: updateSet });
  const updated = (await desktopReleases.findOne(query)) as Record<string, unknown>;
  return docToDesktopRelease(updated);
}

export async function setLatestDesktopReleaseRepo(releaseId: string): Promise<DesktopReleaseItem> {
  await ensureDesktopReleasesSeeded();
  const { desktopReleases } = await getCollections();
  const query = ObjectId.isValid(releaseId) ? { _id: new ObjectId(releaseId) } : { _id: releaseId };
  const existing = (await desktopReleases.findOne(query)) as Record<string, unknown> | null;
  if (!existing) throw new NotFoundError("Desktop release not found.");

  const channel: DesktopReleaseChannel = existing.channel === "beta" ? "beta" : "stable";
  const now = new Date();
  await desktopReleases.updateMany({ channel }, { $set: { isLatest: false, updatedAt: now } });
  await desktopReleases.updateOne(query, { $set: { isLatest: true, isActive: true, updatedAt: now } });

  const updated = (await desktopReleases.findOne(query)) as Record<string, unknown>;
  return docToDesktopRelease(updated);
}

export async function deleteDesktopReleaseRepo(releaseId: string): Promise<void> {
  await ensureDesktopReleasesSeeded();
  const { desktopReleases } = await getCollections();
  const query = ObjectId.isValid(releaseId) ? { _id: new ObjectId(releaseId) } : { _id: releaseId };
  const res = await desktopReleases.deleteOne(query);
  if (res.deletedCount === 0) throw new NotFoundError("Desktop release not found.");
}

export async function getLatestDesktopReleasePublicRepo(
  channel: DesktopReleaseChannel = "stable"
): Promise<DesktopReleaseItem | null> {
  await ensureDesktopReleasesSeeded();
  const { desktopReleases } = await getCollections();
  const rows = await desktopReleases.find({ channel }).toArray();
  const activeRows = rows
    .map((d) => docToDesktopRelease(d as Record<string, unknown>))
    .filter((r) => r.isActive);
  if (activeRows.length === 0) return null;
  const markedLatest = activeRows.find((r) => r.isLatest);
  if (markedLatest) return markedLatest;
  return [...activeRows].sort((a, b) => compareSemver(b.version, a.version))[0] ?? null;
}

