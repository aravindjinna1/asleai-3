"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Mic,
  RefreshCw,
  Save,
  ScanText,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  User,
  UserPlus
} from "lucide-react";
import { isStrictAdminEmail } from "@/shared/admin";
import { ANSWER_STYLES } from "@/shared/interview-helpers";
import {
  formatListenDuration,
  type UserProfileDashboardPayload
} from "@/shared/profile";
import type { AnswerStyleId, TemplateSettings } from "@/shared/types";
import { formatCountdownClock } from "@/shared/usage-timer";
import { authFetch, clearAuthStorage, fetchAuthMe } from "../lib/api-client";
import { apiUrl } from "../lib/backend-url";
import { BillingHistoryTable } from "./BillingHistoryTable";
import { UsageAnalyticsCharts } from "./UsageAnalyticsCharts";

type ProfileTab = "plan" | "billing" | "customizations" | "account";

function formatDisplayDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatDisplayDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function formatPlanAmount(amountInr: number, amountUsd?: number): string {
  const inr = Number(amountInr || 0);
  if (inr <= 0 && Number(amountUsd || 0) <= 0) return "₹0 (Free)";
  const inrFormatted = inr.toLocaleString("en-IN", {
    minimumFractionDigits: inr % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  });
  return Number(amountUsd || 0) > 0
    ? `₹${inrFormatted} ($${Number(amountUsd).toFixed(0)})`
    : `₹${inrFormatted}`;
}

