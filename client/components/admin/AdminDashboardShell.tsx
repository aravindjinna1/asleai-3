"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CreditCard,
  DownloadCloud,
  LayoutDashboard,
  Lock,
  Menu,
  MessageSquareQuote,
  Repeat,
  ShieldCheck,
  Sliders,
  Tags,
  Users,
  X
} from "lucide-react";
import { isStrictAdminEmail, SUPER_ADMIN_EMAIL } from "@/shared/admin";
import type { PublicUser } from "@/shared/types";
import { fetchAuthMe } from "../../lib/api-client";
import { BrandLogo } from "../BrandLogo";
import { AdminConfigTab } from "./AdminConfigTab";
import { AdminDesktopUpdatesTab } from "./AdminDesktopUpdatesTab";
import { AdminOverviewTab } from "./AdminOverviewTab";
import { AdminPaymentsTab } from "./AdminPaymentsTab";
import { AdminPricingTab } from "./AdminPricingTab";
import { AdminReviewsTab } from "./AdminReviewsTab";
import { AdminSecurityTab } from "./AdminSecurityTab";
import { AdminSubscriptionsTab } from "./AdminSubscriptionsTab";
import { AdminUsersTab } from "./AdminUsersTab";

type AdminTabId =
  | "overview"
  | "users"
  | "reviews"
  | "pricing"
  | "subscriptions"
  | "payments"
  | "config"
  | "desktop"
  | "security";

const NAV_ITEMS: { id: AdminTabId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
  { id: "users", label: "User Management", icon: Users },
  { id: "reviews", label: "User Reviews", icon: MessageSquareQuote },
  { id: "pricing", label: "Pricing & Plans", icon: Tags },
  { id: "subscriptions", label: "Subscription Management", icon: Repeat },
  { id: "payments", label: "Payment Management", icon: CreditCard },
  { id: "config", label: "Product Settings", icon: Sliders },
  { id: "desktop", label: "Desktop App Updates", icon: DownloadCloud },
  { id: "security", label: "Admin Security", icon: ShieldCheck }
];

export function AdminDashboardShell() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTabId>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "success" | "error" } | null>(null);

  useEffect(() => {
    let active = true;
    fetchAuthMe()
      .then((res) => {
        if (!active) return;
        setUser(res.authenticated ? res.user : null);
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const showToast = useCallback((text: string, tone: "success" | "error" = "success") => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        Verifying administrator access...
      </div>
    );
  }

  const authorized = Boolean(user && user.isAdmin && isStrictAdminEmail(user.email));

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-7 text-center space-y-4">
          <Lock className="w-8 h-8 text-slate-700 mx-auto" />
          <h1 className="text-lg font-semibold text-slate-900">Administrator Sign-In Required</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Sign in with the designated administrator account (<span className="font-mono">{SUPER_ADMIN_EMAIL}</span>) to access Quick Round AI Admin Console.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <Link
              href="/auth?mode=login"
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white"
            >
              Sign In
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-7 text-center space-y-4">
          <Lock className="w-8 h-8 text-rose-600 mx-auto" />
          <h1 className="text-lg font-semibold text-slate-900">Access Restricted (403)</h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Signed in as <span className="font-mono font-semibold text-slate-900">{user.email}</span>. Admin Dashboard access is strictly locked to <span className="font-mono">{SUPER_ADMIN_EMAIL}</span> only.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <Link
              href="/workspace"
              className="px-4 py-2 rounded-lg bg-slate-900 text-xs font-semibold text-white"
            >
              Return to Workspace
            </Link>
            <Link
              href="/"
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
            >
              Overview
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop 256px Left Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 flex-col justify-between">
        <div>
          <div className="h-14 px-5 border-b border-slate-200 flex items-center gap-2.5">
            <BrandLogo size={22} variant="badge" />
            <span className="font-bold text-sm tracking-tight text-slate-900">
              Quick Round AI · Admin
            </span>
          </div>
          <nav aria-label="Admin sections" className="p-3 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          <div>
            <div className="text-[11px] text-slate-400 uppercase tracking-wider font-semibold">
              Verified Sole Admin
            </div>
            <div className="font-mono text-slate-800 truncate mt-0.5">{user.email}</div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Link
              href="/workspace"
              className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Workspace</span>
            </Link>
            <Link
              href="/#pricing"
              className="text-indigo-600 hover:text-indigo-700 font-medium"
            >
              View Live Pricing Page →
            </Link>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full border-r border-slate-200 flex flex-col justify-between">
            <div>
              <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900">Admin Console</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close admin menu"
                  className="p-1.5 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="p-3 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                        activeTab === item.id
                          ? "bg-slate-900 text-white"
                          : "text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="p-4 border-t border-slate-200 text-xs">
              <div className="font-mono text-slate-700 truncate">{user.email}</div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs text-slate-500 truncate">
              <span className="text-slate-400">Quick Round AI / Admin / </span>
              <span className="font-semibold text-slate-900">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/#pricing"
              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              Public Pricing
            </Link>
            <Link
              href="/workspace"
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white"
            >
              Workspace
            </Link>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-7 max-w-[1320px] w-full mx-auto space-y-5">
          {toast && (
            <div
              role="status"
              className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between border ${
                toast.tone === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === "overview" && (
            <AdminOverviewTab
              onNavigateTab={(t) => setActiveTab(t)}
              onToast={showToast}
            />
          )}
          {activeTab === "users" && <AdminUsersTab onToast={showToast} />}
          {activeTab === "reviews" && <AdminReviewsTab onToast={showToast} />}
          {activeTab === "pricing" && <AdminPricingTab onToast={showToast} />}
          {activeTab === "subscriptions" && <AdminSubscriptionsTab onToast={showToast} />}
          {activeTab === "payments" && <AdminPaymentsTab onToast={showToast} />}
          {activeTab === "config" && <AdminConfigTab onToast={showToast} />}
          {activeTab === "desktop" && <AdminDesktopUpdatesTab onToast={showToast} />}
          {activeTab === "security" && <AdminSecurityTab onToast={showToast} />}
        </main>
      </div>
    </div>
  );
}
