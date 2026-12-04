"use client";

import { useCallback, useEffect, useState } from "react";
import { Lock, RefreshCw, Search, ShieldCheck } from "lucide-react";
import {
  ASSIGNABLE_USER_ROLES,
  SUPER_ADMIN_EMAIL,
  type AdminActivityItem
} from "@/shared/admin";
import { authFetch } from "../../lib/api-client";

const CATEGORY_OPTIONS = [
  { id: "all", label: "All Categories" },
  { id: "users", label: "Users" },
  { id: "pricing", label: "Pricing & Coupons" },
  { id: "subscriptions", label: "Subscriptions" },
  { id: "payments", label: "Payments" },
  { id: "desktop", label: "Desktop Releases" },
  { id: "config", label: "Product Settings" },
  { id: "auth", label: "Authentication" }
];

export function AdminSecurityTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [logs, setLogs] = useState<AdminActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");

  const loadActivity = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== "all") params.set("category", category);
      if (search.trim()) params.set("q", search.trim());
      params.set("limit", "150");
      const res = await authFetch(`/api/admin/activity?${params.toString()}`, {
        cache: "no-store"
      });
      const data = (await res.json()) as {
        ok?: boolean;
        logs?: AdminActivityItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load admin activity logs.");
      setLogs(data.logs || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load security logs.", "error");
    } finally {
      setLoading(false);
    }
  }, [category, onToast, search]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadActivity();
    }, 150);
    return () => clearTimeout(t);
  }, [loadActivity]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-900">Admin Security &amp; Audit Logs</h2>
        <p className="text-xs text-slate-500">
          Review administrator authentication controls, single-owner RBAC enforcement, and chronological audit trails.
        </p>
      </div>

      {/* Security & RBAC Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <Lock className="w-4 h-4 text-emerald-700" />
            <span>Admin Authentication Enforcement</span>
          </div>
          <p className="text-slate-600 leading-relaxed">
            Administrator authentication enforces HttpOnly signed JWT sessions, refresh-token rotation, server-side{" "}
            <span className="font-mono">requireAuth</span> + <span className="font-mono">requireAdmin</span> guards,
            and immediate revocation for suspended customer tokens.
          </p>
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between">
            <span className="text-slate-500">Designated Sole Admin</span>
            <span className="font-mono font-semibold text-slate-900">{SUPER_ADMIN_EMAIL}</span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
            <ShieldCheck className="w-4 h-4 text-indigo-600" />
            <span>Role-Based Access Control (RBAC)</span>
          </div>
          <p className="text-slate-600 leading-relaxed">
            The <span className="font-mono font-semibold">admin</span> role is permanently locked to{" "}
            <span className="font-mono">{SUPER_ADMIN_EMAIL}</span> and cannot be assigned or escalated for any other
            email, even via direct database role mutations.
          </p>
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
            <span className="text-slate-500 mr-2">Assignable Customer Roles:</span>
            <span className="font-mono font-semibold text-slate-900">
              {ASSIGNABLE_USER_ROLES.join(", ")}
            </span>
          </div>
        </div>
      </div>

      {/* Activity Logs Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, summary, or actor email..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <select
            aria-label="Filter activity category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadActivity()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Admin Activity Logs Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Admin Activity Logs ({logs.length})
          </h3>
          <span className="text-xs text-slate-500">Persistent audit trail in MongoDB</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Summary</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
                <th className="py-3 px-4 font-semibold text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    Loading activity logs...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500">
                    No activity logs match your filter.
                  </td>
                </tr>
              ) : (
                logs.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono uppercase text-[11px] text-slate-600">
                      {item.category}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                      {item.action}
                    </td>
                    <td className="py-3 px-4 text-slate-700 max-w-md">{item.summary}</td>
                    <td className="py-3 px-4 font-mono text-slate-500">{item.actorEmail}</td>
                    <td className="py-3 px-4 font-mono text-slate-500 text-right tabular-nums whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString("en-IN", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit"
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
