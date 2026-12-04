"use client";

import { useState } from "react";
import {
  Bookmark,
  Camera,
  Check,
  Code2,
  EyeOff,
  FileCheck2,
  FileText,
  Headphones,
  Lock,
  Mic,
  ShieldCheck,
  SlidersHorizontal
} from "lucide-react";
import { ANSWER_STYLES } from "@/shared/interview-helpers";
import type { AnswerStyleId } from "@/shared/types";

const PRESET_DEMOS: Record<
  AnswerStyleId,
  {
    prompt: string;
    heading: string;
    bullets: Array<{ anchor: string; rest: string }>;
    codeSnippet?: string;
  }
> = {
  quick_spoken: {
    prompt: "How does Node.js handle non-blocking I/O on a single JavaScript thread?",
    heading: "Quick Summary",
    bullets: [
      {
        anchor: "Single-threaded execution:",
        rest: "JavaScript runs on one main thread while I/O operations delegate to libuv's OS/thread pool."
      },
      {
        anchor: "Event loop callbacks:",
        rest: "Completed file, DNS, or socket tasks enqueue callbacks across timers, poll, and check phases."
      },
      {
        anchor: "Microtasks priority:",
        rest: "process.nextTick and Promise callbacks drain immediately after each phase before moving on."
      }
    ]
  },
  deep_technical: {
    prompt: "Explain React Fiber reconciliation and why it prevents UI frame drops.",
    heading: "1. Definition & Internal Working",
    bullets: [
      {
        anchor: "Incremental linked tree:",
        rest: "Fiber represents each component as a mutable unit-of-work node with child, sibling, and return pointers."
      },
      {
        anchor: "Interruptible render phase:",
        rest: "React pauses low-priority reconciliation between frames so urgent typing or pointer input stays responsive."
      },
      {
        anchor: "Atomic commit phase:",
        rest: "Once the workInProgress tree finishes, DOM mutations apply synchronously in one consistent pass."
      }
    ]
  },
  coding_dsa: {
    prompt: "Find the longest substring without repeating characters in optimal time.",
    heading: "Sliding Window · O(n) Time · O(k) Space",
    bullets: [
      {
        anchor: "Two-pointer window:",
        rest: "Expand right pointer across the string while tracking each character's last seen index in a map."
      },
      {
        anchor: "Jump left pointer:",
        rest: "If a duplicate falls inside the active window, advance left directly to lastSeen[ch] + 1."
      }
    ],
    codeSnippet: `let left = 0, best = 0;
const seen = new Map<string, number>();
for (let r = 0; r < s.length; r++) {
  if ((seen.get(s[r]) ?? -1) >= left) left = seen.get(s[r])! + 1;
  seen.set(s[r], r);
  best = Math.max(best, r - left + 1);
}`
  },
  system_design: {
    prompt: "Design a distributed rate limiter for an API gateway handling 50k RPS.",
    heading: "Architecture & Redis Atomicity",
    bullets: [
      {
        anchor: "Token bucket in Redis:",
        rest: "Store tokens and last-refill timestamp per tenant key and update atomically via a single Lua script."
      },
      {
        anchor: "Fail-open circuit breaker:",
        rest: "Fall back to local in-memory counters if Redis latency spikes so gateway traffic never stalls."
      },
      {
        anchor: "Key trade-off:",
        rest: "Token bucket allows controlled traffic bursts compared to strict fixed-window counters."
      }
    ]
  },
  behavioral_star: {
    prompt: "Tell me about a time you resolved a production latency bottleneck.",
    heading: "STAR Grounded in Your Profile",
    bullets: [
      {
        anchor: "Situation & Task:",
        rest: "Checkout API p95 latency spiked above 1.8s during peak traffic on our Node.js + MongoDB service."
      },
      {
        anchor: "Action taken:",
        rest: "Added compound indexes, eliminated N+1 queries, and moved session reads into Redis."
      },
      {
        anchor: "Measurable Result:",
        rest: "Cut p95 response time to 190ms and sustained 4x load without adding extra compute nodes."
      }
    ]
  }
};

