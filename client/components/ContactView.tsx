"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock3,
  Headphones,
  Loader2,
  Mail,
  Menu,
  MessageSquareHeart,
  ShieldCheck,
  X
} from "lucide-react";
import type {
  ContactCategory,
  ContactPriority,
  ContactTicketSummary,
  PublicUser
} from "@/shared/types";
import { fetchAuthMe } from "../lib/api-client";
import { apiUrl } from "../lib/backend-url";
import { SocialLinksRow } from "./SocialLinksRow";
import { BrandLogo } from "./BrandLogo";

interface ContactViewProps {
  initialCategory?: ContactCategory;
}

type FieldErrors = Partial<
  Record<"fullName" | "email" | "subject" | "message", string>
>;

interface ValidationDetail {
  path?: string;
  message?: string;
}

const CATEGORY_OPTIONS: Array<{
  id: ContactCategory;
  label: string;
  hint: string;
}> = [
  { id: "audio_setup", label: "Audio & Mic Setup", hint: "Earbuds, Zoom, Meet audio" },
  { id: "stealth_ocr", label: "Stealth & Screen OCR", hint: "Desktop overlay & capture" },
  { id: "billing_plans", label: "Billing & Plans", hint: "Trial, Pro, Premium, INR" },
  { id: "account_access", label: "Account & Login", hint: "Password reset & sign-in" },
  { id: "bug_report", label: "Bug Report", hint: "Unexpected behavior or error" },
  { id: "general_inquiry", label: "General Question", hint: "Feedback or onboarding" }
];

