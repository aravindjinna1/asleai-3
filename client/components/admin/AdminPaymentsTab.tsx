"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Eye, Plus, RefreshCw, RotateCcw, Search, Webhook, X } from "lucide-react";
import type {
  PaymentRecordItem,
  SubscriptionRecordItem,
  WebhookLogItem
} from "@/shared/admin";
import { formatInr, formatUsd, type PricingPlan } from "@/shared/pricing";
import { authFetch } from "../../lib/api-client";

export function AdminPaymentsTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [payments, setPayments] = useState<PaymentRecordItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecordItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookLogItem[]>([]);
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [payEmail, setPayEmail] = useState("");
  const [payPlanId, setPayPlanId] = useState("pro");
  const [payCycle, setPayCycle] = useState<"monthly" | "yearly">("monthly");
  const [payAmountInr, setPayAmountInr] = useState(900);
  const [payGateway, setPayGateway] = useState<"razorpay" | "stripe" | "manual">("razorpay");
  const [payStatus, setPayStatus] = useState<"succeeded" | "failed" | "pending">("succeeded");
  const [payFailureReason, setPayFailureReason] = useState("");

  const [refundTarget, setRefundTarget] = useState<PaymentRecordItem | null>(null);
  const [detailTarget, setDetailTarget] = useState<PaymentRecordItem | null>(null);
  const [refundReason, setRefundReason] = useState("Customer requested refund");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());

      const [payRes, planRes] = await Promise.all([
        authFetch(`/api/admin/payments?${params.toString()}`, { cache: "no-store" }),
        authFetch("/api/admin/pricing", { cache: "no-store" })
      ]);
      const payData = (await payRes.json()) as {
        ok?: boolean;
        payments?: PaymentRecordItem[];
        subscriptions?: SubscriptionRecordItem[];
        webhooks?: WebhookLogItem[];
        error?: string;
      };
      const planData = (await planRes.json()) as { ok?: boolean; cards?: PricingPlan[] };
      if (!payRes.ok) throw new Error(payData.error || "Failed to load billing records.");

      setPayments(payData.payments || []);
      setSubscriptions(payData.subscriptions || []);
      setWebhooks(payData.webhooks || []);
      if (Array.isArray(planData.cards)) {
        setPlans(planData.cards);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load payments.", "error");
    } finally {
      setLoading(false);
    }
  }, [onToast, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 160);
    return () => clearTimeout(t);
  }, [loadData]);

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("create-payment");
    try {
      const res = await authFetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: payEmail.trim(),
          planId: payPlanId,
          billingCycle: payCycle,
          amountInr: Number(payAmountInr) || 0,
          gateway: payGateway,
          status: payStatus,
          failureReason: payStatus === "failed" ? payFailureReason.trim() : ""
        })
      });
      const data = (await res.json()) as { ok?: boolean; payment?: PaymentRecordItem; error?: string };
      if (!res.ok || !data.payment) throw new Error(data.error || "Failed to record payment.");
      setCreateOpen(false);
      setPayEmail("");
      setPayFailureReason("");
      await loadData();
      onToast(`Recorded ${data.payment.status} payment ${data.payment.transactionId}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Payment creation failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    setBusyId(refundTarget.id);
    try {
      const res = await authFetch(
        `/api/admin/payments/${encodeURIComponent(refundTarget.id)}/refund`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: refundReason.trim() || "Refund processed by admin" })
        }
      );
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Refund failed.");
      setRefundTarget(null);
      await loadData();
      onToast(`Refund issued for ${refundTarget.transactionId}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Refund failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownloadInvoice(payment: PaymentRecordItem) {
    try {
      const res = await authFetch(`/api/admin/payments/${encodeURIComponent(payment.id)}/invoice`);
      if (!res.ok) throw new Error("Failed to generate invoice.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${payment.invoiceNumber || payment.transactionId}.html`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      onToast(`Downloaded invoice ${payment.invoiceNumber}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Invoice download failed.", "error");
    }
  }

  async function handleSubscriptionAction(
    sub: SubscriptionRecordItem,
    action: "renew_month" | "renew_year" | "cancel" | "reactivate" | "toggle_auto_renew",
    autoRenew?: boolean
  ) {
    setBusyId(sub.id);
    try {
      const res = await authFetch(`/api/admin/subscriptions/${encodeURIComponent(sub.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, autoRenew })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Subscription update failed.");
      await loadData();
      onToast(`Updated subscription for ${sub.userEmail} (${action}).`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Subscription update failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleTestWebhook(gateway: "razorpay" | "stripe") {
    setBusyId(`webhook-${gateway}`);
    try {
      const res = await authFetch("/api/admin/webhooks/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gateway })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Webhook verification failed.");
      await loadData();
      onToast(`Verified ${gateway} payment gateway webhook.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Webhook check failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Transactions Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by transaction ID, invoice #, or customer email..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
          >
            <option value="all">All Payments</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
            <option value="pending">Pending</option>
          </select>

          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Record Transaction</span>
          </button>
        </div>
      </div>

      {/* Transactions Ledger */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Transactions &amp; Invoices ({payments.length})
          </h3>
          <span className="text-xs text-slate-500">
            Successful, failed, pending, and refunded ledger entries
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Transaction / Invoice</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Plan</th>
                <th className="py-3 px-4 font-semibold">Amount</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No payment transactions recorded yet. Use &ldquo;Record Transaction&rdquo; to log or simulate customer billing.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono">
                      <div className="font-semibold text-slate-900">{p.transactionId}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.invoiceNumber} · {p.gateway.toUpperCase()}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{p.userName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.userEmail}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-800">{p.planName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{p.billingCycle}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      <div className="font-semibold text-slate-900">{formatInr(p.amountInr)}</div>
                      <div className="text-[11px] text-slate-500">{formatUsd(p.amountUsd)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div
                        className={`font-mono font-semibold ${
                          p.status === "succeeded"
                            ? "text-emerald-700"
                            : p.status === "failed"
                              ? "text-rose-600"
                              : p.status === "refunded"
                                ? "text-amber-700"
                                : "text-slate-600"
                        }`}
                      >
                        {p.status}
                      </div>
                      {(p.refundReason || p.failureReason) && (
                        <div className="text-[11px] text-slate-500 max-w-[180px] truncate">
                          {p.refundReason || p.failureReason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Details</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadInvoice(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>Invoice</span>
                      </button>
                      {p.status === "succeeded" && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundTarget(p);
                            setRefundReason("Customer requested refund");
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-200 hover:bg-amber-50 text-amber-800 font-medium cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Refund</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Subscriptions & Renewals */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Subscriptions &amp; Renewals ({subscriptions.length})
          </h3>
          <span className="text-xs text-slate-500">
            Extend billing periods, toggle auto-renew, or cancel subscriptions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4 font-semibold">Subscriber</th>
                <th className="py-2.5 px-4 font-semibold">Plan &amp; Price</th>
                <th className="py-2.5 px-4 font-semibold">Status</th>
                <th className="py-2.5 px-4 font-semibold">Renewal Date</th>
                <th className="py-2.5 px-4 font-semibold">Auto-Renew</th>
                <th className="py-2.5 px-4 font-semibold text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No active or historical subscriptions yet.
                  </td>
                </tr>
              ) : (
                subscriptions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.userName}</div>
                      <div className="font-mono text-[11px] text-slate-500">{s.userEmail}</div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      <div className="font-semibold text-slate-900">
                        {s.planName} ({formatInr(s.amountInr)})
                      </div>
                      <div className="text-[11px] text-slate-500">{s.billingCycle}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-mono font-semibold ${
                          s.status === "active"
                            ? "text-emerald-700"
                            : s.status === "cancelled"
                              ? "text-rose-600"
                              : "text-amber-700"
                        }`}
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {new Date(s.currentPeriodEnd).toLocaleDateString("en-IN")}
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() =>
                          void handleSubscriptionAction(s, "toggle_auto_renew", !s.autoRenew)
                        }
                        className="font-mono font-semibold text-slate-700 hover:text-indigo-600 cursor-pointer"
                      >
                        {s.autoRenew ? "enabled" : "off"}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => void handleSubscriptionAction(s, "renew_month")}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        +1 Mo
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => void handleSubscriptionAction(s, "renew_year")}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        +1 Yr
                      </button>
                      {s.status !== "cancelled" ? (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleSubscriptionAction(s, "cancel")}
                          className="px-2.5 py-1 rounded border border-rose-200 hover:bg-rose-50 text-rose-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleSubscriptionAction(s, "reactivate")}
                          className="px-2.5 py-1 rounded border border-emerald-200 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                        >
                          Reactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Gateway Webhook Status */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Payment Gateway Webhook Status
            </h3>
            <p className="text-xs text-slate-500">
              Verify Razorpay &amp; Stripe signature verification status and delivery logs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyId === "webhook-razorpay"}
              onClick={() => void handleTestWebhook("razorpay")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
            >
              <Webhook className="w-3.5 h-3.5 text-indigo-600" />
              <span>Test Razorpay Webhook</span>
            </button>
            <button
              type="button"
              disabled={busyId === "webhook-stripe"}
              onClick={() => void handleTestWebhook("stripe")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
            >
              <Webhook className="w-3.5 h-3.5 text-indigo-600" />
              <span>Test Stripe Webhook</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4 font-semibold">Gateway</th>
                <th className="py-2.5 px-4 font-semibold">Event</th>
                <th className="py-2.5 px-4 font-semibold">Signature</th>
                <th className="py-2.5 px-4 font-semibold">Message</th>
                <th className="py-2.5 px-4 font-semibold text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {webhooks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No webhook delivery events logged yet. Run a Razorpay or Stripe webhook check above.
                  </td>
                </tr>
              ) : (
                webhooks.map((w) => (
                  <tr key={w.id}>
                    <td className="py-2.5 px-4 font-mono uppercase font-semibold text-slate-900">
                      {w.gateway}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700">
                      {w.eventType} ({w.httpStatus})
                    </td>
                    <td className="py-2.5 px-4 font-mono text-emerald-700">
                      {w.signatureVerified ? "verified" : "unverified"}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{w.message}</td>
                    <td className="py-2.5 px-4 font-mono text-slate-500 text-right tabular-nums whitespace-nowrap">
                      {new Date(w.createdAt).toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Transaction Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <form
            onSubmit={handleRecordPayment}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Record Customer Payment</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Customer Email</label>
                <input
                  type="email"
                  required
                  value={payEmail}
                  onChange={(e) => setPayEmail(e.target.value)}
                  placeholder="candidate@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Plan</label>
                  <select
                    value={payPlanId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setPayPlanId(nextId);
                      const matched = plans.find((pl) => pl.id === nextId);
                      if (matched) {
                        setPayAmountInr(
                          payCycle === "yearly" ? matched.yearlyInr ?? matched.regularInr * 12 : matched.regularInr
                        );
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    {(plans.length > 0 ? plans : [{ id: "pro", name: "Pro" }, { id: "premium", name: "Premium" }]).map(
                      (pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name}
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Billing Cycle</label>
                  <select
                    value={payCycle}
                    onChange={(e) => setPayCycle(e.target.value as "monthly" | "yearly")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Amount (INR)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={payAmountInr}
                    onChange={(e) => setPayAmountInr(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Gateway</label>
                  <select
                    value={payGateway}
                    onChange={(e) => setPayGateway(e.target.value as "razorpay" | "stripe" | "manual")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="razorpay">Razorpay</option>
                    <option value="stripe">Stripe</option>
                    <option value="manual">Manual</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={payStatus}
                    onChange={(e) => setPayStatus(e.target.value as "succeeded" | "failed" | "pending")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="succeeded">Succeeded</option>
                    <option value="failed">Failed</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>

              {payStatus === "failed" && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Failure Reason</label>
                  <input
                    type="text"
                    value={payFailureReason}
                    onChange={(e) => setPayFailureReason(e.target.value)}
                    placeholder="Card declined by issuing bank"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create-payment"}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 font-semibold text-white cursor-pointer"
              >
                Save Transaction
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Modal */}
      {refundTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <form
            onSubmit={handleRefund}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Issue Refund</h3>
                <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                  {refundTarget.transactionId} · {formatInr(refundTarget.amountInr)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Refund Reason</label>
              <input
                type="text"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === refundTarget.id}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 font-semibold text-white cursor-pointer"
              >
                Confirm Refund
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Payment Details Modal */}
      {detailTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Transaction Details</h3>
                <p className="font-mono text-[11px] text-slate-500 mt-0.5">{detailTarget.transactionId}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                aria-label="Close transaction details"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-slate-500">Invoice Number</dt>
                <dd className="font-mono font-semibold text-slate-900">{detailTarget.invoiceNumber}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Payment Status</dt>
                <dd className="font-mono font-semibold text-slate-900 uppercase">{detailTarget.status}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Customer</dt>
                <dd className="text-slate-900 font-medium">{detailTarget.userName}</dd>
                <dd className="font-mono text-[11px] text-slate-500">{detailTarget.userEmail}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Gateway &amp; Cycle</dt>
                <dd className="font-mono text-slate-900 uppercase">
                  {detailTarget.gateway} · {detailTarget.billingCycle}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Plan</dt>
                <dd className="font-medium text-slate-900">{detailTarget.planName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Amount</dt>
                <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatInr(detailTarget.amountInr)} ({formatUsd(detailTarget.amountUsd)})
                </dd>
              </div>
              {detailTarget.couponCode && (
                <div>
                  <dt className="text-slate-500">Coupon</dt>
                  <dd className="font-mono text-indigo-700">{detailTarget.couponCode}</dd>
                </div>
              )}
              <div>
                <dt className="text-slate-500">Recorded At</dt>
                <dd className="font-mono text-slate-700">
                  {new Date(detailTarget.createdAt).toLocaleString("en-IN")}
                </dd>
              </div>
              {detailTarget.failureReason && (
                <div className="col-span-2 rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-700">
                  Failure reason: {detailTarget.failureReason}
                </div>
              )}
              {detailTarget.refundReason && (
                <div className="col-span-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-amber-800">
                  Refund reason: {detailTarget.refundReason}
                </div>
              )}
            </dl>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => void handleDownloadInvoice(detailTarget)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 font-medium text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Invoice</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
