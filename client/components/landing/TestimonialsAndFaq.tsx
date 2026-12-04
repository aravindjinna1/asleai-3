"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Mail,
  X
} from "lucide-react";
import type { PublicUser } from "@/shared/types";
import { SocialLinksRow } from "../SocialLinksRow";

interface TestimonialItem {
  id: string;
  initials: string;
  name: string;
  role: string;
  context: string;
  quote: string;
  highlight: string;
}

const SAMPLE_TESTIMONIALS: readonly TestimonialItem[] = [
  {
    id: "backend",
    initials: "AR",
    name: "Sample Candidate A",
    role: "Backend Engineer · Node.js & Distributed Systems",
    context: "Scenario: Live System Design & API Scaling Loop",
    quote:
      "Having my resume projects grounded automatically in System Design mode meant I didn't blank on follow-up trade-offs. Clicking Speakable Bullets kept my explanations crisp while keeping eye contact on camera.",
    highlight: "Used System Design preset + Teleprompter anchors"
  },
  {
    id: "fullstack",
    initials: "NP",
    name: "Sample Candidate B",
    role: "Full-Stack Developer · React & TypeScript",
    context: "Scenario: Coding Assessment & Technical Screening",
    quote:
      "Alt+R grabbed the LeetCode prompt silently without leaving the editor, and the Edge Cases follow-up reminded me to guard against integer overflow before hitting submit.",
    highlight: "Used Read Screen OCR + Edge Cases follow-up"
  },
  {
    id: "consulting",
    initials: "SK",
    name: "Sample Candidate C",
    role: "Associate Software Engineer · Campus & Consulting Track",
    context: "Scenario: Multi-Panel Technical & Behavioral Round",
    quote:
      "When an interviewer asked two rapid questions in a row over Google Meet, the 30-second Replay buffer caught the exact phrasing so I could organize a clean STAR answer without asking them to repeat.",
    highlight: "Used 30s Audio Replay + Behavioral STAR preset"
  },
  {
    id: "senior",
    initials: "MK",
    name: "Sample Candidate D",
    role: "Senior Frontend Engineer · Performance & Architecture",
    context: "Scenario: Deep Technical Architecture Panel",
    quote:
      "Bookmarking tough follow-ups into the Revision deck and running the 5-question Mock Quiz between rounds made it easy to tighten weak topics before the final panel.",
    highlight: "Used Revision Bookmarks + Mock Quiz Generator"
  }
];

const FAQ_ITEMS = [
  {
    q: "Does speaker audio capture work when I am wearing earphones or Bluetooth earbuds?",
    a: "Yes. Listen captures system loopback audio from your meeting tab or desktop output with echo cancellation turned off and local playback preserved, so you continue hearing your interviewer clearly in wired or Bluetooth headsets."
  },
  {
    q: "How does Quick Round AI stay discreet during screen sharing?",
    a: "In web mode you can run Quick Round AI in an isolated window outside the shared browser tab or IDE. On the Electron Desktop App, you can also enable content protection, adjustable overlay opacity, always-on-top pinning, and instant Alt+H hide/show."
  },
  {
    q: "Which interview formats and rounds are supported?",
    a: "Five built-in presets adapt response structure on the fly: Quick Spoken (20–30s talking points), Deep Technical (5-step breakdown), Coding / DSA (brute vs optimal complexity + commented code), System Design (requirements, schema, scaling, trade-offs), and Behavioral / STAR."
  },
  {
    q: "How does the 1-hour Free Trial and India Launch pricing work?",
    a: "The Free Trial costs ₹0 and unlocks all Quick Round AI capabilities for 1 hour of active usage, valid for 10 days with no recurring charge. Pro (₹99 Month 1, then ₹900/mo or $9.99/mo) and Premium (₹299 Month 1, then ₹1,600/mo or $17.99/mo) include explicit monthly Audio Listen and Screen OCR quotas with transparent 1–24 month totals."
  },
  {
    q: "Are my resume details, chats, and bookmarks private?",
    a: "Yes. Passwords are hashed with Argon2id, sessions use rotating HTTP-only cookies, and your profile, resume highlights, job descriptions, chats, and revision bookmarks are stored per authenticated user account."
  },
  {
    q: "Does Quick Round AI work with coding platforms like LeetCode or live video calls like Google Meet and Zoom?",
    a: "Yes. Read Screen (Alt+R) works across browser-based coding assessments, local IDEs like VS Code, and whiteboards, while Listen (Alt+L) captures spoken interviewer questions from Google Meet, Zoom, Microsoft Teams, or any browser call."
  }
] as const;

