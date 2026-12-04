"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CreditCard,
  Info,
  Loader2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  Tag,
  X
} from "lucide-react";
import {
  applyPlanDiscountInr,
  calculatePlanPricing,
  clampPricingMonths,
  formatInr,
  formatUsd,
  ILLUSTRATIVE_USD_TO_INR_RATE,
  MAX_PRICING_MONTHS,
  MIN_PRICING_MONTHS,
  resolvePlanYearlyInr,
  resolvePlanYearlyUsd,
  type BillingCycle,
  type PricingPlan,
  type PricingPlanId
} from "@/shared/pricing";
import type { PaymentRecordItem, SubscriptionRecordItem } from "@/shared/admin";
import { authFetch, fetchAuthMe } from "../lib/api-client";
import {
  ensureRazorpayScriptLoaded,
  resolvePublicRazorpayKey,
  type RazorpayPaymentFailedPayload,
  type RazorpayPaymentSuccessResponse
} from "../lib/razorpay-checkout";
import { useLiveStorefront } from "../lib/use-live-pricing";

function getCardStyle(plan: PricingPlan, index: number): string {
  if (plan.isTrial || plan.id === "trial") {
    return "bg-white shadow-[0_14px_40px_-14px_rgba(15,23,42,0.09),0_2px_8px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_22px_50px_-14px_rgba(52,211,153,0.22)]";
  }
  if (plan.id === "pro" || index === 1) {
    return "bg-gradient-to-b from-[#faf5ff] via-white to-white shadow-[0_24px_60px_-16px_rgba(124,58,237,0.24),0_4px_14px_-2px_rgba(15,23,42,0.06)] ring-2 ring-[#a78bfa]/65 hover:shadow-[0_30px_70px_-14px_rgba(124,58,237,0.34)]";
  }
  return "bg-white shadow-[0_14px_40px_-14px_rgba(15,23,42,0.09),0_2px_8px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_22px_50px_-14px_rgba(251,113,133,0.22)]";
}

function getCtaStyle(plan: PricingPlan, index: number): string {
  if (plan.isTrial || plan.id === "trial") {
    return "bg-[#ecfdf5] hover:bg-[#059669] text-[#065f46] hover:text-white shadow-[0_6px_16px_-6px_rgba(5,150,105,0.25)]";
  }
  if (plan.id === "pro" || index === 1) {
    return "bg-[#7c3aed] hover:bg-[#e11d48] text-white shadow-[0_12px_26px_-6px_rgba(124,58,237,0.45)] hover:shadow-[0_14px_28px_-6px_rgba(225,29,72,0.4)]";
  }
  return "bg-[#0f172a] hover:bg-[#7c3aed] text-white shadow-[0_10px_24px_-6px_rgba(15,23,42,0.32)] hover:shadow-[0_14px_28px_-6px_rgba(124,58,237,0.4)]";
}

interface AppliedCouponState {
  code: string;
  description: string;
  discountInr: number;
  finalInr: number;
}

interface CheckoutReceiptState {
  kind: "paid" | "trial";
  orderId?: string;
  payment: PaymentRecordItem;
  subscription?: SubscriptionRecordItem;
}

