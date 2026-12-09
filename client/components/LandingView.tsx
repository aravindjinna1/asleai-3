"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Megaphone, Menu, Play, ShieldCheck, User, X } from "lucide-react";
import { isStrictAdminEmail } from "@/shared/admin";
import type { PublicUser } from "@/shared/types";
import { fetchAuthMe } from "../lib/api-client";
import { useLiveStorefront } from "../lib/use-live-pricing";
import { CompanyMarquee } from "./landing/CompanyMarquee";
import {
  FeaturesAudioSection,
  FeaturesDetailsAndWorkflow
} from "./landing/FeaturesAndWorkflow";
import { ShowcaseSection } from "./landing/ShowcaseSection";
import { PlacementReviewsMarquee } from "./landing/PlacementReviewsMarquee";
import { TestimonialsAndFaq } from "./landing/TestimonialsAndFaq";
import { HomeAssistantChatbot } from "./landing/HomeAssistantChatbot";
import { PricingSection } from "./PricingSection";
import { BrandLogo } from "./BrandLogo";

function RevealBlock({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -60px 0px", threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="qr-reveal" data-visible={visible ? "true" : "false"}>
      {children}
    </div>
  );
}

export function LandingView() {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { config } = useLiveStorefront();
  const isStrictAdmin = Boolean(user?.isAdmin && isStrictAdminEmail(user?.email));

  useEffect(() => {
    let active = true;
    fetchAuthMe()
      .then((data) => {
        if (!active) return;
        if (data.authenticated && data.user) {
          setUser(data.user);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <div id="top" className="qr-landing min-h-screen bg-white text-[#0f172a] flex flex-col">
      {config?.announcement?.enabled && config.announcement.text && (
        <div
          className={`px-4 py-2 text-center text-xs font-medium flex items-center justify-center gap-2 ${
            config.announcement.tone === "warning"
              ? "bg-amber-50 text-amber-900 border-b border-amber-200"
              : config.announcement.tone === "promo"
                ? "bg-violet-50 text-violet-900 border-b border-violet-200"
                : "bg-slate-900 text-slate-100"
          }`}
        >
          <Megaphone className="w-3.5 h-3.5 shrink-0" />
          <span>{config.announcement.text}</span>
        </div>
      )}
      {/* Floating Frosted SaaS Navigation (Strict 3-Zone Top Bar Contract) */}
      <header className="sticky top-3 z-40 px-4 sm:px-6 pointer-events-none">
        <div className="pointer-events-auto max-w-[1200px] mx-auto rounded-2xl bg-white/90 backdrop-blur-md shadow-[0_10px_35px_-10px_rgba(15,23,42,0.12),0_2px_8px_-2px_rgba(15,23,42,0.05)] px-5 py-3 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-landing-sans text-[17px] font-extrabold tracking-tight text-[#0f172a] whitespace-nowrap shrink-0 hover:text-[#7c3aed] transition-colors"
          >
            <BrandLogo size={26} variant="badge" />
            <span>Quick Round AI</span>
          </Link>

          {/* Zone 2: Clean Single-line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]"
          >
            <a
              href="#showcase"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Demo
            </a>
            <a
              href="#features"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#pricing"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#safety"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Safety
            </a>
            <a
              href="#faq"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <Link
              href="/contact"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </Link>
            {isStrictAdmin && (
              <Link
                href="/admin"
                className="text-[#7c3aed] font-semibold hover:text-[#5b21b6] transition-colors whitespace-nowrap shrink-0"
              >
                Admin
              </Link>
            )}
            {!user && (
              <Link
                href="/auth?mode=login"
                className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}
          </nav>

          {/* Zone 3: Profile Page Link + Primary Action (far right) + Mobile Menu Toggle */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/profile"
              aria-label="Profile and Plan Dashboard"
              data-testid="home-profile-link"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-[#f8fafc] hover:bg-[#f5f3ff] text-[#0f172a] hover:text-[#7c3aed] border border-[#e2e8f0] hover:border-[#c4b5fd] transition-all duration-200 whitespace-nowrap shrink-0"
            >
              <User className="w-4 h-4 shrink-0" />
              <span>Profile</span>
            </Link>

            <Link
              href={user ? "/workspace" : "/auth?mode=register"}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-[#0f172a] hover:bg-[#7c3aed] text-white shadow-[0_8px_20px_-6px_rgba(15,23,42,0.35)] hover:shadow-[0_12px_24px_-6px_rgba(124,58,237,0.45)] transition-all duration-200 whitespace-nowrap shrink-0"
            >
              <span>{user ? "Open Workspace" : "Start Free Trial"}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              suppressHydrationWarning
              aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen((v) => !v)}
              className="md:hidden p-2 rounded-xl bg-[#f8fafc] text-[#334155] hover:bg-[#f5f3ff] hover:text-[#7c3aed] transition-colors cursor-pointer"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="pointer-events-auto md:hidden mt-2 max-w-[1200px] mx-auto rounded-2xl bg-white/95 backdrop-blur-md shadow-[0_18px_40px_-10px_rgba(15,23,42,0.16)] px-5 py-4 text-sm">
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href="#showcase"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Demo
              </a>
              <a
                href="#features"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Features
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Pricing
              </a>
              <a
                href="#safety"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Safety
              </a>
              <a
                href="#faq"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                FAQ
              </a>
              <Link
                href="/contact"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Contact
              </Link>
              <Link
                href="/profile"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed] inline-flex items-center gap-1.5"
              >
                <User className="w-4 h-4" />
                <span>Profile</span>
              </Link>
              {isStrictAdmin && (
                <Link
                  href="/admin"
                  onClick={() => setMobileNavOpen(false)}
                  className="py-2 font-semibold text-[#7c3aed]"
                >
                  Admin Console
                </Link>
              )}
              {!user && (
                <Link
                  href="/auth?mode=login"
                  onClick={() => setMobileNavOpen(false)}
                  className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Centered Editorial SaaS Hero Section (White Canvas + Curated Palette) */}
        <section className="relative overflow-hidden bg-white pt-16 pb-16 lg:pt-24 lg:pb-20">
          {/* Whisper-soft Atmospheric Aura behind Headline */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-[radial-gradient(ellipse_62%_52%_at_50%_0%,rgba(167,139,250,0.16),rgba(240,171,252,0.08)_45%,transparent_75%)]"
          />

          <div className="relative max-w-[960px] mx-auto px-6 text-center qr-hero-enter">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-[#6d28d9] mb-5">
              Interview Copilot &amp; Real-Time AI Assistant
            </p>

            <h1 className="font-landing-display text-[clamp(2.9rem,6vw,4.95rem)] font-semibold tracking-[-0.025em] leading-[1.04] text-[#0f172a] [text-wrap:balance]">
              <span className="inline-flex items-baseline gap-2.5 sm:gap-3.5">
                <span className="relative inline-block text-[#7c3aed]">
                  #1
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1 inset-x-0 h-[3.5px] rounded-full bg-gradient-to-r from-[#a78bfa] via-[#f0abfc] to-[#fb7185]"
                  />
                </span>
                <span>AI for</span>
              </span>{" "}
              <em className="italic font-semibold bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f43f5e] bg-clip-text text-transparent pr-1">
                Live Interviews.
              </em>
            </h1>

            <p className="mt-6 text-base sm:text-lg text-[#475569] max-w-[56ch] mx-auto leading-relaxed">
              Answer live technical, coding, and behavioral interview questions with clarity while keeping natural eye contact. Quick Round AI hears every prompt over a 30-second buffer, reads your screen silently, and suggests grounded answers in seconds.
            </p>

            {/* Centered Conversion Actions */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href={user ? "/workspace" : "/auth?mode=register"}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-[#7c3aed] hover:bg-[#e11d48] text-sm sm:text-[15px] font-semibold text-white shadow-[0_16px_32px_-8px_rgba(124,58,237,0.42)] hover:shadow-[0_20px_36px_-8px_rgba(225,29,72,0.42)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0"
              >
                <span>{user ? "Launch Workspace" : "Start 30-Min Free Trial"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <a
                href="#showcase"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white text-sm sm:text-[15px] font-semibold text-[#0f172a] shadow-[0_10px_28px_-8px_rgba(15,23,42,0.12),0_1px_3px_rgba(15,23,42,0.06)] hover:shadow-[0_16px_32px_-8px_rgba(167,139,250,0.34)] hover:bg-[#faf5ff] hover:text-[#6d28d9] transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 text-[#059669] fill-[#34d399]" />
                <span>Watch Live Demo</span>
              </a>

              {!user && (
                <Link
                  href="/auth?mode=login"
                  className="text-sm font-semibold text-[#475569] hover:text-[#7c3aed] px-3 py-2.5 transition-colors whitespace-nowrap"
                >
                  Sign in
                </Link>
              )}
            </div>

            {/* Clean Unboxed Metadata Spec Line (Zero Pill Enclosures) */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs sm:text-[13px] font-medium text-[#64748b]">
              <span className="inline-flex items-center gap-1.5 text-[#0f172a]">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
                <span className="tabular-nums">₹0 Free Trial · 30 min full access</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1]">
                ·
              </span>
              <span>5 Round Presets (DSA, System Design, Behavioral)</span>
              <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1]">
                ·
              </span>
              <span>Screen-Share Invisible Desktop Mode</span>
            </div>
          </div>
        </section>

        {/* Section 2: Interactive Live Call & Coding Showcase */}
        <ShowcaseSection />

        {/* Section 3: Animated Product & Service Company Coverage Marquee */}
        <RevealBlock>
          <CompanyMarquee />
        </RevealBlock>

        {/* Section 4: Core Capabilities Header + 16kHz PCM AudioWorklet Card */}
        <RevealBlock>
          <FeaturesAudioSection />
        </RevealBlock>

        {/* Section 5: Free Trial, Pro & Premium Pricing directly below AudioWorklet Card */}
        <PricingSection />

        {/* Section 6: Global Candidate Reviews & Placement Profiles Marquee */}
        <RevealBlock>
          <PlacementReviewsMarquee />
        </RevealBlock>

        {/* Section 7: Round-Aware Response Engine, Capabilities, 4-Step Workflow & Safety Trust Charter */}
        <RevealBlock>
          <FeaturesDetailsAndWorkflow />
        </RevealBlock>

        {/* Section 7, 8, 9: Candidate Scenarios, FAQ, Final CTA & Footer */}
        <RevealBlock>
          <TestimonialsAndFaq user={user} />
        </RevealBlock>
      </main>

      {/* Always-present Bottom-Right AI Support Chatbot (controlled by Product Config) */}
      {(config?.features?.homeAssistantEnabled ?? true) && <HomeAssistantChatbot />}
    </div>
  );
}
