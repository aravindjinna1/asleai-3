import { describe, expect, it } from "vitest";
import {
  calculatePlanPricing,
  clampPricingMonths,
  formatInr,
  formatUsd,
  PRICING_PLANS
} from "@/shared/pricing";

describe("shared/pricing", () => {
  it("exposes exactly 3 plans (Free Trial, Pro, Premium) without Starter or Ultimate", () => {
    const ids = PRICING_PLANS.map((p) => p.id);
    const names = PRICING_PLANS.map((p) => p.name);
    expect(ids).toEqual(["trial", "pro", "premium"]);
    expect(names).toEqual(["Free Trial", "Pro", "Premium"]);
  });

  it("keeps Free Trial strictly at ₹0 / $0.00 USD with 30-minute / 10-day trial terms", () => {
    const trial = PRICING_PLANS.find((p) => p.id === "trial")!;
    expect(trial.isTrial).toBe(true);
    expect(trial.trialDurationLabel).toBe("30 minutes total");
    expect(trial.trialValidityLabel).toBe("Valid 10 days");
    expect(trial.listenHoursLimit).toBe(0.5);

    const pro = PRICING_PLANS.find((p) => p.id === "pro")!;
    const premium = PRICING_PLANS.find((p) => p.id === "premium")!;
    expect(pro.listenHoursLimit).toBe(5);
    expect(premium.listenHoursLimit).toBe(20);

    const calc = calculatePlanPricing(trial, 5);
    expect(calc.totalInr).toBe(0);
    expect(calc.totalUsd).toBe(0);
    expect(calc.months).toBe(1);
  });

  it("matches exact Pro INR & USD totals for 1 to 4 months without repeating launch discount", () => {
    const pro = PRICING_PLANS.find((p) => p.id === "pro")!;

    const m1 = calculatePlanPricing(pro, 1);
    expect(m1.totalInr).toBe(99);
    expect(m1.additionalMonths).toBe(0);
    expect(m1.remainingInr).toBe(0);
    expect(m1.totalUsd).toBe(1.1);

    const m2 = calculatePlanPricing(pro, 2);
    expect(m2.totalInr).toBe(999);
    expect(m2.remainingInr).toBe(900);
    expect(m2.totalUsd).toBe(11.09);

    const m3 = calculatePlanPricing(pro, 3);
    expect(m3.totalInr).toBe(1899);
    expect(m3.remainingInr).toBe(1800);
    expect(m3.totalUsd).toBe(21.08);

    const m4 = calculatePlanPricing(pro, 4);
    expect(m4.totalInr).toBe(2799);
    expect(m4.remainingInr).toBe(2700);
    expect(m4.totalUsd).toBe(31.07);
  });

  it("calculates Premium launch + regular additional months accurately up to 24 months", () => {
    const premium = PRICING_PLANS.find((p) => p.id === "premium")!;

    expect(calculatePlanPricing(premium, 1).totalInr).toBe(299);
    expect(calculatePlanPricing(premium, 2).totalInr).toBe(1899);
    expect(calculatePlanPricing(premium, 24).totalInr).toBe(299 + 23 * 1600);
  });

  it("clamps duration between 1 and 24 months and formats currency cleanly", () => {
    expect(clampPricingMonths(0)).toBe(1);
    expect(clampPricingMonths(-5)).toBe(1);
    expect(clampPricingMonths(Number.NaN)).toBe(1);
    expect(clampPricingMonths(30)).toBe(24);
    expect(clampPricingMonths(12)).toBe(12);

    expect(formatInr(1899)).toBe("₹1,899");
    expect(formatUsd(17.99)).toBe("$17.99");
  });
});
