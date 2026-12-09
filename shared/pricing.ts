export type SeedPricingPlanId = "trial" | "pro" | "premium";
export type PricingPlanId = string;
export type BillingCycle = "monthly" | "yearly";

export const MIN_PRICING_MONTHS = 1;
export const MAX_PRICING_MONTHS = 24;
export const ILLUSTRATIVE_USD_TO_INR_RATE = 90;

export interface PricingPlan {
  id: PricingPlanId;
  name: string;
  tagline: string;
  tierHighlight?: string;
  isTrial?: boolean;
  trialDurationLabel?: string;
  trialValidityLabel?: string;
  trialDays?: number;
  regularUsd: number;
  regularInr: number;
  launchInr: number;
  yearlyInr?: number;
  yearlyUsd?: number;
  listenQuota: string;
  ocrQuota: string;
  listenHoursLimit?: number;
  ocrLimit?: number;
  features: readonly string[];
  ctaLabel: string;
  discountPercent?: number;
  isActive?: boolean;
  sortOrder?: number;
  updatedAt?: string;
}

export interface PricingBreakdown {
  months: number;
  additionalMonths: number;
  firstMonthInr: number;
  firstMonthUsdApprox: number;
  remainingInr: number;
  remainingUsd: number;
  totalInr: number;
  totalUsd: number;
  regularTotalInr: number;
  regularTotalUsd: number;
  savingsInr: number;
  savingsUsd: number;
}

export interface CouponDiscountInput {
  discountType: "percent" | "flat_inr";
  discountValue: number;
}

export const PRICING_PLANS: readonly PricingPlan[] = [
  {
    id: "trial",
    name: "Free Trial",
    tagline: "Test all Quick Round AI capabilities live for 30 minutes before picking a monthly plan.",
    tierHighlight: "10-Day Validity",
    isTrial: true,
    trialDurationLabel: "30 minutes total",
    trialValidityLabel: "Valid 10 days",
    trialDays: 10,
    regularUsd: 0,
    regularInr: 0,
    launchInr: 0,
    yearlyInr: 0,
    yearlyUsd: 0,
    listenQuota: "All features unlocked (30 min trial limit)",
    ocrQuota: "Audio Listen, Screen OCR & Vision included for 30 minutes",
    listenHoursLimit: 0.5,
    ocrLimit: 20,
    features: [
      "All Quick Round AI features unlocked (30 minutes total)",
      "Valid for 10 days from trial activation",
      "Live Audio Listen, 30s Replay & Screen OCR",
      "High-speed managed LLM API access"
    ],
    ctaLabel: "Preview Free Trial",
    discountPercent: 0,
    isActive: true,
    sortOrder: 0
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "Essential interview listen & screen capture quotas for occasional rounds.",
    tierHighlight: "Recommended",
    isTrial: false,
    trialDays: 0,
    regularUsd: 9.99,
    regularInr: 900,
    launchInr: 99,
    yearlyInr: 8640,
    yearlyUsd: 95.9,
    listenQuota: "5 hrs / month Audio Listen",
    ocrQuota: "50 Screen OCR & Vision reads",
    listenHoursLimit: 5,
    ocrLimit: 50,
    features: [
      "5 hrs / month live speaker Audio Listen",
      "50 Screen OCR & Vision region captures",
      "30-second rolling audio replay buffer",
      "Managed LLM API with real-time streaming"
    ],
    ctaLabel: "Preview Pro Plan",
    discountPercent: 0,
    isActive: true,
    sortOrder: 1
  },
  {
    id: "premium",
    name: "Premium",
    tagline: "Built for active job seekers running frequent technical & coding loops.",
    tierHighlight: "High Capacity",
    isTrial: false,
    trialDays: 0,
    regularUsd: 17.99,
    regularInr: 1600,
    launchInr: 299,
    yearlyInr: 15360,
    yearlyUsd: 172.7,
    listenQuota: "20 hrs / month Audio Listen",
    ocrQuota: "250 Screen OCR & Vision reads",
    listenHoursLimit: 20,
    ocrLimit: 250,
    features: [
      "20 hrs / month Audio Listen + Auto-Send",
      "250 Screen OCR & Vision region captures",
      "Resume & JD tailoring across 5 answer presets",
      "Priority managed LLM API with instant failover"
    ],
    ctaLabel: "Preview Premium Plan",
    discountPercent: 0,
    isActive: true,
    sortOrder: 2
  }
];

function roundUsd(amount: number): number {
  return Math.round(amount * 100) / 100;
}

export function clampPricingMonths(months: number): number {
  if (!Number.isFinite(months)) return MIN_PRICING_MONTHS;
  return Math.min(MAX_PRICING_MONTHS, Math.max(MIN_PRICING_MONTHS, Math.trunc(months)));
}

