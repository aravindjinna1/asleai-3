"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  RotateCcw,
  Search,
  X
} from "lucide-react";
import type { PaymentRecordItem, PaymentStatus } from "@/shared/admin";
import {
  filterBillingHistory,
  formatBillingAmount,
  formatBillingDate,
  getBillingStatusMeta,
  summarizeBillingHistory,
  type BillingStatusFilter
} from "@/shared/billing";

export interface BillingHistoryTableProps {
  payments: PaymentRecordItem[];
  downloadingInvoiceId: string | null;
  onDownloadInvoice: (paymentId: string, invoiceNumber: string) => void | Promise<void>;
  onOpenBillingControls?: () => void;
  testId?: string;
}

const STATUS_FILTERS: Array<{ id: BillingStatusFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "succeeded", label: "Paid" },
  { id: "pending", label: "Pending" },
  { id: "failed", label: "Failed" },
  { id: "refunded", label: "Refunded" }
];

function StatusIcon({ status }: { status: PaymentStatus }) {
  switch (status) {
    case "succeeded":
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />;
    case "failed":
      return <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />;
    case "refunded":
      return <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />;
    case "pending":
    default:
      return <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />;
  }
}

export function BillingHistoryTable({
  payments,
  downloadingInvoiceId,
  onDownloadInvoice,
  onOpenBillingControls,
  testId = "profile-billing-history"
}: BillingHistoryTableProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<BillingStatusFilter>("all");

  const summary = useMemo(() => summarizeBillingHistory(payments), [payments]);
  const filteredPayments = useMemo(
    () =>
      filterBillingHistory(payments, {
        query: searchQuery,
        status: statusFilter
      }),
    [payments, searchQuery, statusFilter]
  );

  const hasActiveFilters = searchQuery.trim().length > 0 || statusFilter !== "all";

  return (
    <section
      id="billing-history"
      data-testid={testId}
      className="bg-white border border-slate-200 rounded-xl p-6"
    >
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-landing-sans text-base sm:text-lg font-bold text-slate-900">
            Billing History
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Past payment transactions, dates, amounts, and plan names
          </p>
        </div>

        <div className="flex flex-wrap md:flex-nowrap items-center gap-3 text-xs text-slate-600 shrink-0">
          <span className="font-mono tabular-nums whitespace-nowrap">
            {summary.totalTransactions}{" "}
            {summary.totalTransactions === 1 ? "transaction" : "transactions"}
            {summary.totalPaidInr > 0 && (
              <>
                {" "}
                · Total paid{" "}
                <strong className="font-semibold text-slate-900">
                  {formatBillingAmount(summary.totalPaidInr)}
                </strong>
              </>
            )}
          </span>
          {onOpenBillingControls && (
            <button
              type="button"
              onClick={onOpenBillingControls}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Manage Renewal</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>

      {payments.length === 0 ? (
        <div
          data-testid="billing-history-empty"
          className="mt-5 py-10 px-4 text-center border border-dashed border-slate-200 rounded-xl"
        >
          <CreditCard className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">No billing transactions yet</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Once you activate a free trial or complete a Razorpay checkout, your transaction dates,
            amounts, plan names, and HTML invoices will appear here.
          </p>
          <Link
            href="/#pricing"
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-violet-700 text-white transition-colors whitespace-nowrap"
          >
            <span>Explore Plans &amp; Pricing</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </Link>
        </div>
      ) : (
        <>
          {/* Filter & Search Toolbar */}
          <div className="mt-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="relative flex-1 max-w-sm">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search billing history"
                placeholder="Search plan, invoice, or transaction ID..."
                data-testid="billing-history-search"
                className="w-full pl-8 pr-8 py-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-violet-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear billing search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Filter transactions by status"
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto shrink-0"
            >
              {STATUS_FILTERS.map((opt) => {
                const isSelected = statusFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`billing-filter-${opt.id}`}
                    onClick={() => setStatusFilter(opt.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredPayments.length === 0 ? (
            <div
              data-testid="billing-history-no-matches"
              className="py-8 text-center"
            >
              <p className="text-sm font-medium text-slate-700">
                No transactions match your current filters
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing the search query or switching the status filter back to All.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 transition-colors cursor-pointer"
                >
                  <span>Clear filters</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Responsive Rows (no horizontal clipping on narrow screens) */}
              <div className="sm:hidden divide-y divide-slate-100 mt-1">
                {filteredPayments.map((pay) => {
                  const statusMeta = getBillingStatusMeta(pay.status);
                  return (
                    <div key={pay.id} className="py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {pay.planName || "Subscription Plan"}
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {formatBillingDate(pay.createdAt)} ·{" "}
                            <span className="capitalize font-sans">
                              {pay.billingCycle} · {pay.gateway}
                            </span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-bold font-mono tabular-nums text-slate-900">
                            {formatBillingAmount(pay.amountInr, pay.amountUsd)}
                          </p>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${statusMeta.textClass}`}
                          >
                            <StatusIcon status={pay.status} />
                            <span>{statusMeta.label}</span>
                          </span>
                        </div>
                      </div>

                      {pay.couponCode && (
                        <p className="text-[11px] text-emerald-700">
                          Coupon {pay.couponCode}
                          {pay.discountInr && pay.discountInr > 0
                            ? ` · Saved ₹${pay.discountInr.toLocaleString("en-IN")}`
                            : ""}
                        </p>
                      )}
                      {pay.status === "failed" && pay.failureReason && (
                        <p className="text-[11px] text-rose-700">{pay.failureReason}</p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono tabular-nums text-[11px] text-slate-500 truncate">
                          {pay.invoiceNumber} · {pay.transactionId}
                        </span>
                        <button
                          type="button"
                          disabled={downloadingInvoiceId === pay.id}
                          onClick={() => void onDownloadInvoice(pay.id, pay.invoiceNumber)}
                          aria-label={`Download invoice ${pay.invoiceNumber}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {downloadingInvoiceId === pay.id ? "Preparing..." : "Invoice"}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / Tablet Full Data Table */}
              <div className="hidden sm:block mt-2 overflow-x-auto">
                <table
                  data-testid="billing-history-table"
                  className="w-full text-left border-collapse text-sm"
                >
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 pr-4 whitespace-nowrap">Date</th>
                      <th className="py-3 pr-4 whitespace-nowrap">Plan Name</th>
                      <th className="py-3 pr-4 whitespace-nowrap text-right">Amount</th>
                      <th className="py-3 pr-4 whitespace-nowrap">Status</th>
                      <th className="py-3 pr-4 whitespace-nowrap">Invoice &amp; Reference</th>
                      <th className="py-3 text-right whitespace-nowrap">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.map((pay) => {
                      const statusMeta = getBillingStatusMeta(pay.status);
                      return (
                        <tr
                          key={pay.id}
                          data-testid={`billing-row-${pay.id}`}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-3 pr-4 text-xs text-slate-700 font-mono tabular-nums whitespace-nowrap align-top">
                            {formatBillingDate(pay.createdAt)}
                          </td>
                          <td className="py-3 pr-4 align-top">
                            <p className="font-semibold text-slate-900 whitespace-nowrap">
                              {pay.planName || "Subscription Plan"}
                            </p>
                            <p className="text-xs text-slate-500 capitalize">
                              {pay.billingCycle} · {pay.gateway}
                              {pay.couponCode ? ` · Coupon ${pay.couponCode}` : ""}
                            </p>
                            {pay.status === "failed" && pay.failureReason && (
                              <p className="text-[11px] text-rose-700 mt-0.5 max-w-xs truncate">
                                {pay.failureReason}
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap align-top">
                            {formatBillingAmount(pay.amountInr, pay.amountUsd)}
                            {pay.discountInr && pay.discountInr > 0 ? (
                              <p className="text-[11px] font-normal text-emerald-700">
                                Saved ₹{pay.discountInr.toLocaleString("en-IN")}
                              </p>
                            ) : null}
                          </td>
                          <td className="py-3 pr-4 whitespace-nowrap align-top">
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusMeta.textClass}`}
                            >
                              <StatusIcon status={pay.status} />
                              <span>{statusMeta.label}</span>
                            </span>
                          </td>
                          <td className="py-3 pr-4 align-top">
                            <p className="font-mono tabular-nums text-xs font-medium text-slate-800 whitespace-nowrap">
                              {pay.invoiceNumber}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 truncate max-w-[180px]">
                              {pay.transactionId}
                            </p>
                          </td>
                          <td className="py-3 text-right whitespace-nowrap align-top">
                            <button
                              type="button"
                              disabled={downloadingInvoiceId === pay.id}
                              onClick={() => void onDownloadInvoice(pay.id, pay.invoiceNumber)}
                              aria-label={`Download invoice ${pay.invoiceNumber}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {downloadingInvoiceId === pay.id ? "Preparing..." : "Invoice"}
                              </span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