const WORKFLOW_STEPS = [
  {
    num: "01",
    accentBg: "bg-[#f5f3ff] text-[#7c3aed]",
    title: "Add your resume, role & job description",
    summary:
      "Configure target role, core stack, experience level, and paste resume highlights once in Profile Settings so every answer reflects your real projects."
  },
  {
    num: "02",
    accentBg: "bg-[#ecfdf5] text-[#059669]",
    title: "Join your video call or coding assessment",
    summary:
      "Open Quick Round AI in a separate tab or launch the translucent Electron Desktop overlay that stays hidden from screen-share and call recordings."
  },
  {
    num: "03",
    accentBg: "bg-[#fffbeb] text-[#b45309]",
    title: "Capture questions via Listen or Read Screen",
    summary:
      "Press Alt+L for live system audio transcription with auto-send, Alt+A to pull the last 30 seconds of missed speech, or Alt+R to read screen code silently."
  },
  {
    num: "04",
    accentBg: "bg-[#fff1f2] text-[#e11d48]",
    title: "Speak naturally & condense in one click",
    summary:
      "Scan bolded teleprompter anchors while keeping camera eye contact, then refine any answer with Shorter, Speakable Bullets, Code Only, or Edge Cases."
  }
] as const;

const TRUST_GUARANTEES = [
  {
    icon: Lock,
    badge: "Encrypted in Transit",
    title: "TLS 1.3 + Argon2id Auth",
    desc: "Every session runs over HTTPS with Argon2id password hashing and rotating HTTP-only session cookies.",
    tone: "bg-[#f5f3ff] text-[#7c3aed]"
  },
  {
    icon: EyeOff,
    badge: "Screen-Share Safe",
    title: "Stealth Content Protection",
    desc: "Desktop window capture protection keeps your notes off Google Meet, Zoom, Teams, and screen recordings.",
    tone: "bg-[#ecfdf5] text-[#059669]"
  },
  {
    icon: ShieldCheck,
    badge: "Account Isolation",
    title: "Private User-Scoped Data",
    desc: "Resumes, job descriptions, chats, and bookmarks remain strictly isolated to your authenticated workspace.",
    tone: "bg-[#fdf4ff] text-[#a21caf]"
  },
  {
    icon: FileCheck2,
    badge: "Zero Retention Sharing",
    title: "Never Sold or Published",
    desc: "We never sell, rent, or expose your interview transcripts or personal details to third-party recruiters.",
    tone: "bg-[#fff1f2] text-[#e11d48]"
  }
] as const;