export function ProfileView() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<ProfileTab>("plan");
  const [profile, setProfile] = useState<UserProfileDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Account tab state
  const [fullNameInput, setFullNameInput] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Subscription auto-renew state
  const [togglingAutoRenew, setTogglingAutoRenew] = useState(false);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<string | null>(null);

  // Customizations tab state
  const [templateDraft, setTemplateDraft] = useState<TemplateSettings | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const authState = await fetchAuthMe();
      if (!authState.authenticated || !authState.user) {
        setUnauthenticated(true);
        setProfile(null);
        setLoading(false);
        return;
      }

      const res = await authFetch("/api/profile", { cache: "no-store" });
      if (res.status === 401) {
        setUnauthenticated(true);
        setProfile(null);
        setLoading(false);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        profile?: UserProfileDashboardPayload;
        error?: string;
      };
      if (!res.ok || !data.profile) {
        throw new Error(data.error || "Unable to load your profile.");
      }
      setUnauthenticated(false);
      setProfile(data.profile);
      setFullNameInput(data.profile.user.fullName || "");
      setTemplateDraft(data.profile.templateSettings);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  async function handleLogout() {
    await fetch(apiUrl("/api/auth/logout"), { method: "POST", credentials: "include" }).catch(() => {});
    clearAuthStorage();
    queryClient.setQueryData(["auth-me"], { authenticated: false, user: null });
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== "auth-me" });
    router.push("/auth?mode=login");
  }

  async function handleSaveDisplayName(e: FormEvent) {
    e.preventDefault();
    if (!fullNameInput.trim()) return;
    setSavingName(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/profile/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: fullNameInput.trim() })
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not update display name.");
      }
      setBanner({ type: "ok", text: data.message || "Display name updated." });
      await loadProfile();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Could not update display name."
      });
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setBanner({ type: "err", text: "New password and confirmation do not match." });
      return;
    }
    setSavingPassword(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currentPassword || "",
          newPassword,
          confirmPassword
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Unable to update password.");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setBanner({ type: "ok", text: data.message || "Password updated." });
      await loadProfile();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to update password."
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleToggleAutoRenew() {
    if (!profile?.subscription) return;
    const nextValue = !profile.subscription.autoRenew;
    setTogglingAutoRenew(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/profile/subscription", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ autoRenew: nextValue })
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Unable to update auto-renewal.");
      }
      setBanner({ type: "ok", text: data.message || "Subscription renewal updated." });
      await loadProfile();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to update auto-renewal."
      });
    } finally {
      setTogglingAutoRenew(false);
    }
  }

  async function handleDownloadInvoice(paymentId: string, invoiceNumber: string) {
    setDownloadingInvoiceId(paymentId);
    setBanner(null);
    try {
      const res = await authFetch(`/api/profile/payments/${encodeURIComponent(paymentId)}/invoice`);
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || "Invoice download failed.");
      }
      const html = await res.text();
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = `${invoiceNumber || "quickround-invoice"}.html`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Unable to download invoice."
      });
    } finally {
      setDownloadingInvoiceId(null);
    }
  }

  async function handleSaveCustomizations(e: FormEvent) {
    e.preventDefault();
    if (!templateDraft) return;
    setSavingTemplate(true);
    setBanner(null);
    try {
      const res = await authFetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateSettings: templateDraft })
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Could not save customizations.");
      }
      setBanner({
        type: "ok",
        text: data.message || "Your interview profile and workspace preferences have been saved."
      });
      await loadProfile();
    } catch (err) {
      setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Could not save customizations."
      });
    } finally {
      setSavingTemplate(false);
    }
  }

  const topHeader = (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 overflow-hidden">
          <Link
            href="/"
            className="font-landing-sans text-base font-extrabold tracking-tight text-slate-900 hover:text-violet-700 transition-colors whitespace-nowrap shrink-0"
          >
            Quick Round AI
          </Link>
          <span className="hidden md:inline text-slate-300 shrink-0">/</span>
          <span className="hidden md:inline text-sm font-medium text-slate-600 truncate">
            Account &amp; Plan Profile
          </span>
        </div>

        <nav className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Link
            href="/"
            className="hidden sm:inline-flex items-center px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Home
          </Link>
          <Link
            href="/#pricing"
            className="hidden sm:inline-flex items-center px-3 py-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            Pricing
          </Link>
          {profile?.user?.isAdmin && isStrictAdminEmail(profile.user.email) && (
            <Link
              href="/admin"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-semibold text-violet-700 hover:bg-violet-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Shield className="w-4 h-4 shrink-0" />
              <span>Admin</span>
            </Link>
          )}
          <Link
            href={unauthenticated ? "/auth?mode=login" : "/workspace"}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-900 hover:bg-violet-700 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <span>{unauthenticated ? "Sign In" : "Open Workspace"}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </Link>
        </nav>
      </div>
    </header>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] text-slate-900">
        {topHeader}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-md mx-auto">
            <RefreshCw className="w-6 h-6 text-violet-600 animate-spin mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-800">Loading your plan &amp; profile</p>
            <p className="text-xs text-slate-500 mt-1">
              Syncing active subscription, usage quotas, and preferences from MongoDB.
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="min-h-screen bg-[#f8fafc] text-slate-900">
        {topHeader}
        <main className="max-w-3xl mx-auto px-4 sm:px-6 py-14">
          <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-10">
            <div className="w-12 h-12 rounded-xl bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-700 mb-5">
              <User className="w-6 h-6" />
            </div>
            <h1 className="font-landing-sans text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Your Plan, Usage &amp; Account Profile
            </h1>
            <p className="text-sm sm:text-base text-slate-600 mt-2.5 leading-relaxed max-w-2xl">
              Sign in or create an account to view your active Quick Round AI plan, activation and expiry
              dates, remaining days, audio &amp; OCR usage, billing invoices, and saved customizations.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-slate-100 pt-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Plan Tracking</p>
                <p className="text-sm font-medium text-slate-800 mt-1">
                  Active tier, activation date &amp; days remaining
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Live Usage</p>
                <p className="text-sm font-medium text-slate-800 mt-1">
                  Audio listen hours, OCR captures &amp; chat history
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Customizations</p>
                <p className="text-sm font-medium text-slate-800 mt-1">
                  Resume/JD context, interview mode &amp; workspace preferences
                </p>
              </div>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/auth?mode=login"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-slate-900 hover:bg-violet-700 text-white transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>Sign In to Profile</span>
              </Link>
              <Link
                href="/auth?mode=register"
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 transition-colors"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>Create Account</span>
              </Link>
              <Link
                href="/#pricing"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-violet-700 hover:text-violet-900"
              >
                <span>Compare Plans</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="min-h-screen bg-[#f8fafc] text-slate-900">
        {topHeader}
        <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
          <div className="bg-white border border-rose-200 rounded-xl p-8 text-center">
            <AlertCircle className="w-8 h-8 text-rose-600 mx-auto mb-3" />
            <h1 className="text-lg font-bold text-slate-900">Unable to load profile</h1>
            <p className="text-sm text-slate-600 mt-1">{loadError || "Unknown error occurred."}</p>
            <button
              type="button"
              onClick={() => void loadProfile()}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-slate-900 text-white hover:bg-violet-700 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        </main>
      </div>
    );
  }

  const { user, subscription, subscriptionWindow, activePlan, allPlans, usage, quotas, usageTimer, payments, productConfig } =
    profile;
  const isStrictAdmin = Boolean(user.isAdmin && isStrictAdminEmail(user.email));
  const planDisplayName =
    activePlan?.name || subscription?.planName || "No Active Plan";
  const isPlanActive = subscriptionWindow.isActive;
  const isTrialing = subscription?.status === "trialing" && isPlanActive;
  const isExpiredPlan = subscriptionWindow.hasPlan && subscriptionWindow.isExpired;

  const navItems: Array<{ id: ProfileTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: "plan", label: "Plan & Usage", icon: LayoutDashboard },
    { id: "billing", label: "Billing & Invoices", icon: CreditCard },
    { id: "customizations", label: "Customizations", icon: Sliders },
    { id: "account", label: "Account & Security", icon: Shield }
  ];

  const capabilityRows = [
    {
      label: "Live Audio Interview Listening",
      enabled: productConfig.features.audioListenEnabled,
      note:
        quotas.listenHours.limit > 0
          ? quotas.listenHours.limit < 1
            ? `${Math.max(1, Math.round(quotas.listenHours.limit * 60))} min included in trial`
            : `${quotas.listenHours.limit} hrs included per billing cycle`
          : "Included on active paid & trial plans"
    },
    {
      label: "Outside Mic Voice Capture",
      enabled: productConfig.features.outsideMicEnabled,
      note: "Supports secondary & external microphone capture modes"
    },
    {
      label: "Stealth Screen OCR & Region Capture",
      enabled: productConfig.features.screenOcrEnabled,
      note:
        quotas.ocrReads.limit > 0
          ? `${quotas.ocrReads.limit} OCR scans included per cycle`
          : `Free daily allowance: ${productConfig.limits.freeDailyOcrLimit} OCR scans`
    },
    {
      label: "Desktop & Live Workspace Streaming",
      enabled: productConfig.features.browserBridgeEnabled,
      note: `Up to ${productConfig.limits.maxChatsPerUser} saved chats · ${productConfig.limits.maxAttachmentsPerMessage} files/message`
    },
    {
      label: "Google OAuth & Cloud History Sync",
      enabled: productConfig.features.googleOAuthEnabled,
      note: "Cross-session cloud sync for chats, bookmarks & interview templates"
    },
    {
      label: "AI Landing Assistant & Beta Previews",
      enabled: productConfig.features.homeAssistantEnabled,
      note:
        productConfig.enabledGlobalBetaFeatures.length > 0
          ? `${productConfig.enabledGlobalBetaFeatures.length} beta capabilities active`
          : "Built-in Quick Round AI engine & real-time interview coaching"
    }
  ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {topHeader}

      {productConfig.announcement?.enabled && productConfig.announcement.text && (
        <div
          className={`px-4 py-2 text-center text-xs font-medium border-b ${
            productConfig.announcement.tone === "warning"
              ? "bg-amber-50 text-amber-900 border-amber-200"
              : productConfig.announcement.tone === "promo"
                ? "bg-violet-50 text-violet-900 border-violet-200"
                : "bg-slate-900 text-slate-100 border-slate-800"
          }`}
        >
          {productConfig.announcement.text}
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* User Summary Header */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-base shrink-0">
              {(user.fullName || user.email || "U").slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h1 className="font-landing-sans text-xl sm:text-2xl font-bold text-slate-900 truncate">
                {user.fullName || "Quick Round User"}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 truncate">
                {user.email} · {user.authProvider === "google" ? "Google Sign-In" : "Email Account"} ·{" "}
                <span className="font-medium text-slate-900">{planDisplayName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadProfile()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <Link
              href="/#pricing"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isPlanActive ? "Upgrade / Switch Plan" : "Activate a Plan"}</span>
            </Link>
          </div>
        </div>

        {banner && (
          <div
            role="status"
            className={`mb-6 rounded-xl border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
              banner.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {banner.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              )}
              <span className="truncate">{banner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-medium underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Mobile Tabs */}
        <div className="lg:hidden mb-6 flex items-center gap-2 overflow-x-auto pb-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  selected
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6 items-start">
          {/* Desktop 240px Left Sidebar */}
          <aside className="hidden lg:block bg-white border border-slate-200 rounded-xl p-2 sticky top-24">
            <nav aria-label="Profile sections" className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const selected = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`profile-tab-${item.id}`}
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-left transition-colors cursor-pointer ${
                      selected
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-4 pt-3 border-t border-slate-100 px-3 pb-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Current Status
              </p>
              <p className="text-xs font-semibold text-slate-800 mt-1">{planDisplayName}</p>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                {isPlanActive
                  ? `${subscriptionWindow.daysRemaining}d remaining`
                  : isExpiredPlan
                    ? "Expired"
                    : "Not activated"}
              </p>
              {usageTimer && (
                <p className="text-xs font-semibold text-violet-700 mt-1 font-mono tabular-nums">
                  {formatCountdownClock(usageTimer.remainingSeconds)} session left
                </p>
              )}
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="space-y-6 min-w-0">
            {activeTab === "plan" && (
              <>
                {/* Active Subscription Card */}
                <section
                  data-testid="profile-plan-section"
                  className="bg-white border border-slate-200 rounded-xl p-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <Calendar className="w-3.5 h-3.5 text-violet-600" />
                        <span>Active Subscription &amp; Validity</span>
                      </div>
                      <h2 className="font-landing-sans text-xl sm:text-2xl font-bold text-slate-900 mt-1.5">
                        {planDisplayName}
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        {activePlan?.tagline ||
                          (subscription
                            ? `${subscription.billingCycle === "yearly" ? "Yearly" : "Monthly"} subscription`
                            : "Choose a free trial or paid plan on the Pricing section to unlock live audio & OCR quotas.")}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 text-sm font-semibold shrink-0">
                      {isPlanActive ? (
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${
                            isTrialing
                              ? "bg-violet-50 border-violet-200 text-violet-800"
                              : "bg-emerald-50 border-emerald-200 text-emerald-800"
                          }`}
                        >
                          {isTrialing ? (
                            <Clock className="w-4 h-4 shrink-0" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                          )}
                          <span>{isTrialing ? "Trial Active" : "Plan Active"}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-amber-50 border-amber-200 text-amber-800">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{isExpiredPlan ? "Plan Expired" : "No Active Plan"}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Key Date & Remaining Days Strip */}
                  <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 pt-5 border-t border-slate-100">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Activated Date</p>
                      <p
                        data-testid="plan-activated-date"
                        className="text-sm font-semibold text-slate-900 mt-1 font-mono tabular-nums"
                      >
                        {formatDisplayDate(subscriptionWindow.activatedAt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        {subscription?.autoRenew ? "Next Renewal / Expiry" : "Valid Until"}
                      </p>
                      <p
                        data-testid="plan-expiry-date"
                        className="text-sm font-semibold text-slate-900 mt-1 font-mono tabular-nums"
                      >
                        {formatDisplayDate(subscriptionWindow.expiresAt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Days Remaining</p>
                      <p
                        data-testid="plan-days-remaining"
                        className="text-sm font-bold text-violet-700 mt-1 font-mono tabular-nums"
                      >
                        {subscriptionWindow.hasPlan
                          ? `${subscriptionWindow.daysRemaining} of ${subscriptionWindow.totalDays} days`
                          : "0 days"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Billing Cycle &amp; Rate</p>
                      <p className="text-sm font-semibold text-slate-900 mt-1 font-mono tabular-nums">
                        {subscription
                          ? `${subscription.billingCycle === "yearly" ? "Yearly" : "Monthly"} · ${formatPlanAmount(
                              subscription.amountInr,
                              subscription.amountUsd
                            )}`
                          : "—"}
                      </p>
                    </div>
                  </div>

                  {subscriptionWindow.hasPlan && (
                    <div className="mt-5">
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5 font-mono tabular-nums">
                        <span>Cycle elapsed: {subscriptionWindow.daysUsed} days</span>
                        <span>{subscriptionWindow.progressPercent}% of billing period used</span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isPlanActive ? "bg-violet-600" : "bg-amber-500"
                          }`}
                          style={{ width: `${subscriptionWindow.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {!isPlanActive && (
                    <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-600">
                        {isExpiredPlan
                          ? "Your previous billing period has ended. Renew or switch plans to continue uninterrupted audio & OCR access."
                          : "You have not activated a trial or paid plan yet."}
                      </p>
                      <Link
                        href="/#pricing"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-violet-700 text-white transition-colors"
                      >
                        <span>View Plans &amp; Pricing</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </section>

                {/* Usage Quotas & Live Consumption */}
                <section
                  data-testid="profile-usage-section"
                  className="bg-white border border-slate-200 rounded-xl p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                    <div>
                      <h3 className="font-landing-sans text-base font-bold text-slate-900">
                        Usage &amp; Plan Quotas
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Real consumption tracked from your Quick Round AI workspace sessions
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      Last activity: {formatDisplayDateTime(usage.lastActivityAt)}
                    </span>
                  </div>

                  {usageTimer && (
                    <div
                      data-testid="profile-usage-timer-card"
                      className="mb-6 p-4 rounded-xl bg-gradient-to-r from-violet-50/90 via-slate-50 to-emerald-50/70 border border-violet-200/80"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-violet-600 text-white flex items-center justify-center shrink-0">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">
                                {usageTimer.planName} Workspace Timer Remaining
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide ${
                                  usageTimer.isExpired
                                    ? "bg-rose-100 text-rose-800"
                                    : usageTimer.isPaused
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-emerald-100 text-emerald-800"
                                }`}
                              >
                                {usageTimer.isExpired
                                  ? "Limit Reached"
                                  : usageTimer.isPaused
                                    ? "Paused"
                                    : "Ready / Active"}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {usageTimer.tier === "free"
                                ? `${usageTimer.pausesRemaining} of ${usageTimer.maxPauses} manual pauses remaining · starts on 1st AI question`
                                : "Starts on your 1st AI question and pauses automatically when you leave the workspace."}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p
                            data-testid="profile-remaining-timer"
                            className={`text-lg font-extrabold font-mono tabular-nums ${
                              usageTimer.isExpired ? "text-rose-700" : "text-slate-900"
                            }`}
                          >
                            {formatCountdownClock(usageTimer.remainingSeconds)} remaining
                          </p>
                          <p className="text-xs text-slate-500 font-mono tabular-nums">
                            {formatListenDuration(usageTimer.usedSeconds)} used of{" "}
                            {formatCountdownClock(usageTimer.totalSeconds)}
                          </p>
                        </div>
                      </div>

                      <div className="w-full h-2 bg-white/90 border border-slate-200/70 rounded-full overflow-hidden mt-3">
                        <div
                          className={`h-full rounded-full transition-all ${
                            usageTimer.isExpired ? "bg-rose-600" : "bg-violet-600"
                          }`}
                          style={{
                            width: `${
                              usageTimer.totalSeconds > 0
                                ? Math.max(
                                    0,
                                    Math.min(
                                      100,
                                      Math.round((usageTimer.remainingSeconds / usageTimer.totalSeconds) * 100)
                                    )
                                  )
                                : 0
                            }%`
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Audio Listen Usage */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <Mic className="w-4 h-4 text-violet-600 shrink-0" />
                          <span>Audio Interview Listening</span>
                        </div>
                        <span
                          data-testid="usage-listen-value"
                          className="text-xs font-semibold text-slate-700 font-mono tabular-nums"
                        >
                          {formatListenDuration(usage.listenSecondsUsed)} /{" "}
                          {quotas.listenHours.limit > 0
                            ? formatListenDuration(Math.round(quotas.listenHours.limit * 3600))
                            : "0h limit"}
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden mt-3">
                        <div
                          className={`h-full rounded-full ${
                            quotas.listenHours.isOverLimit ? "bg-rose-600" : "bg-violet-600"
                          }`}
                          style={{ width: `${quotas.listenHours.percentUsed}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                        <span>{formatListenDuration(usage.listenSecondsUsed)} recorded</span>
                        <span>
                          {quotas.listenHours.limit > 0
                            ? `${formatListenDuration(
                                Math.max(
                                  0,
                                  Math.round(quotas.listenHours.limit * 3600) - usage.listenSecondsUsed
                                )
                              )} remaining`
                            : activePlan?.listenQuota || "No active quota"}
                        </span>
                      </div>
                    </div>

                    {/* Screen OCR Usage */}
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <ScanText className="w-4 h-4 text-sky-600 shrink-0" />
                          <span>Screen OCR Captures</span>
                        </div>
                        <span
                          data-testid="usage-ocr-value"
                          className="text-xs font-semibold text-slate-700 font-mono tabular-nums"
                        >
                          {usage.ocrReadsUsed} / {quotas.ocrReads.limit} scans
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden mt-3">
                        <div
                          className={`h-full rounded-full ${
                            quotas.ocrReads.isOverLimit ? "bg-rose-600" : "bg-sky-600"
                          }`}
                          style={{ width: `${quotas.ocrReads.percentUsed}%` }}
                        />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                        <span>{usage.ocrReadsUsed} captures processed</span>
                        <span>
                          {quotas.ocrReads.limit > 0
                            ? `${quotas.ocrReads.remaining} captures remaining`
                            : activePlan?.ocrQuota || "No active quota"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Activity Counters & Provider Breakdown */}
                  <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Workspace Sessions</p>
                        <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                          {usage.totalChats} chats · {usage.audioTranscriptionsCount} transcripts
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                        <Bookmark className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Saved Bookmarks</p>
                        <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                          {usage.totalBookmarks} Q&amp;A items
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500">AI Assistant Responses</p>
                        <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                          {profile.usageAnalytics.totals.totalMessages.toLocaleString("en-IN")} messages
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Recharts Usage Analytics Dashboard */}
                <UsageAnalyticsCharts analytics={profile.usageAnalytics} scope="personal" />

                {/* What You Can Do On Your Plan */}
                <section className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
                    <div>
                      <h3 className="font-landing-sans text-base font-bold text-slate-900">
                        What You Can Do On {activePlan ? activePlan.name : "Your Account"}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Included plan entitlements and live platform capabilities
                      </p>
                    </div>
                    {allPlans.length > 0 && (
                      <Link
                        href="/#pricing"
                        className="text-xs font-semibold text-violet-700 hover:underline whitespace-nowrap"
                      >
                        Compare all {allPlans.length} plans
                      </Link>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                        Plan Entitlements
                      </p>
                      {activePlan?.features?.length ? (
                        <ul className="space-y-2.5">
                          <li className="flex items-start gap-2 text-sm text-slate-800">
                            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{activePlan.listenQuota}</span>
                          </li>
                          <li className="flex items-start gap-2 text-sm text-slate-800">
                            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{activePlan.ocrQuota}</span>
                          </li>
                          {activePlan.features.map((feat, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-sm text-slate-700">
                              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-sm text-slate-600 space-y-2">
                          <p>
                            Activate the Free Trial or a paid Pro / Premium plan to unlock full audio
                            listen hours, stealth OCR scans, and uninterrupted live AI interview coaching.
                          </p>
                          <Link
                            href="/#pricing"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:underline"
                          >
                            <span>Explore plans</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      )}
                    </div>

                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                        Supported Platform Capabilities
                      </p>
                      <ul className="space-y-2.5">
                        {capabilityRows.map((cap) => (
                          <li key={cap.label} className="flex items-start gap-2.5">
                            {cap.enabled ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p className="text-sm font-medium text-slate-800">
                                {cap.label}
                                {!cap.enabled && (
                                  <span className="ml-2 text-xs font-normal text-slate-500">
                                    (Currently paused by admin)
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-slate-500">{cap.note}</p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>

                {/* Billing History Table on Main Profile Dashboard */}
                <BillingHistoryTable
                  payments={payments}
                  downloadingInvoiceId={downloadingInvoiceId}
                  onDownloadInvoice={handleDownloadInvoice}
                  onOpenBillingControls={() => setActiveTab("billing")}
                  testId="profile-dashboard-billing-history"
                />
              </>
            )}

            {activeTab === "billing" && (
              <>
                {/* Renewal Preference */}
                <section className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                      <h2 className="font-landing-sans text-lg font-bold text-slate-900">
                        Subscription Renewal &amp; Plan Control
                      </h2>
                      <p className="text-xs text-slate-500 mt-1">
                        {subscription
                          ? `Current plan: ${subscription.planName} · Valid until ${formatDisplayDate(
                              subscription.currentPeriodEnd
                            )}`
                          : "No active subscription linked to your account yet."}
                      </p>
                    </div>
                    {subscription ? (
                      <button
                        type="button"
                        disabled={togglingAutoRenew}
                        onClick={handleToggleAutoRenew}
                        className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-60 ${
                          subscription.autoRenew
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                            : "bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        <span>
                          {togglingAutoRenew
                            ? "Updating..."
                            : subscription.autoRenew
                              ? "Auto-Renew: On (Click to Pause)"
                              : "Auto-Renew: Off (Click to Enable)"}
                        </span>
                      </button>
                    ) : (
                      <Link
                        href="/#pricing"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-violet-700 text-white"
                      >
                        <span>Choose a Plan</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </section>

                {/* Billing History Table */}
                <BillingHistoryTable
                  payments={payments}
                  downloadingInvoiceId={downloadingInvoiceId}
                  onDownloadInvoice={handleDownloadInvoice}
                  testId="profile-billing-section"
                />
              </>
            )}

            {activeTab === "customizations" && templateDraft && (
              <>
                {/* Interview Context & Workspace Preferences */}
                <form
                  onSubmit={handleSaveCustomizations}
                  data-testid="profile-customizations-form"
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="font-landing-sans text-lg font-bold text-slate-900">
                        Interview Profile &amp; Workspace Customizations
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Synced to MongoDB and applied automatically inside Live Workspace sessions
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={savingTemplate}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-violet-700 text-white transition-colors cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingTemplate ? "Saving..." : "Save Customizations"}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Target Role
                      </label>
                      <input
                        type="text"
                        value={templateDraft.role}
                        onChange={(e) =>
                          setTemplateDraft((prev) => (prev ? { ...prev, role: e.target.value } : prev))
                        }
                        placeholder="e.g. Senior Full-Stack Engineer"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Experience Level
                      </label>
                      <input
                        type="text"
                        value={templateDraft.experience}
                        onChange={(e) =>
                          setTemplateDraft((prev) =>
                            prev ? { ...prev, experience: e.target.value } : prev
                          )
                        }
                        placeholder="e.g. 4 years (React, Node.js, AWS)"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Target Company
                      </label>
                      <input
                        type="text"
                        value={templateDraft.companyName}
                        onChange={(e) =>
                          setTemplateDraft((prev) =>
                            prev ? { ...prev, companyName: e.target.value } : prev
                          )
                        }
                        placeholder="e.g. Razorpay, Stripe, Google"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Primary Tech Stack
                      </label>
                      <input
                        type="text"
                        value={templateDraft.techStack}
                        onChange={(e) =>
                          setTemplateDraft((prev) =>
                            prev ? { ...prev, techStack: e.target.value } : prev
                          )
                        }
                        placeholder="e.g. TypeScript, Next.js, MongoDB, Redis"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Default Answer Style Preset
                      </label>
                      <select
                        value={templateDraft.answerStyle}
                        onChange={(e) =>
                          setTemplateDraft((prev) =>
                            prev
                              ? { ...prev, answerStyle: e.target.value as AnswerStyleId }
                              : prev
                          )
                        }
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      >
                        {Object.values(ANSWER_STYLES).map((style) => (
                          <option key={style.id} value={style.id}>
                            {style.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Key Highlights &amp; Achievements
                      </label>
                      <input
                        type="text"
                        value={templateDraft.keyDetails}
                        onChange={(e) =>
                          setTemplateDraft((prev) =>
                            prev ? { ...prev, keyDetails: e.target.value } : prev
                          )
                        }
                        placeholder="Short achievements or project highlights to weave into answers"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Resume Summary / Context
                      </label>
                      <textarea
                        rows={4}
                        value={templateDraft.resumeText}
                        onChange={(e) =>
                          setTemplateDraft((prev) =>
                            prev ? { ...prev, resumeText: e.target.value } : prev
                          )
                        }
                        placeholder="Paste key bullet points from your resume..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Target Job Description (JD)
                      </label>
                      <textarea
                        rows={4}
                        value={templateDraft.jobDescription}
                        onChange={(e) =>
                          setTemplateDraft((prev) =>
                            prev ? { ...prev, jobDescription: e.target.value } : prev
                          )
                        }
                        placeholder="Paste requirements from the job posting..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Custom Answer Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={templateDraft.customTemplate}
                      onChange={(e) =>
                        setTemplateDraft((prev) =>
                          prev ? { ...prev, customTemplate: e.target.value } : prev
                        )
                      }
                      placeholder="Custom system instructions applied to responses..."
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                    />
                  </div>

                  {/* Workspace Behavior Toggles */}
                  <div className="pt-4 border-t border-slate-100">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                      Workspace Behavior Toggles
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(
                        [
                          {
                            key: "interviewMode",
                            label: "Interview Answer Formatting",
                            hint: "Use structured spoken interview style"
                          },
                          {
                            key: "autoSendOnSilence",
                            label: "Auto-Send on Speech Pause",
                            hint: "Automatically submit question after interviewer pauses"
                          },
                          {
                            key: "contextWindowEnabled",
                            label: "Conversation Context Window",
                            hint: "Carry recent follow-up exchanges into answers"
                          },
                          {
                            key: "teleprompterMode",
                            label: "Teleprompter Bold Anchors",
                            hint: "Emphasize 2-second scannable anchor phrases"
                          },
                          {
                            key: "autoFallbackEnabled",
                            label: "Smart Continuity Recovery",
                            hint: "Automatically retry answer streaming if a connection stalls"
                          },
                          {
                            key: "regionSelectBeforeOcr",
                            label: "Crop Region Before OCR",
                            hint: "Let me select a screen box before capturing"
                          },
                          {
                            key: "compactMode",
                            label: "Compact Workspace UI",
                            hint: "Tighter chat spacing for split-screen setups"
                          }
                        ] as const
                      ).map((toggle) => (
                        <label
                          key={toggle.key}
                          className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(templateDraft[toggle.key])}
                            onChange={(e) =>
                              setTemplateDraft((prev) =>
                                prev ? { ...prev, [toggle.key]: e.target.checked } : prev
                              )
                            }
                            className="mt-1 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                          />
                          <div>
                            <p className="text-sm font-medium text-slate-800">{toggle.label}</p>
                            <p className="text-xs text-slate-500">{toggle.hint}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                </form>
              </>
            )}

            {activeTab === "account" && (
              <>
                {/* Account Details & Name Update */}
                <section
                  data-testid="profile-account-section"
                  className="bg-white border border-slate-200 rounded-xl p-6"
                >
                  <h2 className="font-landing-sans text-lg font-bold text-slate-900">
                    Account Information
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Manage your identity, sign-in method, and session access
                  </p>

                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-5 border-b border-slate-100">
                    <div>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email Address</span>
                      </p>
                      <p className="text-sm font-medium text-slate-900 mt-1 truncate">
                        {user.email}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Sign-In Method</p>
                      <p className="text-sm font-medium text-slate-900 mt-1">
                        {user.authProvider === "google" ? "Google OAuth" : "Email & Password"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Account Created</p>
                      <p className="text-sm font-medium text-slate-900 mt-1 font-mono tabular-nums">
                        {formatDisplayDate(user.createdAt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Last Login</p>
                      <p className="text-sm font-medium text-slate-900 mt-1 font-mono tabular-nums">
                        {formatDisplayDateTime(user.lastLoginAt)}
                      </p>
                    </div>
                  </div>

                  <form
                    onSubmit={handleSaveDisplayName}
                    className="mt-5 flex flex-col sm:flex-row sm:items-end gap-3"
                  >
                    <div className="flex-1 max-w-md">
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Display Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={fullNameInput}
                        onChange={(e) => setFullNameInput(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingName}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-slate-900 hover:bg-violet-700 text-white transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingName ? "Saving..." : "Update Name"}</span>
                    </button>
                  </form>
                </section>

                {/* Password Management */}
                <section className="bg-white border border-slate-200 rounded-xl p-6">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-violet-600" />
                    <h3 className="font-landing-sans text-base font-bold text-slate-900">
                      {user.hasPassword ? "Change Password" : "Set Account Password"}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {user.hasPassword
                      ? "Verify your current password to set a new Argon2id-encrypted password."
                      : "Your account currently uses Google OAuth. Set an optional password for email sign-in too."}
                  </p>

                  <form
                    onSubmit={handleChangePassword}
                    className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl"
                  >
                    {user.hasPassword && (
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Current Password
                        </label>
                        <input
                          type="password"
                          required
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Confirm Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        maxLength={128}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-violet-700 text-white transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>
                          {savingPassword
                            ? "Updating Password..."
                            : user.hasPassword
                              ? "Update Password"
                              : "Set Password"}
                        </span>
                      </button>
                    </div>
                  </form>
                </section>

                {/* Session & Admin Access */}
                <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h3 className="font-landing-sans text-base font-bold text-slate-900">
                      Session &amp; Access Controls
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Email verification: {user.emailVerified ? "Verified" : "Pending"} · Account
                      status: {user.status || "active"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {isStrictAdmin && (
                      <Link
                        href="/admin"
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 transition-colors"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Open Admin Dashboard</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      data-testid="profile-signout-btn"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out of Quick Round AI</span>
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