type InfoDialogId =
  | "about"
  | "prep"
  | "privacy"
  | "terms"
  | "refund"
  | "help";

const INFO_DIALOG_CONTENT: Record<
  InfoDialogId,
  { title: string; subtitle: string; points: string[] }
> = {
  about: {
    title: "About Quick Round AI",
    subtitle: "Focused real-time engineering for technical interview clarity.",
    points: [
      "Quick Round AI combines low-latency AudioWorklet speaker transcription, stealth screen capture, and resume-grounded streaming LLM responses in one unified workspace.",
      "Built for software engineers, coding candidates, and technical leads preparing across product and consulting hiring loops."
    ]
  },
  prep: {
    title: "Interview Preparation Guide",
    subtitle: "Get the most out of Quick Round AI before and during live rounds.",
    points: [
      "Paste concise resume bullet points and your target Job Description inside Profile Settings before starting a call.",
      "Test Listen (Alt+L) and Read Screen (Alt+R) using the 1-hour Free Trial in a practice tab before your scheduled interview.",
      "After each round, bookmark difficult questions into your Revision tab and generate a 5-question Mock Quiz."
    ]
  },
  privacy: {
    title: "Privacy Policy Summary",
    subtitle: "How Quick Round AI handles account and session data.",
    points: [
      "Account authentication uses Argon2id password hashing and HTTP-only refresh token cookies.",
      "Profile details, resume text, chat transcripts, and saved bookmarks are stored strictly scoped to your authenticated user ID.",
      "For deletion or data export requests, email support@quickround.ai from your registered address."
    ]
  },
  terms: {
    title: "Terms of Service Summary",
    subtitle: "Responsible usage of Quick Round AI.",
    points: [
      "Accounts are intended for individual interview preparation and real-time study assistance.",
      "Free Trial access is capped at 1 hour of usage within a 10-day validity window from activation.",
      "Plan pricing displays both launch first-month rates and regular recurring monthly rates transparently prior to checkout."
    ]
  },
  refund: {
    title: "Refund Policy Summary",
    subtitle: "Transparent trial-first approach.",
    points: [
      "Every new user can evaluate all features risk-free via the ₹0 1-hour Free Trial before choosing a paid monthly plan.",
      "Once paid subscriptions launch, billing disputes or accidental duplicate charges can be reviewed by contacting support@quickround.ai within 7 days of billing."
    ]
  },
  help: {
    title: "Help Center & Shortcuts",
    subtitle: "Quick keyboard reference for live interviews.",
    points: [
      "Alt+L — Toggle live speaker Audio Listen & Auto-Send.",
      "Alt+A — Transcribe and submit the last 30 seconds of captured audio.",
      "Alt+R — Stealth Read Screen capture with Vision & local OCR fallback.",
      "Alt+H — Hide or show the Electron Desktop Stealth window."
    ]
  }
};

interface TestimonialsAndFaqProps {
  user: PublicUser | null;
}

