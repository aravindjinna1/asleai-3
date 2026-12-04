"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Search, X } from "lucide-react";
import type { SubscriptionRecordItem, SubscriptionStatus } from "@/shared/admin";
import { formatInr, formatUsd, type PricingPlan } from "@/shared/pricing";
import { authFetch } from "../../lib/api-client";

const STATUS_TABS: Array<{ id: string; label: string }> = [
  { id: "all", label: "All Subscriptions" },
  { id: "active", label: "Active" },
  { id: "trialing", label: "Trialing" },
  { id: "expired", label: "Expired" },
  { id: "cancelled", label: "Cancelled" },
  { id: "past_due", label: "Past Due" }
];

export function AdminSubscriptionsTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecordItem[]>([]);
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [assignOpen, setAssignOpen] = useState(false);
  const [assignEmail, setAssignEmail] = useState("");
  const [assignPlanId, setAssignPlanId] = useState("pro");
  const [assignCycle, setAssignCycle] = useState<"monthly" | "yearly">("monthly");
  const [assignStatus, setAssignStatus] = useState<SubscriptionStatus>("active");
  const [assignDays, setAssignDays] = useState(30);
  const [assignAutoRenew, setAssignAutoRenew] = useState(true);

  const [extendTarget, setExtendTarget] = useState<SubscriptionRecordItem | null>(null);
  const [extendDays, setExtendDays] = useState(14);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());
      const res = await authFetch(`/api/admin/subscriptions?${params.toString()}`, {
        cache: "no-store"
      });
      const data = (await res.json()) as {
        ok?: boolean;
        subscriptions?: SubscriptionRecordItem[];
        plans?: PricingPlan[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load subscriptions.");
      setSubscriptions(data.subscriptions || []);
      if (Array.isArray(data.plans)) setPlans(data.plans);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load subscriptions.", "error");
    } finally {
      setLoading(false);
    }
  }, [onToast, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadData();
    }, 150);
    return () => clearTimeout(t);
  }, [loadData]);

  async function handleAction(
    sub: SubscriptionRecordItem,
    payload: {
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
    }
  ) {
    setBusyId(sub.id);
    try {
      const res = await authFetch(`/api/admin/subscriptions/${encodeURIComponent(sub.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update subscription.");
      await loadData();
      onToast(`Updated subscription for ${sub.userEmail}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Subscription update failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateSubscription(e: React.FormEvent) {
    e.preventDefault();
    setBusyId("create-sub");
    try {
      const res = await authFetch("/api/admin/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: assignEmail.trim(),
          planId: assignPlanId,
          billingCycle: assignCycle,
          status: assignStatus,
          durationDays: Number(assignDays) || 30,
          autoRenew: assignAutoRenew
        })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        subscription?: SubscriptionRecordItem;
        error?: string;
      };
      if (!res.ok || !data.subscription) {
        throw new Error(data.error || "Failed to assign subscription.");
      }
      setAssignOpen(false);
      setAssignEmail("");
      await loadData();
      onToast(
        `Assigned ${data.subscription.planName} (${data.subscription.status}) to ${data.subscription.userEmail}.`,
        "success"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to assign subscription.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCustomExtend(e: React.FormEvent) {
    e.preventDefault();
    if (!extendTarget) return;
    await handleAction(extendTarget, {
      action: "extend_days",
      days: Number(extendDays) || 14
    });
    setExtendTarget(null);
  }

  const nowMs = Date.now();
  const activeCount = subscriptions.filter(
    (s) => (s.status === "active" || s.status === "trialing") && new Date(s.currentPeriodEnd).getTime() >= nowMs
  ).length;
  const expiredCount = subscriptions.filter(
    (s) => s.status === "expired" || new Date(s.currentPeriodEnd).getTime() < nowMs
  ).length;
  const cancelledCount = subscriptions.filter((s) => s.status === "cancelled").length;

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Subscription Management</h2>
          <p className="text-xs text-slate-500">
            Track active and expired subscriptions, extend durations, switch plans, or update subscription status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAssignOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Assign Subscription</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Visible Subscriptions</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {subscriptions.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active / Current Period</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
            {activeCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Expired / Cancelled</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-rose-700">
            {expiredCount} expired · {cancelledCount} cancelled
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer email, name, or plan..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer self-start md:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Subscriber</th>
                <th className="py-3 px-4 font-semibold">Plan</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Period End</th>
                <th className="py-3 px-4 font-semibold">Auto-Renew</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading subscriptions from database...
                  </td>
                </tr>
              ) : subscriptions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No subscriptions match the current filter. Click Assign Subscription to grant a plan.
                  </td>
                </tr>
              ) : (
                subscriptions.map((s) => {
                  const isPastEnd = new Date(s.currentPeriodEnd).getTime() < Date.now();
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{s.userName}</div>
                        <div className="font-mono text-[11px] text-slate-500">{s.userEmail}</div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Plan for ${s.userEmail}`}
                          disabled={busyId === s.id}
                          value={s.planId}
                          onChange={(e) =>
                            void handleAction(s, { action: "change_plan", planId: e.target.value })
                          }
                          className="px-2 py-1 rounded border border-slate-200 bg-white text-xs font-medium text-slate-900"
                        >
                          {(plans.length > 0 ? plans : [{ id: s.planId, name: s.planName }]).map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.name}
                            </option>
                          ))}
                        </select>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {formatInr(s.amountInr)} / {formatUsd(s.amountUsd)} ({s.billingCycle})
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`Subscription status for ${s.userEmail}`}
                          disabled={busyId === s.id}
                          value={s.status}
                          onChange={(e) =>
                            void handleAction(s, {
                              action: "set_status",
                              status: e.target.value as SubscriptionStatus
                            })
                          }
                          className={`px-2 py-1 rounded border border-slate-200 bg-white font-mono text-xs font-semibold ${
                            s.status === "active"
                              ? "text-emerald-700"
                              : s.status === "cancelled" || s.status === "expired"
                                ? "text-rose-600"
                                : "text-amber-700"
                          }`}
                        >
                          <option value="active">active</option>
                          <option value="trialing">trialing</option>
                          <option value="past_due">past_due</option>
                          <option value="cancelled">cancelled</option>
                          <option value="expired">expired</option>
                        </select>
                        {isPastEnd && s.status === "active" && (
                          <div className="text-[11px] text-amber-600 mt-0.5">Period elapsed</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {new Date(s.currentPeriodEnd).toLocaleDateString("en-IN")}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() =>
                            void handleAction(s, {
                              action: "toggle_auto_renew",
                              autoRenew: !s.autoRenew
                            })
                          }
                          className="font-mono font-semibold text-slate-700 hover:text-indigo-600 cursor-pointer"
                        >
                          {s.autoRenew ? "enabled" : "off"}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => {
                            setExtendTarget(s);
                            setExtendDays(14);
                          }}
                          className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          Extend...
                        </button>
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => void handleAction(s, { action: "renew_month" })}
                          className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                        >
                          +1 Mo
                        </button>
                        {s.status !== "cancelled" ? (
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => void handleAction(s, { action: "cancel" })}
                            className="px-2 py-1 rounded border border-rose-200 hover:bg-rose-50 text-rose-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === s.id}
                            onClick={() => void handleAction(s, { action: "reactivate" })}
                            className="px-2 py-1 rounded border border-emerald-200 hover:bg-emerald-50 text-emerald-700 cursor-pointer"
                          >
                            Reactivate
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assign Subscription Modal */}
      {assignOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <form
            onSubmit={handleCreateSubscription}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Assign Customer Subscription</h3>
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                aria-label="Close assign modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Registered User Email</label>
                <input
                  type="email"
                  required
                  value={assignEmail}
                  onChange={(e) => setAssignEmail(e.target.value)}
                  placeholder="candidate@example.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Plan</label>
                  <select
                    value={assignPlanId}
                    onChange={(e) => setAssignPlanId(e.target.value)}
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
                    value={assignCycle}
                    onChange={(e) => {
                      const val = e.target.value as "monthly" | "yearly";
                      setAssignCycle(val);
                      setAssignDays(val === "yearly" ? 365 : 30);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Initial Status</label>
                  <select
                    value={assignStatus}
                    onChange={(e) => setAssignStatus(e.target.value as SubscriptionStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="trialing">Trialing</option>
                    <option value="past_due">Past Due</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Duration (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    required
                    value={assignDays}
                    onChange={(e) => setAssignDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={assignAutoRenew}
                  onChange={(e) => setAssignAutoRenew(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                <span className="text-slate-700">Enable Auto-Renewal</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === "create-sub"}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 font-semibold text-white cursor-pointer"
              >
                Save Subscription
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Extend Modal */}
      {extendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <form
            onSubmit={handleCustomExtend}
            className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Extend Subscription</h3>
                <p className="font-mono text-[11px] text-slate-500 mt-0.5">{extendTarget.userEmail}</p>
              </div>
              <button
                type="button"
                onClick={() => setExtendTarget(null)}
                aria-label="Close extend modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">Days to Add</label>
              <input
                type="number"
                min={1}
                max={3650}
                required
                value={extendDays}
                onChange={(e) => setExtendDays(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExtendTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === extendTarget.id}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 font-semibold text-white cursor-pointer"
              >
                Extend Period
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
