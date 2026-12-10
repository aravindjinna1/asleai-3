import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  compareSemver,
  evaluateDesktopUpdate,
  isStrictAdminEmail,
  resolveAssignableRole,
  SUPER_ADMIN_EMAIL,
  type DesktopReleaseItem
} from "./admin";
import {
  calculateCouponDiscountInr,
  calculatePlanPricing,
  PRICING_PLANS,
  type PricingPlan
} from "./pricing";

describe("admin RBAC single-owner enforcement", () => {
  it("allows admin exclusively for aravindjinna1@gmail.com (case/whitespace normalized)", () => {
    assert.equal(isStrictAdminEmail(SUPER_ADMIN_EMAIL), true);
    assert.equal(isStrictAdminEmail("  AravindJinna1@gmail.com "), true);
    assert.equal(isStrictAdminEmail("other@gmail.com"), false);
    assert.equal(isStrictAdminEmail("aravindjinna1+test@gmail.com"), false);
    assert.equal(isStrictAdminEmail(""), false);
    assert.equal(isStrictAdminEmail(null), false);
  });

  it("blocks assigning admin role to any user and validates assignable roles", () => {
    assert.throws(() => resolveAssignableRole("admin", "anyone@example.com"), /strictly locked/i);
    assert.throws(() => resolveAssignableRole("ADMIN", "aravindjinna1@gmail.com"), /strictly locked/i);
    assert.throws(() => resolveAssignableRole("superuser", "user@example.com"), /Unsupported/);

    assert.equal(resolveAssignableRole("user", "u@example.com"), "user");
    assert.equal(resolveAssignableRole("beta_tester", "u@example.com"), "beta_tester");
    assert.equal(resolveAssignableRole("vip", "u@example.com"), "vip");
    assert.equal(resolveAssignableRole("moderator", "u@example.com"), "moderator");
  });
});

describe("pricing yearly & coupon calculations", () => {
  it("computes yearly pricing and discount percentages accurately", () => {
    const pro = PRICING_PLANS.find((p) => p.id === "pro")!;
    const yearly = calculatePlanPricing(pro, 1, "yearly");
    assert.equal(yearly.months, 12);
    assert.equal(yearly.totalInr, 8640);
    assert.equal(yearly.regularTotalInr, 10800);
    assert.equal(yearly.savingsInr, 2160);

    const discountedPlan: PricingPlan = { ...pro, launchInr: 200, regularInr: 1000, discountPercent: 10 };
    const m2 = calculatePlanPricing(discountedPlan, 2, "monthly");
    assert.equal(m2.firstMonthInr, 180);
    assert.equal(m2.remainingInr, 900);
    assert.equal(m2.totalInr, 1080);
  });

  it("calculates percent and flat INR coupons bounded by subtotal", () => {
    assert.equal(calculateCouponDiscountInr(1000, { discountType: "percent", discountValue: 25 }), 250);
    assert.equal(calculateCouponDiscountInr(1000, { discountType: "flat_inr", discountValue: 300 }), 300);
    assert.equal(calculateCouponDiscountInr(150, { discountType: "flat_inr", discountValue: 500 }), 150);
    assert.equal(calculateCouponDiscountInr(0, { discountType: "percent", discountValue: 50 }), 0);
  });
});

describe("desktop release semver & mandatory update evaluation", () => {
  const sampleRelease: DesktopReleaseItem = {
    id: "rel-1",
    version: "1.4.0",
    title: "Audio Listen V3",
    channel: "stable",
    platforms: ["windows", "macos"],
    releaseNotes: "Faster local speech decoding",
    downloadUrl: "https://quickround.ai/downloads/1.4.0",
    isLatest: true,
    mandatory: false,
    minSupportedVersion: "1.2.0",
    isActive: true,
    publishedAt: "2026-11-28T00:00:00.000Z",
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z"
  };

  it("compares semantic versions accurately", () => {
    assert.equal(compareSemver("1.4.0", "1.2.9"), 1);
    assert.equal(compareSemver("v1.2.0", "1.2.0"), 0);
    assert.equal(compareSemver("1.0.5", "1.1.0"), -1);
  });

  it("enforces mandatory updates below minSupportedVersion or when mandatory=true", () => {
    const optionalUpgrade = evaluateDesktopUpdate("1.2.5", sampleRelease);
    assert.equal(optionalUpgrade.updateAvailable, true);
    assert.equal(optionalUpgrade.mandatory, false);

    const forcedByMinVersion = evaluateDesktopUpdate("1.0.0", sampleRelease);
    assert.equal(forcedByMinVersion.updateAvailable, true);
    assert.equal(forcedByMinVersion.mandatory, true);

    const forcedByFlag = evaluateDesktopUpdate("1.3.0", { ...sampleRelease, mandatory: true });
    assert.equal(forcedByFlag.updateAvailable, true);
    assert.equal(forcedByFlag.mandatory, true);

    const alreadyLatest = evaluateDesktopUpdate("1.4.0", sampleRelease);
    assert.equal(alreadyLatest.updateAvailable, false);
    assert.equal(alreadyLatest.mandatory, false);
  });
});