export function resolvePlanYearlyInr(plan: PricingPlan): number {
  if (plan.isTrial) return 0;
  if (typeof plan.yearlyInr === "number" && Number.isFinite(plan.yearlyInr) && plan.yearlyInr >= 0) {
    return Math.round(plan.yearlyInr);
  }
  return Math.round(plan.regularInr * 12 * 0.8);
}

export function resolvePlanYearlyUsd(plan: PricingPlan): number {
  if (plan.isTrial) return 0;
  if (typeof plan.yearlyUsd === "number" && Number.isFinite(plan.yearlyUsd) && plan.yearlyUsd >= 0) {
    return roundUsd(plan.yearlyUsd);
  }
  return roundUsd(resolvePlanYearlyInr(plan) / ILLUSTRATIVE_USD_TO_INR_RATE);
}

export function applyPlanDiscountInr(rawAmountInr: number, discountPercent = 0): number {
  const safePercent = Math.min(95, Math.max(0, Number(discountPercent) || 0));
  if (safePercent <= 0) return Math.max(0, Math.round(rawAmountInr));
  return Math.max(0, Math.round(rawAmountInr * (1 - safePercent / 100)));
}

export function calculateCouponDiscountInr(
  subtotalInr: number,
  coupon?: CouponDiscountInput | null
): number {
  if (!coupon || subtotalInr <= 0) return 0;
  if (coupon.discountType === "percent") {
    const pct = Math.min(100, Math.max(0, Number(coupon.discountValue) || 0));
    return Math.min(subtotalInr, Math.round((subtotalInr * pct) / 100));
  }
  const flat = Math.max(0, Math.round(Number(coupon.discountValue) || 0));
  return Math.min(subtotalInr, flat);
}

export function calculatePlanPricing(
  plan: PricingPlan,
  rawMonths: number,
  billingCycle: BillingCycle = "monthly"
): PricingBreakdown {
  if (plan.isTrial) {
    return {
      months: 1,
      additionalMonths: 0,
      firstMonthInr: 0,
      firstMonthUsdApprox: 0,
      remainingInr: 0,
      remainingUsd: 0,
      totalInr: 0,
      totalUsd: 0,
      regularTotalInr: 0,
      regularTotalUsd: 0,
      savingsInr: 0,
      savingsUsd: 0
    };
  }

  const discountPct = Number(plan.discountPercent) || 0;

  if (billingCycle === "yearly") {
    const baseYearlyInr = resolvePlanYearlyInr(plan);
    const totalInr = applyPlanDiscountInr(baseYearlyInr, discountPct);
    const baseYearlyUsd = resolvePlanYearlyUsd(plan);
    const totalUsd =
      discountPct > 0
        ? roundUsd(totalInr / ILLUSTRATIVE_USD_TO_INR_RATE)
        : baseYearlyUsd;
    const regularTotalInr = 12 * plan.regularInr;
    const regularTotalUsd = roundUsd(12 * plan.regularUsd);
    return {
      months: 12,
      additionalMonths: 11,
      firstMonthInr: totalInr,
      firstMonthUsdApprox: totalUsd,
      remainingInr: 0,
      remainingUsd: 0,
      totalInr,
      totalUsd,
      regularTotalInr,
      regularTotalUsd,
      savingsInr: Math.max(0, regularTotalInr - totalInr),
      savingsUsd: Math.max(0, roundUsd(regularTotalUsd - totalUsd))
    };
  }

  const months = clampPricingMonths(rawMonths);
  const additionalMonths = months - 1;

  const firstMonthInr = applyPlanDiscountInr(plan.launchInr, discountPct);
  const firstMonthUsdApprox = roundUsd(firstMonthInr / ILLUSTRATIVE_USD_TO_INR_RATE);

  const effectiveRegularInr = applyPlanDiscountInr(plan.regularInr, discountPct);
  const effectiveRegularUsd =
    discountPct > 0
      ? roundUsd(effectiveRegularInr / ILLUSTRATIVE_USD_TO_INR_RATE)
      : plan.regularUsd;

  const remainingInr = additionalMonths * effectiveRegularInr;
  const remainingUsd = roundUsd(additionalMonths * effectiveRegularUsd);

  const totalInr = firstMonthInr + remainingInr;
  const totalUsd = roundUsd(firstMonthUsdApprox + remainingUsd);

  const regularTotalInr = months * plan.regularInr;
  const regularTotalUsd = roundUsd(months * plan.regularUsd);

  return {
    months,
    additionalMonths,
    firstMonthInr,
    firstMonthUsdApprox,
    remainingInr,
    remainingUsd,
    totalInr,
    totalUsd,
    regularTotalInr,
    regularTotalUsd,
    savingsInr: Math.max(0, regularTotalInr - totalInr),
    savingsUsd: Math.max(0, roundUsd(regularTotalUsd - totalUsd))
  };
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}