export function PricingSection() {
  const { cards, coupons, loading, recentlyUpdatedIds } = useLiveStorefront();
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [selectedMonths, setSelectedMonths] = useState<Record<PricingPlanId, number>>({});
  const [previewState, setPreviewState] = useState<{
    planId: PricingPlanId;
    months: number;
    billingCycle: BillingCycle;
  } | null>(null);

  const [couponInput, setCouponInput] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState | null>(null);

  const [customerEmail, setCustomerEmail] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [isSignedIn, setIsSignedIn] = useState(false);

  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutStatus, setCheckoutStatus] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutReceipt, setCheckoutReceipt] = useState<CheckoutReceiptState | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchAuthMe()
      .then((res) => {
        if (cancelled) return;
        if (res.authenticated && res.user) {
          setIsSignedIn(true);
          setCustomerEmail((prev) => prev || res.user?.email || "");
          setCustomerName((prev) => prev || res.user?.fullName || "");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const previewPlan = useMemo(() => {
    if (!previewState) return null;
    return cards.find((c) => c.id === previewState.planId) || null;
  }, [cards, previewState]);

  useEffect(() => {
    if (!previewState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !checkoutBusy) {
        setPreviewState(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewState, checkoutBusy]);

  function updatePlanMonths(planId: PricingPlanId, delta: number) {
    setSelectedMonths((prev) => ({
      ...prev,
      [planId]: clampPricingMonths((prev[planId] ?? MIN_PRICING_MONTHS) + delta)
    }));
  }

  function openPreview(plan: PricingPlan, months: number) {
    setCouponInput("");
    setCouponError(null);
    setAppliedCoupon(null);
    setCheckoutError(null);
    setCheckoutStatus(null);
    setCheckoutReceipt(null);
    setPreviewState({
      planId: plan.id,
      months,
      billingCycle
    });
  }

  const previewBreakdown = useMemo(() => {
    if (!previewPlan || !previewState) return null;
    return calculatePlanPricing(previewPlan, previewState.months, previewState.billingCycle);
  }, [previewPlan, previewState]);

  // Re-validate coupon automatically if admin updates pricing in real-time while modal is open
  useEffect(() => {
    if (!appliedCoupon || !previewPlan || !previewBreakdown) return;
    let cancelled = false;
    fetch("/api/pricing/validate-coupon", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: appliedCoupon.code,
        planId: previewPlan.id,
        subtotalInr: previewBreakdown.totalInr
      })
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (data?.valid) {
          setAppliedCoupon({
            code: data.coupon.code,
            description: data.coupon.description,
            discountInr: data.discountInr,
            finalInr: data.finalInr
          });
        } else {
          setAppliedCoupon(null);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [appliedCoupon?.code, previewPlan, previewBreakdown?.totalInr]);

  async function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!previewPlan || !previewBreakdown || !couponInput.trim()) return;
    setCouponBusy(true);
    setCouponError(null);
    try {
      const res = await fetch("/api/pricing/validate-coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponInput.trim().toUpperCase(),
          planId: previewPlan.id,
          subtotalInr: previewBreakdown.totalInr
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        valid?: boolean;
        error?: string;
        discountInr?: number;
        finalInr?: number;
        coupon?: { code: string; description: string };
      };
      if (!res.ok || !data.valid || !data.coupon) {
        setAppliedCoupon(null);
        setCouponError(data.error || "Invalid or expired coupon code.");
        return;
      }
      setAppliedCoupon({
        code: data.coupon.code,
        description: data.coupon.description,
        discountInr: Number(data.discountInr || 0),
        finalInr: Number(data.finalInr ?? previewBreakdown.totalInr)
      });
    } catch {
      setCouponError("Unable to verify coupon right now.");
    } finally {
      setCouponBusy(false);
    }
  }

  async function handleActivateFreeTrial() {
    if (!previewPlan) return;
    const email = customerEmail.trim();
    if (!isSignedIn && !email) {
      setCheckoutError("Please enter your email address below to activate your Free Trial.");
      return;
    }

    setCheckoutBusy(true);
    setCheckoutError(null);
    setCheckoutStatus("Activating your Free Trial...");

    try {
      const res = await authFetch("/api/payments/activate-trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: previewPlan.id,
          ...(email ? { customerEmail: email } : {}),
          ...(customerName.trim() ? { customerName: customerName.trim() } : {})
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        payment?: PaymentRecordItem;
        subscription?: SubscriptionRecordItem;
      };
      if (!res.ok || !data.ok || !data.payment) {
        throw new Error(data.error || "Unable to activate Free Trial right now.");
      }

      setCheckoutReceipt({
        kind: "trial",
        payment: data.payment,
        subscription: data.subscription
      });
      setCheckoutStatus(null);
    } catch (err) {
      setCheckoutStatus(null);
      setCheckoutError(err instanceof Error ? err.message : "Failed to activate Free Trial.");
    } finally {
      setCheckoutBusy(false);
    }
  }

  async function handleRazorpayCheckout() {
    if (!previewPlan || !previewState || !previewBreakdown) return;

    const payableInr = appliedCoupon ? appliedCoupon.finalInr : previewBreakdown.totalInr;
    if (payableInr < 1) {
      setCheckoutError("Minimum Razorpay payable amount is ₹1 (100 paise).");
      return;
    }

    setCheckoutBusy(true);
    setCheckoutError(null);
    setCheckoutStatus("Creating secure Razorpay order...");

    try {
      await ensureRazorpayScriptLoaded();

      const orderRes = await authFetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: previewPlan.id,
          billingCycle: previewState.billingCycle,
          months: previewState.months,
          ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {}),
          ...(customerEmail.trim() ? { customerEmail: customerEmail.trim() } : {}),
          ...(customerName.trim() ? { customerName: customerName.trim() } : {})
        })
      });

      const orderData = (await orderRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        key_id?: string;
        planName?: string;
      };

      if (!orderRes.ok || !orderData.ok || !orderData.order_id) {
        throw new Error(orderData.error || "Could not create Razorpay payment order.");
      }

      const publicKey = resolvePublicRazorpayKey(orderData.key_id);
      if (!publicKey) {
        throw new Error("Razorpay public Key ID is not configured.");
      }

      if (typeof window.Razorpay !== "function") {
        throw new Error("Razorpay Checkout SDK is unavailable in this browser.");
      }

      setCheckoutStatus("Waiting for payment completion in Razorpay modal...");

      const rzp = new window.Razorpay({
        key: publicKey,
        amount: Number(orderData.amount),
        currency: String(orderData.currency || "INR"),
        name: "Quick Round AI",
        description: `${previewPlan.name} (${
          previewState.billingCycle === "yearly"
            ? "Annual · 12 mos"
            : `${previewBreakdown.months} ${previewBreakdown.months === 1 ? "mo" : "mos"}`
        })`,
        order_id: orderData.order_id,
        prefill: {
          ...(customerName.trim() ? { name: customerName.trim() } : {}),
          ...(customerEmail.trim() ? { email: customerEmail.trim() } : {})
        },
        theme: {
          color: "#7c3aed"
        },
        modal: {
          ondismiss: () => {
            setCheckoutBusy(false);
            setCheckoutStatus(null);
            setCheckoutError(
              "Payment cancelled. You can retry checkout or change your billing selection anytime."
            );
          }
        },
        handler: async (response: RazorpayPaymentSuccessResponse) => {
          setCheckoutBusy(true);
          setCheckoutError(null);
          setCheckoutStatus("Verifying payment signature...");

          try {
            const verifyRes = await authFetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              })
            });

            const verifyData = (await verifyRes.json().catch(() => ({}))) as {
              ok?: boolean;
              verified?: boolean;
              error?: string;
              order_id?: string;
              payment?: PaymentRecordItem;
              subscription?: SubscriptionRecordItem;
            };

            if (!verifyRes.ok || !verifyData.verified || !verifyData.payment) {
              throw new Error(
                verifyData.error ||
                  "Payment signature verification failed. Please contact support if debited."
              );
            }

            setCheckoutReceipt({
              kind: "paid",
              orderId: verifyData.order_id || response.razorpay_order_id,
              payment: verifyData.payment,
              subscription: verifyData.subscription
            });
            setCheckoutStatus(null);
          } catch (verifyErr) {
            setCheckoutStatus(null);
            setCheckoutError(
              verifyErr instanceof Error
                ? verifyErr.message
                : "Unable to verify Razorpay payment signature."
            );
          } finally {
            setCheckoutBusy(false);
          }
        }
      });

      rzp.on("payment.failed", (failure: RazorpayPaymentFailedPayload) => {
        const desc =
          failure?.error?.description ||
          failure?.error?.reason ||
          "The payment could not be completed by Razorpay.";
        setCheckoutBusy(false);
        setCheckoutStatus(null);
        setCheckoutError(`Payment failed: ${desc}`);
      });

      rzp.open();
    } catch (err) {
      setCheckoutBusy(false);
      setCheckoutStatus(null);
      setCheckoutError(err instanceof Error ? err.message : "Unable to start Razorpay checkout.");
    }
  }

  const paidPlans = cards.filter((c) => !c.isTrial);
  const trialPlan = cards.find((c) => c.isTrial);
  const proPlan = paidPlans[0];
  const premiumPlan = paidPlans[1];
  const finalPayableInr =
    previewBreakdown && appliedCoupon
      ? appliedCoupon.finalInr
      : previewBreakdown?.totalInr ?? 0;

  return (
    <section id="pricing" className="scroll-mt-24 py-16 lg:py-20 bg-[#f8fafc]">
      <div className="max-w-[1200px] mx-auto px-6">
        {/* Section Heading + Billing Cycle Toggle */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-9">
          <div className="max-w-2xl">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-2">
              Free Trial &amp; Transparent Plans · Live MongoDB Pricing
            </p>
            <h2 className="font-landing-display text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-[#0f172a] [text-wrap:balance]">
              Flexible pricing built for live interview seasons.
            </h2>
            <p className="mt-2.5 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              {trialPlan
                ? `Begin with a ${trialPlan.trialDurationLabel || "1-hour"} Free Trial valid for ${trialPlan.trialDays ?? 10} days with all features included, or pay securely with Razorpay for Monthly or Annual plans.`
                : "Choose the interview capacity plan that fits your schedule and pay securely with Razorpay."}
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
            <div
              role="group"
              aria-label="Billing cycle"
              className="inline-flex items-center rounded-2xl bg-[#e2e8f0]/75 p-1"
            >
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => setBillingCycle("monthly")}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  billingCycle === "monthly"
                    ? "bg-white text-[#0f172a] shadow-sm"
                    : "text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => setBillingCycle("yearly")}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  billingCycle === "yearly"
                    ? "bg-white text-[#7c3aed] shadow-sm"
                    : "text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                Yearly (Save 20%)
              </button>
            </div>
            <span className="text-xs font-mono text-[#64748b] tabular-nums">
              Illustrative Conversion: $1 = ₹{ILLUSTRATIVE_USD_TO_INR_RATE} · Razorpay INR Checkout
            </span>
          </div>
        </div>

        {/* Dynamic Launch Pricing & Coupon Summary */}
        <div className="mb-9 rounded-3xl bg-gradient-to-br from-white via-[#faf5ff] to-[#fff1f2] p-6 lg:p-7 shadow-[0_16px_45px_-16px_rgba(124,58,237,0.14),0_2px_8px_-2px_rgba(15,23,42,0.04)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#e11d48]">
                First-Month Launch Pricing
              </p>
              <h3 className="font-landing-display text-lg sm:text-xl font-semibold text-[#0f172a]">
                Try everything free first, then unlock Month 1 at introductory pricing.
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Start with a{" "}
                <span className="font-mono tabular-nums font-semibold text-[#0f172a]">
                  ₹{trialPlan?.launchInr ?? 0} Free Trial
                </span>{" "}
                ({trialPlan?.trialDurationLabel || "1 hour total usage"} ·{" "}
                {trialPlan?.trialValidityLabel || `Valid ${trialPlan?.trialDays ?? 10} days`})
                {proPlan && premiumPlan ? (
                  <>
                    , or unlock Month 1 at{" "}
                    <span className="font-mono tabular-nums font-semibold text-[#6d28d9]">
                      {formatInr(applyPlanDiscountInr(proPlan.launchInr, proPlan.discountPercent))} ({proPlan.name}) and{" "}
                      {formatInr(applyPlanDiscountInr(premiumPlan.launchInr, premiumPlan.discountPercent))} ({premiumPlan.name})
                    </span>
                    .
                  </>
                ) : (
                  "."
                )}
              </p>
              {coupons.length > 0 && (
                <p className="text-xs text-[#6d28d9] font-medium pt-0.5">
                  Active promo code available:{" "}
                  <span className="font-mono font-bold">
                    {coupons[0].code}
                  </span>{" "}
                  ({coupons[0].description})
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs text-[#334155] lg:max-w-[460px] shrink-0 pt-3 lg:pt-0 lg:pl-6 lg:border-l border-[#e2e8f0]">
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                <span>
                  Free Trial: ₹{trialPlan?.launchInr ?? 0} for {trialPlan?.trialDurationLabel || "1 hr"} ·{" "}
                  {trialPlan?.trialDays ?? 10} days
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                <span>UPI, Cards &amp; NetBanking via Razorpay</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                <span>Switch freely between Monthly &amp; Yearly</span>
              </div>
              <div className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                <span>HMAC-verified instant plan activation</span>
              </div>
            </div>
          </div>
        </div>

        {/* MongoDB-backed Pricing Cards */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-7 items-stretch">
            {[0, 1, 2].map((skeletonIdx) => (
              <div
                key={skeletonIdx}
                className="rounded-3xl bg-white p-7 border border-[#e2e8f0] animate-pulse space-y-5 min-h-[460px]"
              >
                <div className="h-4 w-28 rounded bg-slate-200" />
                <div className="h-7 w-40 rounded bg-slate-200" />
                <div className="h-10 w-32 rounded bg-slate-200" />
                <div className="space-y-2.5 pt-4 border-t border-slate-100">
                  <div className="h-3.5 w-full rounded bg-slate-100" />
                  <div className="h-3.5 w-5/6 rounded bg-slate-100" />
                  <div className="h-3.5 w-4/6 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#e2e8f0] p-10 text-center">
            <h3 className="font-landing-display text-lg font-semibold text-[#0f172a]">
              No active plans published right now
            </h3>
            <p className="mt-2 text-sm text-[#64748b]">
              Plans are managed from the administrator dashboard and appear here automatically as soon as enabled.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-7 items-stretch">
            {cards.map((plan, index) => {
              const months = selectedMonths[plan.id] ?? MIN_PRICING_MONTHS;
              const b = calculatePlanPricing(plan, months, billingCycle);
              const monthWord = months === 1 ? "month" : "months";
              const addtlWord = b.additionalMonths === 1 ? "mo" : "mos";
              const discountPct = Number(plan.discountPercent) || 0;
              const effectiveLaunchInr = applyPlanDiscountInr(plan.launchInr, discountPct);
              const effectiveYearlyInr = applyPlanDiscountInr(
                resolvePlanYearlyInr(plan),
                discountPct
              );
              const effectiveYearlyUsd =
                discountPct > 0
                  ? Math.round((effectiveYearlyInr / ILLUSTRATIVE_USD_TO_INR_RATE) * 100) / 100
                  : resolvePlanYearlyUsd(plan);
              const isRecentlyUpdated = recentlyUpdatedIds.includes(plan.id);

              return (
                <article
                  key={plan.id}
                  data-plan-card={plan.id}
                  data-live-updated={isRecentlyUpdated ? "true" : "false"}
                  className={`rounded-3xl p-7 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 ${getCardStyle(
                    plan,
                    index
                  )} ${
                    isRecentlyUpdated
                      ? "ring-2 ring-[#10b981] shadow-[0_24px_54px_-12px_rgba(16,185,129,0.28)]"
                      : ""
                  }`}
                >
                  <div>
                    {/* Card Header */}
                    <div className="pb-5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wider uppercase mb-2 min-h-[1rem]">
                        {plan.isTrial ? (
                          <span className="text-[#059669]">FREE TRIAL PASS</span>
                        ) : discountPct > 0 ? (
                          <span className="text-[#059669]">{discountPct}% OFF ACTIVE</span>
                        ) : (
                          <span />
                        )}
                        {plan.tierHighlight && (
                          <span
                            className={
                              plan.isTrial
                                ? "text-[#64748b] font-semibold"
                                : plan.id === "pro" || index === 1
                                  ? "text-[#7c3aed] font-semibold"
                                  : "text-[#e11d48] font-semibold"
                            }
                          >
                            {plan.isTrial ? `· ${plan.tierHighlight}` : plan.tierHighlight}
                          </span>
                        )}
                      </div>
                      <h3 className="font-landing-display text-2xl font-semibold text-[#0f172a]">
                        {plan.name}
                      </h3>
                      <p className="mt-1.5 text-xs sm:text-[13px] text-[#475569] leading-relaxed min-h-[2.5rem]">
                        {plan.tagline}
                      </p>
                    </div>

                    {/* Pricing Display */}
                    {plan.isTrial ? (
                      <div className="py-5 border-t border-[#f1f5f9]">
                        <div className="text-xs font-mono text-[#64748b]">
                          All features unlocked · {plan.trialDurationLabel || "1 hour total usage"}
                        </div>

                        <div className="mt-2 flex items-baseline gap-1.5">
                          <span
                            data-testid={`headline-inr-${plan.id}`}
                            className="font-landing-display text-4xl font-bold tracking-tight text-[#0f172a] tabular-nums"
                          >
                            {formatInr(plan.launchInr)}
                          </span>
                          <span className="text-xs font-medium text-[#64748b]">
                            / {plan.trialDurationLabel || "1 hour trial"}
                          </span>
                        </div>

                        <p className="mt-1.5 text-[11.5px] font-medium text-[#059669] tabular-nums">
                          Valid for {plan.trialDays ?? 10} days · No recurring charge
                        </p>
                      </div>
                    ) : billingCycle === "yearly" ? (
                      <div className="py-5 border-t border-[#f1f5f9]">
                        <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums text-[#94a3b8]">
                          <span className="line-through text-sm text-[#64748b]">
                            {formatUsd(plan.regularUsd * 12)}/yr
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="line-through">
                            {formatInr(plan.regularInr * 12)}/yr
                          </span>
                        </div>

                        <div className="mt-2 flex items-baseline gap-1.5">
                          <span
                            data-testid={`headline-inr-${plan.id}`}
                            className="font-landing-display text-4xl font-bold tracking-tight text-[#0f172a] tabular-nums"
                          >
                            {formatInr(effectiveYearlyInr)}
                          </span>
                          <span className="text-xs font-medium text-[#64748b]">
                            /year
                          </span>
                        </div>

                        <p className="mt-1.5 text-[11.5px] font-medium text-[#7c3aed] tabular-nums">
                          ≈ {formatUsd(effectiveYearlyUsd)} USD/yr · Save {formatInr(b.savingsInr)} annually
                        </p>
                      </div>
                    ) : (
                      <div className="py-5 border-t border-[#f1f5f9]">
                        <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5 text-xs font-mono tabular-nums text-[#94a3b8]">
                          <span className="line-through text-sm text-[#64748b]">
                            {formatUsd(plan.regularUsd)}/mo
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="line-through">
                            {formatInr(plan.regularInr)}/mo
                          </span>
                        </div>

                        <div className="mt-2 flex items-baseline gap-1.5">
                          <span
                            data-testid={`headline-inr-${plan.id}`}
                            className="font-landing-display text-4xl font-bold tracking-tight text-[#0f172a] tabular-nums"
                          >
                            {formatInr(effectiveLaunchInr)}
                          </span>
                          <span className="text-xs font-medium text-[#64748b]">
                            /month
                          </span>
                        </div>

                        <p className="mt-1.5 text-[11.5px] font-medium text-[#7c3aed] tabular-nums">
                          First month only · then {formatInr(applyPlanDiscountInr(plan.regularInr, discountPct))} ({formatUsd(plan.regularUsd)})/mo
                        </p>
                      </div>
                    )}

                    {/* Trial Terms OR Duration / Yearly Breakdown */}
                    {plan.isTrial ? (
                      <div className="py-5 border-t border-[#f1f5f9]">
                        <div className="flex items-center justify-between text-[11px] text-[#64748b] mb-2.5">
                          <span className="font-semibold text-[#0f172a]">Trial Terms</span>
                          <span className="font-mono text-[#64748b] tabular-nums">
                            {plan.listenHoursLimit ?? 1} hr · {plan.trialDays ?? 10} days
                          </span>
                        </div>

                        <div className="space-y-2 text-xs tabular-nums">
                          <div className="flex items-center justify-between gap-2 text-[#475569]">
                            <span>Active Usage Cap</span>
                            <span className="font-mono font-medium text-[#0f172a]">
                              {plan.trialDurationLabel || `${plan.listenHoursLimit ?? 1} hour total`}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[#475569]">
                            <span>Validity Window</span>
                            <span className="font-mono font-medium text-[#0f172a]">
                              {plan.trialDays ?? 10} days
                            </span>
                          </div>
                          <div className="pt-2.5 border-t border-[#f1f5f9] flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-[#0f172a]">Total (Trial)</span>
                            <div className="text-right">
                              <div
                                data-testid={`total-inr-${plan.id}`}
                                className="font-landing-sans text-base font-bold text-[#0f172a]"
                              >
                                {formatInr(plan.launchInr)}
                              </div>
                              <div
                                data-testid={`total-usd-${plan.id}`}
                                className="font-mono text-[11px] text-[#64748b]"
                              >
                                $0.00 USD
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : billingCycle === "yearly" ? (
                      <div className="py-5 border-t border-[#f1f5f9]">
                        <div className="flex items-center justify-between text-[11px] text-[#64748b] mb-2.5">
                          <span className="font-semibold text-[#0f172a]">Annual Billing</span>
                          <span className="font-mono text-[#059669] tabular-nums">
                            12 months access
                          </span>
                        </div>
                        <div className="space-y-1.5 text-xs tabular-nums">
                          <div className="flex items-center justify-between gap-2 text-[#475569]">
                            <span>Effective Monthly</span>
                            <span className="font-mono font-medium text-[#0f172a]">
                              {formatInr(effectiveYearlyInr / 12)}/mo
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[#475569]">
                            <span>Annual Savings</span>
                            <span className="font-mono font-medium text-[#059669]">
                              {formatInr(b.savingsInr)}
                            </span>
                          </div>
                          <div className="pt-2.5 border-t border-[#f1f5f9] flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-[#0f172a]">Total (12 mos)</span>
                            <div className="text-right">
                              <div
                                data-testid={`total-inr-${plan.id}`}
                                className="font-landing-sans text-base font-bold text-[#0f172a]"
                              >
                                {formatInr(b.totalInr)}
                              </div>
                              <div
                                data-testid={`total-usd-${plan.id}`}
                                className="font-mono text-[11px] text-[#64748b]"
                              >
                                ≈ {formatUsd(b.totalUsd)} USD
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="py-5 border-t border-[#f1f5f9]">
                        <div className="flex items-center justify-between text-[11px] text-[#64748b] mb-2.5">
                          <span className="font-semibold text-[#0f172a]">Duration</span>
                          <span className="font-mono text-[#64748b] tabular-nums">
                            1–{MAX_PRICING_MONTHS} months
                          </span>
                        </div>

                        <div className="flex items-center justify-between rounded-2xl bg-[#f1f5f9] p-1">
                          <button
                            type="button"
                            suppressHydrationWarning
                            onClick={() => updatePlanMonths(plan.id, -1)}
                            disabled={months <= MIN_PRICING_MONTHS}
                            aria-label={`Decrease ${plan.name} duration`}
                            className="w-10 h-9 inline-flex items-center justify-center rounded-xl text-[#0f172a] hover:bg-white hover:shadow-sm disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:shadow-none disabled:cursor-not-allowed transition-all cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>

                          <span
                            data-testid={`duration-${plan.id}`}
                            className="font-mono text-xs font-semibold tabular-nums text-[#0f172a] px-2 select-none"
                          >
                            {months} {monthWord}
                          </span>

                          <button
                            type="button"
                            suppressHydrationWarning
                            onClick={() => updatePlanMonths(plan.id, 1)}
                            disabled={months >= MAX_PRICING_MONTHS}
                            aria-label={`Increase ${plan.name} duration`}
                            className="w-10 h-9 inline-flex items-center justify-center rounded-xl text-[#0f172a] hover:bg-white hover:shadow-sm disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:shadow-none disabled:cursor-not-allowed transition-all cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Transparent Live Calculation Breakdown */}
                        <div className="mt-3.5 space-y-1.5 text-xs tabular-nums">
                          <div className="flex items-center justify-between gap-2 text-[#475569]">
                            <span>Month 1 (Launch)</span>
                            <span className="font-mono font-medium text-[#0f172a]">
                              {formatInr(b.firstMonthInr)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 text-[#475569]">
                            {b.additionalMonths === 0 ? (
                              <>
                                <span>Month 2+ rate</span>
                                <span className="font-mono text-[#64748b]">
                                  {formatInr(applyPlanDiscountInr(plan.regularInr, discountPct))}/mo
                                </span>
                              </>
                            ) : (
                              <>
                                <span>
                                  Addtl. {b.additionalMonths} {addtlWord} ×{" "}
                                  {formatInr(applyPlanDiscountInr(plan.regularInr, discountPct))}
                                </span>
                                <span className="font-mono font-medium text-[#0f172a]">
                                  {formatInr(b.remainingInr)}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="pt-2.5 border-t border-[#f1f5f9] flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-[#0f172a]">
                              Total ({months} {months === 1 ? "mo" : "mos"})
                            </span>
                            <div className="text-right">
                              <div
                                data-testid={`total-inr-${plan.id}`}
                                className="font-landing-sans text-base font-bold text-[#0f172a]"
                              >
                                {formatInr(b.totalInr)}
                              </div>
                              <div
                                data-testid={`total-usd-${plan.id}`}
                                className="font-mono text-[11px] text-[#64748b]"
                              >
                                ≈ {formatUsd(b.totalUsd)} USD
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Audio Listen & Screen OCR Quotas / Trial Capabilities */}
                    <ul className="py-5 border-t border-[#f1f5f9] space-y-2.5 text-xs text-[#334155]">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 leading-snug">
                          <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Checkout / Preview CTA Button */}
                  <div className="pt-2">
                    <button
                      type="button"
                      suppressHydrationWarning
                      data-testid={`plan-cta-${plan.id}`}
                      onClick={() => openPreview(plan, months)}
                      className={`w-full py-3 px-4 rounded-2xl text-xs sm:text-[13px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-2 ${getCtaStyle(
                        plan,
                        index
                      )}`}
                    >
                      {!plan.isTrial && <CreditCard className="w-4 h-4 shrink-0" />}
                      <span>{plan.ctaLabel}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Bottom Transparency Note */}
        <p className="mt-6 text-xs text-[#64748b] flex items-center gap-2">
          <Info className="w-4 h-4 text-[#7c3aed] shrink-0" />
          <span>
            USD to INR equivalents use an illustrative rate of $1 = ₹{ILLUSTRATIVE_USD_TO_INR_RATE} for display clarity. Paid plans process in INR via Razorpay Standard Checkout and sync subscriptions directly in MongoDB.
          </span>
        </p>
      </div>

      {/* Interactive Plan Checkout & Razorpay Payment Modal */}
      {previewPlan && previewBreakdown && previewState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0f172a]/50 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !checkoutBusy) {
              setPreviewState(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pricing-preview-title"
            className="w-full max-w-[520px] rounded-3xl bg-white p-7 shadow-[0_32px_80px_-16px_rgba(15,23,42,0.3)] text-[#0f172a] my-8"
          >
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#f1f5f9]">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7c3aed] mb-1">
                  {previewPlan.isTrial
                    ? "Free Trial Activation"
                    : `Razorpay Secure Checkout · ${
                        previewState.billingCycle === "yearly" ? "Annual" : "Monthly"
                      }`}
                </p>
                <h3
                  id="pricing-preview-title"
                  className="font-landing-display text-2xl font-semibold text-[#0f172a]"
                >
                  Quick Round AI {previewPlan.name}
                  {previewPlan.isTrial ? "" : " Plan"}
                </h3>
              </div>
              <button
                type="button"
                suppressHydrationWarning
                disabled={checkoutBusy}
                onClick={() => setPreviewState(null)}
                aria-label="Close plan checkout"
                className="p-2 rounded-xl text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkoutReceipt ? (
              <div className="py-6 space-y-4">
                <div className="rounded-2xl bg-[#ecfdf5] border border-[#a7f3d0] p-4 flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm font-semibold text-[#065f46]">
                      {checkoutReceipt.kind === "trial"
                        ? "Free Trial Activated!"
                        : "Payment Verified & Plan Activated!"}
                    </h4>
                    <p className="mt-1 text-xs text-[#047857] leading-relaxed">
                      {checkoutReceipt.kind === "trial"
                        ? `Your ${previewPlan.name} access has been recorded in MongoDB.`
                        : `Your Razorpay payment was cryptographically verified and your ${previewPlan.name} subscription is now active.`}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] p-4 space-y-2 text-xs tabular-nums">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748b]">Invoice Number</span>
                    <span className="font-mono font-semibold text-[#0f172a]">
                      {checkoutReceipt.payment.invoiceNumber}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748b]">Transaction ID</span>
                    <span className="font-mono font-semibold text-[#0f172a]">
                      {checkoutReceipt.payment.transactionId}
                    </span>
                  </div>
                  {checkoutReceipt.orderId && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#64748b]">Razorpay Order ID</span>
                      <span className="font-mono text-[#0f172a]">{checkoutReceipt.orderId}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748b]">Amount Paid</span>
                    <span className="font-mono font-bold text-[#059669]">
                      {formatInr(checkoutReceipt.payment.amountInr)}
                    </span>
                  </div>
                  {checkoutReceipt.subscription && (
                    <div className="flex items-center justify-between pt-2 border-t border-[#e2e8f0]">
                      <span className="text-[#64748b]">Subscription Status</span>
                      <span className="font-mono uppercase font-semibold text-[#7c3aed]">
                        {checkoutReceipt.subscription.status}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPreviewState(null)}
                    className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-semibold text-[#0f172a] transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                  <Link
                    href="/profile"
                    className="px-4 py-2.5 rounded-xl bg-[#f5f3ff] hover:bg-[#ede9fe] text-xs font-semibold text-[#6d28d9] transition-colors"
                  >
                    View Profile &amp; Plan
                  </Link>
                  <Link
                    href="/workspace"
                    className="px-5 py-2.5 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-xs font-semibold text-white transition-colors"
                  >
                    Open Workspace
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {previewPlan.isTrial ? (
                  <div className="py-5 space-y-3 text-xs tabular-nums">
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Trial Usage Limit</span>
                      <span className="font-mono font-semibold text-[#0f172a]">
                        {previewPlan.trialDurationLabel || "1 hour total"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Validity Window</span>
                      <span className="font-mono text-[#0f172a]">
                        {previewPlan.trialDays ?? 10} days from activation
                      </span>
                    </div>
                    <div className="pt-3 border-t border-[#f1f5f9] flex items-baseline justify-between">
                      <span className="text-sm font-semibold text-[#0f172a]">
                        Total Trial Price
                      </span>
                      <div className="text-right">
                        <div className="font-landing-sans text-lg font-bold text-[#0f172a]">
                          {formatInr(previewPlan.launchInr)}
                        </div>
                        <div className="font-mono text-xs text-[#059669]">$0.00 USD</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-5 space-y-3 text-xs tabular-nums">
                    <div className="flex items-center justify-between text-[#475569]">
                      <span>Selected Duration</span>
                      <span className="font-mono font-semibold text-[#0f172a]">
                        {previewState.billingCycle === "yearly"
                          ? "12 months (Annual)"
                          : `${previewBreakdown.months} ${
                              previewBreakdown.months === 1 ? "month" : "months"
                            }`}
                      </span>
                    </div>

                    {previewState.billingCycle === "monthly" && (
                      <>
                        <div className="flex items-center justify-between text-[#475569]">
                          <span>Month 1 (Launch)</span>
                          <span className="font-mono text-[#0f172a]">
                            {formatInr(previewBreakdown.firstMonthInr)} · ≈{" "}
                            {formatUsd(previewBreakdown.firstMonthUsdApprox)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[#475569]">
                          <span>
                            {previewBreakdown.additionalMonths > 0
                              ? `Additional ${previewBreakdown.additionalMonths} ${
                                  previewBreakdown.additionalMonths === 1 ? "month" : "months"
                                } (Regular)`
                              : "Month 2+ Regular Monthly Rate"}
                          </span>
                          <span className="font-mono text-[#0f172a]">
                            {previewBreakdown.additionalMonths > 0
                              ? `${formatInr(previewBreakdown.remainingInr)} · ${formatUsd(previewBreakdown.remainingUsd)}`
                              : `${formatInr(previewPlan.regularInr)} · ${formatUsd(previewPlan.regularUsd)}/mo`}
                          </span>
                        </div>
                      </>
                    )}

                    {/* Promo Coupon Validation */}
                    <form onSubmit={handleApplyCoupon} className="pt-2 flex items-center gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-3.5 h-3.5 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          placeholder="Have a coupon code?"
                          className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#e2e8f0] text-xs font-mono uppercase text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/35"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={couponBusy || !couponInput.trim()}
                        className="px-3.5 py-2 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-semibold text-[#0f172a] disabled:opacity-50 cursor-pointer"
                      >
                        {couponBusy ? "Checking..." : "Apply"}
                      </button>
                    </form>

                    {couponError && (
                      <p className="text-[11px] text-[#e11d48] font-medium">{couponError}</p>
                    )}

                    {appliedCoupon && (
                      <div className="flex items-center justify-between text-[#059669] bg-[#ecfdf5] px-3 py-2 rounded-xl">
                        <span>
                          Coupon <strong className="font-mono">{appliedCoupon.code}</strong> ({appliedCoupon.description})
                        </span>
                        <span className="font-mono font-semibold">
                          −{formatInr(appliedCoupon.discountInr)}
                        </span>
                      </div>
                    )}

                    <div className="pt-3 border-t border-[#f1f5f9] flex items-baseline justify-between">
                      <span className="text-sm font-semibold text-[#0f172a]">
                        Total Payable (INR)
                      </span>
                      <div className="text-right">
                        <div
                          data-testid="modal-payable-inr"
                          className="font-landing-sans text-lg font-bold text-[#0f172a]"
                        >
                          {formatInr(finalPayableInr)}
                        </div>
                        <div className="font-mono text-xs text-[#7c3aed]">
                          ≈{" "}
                          {formatUsd(
                            appliedCoupon
                              ? Math.round((appliedCoupon.finalInr / ILLUSTRATIVE_USD_TO_INR_RATE) * 100) / 100
                              : previewBreakdown.totalUsd
                          )}{" "}
                          USD
                        </div>
                        <div className="font-mono text-[11px] text-[#64748b]">
                          Regular{" "}
                          <span className="line-through">
                            {formatInr(previewBreakdown.regularTotalInr)}
                          </span>{" "}
                          · Save{" "}
                          {formatInr(
                            previewBreakdown.savingsInr + (appliedCoupon?.discountInr || 0)
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Billing Contact Details (auto-filled for signed-in users) */}
                <div className="py-3.5 border-t border-[#f1f5f9] space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#64748b]">
                    <span>Billing Receipt Details</span>
                    {isSignedIn && (
                      <span className="text-[#059669]">Signed-in account linked</span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Full Name (optional)"
                      aria-label="Customer name"
                      className="w-full px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/35"
                    />
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder={isSignedIn ? "Account email" : "Email for receipt"}
                      aria-label="Customer email"
                      className="w-full px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/35"
                    />
                  </div>
                </div>

                <div className="py-3 border-t border-[#f1f5f9] text-xs text-[#334155] space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#059669] shrink-0" />
                    <span>{previewPlan.listenQuota}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-[#059669] shrink-0" />
                    <span>{previewPlan.ocrQuota}</span>
                  </div>
                </div>

                {checkoutStatus && (
                  <div className="mt-2 rounded-xl bg-[#f5f3ff] border border-[#ddd6fe] px-3.5 py-2.5 text-xs text-[#5b21b6] flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>{checkoutStatus}</span>
                  </div>
                )}

                {checkoutError && (
                  <div
                    role="alert"
                    className="mt-2 rounded-xl bg-[#fff1f2] border border-[#fecdd3] px-3.5 py-2.5 text-xs text-[#be123c] flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#64748b]">
                    <Lock className="w-3.5 h-3.5 text-[#059669]" />
                    <span>
                      {previewPlan.isTrial
                        ? "Instant ₹0 activation"
                        : "Secured by Razorpay · HMAC-SHA256 verified"}
                    </span>
                  </span>

                  <div className="flex items-center gap-2.5 ml-auto">
                    <button
                      type="button"
                      suppressHydrationWarning
                      disabled={checkoutBusy}
                      onClick={() => setPreviewState(null)}
                      className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-semibold text-[#0f172a] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>

                    {previewPlan.isTrial ? (
                      <button
                        type="button"
                        suppressHydrationWarning
                        data-testid="activate-trial-btn"
                        disabled={checkoutBusy}
                        onClick={handleActivateFreeTrial}
                        className="px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-xs font-semibold text-white disabled:opacity-50 inline-flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        {checkoutBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ShieldCheck className="w-4 h-4" />
                        )}
                        <span>Activate Free Trial (₹0)</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        suppressHydrationWarning
                        data-testid="razorpay-pay-btn"
                        disabled={checkoutBusy}
                        onClick={handleRazorpayCheckout}
                        className="px-5 py-2.5 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white disabled:opacity-50 inline-flex items-center gap-2 shadow-[0_10px_22px_-6px_rgba(124,58,237,0.45)] transition-colors cursor-pointer"
                      >
                        {checkoutBusy ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CreditCard className="w-4 h-4" />
                        )}
                        <span>Pay {formatInr(finalPayableInr)} with Razorpay</span>
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
