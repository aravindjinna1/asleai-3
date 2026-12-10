import test from "node:test";
import assert from "node:assert/strict";
import type { PaymentRecordItem } from "./admin";
import {
  filterBillingHistory,
  formatBillingAmount,
  formatBillingDate,
  getBillingStatusMeta,
  summarizeBillingHistory
} from "./billing";

const samplePayments: PaymentRecordItem[] = [
  {
    id: "pay-1",
    transactionId: "pay_LiveOld111",
    invoiceNumber: "INV-2026-0001",
    userId: "u-1",
    userEmail: "alex@example.com",
    userName: "Alex",
    planId: "pro",
    planName: "Pro Plan",
    billingCycle: "monthly",
    amountInr: 499,
    amountUsd: 6,
    gateway: "razorpay",
    status: "succeeded",
    createdAt: "2026-10-01T10:00:00.000Z"
  },
  {
    id: "pay-2",
    transactionId: "pay_Failed222",
    invoiceNumber: "INV-2026-0002",
    userId: "u-1",
    userEmail: "alex@example.com",
    userName: "Alex",
    planId: "premium",
    planName: "Premium Unlimited",
    billingCycle: "yearly",
    amountInr: 2999,
    amountUsd: 35,
    gateway: "razorpay",
    status: "failed",
    failureReason: "Card declined by issuer",
    createdAt: "2026-11-10T12:30:00.000Z"
  },
  {
    id: "pay-3",
    transactionId: "pay_LiveNew333",
    invoiceNumber: "INV-2026-0003",
    userId: "u-1",
    userEmail: "alex@example.com",
    userName: "Alex",
    planId: "premium",
    planName: "Premium Unlimited",
    billingCycle: "yearly",
    amountInr: 2499,
    amountUsd: 30,
    couponCode: "SAVE500",
    discountInr: 500,
    gateway: "razorpay",
    status: "succeeded",
    createdAt: "2026-11-15T09:15:00.000Z"
  },
  {
    id: "pay-4",
    transactionId: "trial_0004",
    invoiceNumber: "INV-2026-0004",
    userId: "u-1",
    userEmail: "alex@example.com",
    userName: "Alex",
    planId: "trial",
    planName: "Free Trial",
    billingCycle: "monthly",
    amountInr: 0,
    amountUsd: 0,
    gateway: "manual",
    status: "refunded",
    refundReason: "Upgraded early",
    createdAt: "2026-09-20T08:00:00.000Z"
  }
];

test("filterBillingHistory sorts newest first and filters by status and search query", () => {
  const allSorted = filterBillingHistory(samplePayments);
  assert.deepEqual(
    allSorted.map((p) => p.id),
    ["pay-3", "pay-2", "pay-1", "pay-4"]
  );

  const onlyPaid = filterBillingHistory(samplePayments, { status: "succeeded" });
  assert.deepEqual(
    onlyPaid.map((p) => p.id),
    ["pay-3", "pay-1"]
  );

  const byPlan = filterBillingHistory(samplePayments, { query: "pro plan" });
  assert.deepEqual(
    byPlan.map((p) => p.id),
    ["pay-1"]
  );

  const byCoupon = filterBillingHistory(samplePayments, { query: "save500" });
  assert.deepEqual(
    byCoupon.map((p) => p.id),
    ["pay-3"]
  );

  const byInvoice = filterBillingHistory(samplePayments, { query: "INV-2026-0002" });
  assert.deepEqual(
    byInvoice.map((p) => p.id),
    ["pay-2"]
  );
});

test("summarizeBillingHistory counts statuses and sums succeeded INR amounts only", () => {
  const summary = summarizeBillingHistory(samplePayments);
  assert.equal(summary.totalTransactions, 4);
  assert.equal(summary.succeededCount, 2);
  assert.equal(summary.failedCount, 1);
  assert.equal(summary.refundedCount, 1);
  assert.equal(summary.pendingCount, 0);
  assert.equal(summary.totalPaidInr, 2998);
});

test("formatBillingAmount and formatBillingDate format valid and edge values cleanly", () => {
  assert.equal(formatBillingAmount(0, 0), "₹0 (Free)");
  assert.equal(formatBillingAmount(499, 0), "₹499");
  assert.equal(formatBillingAmount(2499, 30), "₹2,499 ($30)");
  assert.equal(formatBillingDate(null), "—");
  assert.equal(formatBillingDate("not-a-date"), "—");
  assert.match(formatBillingDate("2026-11-15T09:15:00.000Z"), /2026/);
  assert.equal(getBillingStatusMeta("succeeded").label, "Paid");
  assert.equal(getBillingStatusMeta("failed").label, "Failed");
});