export function TestimonialsAndFaq({ user }: TestimonialsAndFaqProps) {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeDialog, setActiveDialog] = useState<InfoDialogId | null>(null);
  const [currentYear, setCurrentYear] = useState<number>(2026);

  useEffect(() => {
    setCurrentYear(new Date().getFullYear());
  }, []);

  useEffect(() => {
    if (!activeDialog) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveDialog(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeDialog]);

  const featured = SAMPLE_TESTIMONIALS[activeIndex];
  const dialogData = activeDialog ? INFO_DIALOG_CONTENT[activeDialog] : null;

  return (
    <>
      {/* Representative Candidate Feedback */}
      <section className="py-16 lg:py-20 bg-[#f8fafc]">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#7c3aed] mb-2">
                Candidate Workflow Scenarios · Sample Illustrative Feedback
              </p>
              <h2 className="font-landing-display text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-[#0f172a]">
                How engineers use Quick Round AI across live loops.
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                suppressHydrationWarning
                aria-label="Previous feedback scenario"
                onClick={() =>
                  setActiveIndex((prev) =>
                    prev === 0 ? SAMPLE_TESTIMONIALS.length - 1 : prev - 1
                  )
                }
                className="p-2.5 rounded-2xl bg-white text-[#334155] shadow-[0_6px_16px_-6px_rgba(15,23,42,0.12)] hover:bg-[#f5f3ff] hover:text-[#7c3aed] transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                suppressHydrationWarning
                aria-label="Next feedback scenario"
                onClick={() =>
                  setActiveIndex((prev) => (prev + 1) % SAMPLE_TESTIMONIALS.length)
                }
                className="p-2.5 rounded-2xl bg-white text-[#334155] shadow-[0_6px_16px_-6px_rgba(15,23,42,0.12)] hover:bg-[#f5f3ff] hover:text-[#7c3aed] transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            {/* Featured Scenario Card */}
            <article className="lg:col-span-7 rounded-3xl bg-white p-7 sm:p-8 shadow-[0_20px_55px_-16px_rgba(15,23,42,0.1),0_4px_12px_-2px_rgba(15,23,42,0.04)] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#f1f5f9]">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-[#f5f3ff] flex items-center justify-center font-landing-sans text-sm font-bold text-[#7c3aed] shrink-0 transition-transform duration-150 hover:scale-105">
                      {featured.initials}
                    </div>
                    <div>
                      <div className="font-landing-sans text-base font-bold text-[#0f172a]">
                        {featured.name}
                      </div>
                      <div className="text-xs text-[#64748b]">{featured.role}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-[#94a3b8] hidden sm:inline">
                    Illustrative Example
                  </span>
                </div>

                <p className="mt-6 text-base sm:text-lg text-[#0f172a] leading-relaxed">
                  &ldquo;{featured.quote}&rdquo;
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-[#f1f5f9] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748b]">
                <span>{featured.context}</span>
                <span className="font-mono font-semibold text-[#7c3aed]">{featured.highlight}</span>
              </div>
            </article>

            {/* Interactive Scenario List */}
            <div className="lg:col-span-5 flex flex-col gap-3 justify-between">
              {SAMPLE_TESTIMONIALS.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setActiveIndex(idx)}
                    className={`text-left rounded-2xl p-4 transition-all duration-200 cursor-pointer ${
                      isActive
                        ? "bg-white shadow-[0_14px_34px_-12px_rgba(124,58,237,0.28)] ring-2 ring-[#a78bfa]/70"
                        : "bg-white/75 shadow-[0_4px_14px_-6px_rgba(15,23,42,0.06)] hover:bg-white hover:shadow-[0_10px_26px_-10px_rgba(15,23,42,0.1)]"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-landing-sans text-sm font-bold text-[#0f172a]">
                        {item.name}
                      </span>
                      <span
                        className={`text-[11px] font-mono font-semibold ${
                          isActive ? "text-[#7c3aed]" : "text-[#94a3b8]"
                        }`}
                      >
                        {item.initials}
                      </span>
                    </span>
                    <span className="block text-xs text-[#475569] mt-0.5 truncate">{item.role}</span>
                    <span className="block text-xs text-[#64748b] mt-1.5 line-clamp-1">{item.highlight}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-5 text-[11px] text-[#64748b]">
            Note: Representative placeholder scenarios shown above—structured to swap directly with verified customer testimonials as published.
          </p>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="scroll-mt-24 py-16 lg:py-20 bg-white">
        <div className="max-w-[1200px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7c3aed] mb-2">
              Frequently Asked Questions
            </p>
            <h2 className="font-landing-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0f172a]">
              Clear answers before you start your trial.
            </h2>
            <p className="mt-2.5 text-sm text-[#475569] leading-relaxed">
              Need setup help with speaker audio or desktop overlay? Open our{" "}
              <Link
                href="/contact"
                className="text-[#7c3aed] hover:text-[#e11d48] font-semibold underline transition-colors"
              >
                24/7 Contact Desk
              </Link>{" "}
              or email{" "}
              <a
                href="mailto:support@quickround.ai"
                className="text-[#7c3aed] hover:text-[#e11d48] font-medium underline transition-colors"
              >
                support@quickround.ai
              </a>
              .
            </p>
          </div>

          <div className="lg:col-span-8 space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className={`rounded-2xl transition-all duration-200 ${
                    isOpen
                      ? "bg-[#f8fafc] shadow-[0_12px_32px_-12px_rgba(124,58,237,0.16)]"
                      : "bg-[#f8fafc] shadow-[0_4px_14px_-6px_rgba(15,23,42,0.05)] hover:bg-[#faf5ff]/60"
                  }`}
                >
                  <button
                    type="button"
                    suppressHydrationWarning
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq((prev) => (prev === idx ? null : idx))}
                    className="w-full px-6 py-4.5 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors"
                  >
                    <span className="font-landing-sans text-sm sm:text-base font-bold text-[#0f172a]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180 text-[#7c3aed]" : "text-[#64748b]"
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-[#475569] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final Conversion CTA */}
      <section className="py-12 lg:py-16 bg-white">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="rounded-3xl bg-gradient-to-br from-[#0f172a] via-[#1e1b4b] to-[#3b0764] p-8 sm:p-10 lg:p-12 shadow-[0_28px_70px_-18px_rgba(15,23,42,0.35)] flex flex-col lg:flex-row lg:items-center justify-between gap-7">
            <div className="max-w-2xl">
              <p className="text-xs font-mono text-[#34d399] mb-2">
                1-Hour Free Trial · Valid 10 Days · ₹0
              </p>
              <h2 className="font-landing-display text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-white [text-wrap:balance]">
                Ready for your next technical round with Quick Round AI?
              </h2>
              <p className="mt-2.5 text-sm sm:text-[15px] text-[#cbd5e1] leading-relaxed">
                Test live speaker capture, 30-second audio replay, stealth screen analysis, and all 5 answer presets in your private workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3.5 shrink-0">
              <Link
                href={user ? "/workspace" : "/auth?mode=register"}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#fb7185] hover:bg-[#a78bfa] text-sm font-bold text-[#0f172a] shadow-[0_14px_30px_-8px_rgba(251,113,133,0.45)] hover:shadow-[0_16px_32px_-8px_rgba(167,139,250,0.5)] transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap shrink-0"
              >
                <span>{user ? "Open Workspace" : "Start Free 1-Hour Trial"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#pricing"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/20 text-sm font-semibold text-white transition-all duration-200 whitespace-nowrap shrink-0"
              >
                Compare Plans
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Comprehensive 5-Column SaaS Footer */}
      <footer className="bg-[#f8fafc] py-12 lg:py-14 border-t border-[#e2e8f0]/70">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-8 pb-10 border-b border-[#e2e8f0]">
            {/* Brand & Support Summary */}
            <div className="col-span-2 sm:col-span-3 lg:col-span-2 space-y-3">
              <div className="font-landing-sans text-lg font-extrabold text-[#0f172a]">
                Quick Round AI
              </div>
              <p className="text-xs text-[#475569] leading-relaxed max-w-xs">
                Real-time interview assistant engineered with 16kHz AudioWorklet speaker capture, stealth screen analysis, and round-aware streaming LLM responses.
              </p>
              <div className="pt-1 flex items-center gap-2 text-xs text-[#475569]">
                <Mail className="w-3.5 h-3.5 text-[#7c3aed] shrink-0" />
                <a
                  href="mailto:support@quickround.ai"
                  className="hover:text-[#7c3aed] font-medium transition-colors"
                >
                  support@quickround.ai
                </a>
              </div>
              <SocialLinksRow className="pt-2" />
            </div>

            {/* Product */}
            <div className="space-y-2.5 text-xs">
              <div className="font-landing-sans font-bold text-[#0f172a]">Product</div>
              <ul className="space-y-2 text-[#475569]">
                <li>
                  <a href="#top" className="hover:text-[#7c3aed] transition-colors">
                    Home
                  </a>
                </li>
                <li>
                  <a href="#features" className="hover:text-[#7c3aed] transition-colors">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-[#7c3aed] transition-colors">
                    How It Works
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-[#7c3aed] transition-colors">
                    Pricing
                  </a>
                </li>
                <li>
                  <a href="#showcase" className="hover:text-[#7c3aed] transition-colors">
                    Product Demo
                  </a>
                </li>
              </ul>
            </div>

            {/* Resources */}
            <div className="space-y-2.5 text-xs">
              <div className="font-landing-sans font-bold text-[#0f172a]">Resources</div>
              <ul className="space-y-2 text-[#475569]">
                <li>
                  <a href="#faq" className="hover:text-[#7c3aed] transition-colors">
                    FAQ
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setActiveDialog("prep")}
                    className="hover:text-[#7c3aed] transition-colors cursor-pointer text-left"
                  >
                    Interview Preparation
                  </button>
                </li>
                <li>
                  <Link href="/workspace" className="hover:text-[#7c3aed] transition-colors">
                    Workspace
                  </Link>
                </li>
                <li>
                  <Link href="/auth?mode=login" className="hover:text-[#7c3aed] transition-colors">
                    Sign In
                  </Link>
                </li>
              </ul>
            </div>

            {/* Company & Legal */}
            <div className="space-y-2.5 text-xs">
              <div className="font-landing-sans font-bold text-[#0f172a]">Company &amp; Legal</div>
              <ul className="space-y-2 text-[#475569]">
                <li>
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setActiveDialog("about")}
                    className="hover:text-[#7c3aed] transition-colors cursor-pointer text-left"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setActiveDialog("privacy")}
                    className="hover:text-[#7c3aed] transition-colors cursor-pointer text-left"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setActiveDialog("terms")}
                    className="hover:text-[#7c3aed] transition-colors cursor-pointer text-left"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setActiveDialog("refund")}
                    className="hover:text-[#7c3aed] transition-colors cursor-pointer text-left"
                  >
                    Refund Policy
                  </button>
                </li>
              </ul>
            </div>

            {/* Support */}
            <div className="space-y-2.5 text-xs">
              <div className="font-landing-sans font-bold text-[#0f172a]">Support</div>
              <ul className="space-y-2 text-[#475569]">
                <li>
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setActiveDialog("help")}
                    className="hover:text-[#7c3aed] transition-colors cursor-pointer text-left"
                  >
                    Help Center
                  </button>
                </li>
                <li>
                  <Link href="/contact" className="hover:text-[#7c3aed] transition-colors">
                    Contact Support (24/7)
                  </Link>
                </li>
                <li>
                  <Link
                    href="/contact?category=bug_report"
                    className="hover:text-[#7c3aed] transition-colors"
                  >
                    Report an Issue
                  </Link>
                </li>
                <li>
                  <Link href="/auth?mode=forgot" className="hover:text-[#7c3aed] transition-colors">
                    Reset Password
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#64748b]">
            <div>
              © {currentYear} Quick Round AI. All rights reserved.
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/contact" className="font-medium text-[#7c3aed] hover:text-[#e11d48] transition-colors">
                24/7 Contact &amp; Support Desk
              </Link>
              <span aria-hidden="true" className="text-[#cbd5e1]">
                ·
              </span>
              <span>support@quickround.ai</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Accessible Info / Policy Dialog */}
      {dialogData && (
        <div
          className="fixed inset-0 z-50 bg-[#0f172a]/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveDialog(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="footer-info-dialog-title"
            className="w-full max-w-md rounded-3xl bg-white p-7 shadow-[0_32px_80px_-16px_rgba(15,23,42,0.3)] text-[#0f172a]"
          >
            <div className="flex items-start justify-between gap-4 pb-3.5 border-b border-[#f1f5f9]">
              <div>
                <h3
                  id="footer-info-dialog-title"
                  className="font-landing-display text-xl font-semibold text-[#0f172a]"
                >
                  {dialogData.title}
                </h3>
                <p className="text-xs text-[#64748b] mt-0.5">{dialogData.subtitle}</p>
              </div>
              <button
                type="button"
                suppressHydrationWarning
                aria-label="Close dialog"
                onClick={() => setActiveDialog(null)}
                className="p-2 rounded-xl text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ul className="py-4 space-y-2.5 text-sm text-[#334155] leading-relaxed">
              {dialogData.points.map((pt) => (
                <li key={pt} className="flex items-start gap-2">
                  <span className="text-[#7c3aed] mt-0.5 font-bold" aria-hidden="true">
                    •
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <div className="pt-3.5 border-t border-[#f1f5f9] flex justify-end">
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => setActiveDialog(null)}
                className="px-5 py-2.5 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
