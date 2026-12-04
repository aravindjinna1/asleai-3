"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search, UserCheck, UserX, X } from "lucide-react";
import {
  ASSIGNABLE_USER_ROLES,
  BETA_FEATURE_CATALOG,
  isStrictAdminEmail,
  SUPER_ADMIN_EMAIL,
  type AdminUserDetail,
  type AdminUserSummary
} from "@/shared/admin";
import { formatInr } from "@/shared/pricing";
import { authFetch } from "../../lib/api-client";

export function AdminUsersTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [suspendTarget, setSuspendTarget] = useState<AdminUserSummary | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (search.trim()) params.set("q", search.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (roleFilter !== "all") params.set("role", roleFilter);
      const res = await authFetch(`/api/admin/users?${params.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        users?: AdminUserSummary[];
        total?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load users.");
      setUsers(data.users || []);
      setTotal(Number(data.total || 0));
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load users.", "error");
    } finally {
      setLoading(false);
    }
  }, [onToast, roleFilter, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadUsers();
    }, 180);
    return () => clearTimeout(t);
  }, [loadUsers]);

  async function openUserDetail(userId: string) {
    setSelectedUserId(userId);
    setDetailLoading(true);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        cache: "no-store"
      });
      const data = (await res.json()) as { ok?: boolean; user?: AdminUserDetail; error?: string };
      if (!res.ok || !data.user) throw new Error(data.error || "Failed to load user details.");
      setDetail(data.user);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load user profile.", "error");
      setSelectedUserId(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleRoleChange(user: AdminUserSummary, role: string) {
    setBusyId(user.id);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(user.id)}/role`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role })
      });
      const data = (await res.json()) as { ok?: boolean; user?: AdminUserSummary; error?: string };
      if (!res.ok || !data.user) throw new Error(data.error || "Role update failed.");
      setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user! : u)));
      if (detail?.id === user.id) {
        setDetail((prev) => (prev ? { ...prev, role: data.user!.role } : prev));
      }
      onToast(`Updated role for ${user.email} to ${role}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Role update failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusToggle(user: AdminUserSummary, status: "active" | "suspended", reason = "") {
    setBusyId(user.id);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(user.id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, reason })
      });
      const data = (await res.json()) as { ok?: boolean; user?: AdminUserSummary; error?: string };
      if (!res.ok || !data.user) throw new Error(data.error || "Status update failed.");
      setUsers((prev) => prev.map((u) => (u.id === user.id ? data.user! : u)));
      if (detail?.id === user.id) {
        setDetail((prev) =>
          prev ? { ...prev, status: data.user!.status, suspendReason: data.user!.suspendReason } : prev
        );
      }
      setSuspendTarget(null);
      setSuspendReason("");
      onToast(
        status === "suspended"
          ? `Suspended ${user.email}.`
          : `Reactivated ${user.email}.`,
        "success"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to update account status.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleUserBeta(userId: string, featureKey: string, currentFeatures: string[]) {
    const next = currentFeatures.includes(featureKey)
      ? currentFeatures.filter((k) => k !== featureKey)
      : [...currentFeatures, featureKey];
    setBusyId(userId);
    try {
      const res = await authFetch(`/api/admin/users/${encodeURIComponent(userId)}/beta`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ betaFeatures: next })
      });
      const data = (await res.json()) as { ok?: boolean; user?: AdminUserSummary; error?: string };
      if (!res.ok || !data.user) throw new Error(data.error || "Beta toggle failed.");
      setUsers((prev) => prev.map((u) => (u.id === userId ? data.user! : u)));
      if (detail?.id === userId) {
        setDetail((prev) => (prev ? { ...prev, betaFeatures: data.user!.betaFeatures } : prev));
      }
      onToast("Updated customer beta feature flags.", "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Beta update failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customers by full name or email..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
          >
            <option value="all">All Roles</option>
            <option value="admin">Admin ({SUPER_ADMIN_EMAIL})</option>
            {ASSIGNABLE_USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadUsers()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{total} users</span>
          </button>
        </div>
      </div>

      {/* Role Policy Notice */}
      <div className="text-xs text-slate-500">
        Single-admin protection active: only <span className="font-mono text-slate-800">{SUPER_ADMIN_EMAIL}</span> holds the admin role. Other accounts can be assigned customer, beta_tester, vip, or moderator roles.
      </div>

      {/* Users Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">User</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Registered</th>
                <th className="py-3 px-4 font-semibold">Last Login</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading user accounts...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const strictAdmin = isStrictAdminEmail(u.email);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void openUserDetail(u.id)}
                          className="text-left cursor-pointer group"
                        >
                          <div className="font-semibold text-slate-900 group-hover:text-indigo-600">
                            {u.fullName}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {u.email} · {u.authProvider}
                          </div>
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        {strictAdmin ? (
                          <span className="font-mono font-semibold text-indigo-700">
                            admin (locked)
                          </span>
                        ) : (
                          <select
                            aria-label={`Role for ${u.email}`}
                            disabled={busyId === u.id}
                            value={u.role === "admin" ? "user" : u.role}
                            onChange={(e) => void handleRoleChange(u, e.target.value)}
                            className="px-2 py-1 rounded border border-slate-200 bg-white font-mono text-xs text-slate-800 cursor-pointer"
                          >
                            {ASSIGNABLE_USER_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-mono font-semibold ${
                            u.status === "suspended" ? "text-rose-600" : "text-emerald-700"
                          }`}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString("en-IN") : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {u.lastLoginAt
                          ? new Date(u.lastLoginAt).toLocaleString("en-IN", {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit"
                            })
                          : "Never"}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => void openUserDetail(u.id)}
                          className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                        >
                          Profile
                        </button>
                        {!strictAdmin &&
                          (u.status === "active" ? (
                            <button
                              type="button"
                              disabled={busyId === u.id}
                              onClick={() => {
                                setSuspendTarget(u);
                                setSuspendReason("");
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-200 hover:bg-rose-50 text-rose-700 font-medium cursor-pointer"
                            >
                              <UserX className="w-3 h-3" />
                              <span>Suspend</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === u.id}
                              onClick={() => void handleStatusToggle(u, "active")}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-200 hover:bg-emerald-50 text-emerald-700 font-medium cursor-pointer"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Reactivate</span>
                            </button>
                          ))}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Suspend Confirmation Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Suspend Account</h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">{suspendTarget.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Suspension Reason
              </label>
              <input
                type="text"
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="e.g., Chargeback dispute or terms violation"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === suspendTarget.id}
                onClick={() => void handleStatusToggle(suspendTarget, "suspended", suspendReason)}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white cursor-pointer"
              >
                Confirm Suspend
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Detail Slide-Over Drawer */}
      {selectedUserId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {detail ? detail.fullName : "Loading customer..."}
                </h3>
                {detail && <p className="text-xs font-mono text-slate-500">{detail.email}</p>}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedUserId(null);
                  setDetail(null);
                }}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {detailLoading || !detail ? (
                <p className="text-slate-500">Fetching profile, subscriptions, and payment history...</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <div>
                      <div className="text-slate-500">Account Status</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">
                        {detail.status} / {detail.role}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Registered</div>
                      <div className="font-mono text-slate-900 mt-0.5">
                        {new Date(detail.createdAt).toLocaleDateString("en-IN")}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Saved Chats &amp; Bookmarks</div>
                      <div className="font-mono text-slate-900 mt-0.5 tabular-nums">
                        {detail.chatCount} chats · {detail.bookmarkCount} bookmarks
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Last Login</div>
                      <div className="font-mono text-slate-900 mt-0.5">
                        {detail.lastLoginAt
                          ? new Date(detail.lastLoginAt).toLocaleString("en-IN")
                          : "Never"}
                      </div>
                    </div>
                  </div>

                  {/* Beta Feature Enrollment for Selected User */}
                  <section className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Beta Features (Per-User Access)
                    </h4>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                      {BETA_FEATURE_CATALOG.map((feat) => {
                        const enabled = detail.betaFeatures.includes(feat.key);
                        return (
                          <label
                            key={feat.key}
                            className="flex items-start justify-between gap-3 p-3 cursor-pointer hover:bg-slate-50"
                          >
                            <div>
                              <div className="font-semibold text-slate-900">{feat.label}</div>
                              <div className="text-[11px] text-slate-500">{feat.description}</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={enabled}
                              disabled={busyId === detail.id}
                              onChange={() =>
                                void handleToggleUserBeta(detail.id, feat.key, detail.betaFeatures)
                              }
                              className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </section>

                  {/* Subscriptions */}
                  <section className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Subscription History ({detail.subscriptions.length})
                    </h4>
                    {detail.subscriptions.length === 0 ? (
                      <p className="text-slate-500">No subscription records yet.</p>
                    ) : (
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                        {detail.subscriptions.map((sub) => (
                          <div key={sub.id} className="p-3 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-semibold text-slate-900">
                                {sub.planName} ({sub.billingCycle})
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">
                                Ends {new Date(sub.currentPeriodEnd).toLocaleDateString("en-IN")} ·{" "}
                                {sub.status}
                              </div>
                            </div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatInr(sub.amountInr)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Payments */}
                  <section className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Payment History ({detail.payments.length})
                    </h4>
                    {detail.payments.length === 0 ? (
                      <p className="text-slate-500">No transactions recorded for this user.</p>
                    ) : (
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                        {detail.payments.map((pay) => (
                          <div key={pay.id} className="p-3 flex items-center justify-between gap-3">
                            <div>
                              <div className="font-mono font-medium text-slate-900">
                                {pay.transactionId} · {pay.status}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {pay.planName} · {new Date(pay.createdAt).toLocaleDateString("en-IN")}
                              </div>
                            </div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatInr(pay.amountInr)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
