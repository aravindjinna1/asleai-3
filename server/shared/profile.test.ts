import assert from "node:assert/strict";
import test from "node:test";
import {
  computeSubscriptionWindow,
  computeUsageProgress,
  formatListenDuration
} from "./profile";

test("computeSubscriptionWindow handles active, trialing, and expired windows accurately", () => {
  const day = 24 * 60 * 60 * 1000;
  const start = new Date("2026-11-01T00:00:00.000Z");
  const end = new Date(start.getTime() + 30 * day);
  const midNow = start.getTime() + 10 * day;

  const active = computeSubscriptionWindow(
    {
      status: "active",
      currentPeriodStart: start.toISOString(),
      currentPeriodEnd: end.toISOString()
    },
    midNow
  );

  assert.equal(active.hasPlan, true);
  assert.equal(active.isActive, true);
  assert.equal(active.isExpired, false);
  assert.equal(active.totalDays, 30);
  assert.equal(active.daysRemaining, 20);
  assert.equal(active.daysUsed, 10);
  assert.equal(active.progressPercent, 33);

  const expired = computeSubscriptionWindow(
    {
      status: "active",
      currentPeriodStart: start.toISOString(),
      currentPeriodEnd: end.toISOString()
    },
    end.getTime() + day
  );
  assert.equal(expired.isActive, false);
  assert.equal(expired.isExpired, true);
  assert.equal(expired.daysRemaining, 0);

  const none = computeSubscriptionWindow(null, midNow);
  assert.equal(none.hasPlan, false);
  assert.equal(none.isActive, false);
  assert.equal(none.daysRemaining, 0);
});

test("computeUsageProgress computes remaining quota and caps percentUsed cleanly", () => {
  const pro = computeUsageProgress(2.5, 10);
  assert.equal(pro.used, 2.5);
  assert.equal(pro.limit, 10);
  assert.equal(pro.remaining, 7.5);
  assert.equal(pro.percentUsed, 25);
  assert.equal(pro.isOverLimit, false);

  const over = computeUsageProgress(60, 50);
  assert.equal(over.remaining, 0);
  assert.equal(over.percentUsed, 100);
  assert.equal(over.isOverLimit, true);

  const noLimit = computeUsageProgress(0, 0);
  assert.equal(noLimit.percentUsed, 0);
  assert.equal(noLimit.isOverLimit, false);
});

test("formatListenDuration formats seconds, minutes, and hours cleanly", () => {
  assert.equal(formatListenDuration(0), "0s");
  assert.equal(formatListenDuration(45), "45s");
  assert.equal(formatListenDuration(150), "2m 30s");
  assert.equal(formatListenDuration(3600), "1h");
  assert.equal(formatListenDuration(5400), "1h 30m");
});
