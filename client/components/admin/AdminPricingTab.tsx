"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Trash2, X } from "lucide-react";
import type { CouponItem } from "@/shared/admin";
import { formatInr, formatUsd, type PricingPlan } from "@/shared/pricing";
import { authFetch } from "../../lib/api-client";

interface PlanFormState {
  mode: "create" | "edit";
  id: string;
  name: string;
  tagline: string;
  tierHighlight: string;
  isTrial: boolean;
  trialDurationLabel: string;
  trialValidityLabel: string;
  trialDays: number;
  launchInr: number;
  regularInr: number;
  regularUsd: number;
  yearlyInr: number;
  yearlyUsd: number;
  discountPercent: number;
  listenHoursLimit: number;
  ocrLimit: number;
  listenQuota: string;
  ocrQuota: string;
  ctaLabel: string;
  featuresText: string;
  isActive: boolean;
  sortOrder: number;
}

function createEmptyPlanForm(): PlanFormState {
  return {
    mode: "create",
    id: "",
    name: "",
    tagline: "",
    tierHighlight: "",
    isTrial: false,
    trialDurationLabel: "",
    trialValidityLabel: "",
    trialDays: 0,
    launchInr: 499,
    regularInr: 1200,
    regularUsd: 13.99,
    yearlyInr: 11520,
    yearlyUsd: 128,
    discountPercent: 0,
    listenHoursLimit: 25,
    ocrLimit: 120,
    listenQuota: "25 hrs / month Audio Listen",
    ocrQuota: "120 Screen OCR & Vision reads",
    ctaLabel: "Choose Plan",
    featuresText: "Live speaker Audio Listen\nScreen OCR & Vision reads\n30-second audio replay buffer",
    isActive: true,
    sortOrder: 3
  };
}

function planToFormState(plan: PricingPlan): PlanFormState {
  return {
    mode: "edit",
    id: plan.id,
    name: plan.name,
    tagline: plan.tagline,
    tierHighlight: plan.tierHighlight || "",
    isTrial: Boolean(plan.isTrial),
    trialDurationLabel: plan.trialDurationLabel || "",
    trialValidityLabel: plan.trialValidityLabel || "",
    trialDays: Number(plan.trialDays ?? 0),
    launchInr: Number(plan.launchInr ?? 0),
    regularInr: Number(plan.regularInr ?? 0),
    regularUsd: Number(plan.regularUsd ?? 0),
    yearlyInr: Number(plan.yearlyInr ?? Math.round((plan.regularInr || 0) * 12 * 0.8)),
    yearlyUsd: Number(plan.yearlyUsd ?? Math.round((plan.regularUsd || 0) * 12 * 0.8 * 100) / 100),
    discountPercent: Number(plan.discountPercent ?? 0),
    listenHoursLimit: Number(plan.listenHoursLimit ?? (plan.isTrial ? 0.5 : 5)),
    ocrLimit: Number(plan.ocrLimit ?? 50),
    listenQuota: plan.listenQuota,
    ocrQuota: plan.ocrQuota,
    ctaLabel: plan.ctaLabel,
    featuresText: (plan.features || []).join("\n"),
    isActive: plan.isActive !== false,
    sortOrder: Number(plan.sortOrder ?? 0)
  };
}

