"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { AdminOverviewStats } from "@/shared/admin";
import { formatInr, formatUsd } from "@/shared/pricing";
import { authFetch } from "../../lib/api-client";
import { UsageAnalyticsCharts } from "../UsageAnalyticsCharts";

export function AdminOverviewTab({
  onNavigateTab,
  onToast
}: {
  onNavigateTab: (
    tab: "users" | "pricing" | "subscriptions" | "payments" | "config" | "desktop" | "security"
  ) => void;
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await authFetch("/api/admin/overview", { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; overview?: AdminOverviewStats; error?: string };
      if (!res.ok || !data.overview) {
        throw new Error(data.error || "Failed to load business overview.");
      }
      setStats(data.overview);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load overview.", "error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  if (loading && !stats) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white border border-slate-200 rounded-xl p-5 animate-pulse space-y-3"
          >
            <div className="h-3 w-24 bg-slate-200 rounded" />
            <div className="h-7 w-28 bg-slate-200 rounded" />
            <div className="h-3 w-40 bg-slate-100 rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
        <p className="text-sm font-medium text-slate-700">Unable to load overview metrics.</p>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const kpis = [
    {
      label: "Total & Active Users",
      value: `${stats.totalUsers.toLocaleString("en-IN")} / ${stats.activeUsers.toLocaleString("en-IN")}`,
      meta: `${stats.suspendedUsers} suspended · click to manage`,
      onClick: () => onNavigateTab("users")
    },
    {
      label: "Total Revenue",
      value: formatInr(stats.totalRevenueInr),
      meta: `≈ ${formatUsd(stats.totalRevenueUsd)} USD settled`,
      onClick: () => onNavigateTab("payments")
    },
    {
      label: "Monthly Recurring Revenue (MRR)",
      value: formatInr(stats.mrrInr),
      meta: `≈ ${formatUsd(stats.mrrUsd)}/mo annualized pace`,
      onClick: () => onNavigateTab("payments")
    },
    {
      label: "Active Subscriptions",
      value: stats.activeSubscriptions.toLocaleString("en-IN"),
      meta: `${stats.activePlansCount} published pricing plans`,
      onClick: () => onNavigateTab("subscriptions")
    },
    {
      label: "New Registrations",
      value: `${stats.newRegistrations7d} (7d) · ${stats.newRegistrations30d} (30d)`,
      meta: "Recent customer signups",
      onClick: () => onNavigateTab("users")
    },
    {
      label: "Failed & Refunded Payments",
      value: `${stats.failedPayments} failed · ${stats.refundedPayments} refunded`,
      meta: "Review billing & webhooks",
      onClick: () => onNavigateTab("payments")
    }
  ];

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Business Metrics</h2>
          <p className="text-xs text-slate-500">
            Live database totals across accounts, subscriptions, revenue, and plan catalog.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {kpis.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.onClick}
            className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 transition-colors cursor-pointer"
          >
            <div className="text-xs font-medium text-slate-500">{item.label}</div>
            <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
              {item.value}
            </div>
            <div className="mt-1.5 text-xs text-slate-500">{item.meta}</div>
          </button>
        ))}
      </div>

      {/* Platform-wide Usage Analytics (Recharts) */}
      {stats.usageAnalytics && (
        <UsageAnalyticsCharts analytics={stats.usageAnalytics} scope="platform" />
      )}

      {/* Recent Activity Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
            <p className="text-xs text-slate-500">
              Latest pricing updates, customer account changes, and billing actions.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {stats.recentActivity.length} entries
          </span>
        </div>

        {stats.recentActivity.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No administrative actions logged yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">Category</th>
                  <th className="py-2.5 px-4 font-semibold">Action</th>
                  <th className="py-2.5 px-4 font-semibold">Summary</th>
                  <th className="py-2.5 px-4 font-semibold">Actor</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stats.recentActivity.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono uppercase text-[11px] text-slate-600">
                      {act.category}
                    </td>
                    <td className="py-3 px-4 font-mono font-medium text-slate-900">
                      {act.action}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md">{act.summary}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{act.actorEmail}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 text-right tabular-nums whitespace-nowrap">
                      {new Date(act.createdAt).toLocaleString("en-IN", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