const PRIORITY_OPTIONS: Array<{
  id: ContactPriority;
  label: string;
  eta: string;
}> = [
  { id: "standard", label: "Standard Query", eta: "Typically < 4 hrs" },
  { id: "upcoming_interview", label: "Interview This Week", eta: "Priority < 1 hr" },
  { id: "urgent_today", label: "Urgent Today", eta: "24/7 Express < 15m" }
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactView({ initialCategory = "general_inquiry" }: ContactViewProps) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState<ContactCategory>(initialCategory);
  const [priority, setPriority] = useState<ContactPriority>("standard");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<ContactTicketSummary | null>(null);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    let active = true;
    fetchAuthMe()
      .then((data) => {
        if (!active) return;
        if (data.authenticated && data.user) {
          setUser(data.user);
          setFullName((prev) => (prev.trim() ? prev : data.user?.fullName || ""));
          setEmail((prev) => (prev.trim() ? prev : data.user?.email || ""));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function validateForm(): boolean {
    const errors: FieldErrors = {};
    if (fullName.trim().length < 2) {
      errors.fullName = "Please enter your full name (at least 2 characters).";
    }
    if (!EMAIL_RE.test(email.trim())) {
      errors.email = "Please enter a valid email address so we can reply.";
    }
    if (subject.trim().length < 3) {
      errors.subject = "Please add a short subject (at least 3 characters).";
    }
    if (message.trim().length < 10) {
      errors.message = "Please describe your question or issue in at least 10 characters.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitError(null);
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch(apiUrl("/api/contact"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          category,
          priority,
          subject: subject.trim(),
          message: message.trim(),
          pageSource: "/contact"
        })
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        contact?: ContactTicketSummary;
        error?: string;
        details?: ValidationDetail[];
      };

      if (!res.ok || !data.ok || !data.contact) {
        const nextFieldErrors: FieldErrors = {};
        if (Array.isArray(data.details)) {
          for (const d of data.details) {
            const p = d.path as keyof FieldErrors | undefined;
            if (p && (p === "fullName" || p === "email" || p === "subject" || p === "message") && d.message) {
              nextFieldErrors[p] = d.message;
            }
          }
        }
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors(nextFieldErrors);
        }
        setSubmitError(data.error || "Unable to send your inquiry right now. Please try again.");
        return;
      }

      setSubmittedTicket(data.contact);
      setSubject("");
      setMessage("");
      setFieldErrors({});
    } catch {
      setSubmitError("Network error while reaching our support desk. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputClassName =
    "w-full px-4 py-3 text-sm bg-[#f8fafc] rounded-2xl text-[#0f172a] placeholder:text-[#94a3b8] shadow-[inset_0_0_0_1px_rgba(203,213,225,0.85)] transition-all duration-150 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#a78bfa]/70 focus:shadow-[0_8px_20px_-8px_rgba(124,58,237,0.22)] disabled:opacity-55";

  const activeCategoryLabel =
    CATEGORY_OPTIONS.find((c) => c.id === (submittedTicket?.category || category))?.label ||
    "General Question";

  const activePriorityLabel =
    PRIORITY_OPTIONS.find((p) => p.id === (submittedTicket?.priority || priority))?.label ||
    "Standard Query";

  return (
    <div className="qr-landing min-h-screen bg-[#fcfbff] text-[#0f172a] relative overflow-x-clip flex flex-col">
      {/* Subtle Atmospheric Aura matching Home Page & Auth Page */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[580px] bg-[radial-gradient(ellipse_62%_50%_at_18%_0%,rgba(167,139,250,0.18),transparent_65%),radial-gradient(ellipse_55%_48%_at_86%_8%,rgba(52,211,153,0.13),transparent_62%)]"
      />

      {/* Floating Frosted SaaS Navigation matching Home Page Top Bar Contract */}
      <header className="sticky top-3 z-40 px-4 sm:px-6 pointer-events-none">
        <div className="pointer-events-auto max-w-[1200px] mx-auto rounded-2xl bg-white/90 backdrop-blur-md shadow-[0_10px_35px_-10px_rgba(15,23,42,0.12),0_2px_8px_-2px_rgba(15,23,42,0.05)] px-5 py-3 flex items-center justify-between gap-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 font-landing-sans text-[17px] font-extrabold tracking-tight text-[#0f172a] whitespace-nowrap shrink-0 hover:text-[#7c3aed] transition-colors"
          >
            <BrandLogo size={26} variant="badge" />
            <span>Quick Round AI</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475569]"
          >
            <Link
              href="/#showcase"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Demo
            </Link>
            <Link
              href="/#features"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </Link>
            <Link
              href="/#pricing"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </Link>
            <Link
              href="/#reviews"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              Reviews
            </Link>
            <Link
              href="/#faq"
              className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </Link>
            <Link
              href="/contact"
              aria-current="page"
              className="text-[#7c3aed] font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </Link>
            {!user && (
              <Link
                href="/auth?mode=login"
                className="hover:text-[#7c3aed] transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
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

        {mobileNavOpen && (
          <div className="pointer-events-auto md:hidden mt-2 max-w-[1200px] mx-auto rounded-2xl bg-white/95 backdrop-blur-md shadow-[0_18px_40px_-10px_rgba(15,23,42,0.16)] px-5 py-4 text-sm">
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/#showcase"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Demo
              </Link>
              <Link
                href="/#features"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Features
              </Link>
              <Link
                href="/#pricing"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Pricing
              </Link>
              <Link
                href="/#reviews"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                Reviews
              </Link>
              <Link
                href="/#faq"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-medium text-[#334155] hover:text-[#7c3aed]"
              >
                FAQ
              </Link>
              <Link
                href="/contact"
                aria-current="page"
                onClick={() => setMobileNavOpen(false)}
                className="py-2 font-semibold text-[#7c3aed]"
              >
                Contact
              </Link>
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

      {/* Main Dedicated Contact & 24/7 Support Workspace */}
      <main className="relative z-10 flex-1">
        <section className="max-w-[1200px] mx-auto px-6 pt-12 pb-14 lg:pt-16 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left Editorial Trust Column */}
            <div className="lg:col-span-5 space-y-8">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-3">
                  24/7 Candidate Support · Live Triage Desk
                </p>
                <h1 className="font-landing-display text-[2.4rem] sm:text-[2.95rem] leading-[1.06] font-semibold tracking-[-0.025em] text-[#0f172a] [text-wrap:balance]">
                  We solve every question,{" "}
                  <em className="italic font-semibold bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#e11d48] bg-clip-text text-transparent pr-1">
                    around the clock.
                  </em>
                </h1>
                <p className="mt-4 text-[15px] text-[#475569] leading-relaxed">
                  High-stakes interviews do not wait for business hours. Whether you are calibrating 16kHz audio before a morning screen share, verifying billing, or reporting an edge case, our team reviews every inquiry 24/7 until it is genuinely resolved.
                </p>
              </div>

              {/* Three Diffused Trust Commitment Cards */}
              <div className="space-y-4">
                <div className="rounded-3xl bg-white/90 backdrop-blur-sm p-5 shadow-[0_14px_40px_-14px_rgba(15,23,42,0.07),0_2px_8px_-2px_rgba(15,23,42,0.03)] flex items-start gap-4">
                  <span className="w-10 h-10 rounded-2xl bg-[#f5f3ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                    <Clock3 className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="font-landing-sans text-sm font-bold text-[#0f172a]">
                      24/7 Live Queue &amp; Same-Day Urgency
                    </h2>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                      Every submission receives an immediate tracking ID and enters our round-the-clock support queue, with interview-day tickets routed first.
                    </p>
                  </div>
                </div>

                <div className="rounded-3xl bg-white/90 backdrop-blur-sm p-5 shadow-[0_14px_40px_-14px_rgba(15,23,42,0.07),0_2px_8px_-2px_rgba(15,23,42,0.03)] flex items-start gap-4">
                  <span className="w-10 h-10 rounded-2xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
                    <Headphones className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="font-landing-sans text-sm font-bold text-[#0f172a]">
                      Real Audio &amp; Desktop Engineering Help
                    </h2>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                      Get direct guidance on earbud routing, Chrome/Edge tab speaker capture, 30s replay tuning, and desktop overlay window protection.
                    </p>
                  </div>
                </div>

                <div className="rounded-3xl bg-white/90 backdrop-blur-sm p-5 shadow-[0_14px_40px_-14px_rgba(15,23,42,0.07),0_2px_8px_-2px_rgba(15,23,42,0.03)] flex items-start gap-4">
                  <span className="w-10 h-10 rounded-2xl bg-[#fff1f2] text-[#e11d48] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="font-landing-sans text-sm font-bold text-[#0f172a]">
                      Honest Billing &amp; Genuine Product Care
                    </h2>
                    <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                      Zero dark patterns or generic bot loops. Clear answers on the 30-minute Free Trial, Pro &amp; Premium plans, and strict workspace privacy.
                    </p>
                  </div>
                </div>
              </div>

              {/* Clean Unboxed Direct Contact Details */}
              <div className="pt-1 space-y-2 text-xs font-medium text-[#64748b]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[#0f172a]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Mail className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <a
                      href="mailto:support@quickround.ai"
                      className="hover:text-[#7c3aed] underline decoration-[#cbd5e1] underline-offset-4 transition-colors"
                    >
                      support@quickround.ai
                    </a>
                  </span>
                  <span aria-hidden="true" className="text-[#cbd5e1]">
                    ·
                  </span>
                  <span className="text-[#059669] font-semibold">
                    Active 24/7 · Global Coverage
                  </span>
                </div>
                <p>
                  All inquiries are stored securely with an instant tracking reference.
                </p>
              </div>
            </div>

            {/* Right Interactive Support Form Card */}
            <div className="lg:col-span-7">
              <div className="rounded-3xl bg-white p-6 sm:p-8 lg:p-10 shadow-[0_28px_80px_-18px_rgba(15,23,42,0.12),0_4px_16px_-4px_rgba(124,58,237,0.08)]">
                {submittedTicket ? (
                  <div className="space-y-6 py-2">
                    <div className="flex items-start gap-4">
                      <span className="w-12 h-12 rounded-2xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-6 h-6" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#059669] mb-1">
                          Ticket Logged in 24/7 Queue
                        </p>
                        <h2 className="font-landing-display text-2xl sm:text-3xl font-semibold text-[#0f172a] leading-tight">
                          We&apos;ve received your inquiry.
                        </h2>
                        <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                          Thank you, <span className="font-semibold text-[#0f172a]">{submittedTicket.fullName}</span>. Our support team has logged your request and will follow up directly at{" "}
                          <span className="font-semibold text-[#0f172a]">{submittedTicket.email}</span>.
                        </p>
                      </div>
                    </div>

                    {/* Ticket Summary Card */}
                    <div className="rounded-2xl bg-[#f8fafc] p-5 space-y-3 shadow-[inset_0_0_0_1px_rgba(226,232,240,0.8)]">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#e2e8f0]">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748b]">
                            Tracking Reference
                          </div>
                          <div className="font-mono text-lg font-bold text-[#7c3aed] mt-0.5 tabular-nums">
                            {submittedTicket.ticketId}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#64748b]">
                            Queue Status
                          </div>
                          <div className="text-xs font-bold text-[#059669] mt-0.5">
                            Open · Assigned for 24/7 Review
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <span className="text-[#64748b]">Topic:</span>{" "}
                          <span className="font-semibold text-[#0f172a]">
                            {activeCategoryLabel}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748b]">Urgency:</span>{" "}
                          <span className="font-semibold text-[#0f172a]">
                            {activePriorityLabel}
                          </span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-[#64748b]">Subject:</span>{" "}
                          <span className="font-semibold text-[#0f172a]">
                            {submittedTicket.subject}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        suppressHydrationWarning
                        onClick={() => setSubmittedTicket(null)}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs sm:text-sm font-semibold text-white shadow-[0_14px_30px_-8px_rgba(124,58,237,0.42)] hover:shadow-[0_18px_34px_-8px_rgba(225,29,72,0.4)] transition-all duration-200 cursor-pointer"
                      >
                        <span>Submit Another Question</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>

                      <Link
                        href="/"
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#f8fafc] hover:bg-[#f5f3ff] text-xs sm:text-sm font-semibold text-[#334155] hover:text-[#6d28d9] shadow-[inset_0_0_0_1px_rgba(226,232,240,0.9)] transition-colors"
                      >
                        Back to Home
                      </Link>

                      {user && (
                        <Link
                          href="/workspace"
                          className="inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold text-[#059669] hover:text-[#047857] transition-colors"
                        >
                          Open Workspace
                        </Link>
                      )}
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} noValidate className="space-y-5">
                    <div className="pb-2">
                      <h2 className="font-landing-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-[#0f172a]">
                        Send a question or report an issue
                      </h2>
                      <p className="text-xs sm:text-sm text-[#475569] mt-1">
                        Share exact details (browser, audio setup, or billing question) and we&apos;ll take care of it 24/7.
                      </p>
                    </div>

                    {submitError && (
                      <div
                        role="alert"
                        className="rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium bg-[#fff1f2] text-[#be123c] shadow-[inset_0_0_0_1px_rgba(251,113,133,0.45)]"
                      >
                        {submitError}
                      </div>
                    )}

                    {/* Name & Email Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="contact-full-name"
                          className="block text-xs font-semibold text-[#334155] mb-1.5"
                        >
                          Full Name
                        </label>
                        <input
                          id="contact-full-name"
                          name="fullName"
                          type="text"
                          autoComplete="name"
                          placeholder="Aarav Sharma"
                          suppressHydrationWarning
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            clearFieldError("fullName");
                          }}
                          className={inputClassName}
                        />
                        {fieldErrors.fullName && (
                          <p className="mt-1.5 text-xs font-medium text-[#e11d48]">
                            {fieldErrors.fullName}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="contact-email"
                          className="block text-xs font-semibold text-[#334155] mb-1.5"
                        >
                          Email Address
                        </label>
                        <input
                          id="contact-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          placeholder="you@domain.com"
                          suppressHydrationWarning
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            clearFieldError("email");
                          }}
                          className={inputClassName}
                        />
                        {fieldErrors.email && (
                          <p className="mt-1.5 text-xs font-medium text-[#e11d48]">
                            {fieldErrors.email}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Category Selector */}
                    <div>
                      <span className="block text-xs font-semibold text-[#334155] mb-2">
                        What can we help you solve?
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {CATEGORY_OPTIONS.map((opt) => {
                          const selected = category === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              suppressHydrationWarning
                              aria-pressed={selected}
                              onClick={() => setCategory(opt.id)}
                              className={`text-left rounded-2xl px-3.5 py-2.5 transition-all duration-150 cursor-pointer ${
                                selected
                                  ? "bg-[#f5f3ff] text-[#6d28d9] shadow-[inset_0_0_0_1.5px_rgba(124,58,237,0.75),0_8px_18px_-8px_rgba(124,58,237,0.22)]"
                                  : "bg-[#f8fafc] text-[#334155] hover:bg-white shadow-[inset_0_0_0_1px_rgba(226,232,240,0.85)]"
                              }`}
                            >
                              <div className="text-xs font-bold leading-snug">{opt.label}</div>
                              <div className="text-[11px] text-[#64748b] mt-0.5 leading-tight">
                                {opt.hint}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Urgency Selector */}
                    <div>
                      <span className="block text-xs font-semibold text-[#334155] mb-2">
                        Interview Timeline / Urgency
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PRIORITY_OPTIONS.map((opt) => {
                          const selected = priority === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              suppressHydrationWarning
                              aria-pressed={selected}
                              onClick={() => setPriority(opt.id)}
                              className={`text-left rounded-2xl px-3.5 py-2.5 transition-all duration-150 cursor-pointer ${
                                selected
                                  ? "bg-[#ecfdf5] text-[#047857] shadow-[inset_0_0_0_1.5px_rgba(5,150,105,0.7)]"
                                  : "bg-[#f8fafc] text-[#334155] hover:bg-white shadow-[inset_0_0_0_1px_rgba(226,232,240,0.85)]"
                              }`}
                            >
                              <div className="text-xs font-bold">{opt.label}</div>
                              <div className="text-[11px] text-[#64748b] mt-0.5">{opt.eta}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Subject */}
                    <div>
                      <label
                        htmlFor="contact-subject"
                        className="block text-xs font-semibold text-[#334155] mb-1.5"
                      >
                        Subject
                      </label>
                      <input
                        id="contact-subject"
                        name="subject"
                        type="text"
                        maxLength={160}
                        placeholder="e.g., Speaker capture setup on Google Meet with Bluetooth earbuds"
                        suppressHydrationWarning
                        value={subject}
                        onChange={(e) => {
                          setSubject(e.target.value);
                          clearFieldError("subject");
                        }}
                        className={inputClassName}
                      />
                      {fieldErrors.subject && (
                        <p className="mt-1.5 text-xs font-medium text-[#e11d48]">
                          {fieldErrors.subject}
                        </p>
                      )}
                    </div>

                    {/* Message */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="contact-message"
                          className="block text-xs font-semibold text-[#334155]"
                        >
                          Describe Your Problem or Question
                        </label>
                        <span className="text-[11px] font-mono text-[#64748b] tabular-nums">
                          {message.length} / 4000
                        </span>
                      </div>
                      <textarea
                        id="contact-message"
                        name="message"
                        rows={5}
                        maxLength={4000}
                        placeholder="Tell us what happened, which browser or video call platform you are using, or what question our team can answer for you..."
                        suppressHydrationWarning
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          clearFieldError("message");
                        }}
                        className={`${inputClassName} resize-y min-h-[124px] leading-relaxed`}
                      />
                      {fieldErrors.message && (
                        <p className="mt-1.5 text-xs font-medium text-[#e11d48]">
                          {fieldErrors.message}
                        </p>
                      )}
                    </div>

                    <button
                      type="submit"
                      suppressHydrationWarning
                      disabled={isSubmitting}
                      className="w-full py-3.5 px-6 rounded-2xl bg-[#7c3aed] hover:bg-[#e11d48] disabled:opacity-60 disabled:hover:bg-[#7c3aed] text-sm font-semibold text-white shadow-[0_14px_30px_-8px_rgba(124,58,237,0.42)] hover:shadow-[0_18px_34px_-8px_rgba(225,29,72,0.4)] transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {isSubmitting ? "Logging 24/7 Support Ticket..." : "Send to 24/7 Support"}
                      </span>
                      {!isSubmitting && <ArrowRight className="w-4 h-4" />}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Genuine Resolution Process */}
        <section className="max-w-[1200px] mx-auto px-6 pb-16">
          <div className="rounded-3xl bg-[#f8fafc] p-7 sm:p-9 shadow-[0_12px_36px_-14px_rgba(15,23,42,0.06)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-7">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-1">
                  How Every Inquiry Is Handled
                </p>
                <h2 className="font-landing-display text-2xl font-semibold tracking-tight text-[#0f172a]">
                  Genuine answers from real engineers, not copy-paste scripts.
                </h2>
              </div>
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#059669]">
                <MessageSquareHeart className="w-4 h-4" />
                <span>24/7 Customer-First Guarantee</span>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-2xl bg-white p-5 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.06)]">
                <div className="font-mono text-xs font-bold text-[#7c3aed] mb-2">01 · INSTANT TRACKING</div>
                <h3 className="font-landing-sans text-sm font-bold text-[#0f172a]">
                  Logged directly to our support queue
                </h3>
                <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                  Your inquiry is saved immediately with a unique QR ticket code so nothing gets lost between shifts or time zones.
                </p>
              </div>

              <div className="rounded-2xl bg-white p-5 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.06)]">
                <div className="font-mono text-xs font-bold text-[#059669] mb-2">02 · CONTEXT REVIEW</div>
                <h3 className="font-landing-sans text-sm font-bold text-[#0f172a]">
                  Prioritized around your interview date
                </h3>
                <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                  Same-day interview blockers move straight to the top of our triage queue, day or night, across US, UK, EU, and India schedules.
                </p>
              </div>

              <div className="rounded-2xl bg-white p-5 shadow-[0_10px_28px_-12px_rgba(15,23,42,0.06)]">
                <div className="font-mono text-xs font-bold text-[#e11d48] mb-2">03 · SOLVED CLEANLY</div>
                <h3 className="font-landing-sans text-sm font-bold text-[#0f172a]">
                  Direct walkthrough until it works
                </h3>
                <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                  From audio driver steps to honest billing adjustments, we stay on your thread until you are completely set up and confident.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Matching Footer */}
      <footer className="bg-[#f8fafc] py-8 border-t border-[#e2e8f0]/70">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 text-xs text-[#64748b]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-2 font-landing-sans font-bold text-[#0f172a]">
              <BrandLogo size={20} variant="badge" />
              <span>Quick Round AI</span>
            </span>
            <span>© {new Date().getFullYear()} Quick Round AI. All rights reserved.</span>
          </div>
          <SocialLinksRow />
          <div className="flex flex-wrap items-center gap-5 font-medium text-[#475569]">
            <Link href="/" className="hover:text-[#7c3aed] transition-colors">
              Home
            </Link>
            <Link href="/#pricing" className="hover:text-[#7c3aed] transition-colors">
              Pricing
            </Link>
            <Link href="/workspace" className="hover:text-[#7c3aed] transition-colors">
              Workspace
            </Link>
            <Link href="/auth?mode=login" className="hover:text-[#7c3aed] transition-colors">
              Sign In
            </Link>
            <a
              href="mailto:support@quickround.ai"
              className="hover:text-[#7c3aed] transition-colors"
            >
              support@quickround.ai
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