export function AdminPricingTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [cards, setCards] = useState<PricingPlan[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [planForm, setPlanForm] = useState<PlanFormState | null>(null);
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const [couponDesc, setCouponDesc] = useState("");
  const [couponType, setCouponType] = useState<"percent" | "flat_inr">("percent");
  const [couponValue, setCouponValue] = useState(20);
  const [couponMaxUses, setCouponMaxUses] = useState(100);
  const [couponExpiry, setCouponExpiry] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch("/api/admin/pricing", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        cards?: PricingPlan[];
        coupons?: CouponItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load pricing catalog.");
      setCards(data.cards || []);
      setCoupons(data.coupons || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load pricing.", "error");
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    if (!planForm) return;
    setSaving(true);
    try {
      const features = planForm.featuresText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        ...(planForm.mode === "create" && planForm.id.trim()
          ? { id: planForm.id.trim().toLowerCase() }
          : {}),
        name: planForm.name.trim(),
        tagline: planForm.tagline.trim(),
        tierHighlight: planForm.tierHighlight.trim(),
        isTrial: planForm.isTrial,
        trialDurationLabel: planForm.trialDurationLabel.trim(),
        trialValidityLabel: planForm.trialValidityLabel.trim(),
        trialDays: Number(planForm.trialDays) || 0,
        launchInr: Number(planForm.launchInr) || 0,
        regularInr: Number(planForm.regularInr) || 0,
        regularUsd: Number(planForm.regularUsd) || 0,
        yearlyInr: Number(planForm.yearlyInr) || 0,
        yearlyUsd: Number(planForm.yearlyUsd) || 0,
        discountPercent: Number(planForm.discountPercent) || 0,
        listenHoursLimit: Number(planForm.listenHoursLimit) || 0,
        ocrLimit: Number(planForm.ocrLimit) || 0,
        listenQuota: planForm.listenQuota.trim(),
        ocrQuota: planForm.ocrQuota.trim(),
        ctaLabel: planForm.ctaLabel.trim(),
        features: features.length > 0 ? features : ["Full Quick Round AI access"],
        isActive: planForm.isActive,
        sortOrder: Number(planForm.sortOrder) || 0
      };

      const url =
        planForm.mode === "create"
          ? "/api/admin/pricing"
          : `/api/admin/pricing/${encodeURIComponent(planForm.id)}`;
      const res = await authFetch(url, {
        method: planForm.mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as { ok?: boolean; card?: PricingPlan; error?: string };
      if (!res.ok || !data.card) throw new Error(data.error || "Failed to save pricing card.");

      await loadData();
      setPlanForm(null);
      onToast(
        `"${data.card.name}" saved to MongoDB & pushed live to active users!`,
        "success"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to save plan.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePlanActive(plan: PricingPlan) {
    try {
      const res = await authFetch(`/api/admin/pricing/${encodeURIComponent(plan.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: plan.isActive === false })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update plan visibility.");
      await loadData();
      onToast(
        `${plan.name} ${plan.isActive === false ? "activated" : "deactivated"} & synced live.`,
        "success"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed.", "error");
    }
  }

  async function handleDeletePlan(plan: PricingPlan) {
    try {
      const res = await authFetch(`/api/admin/pricing/${encodeURIComponent(plan.id)}`, {
        method: "DELETE"
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Delete failed.");
      await loadData();
      onToast(`Deleted pricing card "${plan.name}".`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Delete failed.", "error");
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCode.trim().toUpperCase(),
          description: couponDesc.trim() || `${couponValue}${couponType === "percent" ? "%" : " INR"} off`,
          discountType: couponType,
          discountValue: Number(couponValue),
          maxUses: Number(couponMaxUses) || 0,
          expiresAt: couponExpiry ? new Date(couponExpiry).toISOString() : null,
          isActive: true
        })
      });
      const data = (await res.json()) as { ok?: boolean; coupon?: CouponItem; error?: string };
      if (!res.ok || !data.coupon) throw new Error(data.error || "Failed to create coupon.");
      await loadData();
      setCouponModalOpen(false);
      setCouponCode("");
      setCouponDesc("");
      onToast(`Coupon ${data.coupon.code} created & live!`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to create coupon.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleCoupon(c: CouponItem) {
    try {
      const res = await authFetch(`/api/admin/coupons/${encodeURIComponent(c.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !c.isActive })
      });
      if (!res.ok) throw new Error("Failed to toggle coupon.");
      await loadData();
      onToast(`Coupon ${c.code} ${c.isActive ? "paused" : "activated"}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Coupon update failed.", "error");
    }
  }

  async function handleDeleteCoupon(c: CouponItem) {
    try {
      const res = await authFetch(`/api/admin/coupons/${encodeURIComponent(c.id)}`, {
        method: "DELETE"
      });
      if (!res.ok) throw new Error("Failed to delete coupon.");
      await loadData();
      onToast(`Deleted coupon ${c.code}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Delete failed.", "error");
    }
  }

  return (
    <div className="space-y-8">
      {/* Plans Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Pricing &amp; Subscription Plans
          </h2>
          <p className="text-xs text-slate-500">
            Any price increase, discount, trial day edit, or plan toggle broadcasts in real time to active users.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => setPlanForm(createEmptyPlanForm())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Plan</span>
          </button>
        </div>
      </div>

      {/* Pricing Cards Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Plan</th>
                <th className="py-3 px-4 font-semibold">Month 1 / Monthly</th>
                <th className="py-3 px-4 font-semibold">Yearly</th>
                <th className="py-3 px-4 font-semibold">Limits &amp; Trial</th>
                <th className="py-3 px-4 font-semibold">Discount</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && cards.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Loading pricing plans from database...
                  </td>
                </tr>
              ) : cards.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No pricing plans found. Click New Plan to add one.
                  </td>
                </tr>
              ) : (
                cards.map((plan) => (
                <tr key={plan.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{plan.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">
                      id: {plan.id} · order {plan.sortOrder ?? 0}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-800">
                    <div>Launch: {formatInr(plan.launchInr)}</div>
                    <div className="text-[11px] text-slate-500">
                      Reg: {formatInr(plan.regularInr)} ({formatUsd(plan.regularUsd)})
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-800">
                    <div>{formatInr(plan.yearlyInr ?? 0)}/yr</div>
                    <div className="text-[11px] text-slate-500">
                      {formatUsd(plan.yearlyUsd ?? 0)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                    <div>
                      {plan.listenHoursLimit ?? 0}h audio · {plan.ocrLimit ?? 0} OCR
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {plan.isTrial ? `Trial: ${plan.trialDays ?? 10} days` : "Standard cycle"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    {plan.discountPercent ? `${plan.discountPercent}%` : "0%"}
                  </td>
                  <td className="py-3.5 px-4">
                    <button
                      type="button"
                      onClick={() => void handleTogglePlanActive(plan)}
                      className={`font-mono font-semibold cursor-pointer ${
                        plan.isActive !== false ? "text-emerald-700" : "text-slate-400"
                      }`}
                    >
                      {plan.isActive !== false ? "active" : "inactive"}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                    <button
                      type="button"
                      onClick={() => setPlanForm(planToFormState(plan))}
                      className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 font-medium text-slate-800 cursor-pointer"
                    >
                      Edit Price / Details
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeletePlan(plan)}
                      aria-label={`Delete ${plan.name}`}
                      className="p-1.5 rounded border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer align-middle"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Discounts & Coupons Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Discounts &amp; Promo Coupons</h3>
            <p className="text-xs text-slate-500">
              Manage percentage or flat INR promo codes checked live inside the pricing modal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCouponModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Coupon</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">Code</th>
                  <th className="py-2.5 px-4 font-semibold">Discount</th>
                  <th className="py-2.5 px-4 font-semibold">Description</th>
                  <th className="py-2.5 px-4 font-semibold">Usage</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {coupons.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No coupons created yet.
                    </td>
                  </tr>
                ) : (
                  coupons.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{c.code}</td>
                      <td className="py-3 px-4 font-mono text-slate-800 tabular-nums">
                        {c.discountType === "percent"
                          ? `${c.discountValue}% off`
                          : `${formatInr(c.discountValue)} flat off`}
                      </td>
                      <td className="py-3 px-4 text-slate-600">{c.description || "—"}</td>
                      <td className="py-3 px-4 font-mono text-slate-600 tabular-nums">
                        {c.usedCount} / {c.maxUses > 0 ? c.maxUses : "∞"}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => void handleToggleCoupon(c)}
                          className={`font-mono font-semibold cursor-pointer ${
                            c.isActive ? "text-emerald-700" : "text-slate-400"
                          }`}
                        >
                          {c.isActive ? "active" : "paused"}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteCoupon(c)}
                          className="text-rose-600 hover:text-rose-700 font-medium cursor-pointer"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create / Edit Pricing Plan Modal */}
      {planForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 overflow-y-auto">
          <form
            onSubmit={handleSavePlan}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl p-6 space-y-4 my-8"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {planForm.mode === "create"
                    ? "Create Pricing Plan"
                    : `Edit Plan: ${planForm.name}`}
                </h3>
                <p className="text-xs text-slate-500">
                  Changes persist to the database and push to live sessions immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanForm(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {planForm.mode === "create" && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Plan Slug ID (optional)
                  </label>
                  <input
                    type="text"
                    value={planForm.id}
                    onChange={(e) => setPlanForm({ ...planForm, id: e.target.value })}
                    placeholder="e.g., team_pro"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">Plan Name</label>
                <input
                  type="text"
                  required
                  value={planForm.name}
                  onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Tier Highlight</label>
                <input
                  type="text"
                  value={planForm.tierHighlight}
                  onChange={(e) => setPlanForm({ ...planForm, tierHighlight: e.target.value })}
                  placeholder="Recommended / High Capacity"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Tagline</label>
                <input
                  type="text"
                  required
                  value={planForm.tagline}
                  onChange={(e) => setPlanForm({ ...planForm, tagline: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Launch Price Month 1 (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={planForm.launchInr}
                  onChange={(e) => setPlanForm({ ...planForm, launchInr: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Regular Monthly Price (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={planForm.regularInr}
                  onChange={(e) => setPlanForm({ ...planForm, regularInr: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Regular Monthly Price (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={planForm.regularUsd}
                  onChange={(e) => setPlanForm({ ...planForm, regularUsd: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Yearly Price (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={planForm.yearlyInr}
                  onChange={(e) => setPlanForm({ ...planForm, yearlyInr: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Yearly Price (USD)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={planForm.yearlyUsd}
                  onChange={(e) => setPlanForm({ ...planForm, yearlyUsd: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Plan Discount (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={95}
                  value={planForm.discountPercent}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, discountPercent: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Audio Hours Limit
                </label>
                <input
                  type="number"
                  min={0}
                  value={planForm.listenHoursLimit}
                  onChange={(e) =>
                    setPlanForm({ ...planForm, listenHoursLimit: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Screen OCR Limit
                </label>
                <input
                  type="number"
                  min={0}
                  value={planForm.ocrLimit}
                  onChange={(e) => setPlanForm({ ...planForm, ocrLimit: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Audio Listen Label
                </label>
                <input
                  type="text"
                  required
                  value={planForm.listenQuota}
                  onChange={(e) => setPlanForm({ ...planForm, listenQuota: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Screen OCR Label
                </label>
                <input
                  type="text"
                  required
                  value={planForm.ocrQuota}
                  onChange={(e) => setPlanForm({ ...planForm, ocrQuota: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">CTA Button Label</label>
                <input
                  type="text"
                  required
                  value={planForm.ctaLabel}
                  onChange={(e) => setPlanForm({ ...planForm, ctaLabel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Free Trial Days</label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={planForm.trialDays}
                  onChange={(e) => setPlanForm({ ...planForm, trialDays: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div className="flex items-center gap-5 pt-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planForm.isTrial}
                    onChange={(e) => setPlanForm({ ...planForm, isTrial: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Trial Plan Card</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planForm.isActive}
                    onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Active on Pricing Page</span>
                </label>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Sort Order</label>
                <input
                  type="number"
                  min={0}
                  value={planForm.sortOrder}
                  onChange={(e) => setPlanForm({ ...planForm, sortOrder: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">
                  Features List (one per line)
                </label>
                <textarea
                  rows={4}
                  value={planForm.featuresText}
                  onChange={(e) => setPlanForm({ ...planForm, featuresText: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-sans"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setPlanForm(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving & Broadcasting..." : "Save Plan & Push Live"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Coupon Modal */}
      {couponModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45">
          <form
            onSubmit={handleCreateCoupon}
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Create Discount Coupon</h3>
              <button
                type="button"
                onClick={() => setCouponModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Coupon Code</label>
                <input
                  type="text"
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="LAUNCH25"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono uppercase"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Discount Type</label>
                  <select
                    value={couponType}
                    onChange={(e) => setCouponType(e.target.value as "percent" | "flat_inr")}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="flat_inr">Flat INR (₹)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Discount Value</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={couponValue}
                    onChange={(e) => setCouponValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  value={couponDesc}
                  onChange={(e) => setCouponDesc(e.target.value)}
                  placeholder="Seasonal discount for candidates"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Max Uses (0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={couponMaxUses}
                    onChange={(e) => setCouponMaxUses(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Expires At</label>
                  <input
                    type="date"
                    value={couponExpiry}
                    onChange={(e) => setCouponExpiry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCouponModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 font-semibold text-white cursor-pointer"
              >
                Save Coupon
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
