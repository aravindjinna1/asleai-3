import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREMIUM_HOURS,
  DEFAULT_PRO_HOURS,
  FREE_TRIAL_SECONDS,
  MAX_FREE_PAUSES,
  activatePaidPlanUsageTimer,
  applyTimerElapsed,
  buildUsageTimerState,
  createDefaultUsageTimerDoc,
  formatCountdownClock,
  normalizeUsageTimerDoc,
  pauseFreeUsageTimer,
  resumeFreeUsageTimer,
  resolveActiveTimerTier,
  syncTimerBucketWithSubscription
} from "../client/shared/usage-timer";

describe("usage-timer pure state & persistence logic", () => {
  it("initializes new users with 30 minutes (1800s) free allowance, 3 pauses, and separate Pro/Premium buckets", () => {
    const doc = createDefaultUsageTimerDoc("2026-12-01T10:00:00.000Z");
    expect(doc.free.totalSeconds).toBe(FREE_TRIAL_SECONDS);
    expect(doc.free.totalSeconds).toBe(1800);
    expect(doc.free.maxPauses).toBe(MAX_FREE_PAUSES);
    expect(doc.free.pauseCount).toBe(0);
    expect(doc.free.isPaused).toBe(false);
    expect(doc.pro.totalSeconds).toBe(DEFAULT_PRO_HOURS * 3600);
    expect(doc.premium.totalSeconds).toBe(DEFAULT_PREMIUM_HOURS * 3600);

    const state = buildUsageTimerState(doc, { tier: "free" });
    expect(state.remainingSeconds).toBe(1800);
    expect(state.countMode).toBe("workspace");
    expect(state.canPause).toBe(true);
    expect(state.canUseWorkspace).toBe(true);
    expect(state.pausesRemaining).toBe(3);
  });

  it("enforces maximum 3 pauses and logs exact pause & resume timestamps without tool metadata", () => {
    let doc = createDefaultUsageTimerDoc("2026-12-01T10:00:00.000Z");

    // Elapsed 60s before first pause
    const tick1 = applyTimerElapsed(doc, {
      tier: "free",
      deltaSeconds: 60,
      nowIso: "2026-12-01T10:01:00.000Z"
    });
    doc = tick1.doc;
    expect(tick1.state.remainingSeconds).toBe(1740);

    // Pause #1 -> Resume #1
    const p1 = pauseFreeUsageTimer(doc, { tier: "free", nowIso: "2026-12-01T10:01:05.000Z" });
    expect(p1.ok).toBe(true);
    expect(p1.state.isPaused).toBe(true);
    expect(p1.state.canUseWorkspace).toBe(false);
    expect(p1.state.pauseCount).toBe(1);
    expect(p1.state.pausesRemaining).toBe(2);
    expect(p1.state.canPause).toBe(false);
    expect(p1.state.canResume).toBe(true);

    // Ticks while paused are blocked and do not decrement remainingSeconds
    const pausedTick = applyTimerElapsed(p1.doc, {
      tier: "free",
      deltaSeconds: 30,
      nowIso: "2026-12-01T10:01:35.000Z"
    });
    expect(pausedTick.blockedReason).toBe("paused");
    expect(pausedTick.appliedSeconds).toBe(0);
    expect(pausedTick.state.remainingSeconds).toBe(1740);

    const r1 = resumeFreeUsageTimer(p1.doc, { tier: "free", nowIso: "2026-12-01T10:02:00.000Z" });
    expect(r1.ok).toBe(true);
    expect(r1.state.isPaused).toBe(false);
    expect(r1.state.canUseWorkspace).toBe(true);
    expect(r1.doc.free.pauses).toEqual([
      {
        pausedAt: "2026-12-01T10:01:05.000Z",
        resumedAt: "2026-12-01T10:02:00.000Z"
      }
    ]);

    // Pause #2 -> Resume #2
    const p2 = pauseFreeUsageTimer(r1.doc, { tier: "free", nowIso: "2026-12-01T10:03:00.000Z" });
    expect(p2.ok).toBe(true);
    const r2 = resumeFreeUsageTimer(p2.doc, { tier: "free", nowIso: "2026-12-01T10:03:20.000Z" });
    expect(r2.ok).toBe(true);

    // Pause #3 -> Resume #3
    const p3 = pauseFreeUsageTimer(r2.doc, { tier: "free", nowIso: "2026-12-01T10:04:00.000Z" });
    expect(p3.ok).toBe(true);
    expect(p3.state.pauseCount).toBe(3);
    expect(p3.state.pausesRemaining).toBe(0);
    expect(p3.state.canResume).toBe(true);

    const r3 = resumeFreeUsageTimer(p3.doc, { tier: "free", nowIso: "2026-12-01T10:04:10.000Z" });
    expect(r3.ok).toBe(true);
    expect(r3.state.canPause).toBe(false);
    expect(r3.doc.free.pauses).toHaveLength(3);

    // Pause #4 must fail
    const p4 = pauseFreeUsageTimer(r3.doc, { tier: "free", nowIso: "2026-12-01T10:05:00.000Z" });
    expect(p4.ok).toBe(false);
    expect(p4.code).toBe("PAUSE_LIMIT_REACHED");
    expect(p4.state.pauseCount).toBe(3);
    expect(p4.state.isPaused).toBe(false);
  });

  it("locks workspace permanently once free 30-minute timer reaches 0", () => {
    let doc = createDefaultUsageTimerDoc("2026-12-01T10:00:00.000Z");
    doc.free.usedSeconds = 1790;

    const tick = applyTimerElapsed(doc, {
      tier: "free",
      deltaSeconds: 25,
      nowIso: "2026-12-01T10:30:00.000Z"
    });
    expect(tick.appliedSeconds).toBe(10);
    expect(tick.state.remainingSeconds).toBe(0);
    expect(tick.state.isExpired).toBe(true);
    expect(tick.state.canUseWorkspace).toBe(false);
    expect(tick.state.canPause).toBe(false);

    const afterTick = applyTimerElapsed(tick.doc, { tier: "free", deltaSeconds: 5 });
    expect(afterTick.blockedReason).toBe("expired");
    expect(afterTick.appliedSeconds).toBe(0);
  });

  it("keeps Pro (5h) and Premium (20h) timers strictly separate and tied to active pricing limits", () => {
    expect(DEFAULT_PRO_HOURS).toBe(5);
    expect(DEFAULT_PREMIUM_HOURS).toBe(20);

    let doc = createDefaultUsageTimerDoc("2026-12-01T10:00:00.000Z");
    expect(doc.pro.totalSeconds).toBe(5 * 3600);
    expect(doc.premium.totalSeconds).toBe(20 * 3600);

    doc = activatePaidPlanUsageTimer(doc, {
      planId: "pro",
      limitHours: 5,
      periodStart: "2026-12-01T10:00:00.000Z",
      periodEnd: "2026-12-31T10:00:00.000Z",
      nowIso: "2026-12-01T10:00:00.000Z"
    });

    const proUsed = applyTimerElapsed(doc, {
      tier: "pro",
      deltaSeconds: 120,
      nowIso: "2026-12-01T10:05:00.000Z"
    });
    expect(proUsed.state.countMode).toBe("ai_usage");
    expect(proUsed.state.totalSeconds).toBe(5 * 3600);
    expect(proUsed.state.remainingSeconds).toBe(5 * 3600 - 120);
    // Free & Premium untouched
    expect(proUsed.doc.free.usedSeconds).toBe(0);
    expect(proUsed.doc.premium.usedSeconds).toBe(0);

    // Activating Premium resets only Premium bucket and preserves Pro & Free history
    const withPremium = activatePaidPlanUsageTimer(proUsed.doc, {
      planId: "premium",
      limitHours: 20,
      periodStart: "2026-12-01T11:00:00.000Z",
      periodEnd: "2026-12-31T11:00:00.000Z",
      nowIso: "2026-12-01T11:00:00.000Z"
    });
    expect(withPremium.pro.usedSeconds).toBe(120);
    expect(withPremium.premium.totalSeconds).toBe(20 * 3600);
    expect(withPremium.premium.usedSeconds).toBe(0);

    const premState = buildUsageTimerState(withPremium, { tier: "premium" });
    expect(premState.countMode).toBe("ai_usage");
    expect(premState.canPause).toBe(false);
    expect(premState.remainingSeconds).toBe(72000);
  });

  it("maps trial/expired subscriptions to free tier and paid active plans to their tier", () => {
    const now = Date.parse("2026-12-10T10:00:00.000Z");
    expect(resolveActiveTimerTier(null, now)).toBe("free");
    expect(
      resolveActiveTimerTier(
        { planId: "trial", status: "trialing", currentPeriodEnd: "2026-12-20T00:00:00.000Z" },
        now
      )
    ).toBe("free");
    expect(
      resolveActiveTimerTier(
        { planId: "pro", status: "expired", currentPeriodEnd: "2026-12-20T00:00:00.000Z" },
        now
      )
    ).toBe("free");
    expect(
      resolveActiveTimerTier(
        { planId: "pro", status: "active", currentPeriodEnd: "2026-12-09T00:00:00.000Z" },
        now
      )
    ).toBe("free");
    expect(
      resolveActiveTimerTier(
        { planId: "pro", status: "active", currentPeriodEnd: "2026-12-20T00:00:00.000Z" },
        now
      )
    ).toBe("pro");
    expect(
      resolveActiveTimerTier(
        { planId: "premium", status: "active", currentPeriodEnd: "2026-12-20T00:00:00.000Z" },
        now
      )
    ).toBe("premium");
  });

  it("formats countdown clocks cleanly in MM:SS and HH:MM:SS, resizes legacy timers, and handles renewal resets", () => {
    expect(formatCountdownClock(1800)).toBe("30:00");
    expect(formatCountdownClock(65)).toBe("01:05");
    expect(formatCountdownClock(18000)).toBe("05:00:00");
    expect(formatCountdownClock(72000)).toBe("20:00:00");

    const legacyNormalized = normalizeUsageTimerDoc(
      {
        pro: {
          totalSeconds: 36000,
          usedSeconds: 500,
          periodStart: "2026-11-01T00:00:00.000Z",
          periodEnd: "2026-12-01T00:00:00.000Z"
        },
        premium: {
          totalSeconds: 126000,
          usedSeconds: 90000,
          periodStart: "2026-11-01T00:00:00.000Z",
          periodEnd: "2026-12-01T00:00:00.000Z"
        }
      },
      "2026-11-15T00:00:00.000Z",
      { pro: 5, premium: 20 }
    );
    expect(legacyNormalized.pro.totalSeconds).toBe(18000);
    expect(legacyNormalized.pro.usedSeconds).toBe(500);
    expect(legacyNormalized.premium.totalSeconds).toBe(72000);
    expect(legacyNormalized.premium.usedSeconds).toBe(72000);

    const renewed = syncTimerBucketWithSubscription(legacyNormalized, {
      tier: "pro",
      planHours: 5,
      periodStart: "2026-12-02T00:00:00.000Z",
      periodEnd: "2027-01-01T00:00:00.000Z"
    });
    expect(renewed.pro.totalSeconds).toBe(18000);
    expect(renewed.pro.usedSeconds).toBe(0);
  });
});