export function FeaturesAudioSection() {
  const [bufferMode, setBufferMode] = useState<"live" | "replay30">("live");

  return (
    <section id="features" className="scroll-mt-24 py-16 lg:py-20 bg-white border-t border-[#f1f5f9]">
      <div className="max-w-[1200px] mx-auto px-6 space-y-12">
        <div className="max-w-2xl">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-2">
            Core Product Capabilities
          </p>
          <h2 className="font-landing-display text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-[#0f172a] [text-wrap:balance]">
            Engineered for real-time interview pressure, not generic chat.
          </h2>
          <p className="mt-2.5 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
            Every shortcut, audio buffer, and answer preset maps directly to how live technical, coding, and behavioral panels actually move.
          </p>
        </div>

        {/* Spotlight 1: Live Audio Listen + 30-Second Rolling Replay */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch rounded-3xl bg-white p-7 lg:p-9 shadow-[0_22px_60px_-16px_rgba(15,23,42,0.1),0_4px_12px_-2px_rgba(15,23,42,0.04)] hover:shadow-[0_28px_70px_-16px_rgba(52,211,153,0.2)] transition-shadow duration-300">
          <div className="lg:col-span-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#059669] mb-3">
                <span className="w-7 h-7 rounded-xl bg-[#ecfdf5] flex items-center justify-center">
                  <Headphones className="w-4 h-4 text-[#059669]" />
                </span>
                <span>16kHz PCM AudioWorklet · Rolling Ring Buffer</span>
              </div>
              <h3 className="font-landing-display text-2xl lg:text-[1.75rem] font-semibold text-[#0f172a] leading-snug">
                Never miss a fast question—even through earbuds.
              </h3>
              <p className="mt-3 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
                Capture system call audio off the main UI thread with progressive interim transcripts, automatic silence submission, and an always-ready 30-second ring buffer whenever you get caught off guard.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-[#f1f5f9] grid grid-cols-2 gap-5 text-xs">
              <div>
                <div className="font-mono text-[#0f172a] font-semibold">Alt+L · Listen Mode</div>
                <p className="text-[#475569] mt-1 leading-relaxed">
                  Transcribes speaker audio continuously and auto-sends after a natural pause.
                </p>
              </div>
              <div>
                <div className="font-mono text-[#0f172a] font-semibold">Alt+A · 30s Replay</div>
                <p className="text-[#475569] mt-1 leading-relaxed">
                  Instantly converts the last 30 seconds of captured speech into a question prompt.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl bg-[#f8fafc] p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#e2e8f0]/80">
                <span className="text-xs font-semibold text-[#0f172a] inline-flex items-center gap-1.5">
                  <Mic className="w-4 h-4 text-[#059669]" />
                  <span>Audio Pipeline Preview</span>
                </span>

                <div className="inline-flex items-center p-1 rounded-xl bg-white shadow-sm">
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setBufferMode("live")}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
                      bufferMode === "live"
                        ? "bg-[#059669] text-white shadow-sm"
                        : "text-[#475569] hover:text-[#0f172a]"
                    }`}
                  >
                    Live Auto-Send
                  </button>
                  <button
                    type="button"
                    suppressHydrationWarning
                    onClick={() => setBufferMode("replay30")}
                    className={`px-3 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-all ${
                      bufferMode === "replay30"
                        ? "bg-[#7c3aed] text-white shadow-sm"
                        : "text-[#475569] hover:text-[#0f172a]"
                    }`}
                  >
                    Replay Last 30s
                  </button>
                </div>
              </div>

              {/* Audio Bar Visualization */}
              <div className="mt-4 flex items-end gap-1.5 h-14 px-3 py-2.5 rounded-2xl bg-white shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                {[28, 52, 40, 78, 92, 65, 84, 48, 70, 88, 60, 42, 74, 95, 58, 46, 82, 64, 50, 36].map(
                  (h, idx) => (
                    <div
                      key={idx}
                      className={`flex-1 rounded-full transition-all duration-300 ${
                        bufferMode === "replay30" ? "bg-[#a78bfa]" : "bg-[#34d399]"
                      }`}
                      style={{
                        height: `${bufferMode === "replay30" ? Math.min(100, h + 10) : h}%`,
                        opacity: bufferMode === "replay30" || idx > 6 ? 0.95 : 0.45
                      }}
                    />
                  )
                )}
              </div>

              <div className="mt-4 space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono text-[11px] text-[#64748b]">
                  <span>
                    {bufferMode === "live"
                      ? "Interim Caption · Silence Auto-Send Active"
                      : "30s Ring Buffer Flushed · Instant Transcription"}
                  </span>
                  <span
                    className={`tabular-nums font-semibold ${
                      bufferMode === "replay30" ? "text-[#7c3aed]" : "text-[#059669]"
                    }`}
                  >
                    16kHz PCM
                  </span>
                </div>
                <p className="rounded-2xl bg-white p-3.5 text-[#334155] leading-relaxed shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                  {bufferMode === "live"
                    ? "“Can you walk me through how optimistic UI updates work in React Query and how you handle rollback on error?”"
                    : "“...and specifically for multi-region writes, how would you resolve conflicting updates between two active replicas?”"}
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-[#e2e8f0]/80 flex items-center justify-between text-[11px] text-[#64748b]">
              <span>Includes automatic tech-term normalization (Node.js, MongoDB, Kubernetes)</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FeaturesDetailsAndWorkflow() {
  const [activePreset, setActivePreset] = useState<AnswerStyleId>("quick_spoken");
  const [teleprompterDemo, setTeleprompterDemo] = useState<boolean>(true);

  const styles = Object.values(ANSWER_STYLES);
  const demo = PRESET_DEMOS[activePreset];

  return (
    <>
      {/* Remaining Features: Round-Aware Response Engine & Core Capabilities */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-[1200px] mx-auto px-6 space-y-12">
          {/* Spotlight 2: Interactive 5 Answer Presets + Teleprompter Scanning */}
          <div className="rounded-3xl bg-white p-7 lg:p-9 shadow-[0_22px_60px_-16px_rgba(15,23,42,0.1),0_4px_12px_-2px_rgba(15,23,42,0.04)]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[#f1f5f9]">
              <div className="max-w-xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7c3aed] mb-1.5">
                  Round-Aware Response Engine
                </p>
                <h3 className="font-landing-display text-2xl lg:text-[1.75rem] font-semibold text-[#0f172a]">
                  Switch answer structure mid-interview without retyping prompts.
                </h3>
              </div>

              <button
                type="button"
                suppressHydrationWarning
                onClick={() => setTeleprompterDemo((v) => !v)}
                aria-pressed={teleprompterDemo}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                  teleprompterDemo
                    ? "bg-[#fef3c7] text-[#92400e] shadow-[0_6px_16px_-6px_rgba(251,191,36,0.45)]"
                    : "bg-[#f1f5f9] text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Teleprompter Anchors: {teleprompterDemo ? "On" : "Off"}</span>
              </button>
            </div>

            {/* Interactive Preset Tabs */}
            <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 space-y-2.5" role="tablist" aria-label="Answer style presets">
                {styles.map((style) => {
                  const selected = activePreset === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      suppressHydrationWarning
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActivePreset(style.id)}
                      className={`w-full text-left px-4 py-3.5 rounded-2xl transition-all duration-200 cursor-pointer ${
                        selected
                          ? "bg-[#7c3aed] text-white shadow-[0_12px_28px_-8px_rgba(124,58,237,0.45)]"
                          : "bg-[#f8fafc] text-[#334155] hover:bg-[#f5f3ff] hover:text-[#6d28d9]"
                      }`}
                    >
                      <span className="block font-landing-sans text-sm font-semibold">
                        {style.label}
                      </span>
                      <span
                        className={`block text-xs mt-0.5 line-clamp-1 ${
                          selected ? "text-[#ede9fe]" : "text-[#64748b]"
                        }`}
                      >
                        {style.description}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-8 rounded-2xl bg-[#f8fafc] p-6">
                <div className="flex items-center justify-between gap-2 pb-3.5 mb-4 border-b border-[#e2e8f0]/80 text-xs">
                  <span className="font-semibold text-[#6d28d9]">Quick Round AI Preview</span>
                  <span className="font-mono text-[11px] text-[#64748b]">
                    {ANSWER_STYLES[activePreset].shortLabel}
                  </span>
                </div>

                <div className="mb-4 rounded-2xl bg-white px-4 py-3 text-xs sm:text-[13px] font-medium text-[#0f172a] shadow-[0_2px_10px_rgba(15,23,42,0.04)]">
                  {demo.prompt}
                </div>

                <div className="space-y-3 text-sm">
                  <div className="font-landing-sans text-base font-bold text-[#0f172a]">
                    {demo.heading}
                  </div>
                  <ul className="space-y-2.5 text-[#334155] text-[13.5px] leading-relaxed">
                    {demo.bullets.map((b) => (
                      <li key={b.anchor} className="flex items-start gap-2">
                        <span className="text-[#7c3aed] mt-0.5 font-bold" aria-hidden="true">
                          •
                        </span>
                        <span>
                          <strong
                            className={
                              teleprompterDemo
                                ? "text-[#92400e] bg-[#fde68a]/75 px-1.5 py-0.5 rounded-md font-semibold"
                                : "text-[#0f172a] font-semibold"
                            }
                          >
                            {b.anchor}
                          </strong>{" "}
                          {b.rest}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {demo.codeSnippet && (
                    <pre className="mt-3 rounded-2xl bg-[#0f172a] p-4 font-mono text-xs text-[#e2e8f0] overflow-x-auto shadow-inner">
                      <code>{demo.codeSnippet}</code>
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 4 Capability Cards with Rounded Geometry & Diffused Color Hover Shadows */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-3xl bg-[#f8fafc] p-7 space-y-6 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.06)] hover:shadow-[0_18px_40px_-12px_rgba(167,139,250,0.2)] transition-all duration-200 hover:-translate-y-0.5">
              <div className="flex items-start gap-4">
                <span className="w-10 h-10 rounded-2xl bg-[#fdf4ff] text-[#a21caf] flex items-center justify-center shrink-0">
                  <Camera className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-landing-sans text-base font-bold text-[#0f172a]">
                    Stealth Screen Capture &amp; Local OCR Fallback
                  </h3>
                  <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                    Grab coding problems, system diagrams, or active browser URLs without switching tabs. Visual content routes cleanly into Vision or falls back to local Tesseract OCR automatically.
                  </p>
                </div>
              </div>

              <div className="pt-6 border-t border-[#e2e8f0]/80 flex items-start gap-4">
                <span className="w-10 h-10 rounded-2xl bg-[#f5f3ff] text-[#7c3aed] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-landing-sans text-base font-bold text-[#0f172a]">
                    Resume &amp; Job Description Grounding
                  </h3>
                  <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                    Attach your resume highlights and target JD once so STAR stories, architecture examples, and tech-stack answers cite your actual engineering work rather than generic templates.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-3xl bg-[#f8fafc] p-7 space-y-6 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.06)] hover:shadow-[0_18px_40px_-12px_rgba(251,113,133,0.18)] transition-all duration-200 hover:-translate-y-0.5">
              <div className="flex items-start gap-4">
                <span className="w-10 h-10 rounded-2xl bg-[#fff1f2] text-[#e11d48] flex items-center justify-center shrink-0">
                  <Code2 className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-landing-sans text-base font-bold text-[#0f172a]">
                    One-Click Live Follow-Up Controls
                  </h3>
                  <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                    Too long? Click <span className="text-[#0f172a] font-semibold">Shorter</span>,{" "}
                    <span className="text-[#0f172a] font-semibold">Speakable Bullets</span>,{" "}
                    <span className="text-[#0f172a] font-semibold">Code Only</span>, or{" "}
                    <span className="text-[#0f172a] font-semibold">Edge Cases</span> right below any response to pivot immediately during follow-up probing.
                  </p>
                </div>
              </div>

              <div className="pt-6 border-t border-[#e2e8f0]/80 flex items-start gap-4">
                <span className="w-10 h-10 rounded-2xl bg-[#fffbeb] text-[#b45309] flex items-center justify-center shrink-0">
                  <Bookmark className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-landing-sans text-base font-bold text-[#0f172a]">
                    Revision Bookmarks &amp; Post-Interview Mock Quiz
                  </h3>
                  <p className="mt-1.5 text-sm text-[#475569] leading-relaxed">
                    Save tough questions after any round into your persistent revision deck and generate a tailored 5-question follow-up quiz to close weak spots before your next panel.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="scroll-mt-24 py-16 lg:py-20 bg-[#f8fafc]">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="max-w-2xl mb-10">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-2">
              Simple 4-Step Flow
            </p>
            <h2 className="font-landing-display text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-[#0f172a]">
              From setup to live confidence in under two minutes.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.num}
                className="rounded-3xl bg-white p-6 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.08)] hover:shadow-[0_20px_44px_-12px_rgba(124,58,237,0.16)] transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between"
              >
                <div>
                  <span
                    className={`inline-flex items-center px-2.5 py-1 rounded-xl font-mono text-xs font-bold mb-4 tabular-nums ${step.accentBg}`}
                  >
                    Step {step.num}
                  </span>
                  <h3 className="font-landing-sans text-base font-bold text-[#0f172a] leading-snug">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-xs sm:text-sm text-[#475569] leading-relaxed">
                    {step.summary}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Use Cases + Dedicated High-Trust Safety Charter */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-[1200px] mx-auto px-6 space-y-12">
          {/* Tailored Hiring Stages & Security Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
            <div className="lg:col-span-6 rounded-3xl bg-[#f8fafc] p-7 lg:p-8 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.06)] flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7c3aed] mb-2">
                  Who Uses Quick Round AI
                </p>
                <h2 className="font-landing-display text-2xl font-semibold text-[#0f172a]">
                  Tailored for every stage of technical hiring.
                </h2>
                <ul className="mt-5 space-y-3.5 text-sm text-[#475569]">
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-[#0f172a]">Software &amp; Full-Stack Engineers:</strong>{" "}
                      Quick React, Node.js, TypeScript, database indexing, and debugging clarity.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-[#0f172a]">Live Coding &amp; DSA Candidates:</strong>{" "}
                      Brute-to-optimal complexity analysis and edge-case checklists straight from screen reads.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-[#0f172a]">Senior &amp; System Design Loops:</strong>{" "}
                      Structured API schemas, caching trade-offs, sharding, and bottleneck mitigation.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-[#0f172a]">Consulting &amp; Behavioral Panels:</strong>{" "}
                      First-person STAR narratives anchored strictly to your saved resume projects.
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-3xl bg-[#f8fafc] p-7 lg:p-8 shadow-[0_12px_36px_-12px_rgba(15,23,42,0.06)] flex flex-col justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#059669] mb-2">
                  Security &amp; Discretion
                </p>
                <h2 className="font-landing-display text-2xl font-semibold text-[#0f172a]">
                  Private workspace engineering you can inspect.
                </h2>
                <ul className="mt-5 space-y-3.5 text-sm text-[#475569]">
                  <li className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-[#0f172a]">Desktop Screen-Share Protection:</strong>{" "}
                      Electron desktop overlay supports content protection, adjustable opacity, and always-on-top pinning.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-[#7c3aed] mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-[#0f172a]">Argon2id + Rotating Session Cookies:</strong>{" "}
                      Accounts are secured with Argon2id hashing and HTTP-only refresh token rotation.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <EyeOff className="w-4 h-4 text-[#e11d48] mt-0.5 shrink-0" />
                    <span>
                      <strong className="text-[#0f172a]">User-Scoped Persistence:</strong>{" "}
                      Your resume context, interview chats, and revision bookmarks stay isolated to your authenticated MongoDB account.
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Dedicated High-Trust Safety Centerpiece Banner */}
          <div
            id="safety"
            className="scroll-mt-24 rounded-3xl bg-gradient-to-br from-[#f8fafc] via-white to-[#f5f3ff] p-8 sm:p-11 lg:p-12 shadow-[0_24px_70px_-18px_rgba(15,23,42,0.12),0_4px_14px_-2px_rgba(15,23,42,0.04)] text-center"
          >
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-[#059669] mb-3">
              Safety, Privacy &amp; Verified Trust Charter
            </p>
            <h2 className="font-landing-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0f172a] max-w-2xl mx-auto [text-wrap:balance]">
              Your safety is very important to us.
            </h2>
            <p className="mt-3.5 text-sm sm:text-base text-[#475569] max-w-2xl mx-auto leading-relaxed">
              &ldquo;Ensuring your peace of mind with every interaction, by prioritizing your safety and protecting your personal information at all times.&rdquo;
            </p>

            {/* 4 Genuine Security & Privacy Safeguards */}
            <div className="mt-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 text-left">
              {TRUST_GUARANTEES.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl bg-white p-5 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.08)] hover:shadow-[0_18px_40px_-12px_rgba(124,58,237,0.16)] transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center ${item.tone}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#64748b]">
                        {item.badge}
                      </span>
                    </div>
                    <h3 className="font-landing-sans text-sm font-bold text-[#0f172a]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-[#475569] leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Clean Verified Posture Seal Line */}
            <div className="mt-8 pt-6 border-t border-[#e2e8f0]/80 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold text-[#334155]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
                <span>Registered Quick Round AI Workspace</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1]">
                ·
              </span>
              <span>TLS 1.3 + Argon2id Verified Auth</span>
              <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1]">
                ·
              </span>
              <span>GDPR-Aligned Deletion &amp; Export Controls</span>
              <span aria-hidden="true" className="hidden sm:inline text-[#cbd5e1]">
                ·
              </span>
              <span>Zero Third-Party Data Sharing</span>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function FeaturesAndWorkflow() {
  return (
    <>
      <FeaturesAudioSection />
      <FeaturesDetailsAndWorkflow />
    </>
  );
}
