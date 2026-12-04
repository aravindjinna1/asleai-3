import type { PaymentRecordItem, PaymentStatus } from "./admin";

export type BillingStatusFilter = "all" | PaymentStatus;

export interface BillingHistoryFilterOptions {
  query?: string;
  status?: BillingStatusFilter;
}

export interface BillingHistorySummary {
  totalTransactions: number;
  succeededCount: number;
  failedCount: number;
  refundedCount: number;
  pendingCount: number;
  totalPaidInr: number;
}

export interface BillingStatusMeta {
  label: string;
  textClass: string;
}

export function getBillingStatusMeta(status: PaymentStatus): BillingStatusMeta {
  switch (status) {
    case "succeeded":
      return { label: "Paid", textClass: "text-emerald-700" };
    case "failed":
      return { label: "Failed", textClass: "text-rose-700" };
    case "refunded":
      return { label: "Refunded", textClass: "text-amber-700" };
    case "pending":
    default:
      return { label: "Pending", textClass: "text-slate-600" };
  }
}

export function formatBillingDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export function formatBillingAmount(amountInr: number, amountUsd?: number): string {
  const inr = Number.isFinite(amountInr) ? Number(amountInr) : 0;
  const usd = Number.isFinite(amountUsd) ? Number(amountUsd) : 0;
  if (inr <= 0 && usd <= 0) return "₹0 (Free)";
  const inrFormatted = inr.toLocaleString("en-IN", {
    minimumFractionDigits: inr % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  return usd > 0 ? `₹${inrFormatted} ($${usd.toFixed(0)})` : `₹${inrFormatted}`;
}

export function sortPaymentsNewestFirst(
  payments: readonly PaymentRecordItem[]
): PaymentRecordItem[] {
  return [...payments].sort((a, b) => {
    const tA = new Date(a.createdAt).getTime();
    const tB = new Date(b.createdAt).getTime();
    const safeA = Number.isFinite(tA) ? tA : 0;
    const safeB = Number.isFinite(tB) ? tB : 0;
    return safeB - safeA;
  });
}

export function filterBillingHistory(
  payments: readonly PaymentRecordItem[],
  options: BillingHistoryFilterOptions = {}
): PaymentRecordItem[] {
  const sorted = sortPaymentsNewestFirst(payments);
  const status = options.status ?? "all";
  const query = String(options.query ?? "")
    .trim()
    .toLowerCase();

  return sorted.filter((item) => {
    if (status !== "all" && item.status !== status) {
      return false;
    }
    if (!query) return true;

    const haystack = [
      item.planName,
      item.invoiceNumber,
      item.transactionId,
      item.billingCycle,
      item.gateway,
      item.couponCode ?? "",
      getBillingStatusMeta(item.status).label,
      formatBillingDate(item.createdAt)
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(query);
  });
}

export function summarizeBillingHistory(
  payments: readonly PaymentRecordItem[]
): BillingHistorySummary {
  let succeededCount = 0;
  let failedCount = 0;
  let refundedCount = 0;
  let pendingCount = 0;
  let totalPaidInr = 0;

  for (const item of payments) {
    switch (item.status) {
      case "succeeded": {
        succeededCount += 1;
        const amt = Number(item.amountInr || 0);
        if (Number.isFinite(amt) && amt > 0) {
          totalPaidInr += amt;
        }
        break;
      }
      case "failed":
        failedCount += 1;
        break;
      case "refunded":
        refundedCount += 1;
        break;
      case "pending":
        pendingCount += 1;
        break;
    }
  }

  return {
    totalTransactions: payments.length,
    succeededCount,
    failedCount,
    refundedCount,
    pendingCount,
    totalPaidInr: Math.round(totalPaidInr * 100) / 100
  };
}
