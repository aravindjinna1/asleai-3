"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
  Code2,
  EyeOff,
  Headphones,
  Monitor,
  MoveHorizontal,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldCheck
} from "lucide-react";

type ShowcaseScenario = "live_call" | "coding_round";

const VIDEO_SRC = "/assets/aistudio/Man_explaining_in_live_interview_861bfee8_081bcd98.mp4";
const DSA_IMAGE_SRC = "/assets/aistudio/image_5909988d.png";

const VIDEO_LOOP_START = 0.4;
const VIDEO_LOOP_END = 4.4;
const VIDEO_PLAYBACK_RATE = 0.6;

const SCENARIOS: Record<
  ShowcaseScenario,
  {
    id: ShowcaseScenario;
    shortDesc: string;
    chromeTitle: string;
    beforeLabel: string;
    afterLabel: string;
  }
> = {
  live_call: {
    id: "live_call",
    shortDesc:
      "Watch the live interview call in slow motion as the Before / After divider sweeps across the Quick Round AI interview help overlay—completely invisible to the interviewer.",
    chromeTitle: "meet.google.com/round-tech-panel · Live Video Interview",
    beforeLabel: "Before · Interviewer View",
    afterLabel: "After · Your Stealth View"
  },
  coding_round: {
    id: "coding_round",
    shortDesc:
      "Drag the Before / After divider manually across the live coding assessment (74. Search a 2D Matrix) to compare the clean problem view against your stealth Quick Round AI overlay.",
    chromeTitle: "leetcode.com/problems/search-a-2d-matrix · Manual Scroll",
    beforeLabel: "Before · Problem View",
    afterLabel: "After · Your Stealth View"
  }
};

export function ShowcaseSection() {
  const [scenario, setScenario] = useState<ShowcaseScenario>("live_call");
  const [splitPct, setSplitPct] = useState<number>(50);
  const [autoSweepEnabled, setAutoSweepEnabled] = useState<boolean>(true);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const pauseUntilRef = useRef<number>(0);

  const active = SCENARIOS[scenario];

  // Configure silent slow-motion partial loop for the live interview video
  useEffect(() => {
    const video = videoRef.current;
    if (!video || scenario !== "live_call") return;

    const enforceVideoSettings = () => {
      video.muted = true;
      video.defaultMuted = true;
      video.volume = 0;
      if (video.playbackRate !== VIDEO_PLAYBACK_RATE) {
        video.playbackRate = VIDEO_PLAYBACK_RATE;
      }
    };

    enforceVideoSettings();
    if (video.currentTime < VIDEO_LOOP_START || video.currentTime >= VIDEO_LOOP_END) {
      video.currentTime = VIDEO_LOOP_START;
    }
    void video.play().catch(() => {});

    const onLoadedData = () => {
      enforceVideoSettings();
      if (video.currentTime < VIDEO_LOOP_START || video.currentTime >= VIDEO_LOOP_END) {
        video.currentTime = VIDEO_LOOP_START;
      }
      void video.play().catch(() => {});
    };

    const onTimeUpdate = () => {
      enforceVideoSettings();
      if (video.currentTime >= VIDEO_LOOP_END || video.currentTime < VIDEO_LOOP_START - 0.15) {
        video.currentTime = VIDEO_LOOP_START;
        if (video.paused) {
          void video.play().catch(() => {});
        }
      }
    };

    video.addEventListener("loadeddata", onLoadedData);
    video.addEventListener("canplay", onLoadedData);
    video.addEventListener("timeupdate", onTimeUpdate);

    return () => {
      video.removeEventListener("loadeddata", onLoadedData);
      video.removeEventListener("canplay", onLoadedData);
      video.removeEventListener("timeupdate", onTimeUpdate);
    };
  }, [scenario]);

  // Slow automated Before/After sweep on Live Meet Call; Coding Round stays 100% manual
  useEffect(() => {
    if (scenario !== "live_call" || !autoSweepEnabled) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    let phase = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!isDraggingRef.current && now >= pauseUntilRef.current) {
        phase += dt * 0.62;
        const nextPct = Math.round((53 - 29 * Math.sin(phase)) * 10) / 10;
        setSplitPct(nextPct);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [scenario, autoSweepEnabled]);

  function handleScenarioChange(next: ShowcaseScenario) {
    setScenario(next);
    pauseUntilRef.current = 0;
    setSplitPct(next === "live_call" ? 50 : 48);
    if (next === "live_call") {
      setAutoSweepEnabled(true);
    }
  }

  function handleManualSplitChange(nextPct: number) {
    pauseUntilRef.current = performance.now() + 3000;
    setSplitPct(nextPct);
  }

  const displayPct = Math.round(splitPct);

  return (
    <section
      id="showcase"
      className="scroll-mt-24 py-12 lg:py-16 bg-gradient-to-b from-white via-[#f8fafc] to-[#f8fafc]"
    >
      <div className="max-w-[1200px] mx-auto px-6">
        {/* Section Header + Mode Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-2">
              Before &amp; After Stealth Preview · Live Interview &amp; Coding Round
            </p>
            <h2 className="font-landing-display text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-[#0f172a] [text-wrap:balance]">
              Invisible to the interviewer. Right in front of your eyes.
            </h2>
            <p className="mt-2.5 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              {active.shortDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div
              role="tablist"
              aria-label="Interview environment demonstration"
              className="inline-flex items-center p-1.5 rounded-2xl bg-[#f1f5f9] shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]"
            >
              <button
                type="button"
                suppressHydrationWarning
                role="tab"
                aria-selected={scenario === "live_call"}
                onClick={() => handleScenarioChange("live_call")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                  scenario === "live_call"
                    ? "bg-[#7c3aed] text-white shadow-[0_8px_18px_-4px_rgba(124,58,237,0.45)]"
                    : "text-[#475569] hover:text-[#0f172a] hover:bg-white/70"
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>Live Meet Call</span>
              </button>
              <button
                type="button"
                suppressHydrationWarning
                role="tab"
                aria-selected={scenario === "coding_round"}
                onClick={() => handleScenarioChange("coding_round")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                  scenario === "coding_round"
                    ? "bg-[#7c3aed] text-white shadow-[0_8px_18px_-4px_rgba(124,58,237,0.45)]"
                    : "text-[#475569] hover:text-[#0f172a] hover:bg-white/70"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Coding Round (DSA)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Before / After Demonstration Surface */}
        <div className="rounded-3xl bg-white p-2.5 sm:p-3 shadow-[0_26px_70px_-18px_rgba(15,23,42,0.14),0_4px_14px_-2px_rgba(15,23,42,0.05)]">
          {/* Light Window Chrome Header */}
          <div className="px-4 py-3 rounded-t-2xl bg-[#f8fafc] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#fb7185]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#fbbf24]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#34d399]" />
              </div>
              <span className="text-xs font-mono text-[#475569] truncate">
                {active.chromeTitle}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs">
              {scenario === "live_call" ? (
                <button
                  type="button"
                  suppressHydrationWarning
                  onClick={() => setAutoSweepEnabled((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[11px] font-semibold text-[#334155] shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:bg-[#f5f3ff] hover:text-[#6d28d9] transition-colors cursor-pointer"
                >
                  {autoSweepEnabled ? (
                    <>
                      <Pause className="w-3 h-3 text-[#7c3aed]" />
                      <span>Auto Demo Sweep</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-[#059669]" />
                      <span>Resume Demo Sweep</span>
                    </>
                  )}
                </button>
              ) : (
                <span className="text-[11px] font-mono text-[#64748b] hidden sm:inline">
                  Manual Scroll Mode · Drag divider left or right
                </span>
              )}
              <span className="font-mono font-semibold text-[#6d28d9] tabular-nums">
                Split {displayPct}%
              </span>
            </div>
          </div>

          {/* Interactive Before / After Split Viewport */}
          <div
            className={`relative w-full select-none overflow-hidden rounded-2xl bg-[#070b14] ${
              scenario === "live_call"
                ? "min-h-[380px] sm:min-h-0 sm:aspect-[16/9]"
                : "min-h-[380px] sm:min-h-0 sm:aspect-[1918/823]"
            }`}
          >
            {/* Shared Base Layer */}
            {scenario === "live_call" ? (
              <video
                ref={videoRef}
                src={VIDEO_SRC}
                muted
                autoPlay
                playsInline
                preload="auto"
                disablePictureInPicture
                disableRemotePlayback
                controlsList="nodownload noplaybackrate noremoteplayback nofullscreen"
                onContextMenu={(e) => e.preventDefault()}
                aria-label="Silent slow-motion live interview call video"
                className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
              />
            ) : (
              <Image
                src={DSA_IMAGE_SRC}
                alt="LeetCode 74. Search a 2D Matrix coding interview screen"
                fill
                priority
                referrerPolicy="no-referrer"
                className="object-cover object-top pointer-events-none select-none"
              />
            )}

            {/* Layer 2 (Clipped Right Side from splitPct% to 100%): Quick Round AI Stealth Overlay Box */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ clipPath: `inset(0 0 0 ${splitPct}%)` }}
              aria-hidden="true"
            >
              <div className="absolute inset-0 bg-[#050914]/10" />

              {scenario === "live_call" ? (
                <div className="absolute inset-x-3 sm:inset-x-auto sm:left-[25%] sm:right-[4%] top-[14%] bottom-[11%] flex items-center justify-center">
                  <InterviewHelpOverlayCard
                    modeLabel="Quick Spoken (20-30s)"
                    question="What is React router"
                    timestamp="06:17 PM"
                    summary="React Router is a library that lets a React app show different pages or views based on the URL, without reloading the whole page."
                    points={[
                      {
                        label: "URL matching:",
                        code: "/about",
                        beforeCode: "Connects paths like ",
                        afterCode: " to the right component."
                      },
                      {
                        label: "Navigation:",
                        beforeCode: "Lets users move between views inside a single-page app."
                      }
                    ]}
                  />
                </div>
              ) : (
                <div className="absolute inset-x-3 sm:inset-x-auto sm:left-[52.5%] sm:right-[2%] top-[13%] bottom-[5%] flex items-center justify-center">
                  <InterviewHelpOverlayCard
                    modeLabel="Coding / DSA"
                    question="74. Search a 2D Matrix — O(log(m * n))"
                    timestamp="06:19 PM"
                    summary="Treat the sorted m × n matrix as a flattened sorted array and run binary search using mid // n and mid % n."
                    points={[
                      {
                        label: "Index mapping:",
                        code: "row = mid // n, col = mid % n",
                        beforeCode: "Compute coordinates with ",
                        afterCode: "."
                      },
                      {
                        label: "Complexity:",
                        code: "O(log(m * n))",
                        beforeCode: "Achieves ",
                        afterCode: " time and O(1) extra space."
                      }
                    ]}
                  />
                </div>
              )}
            </div>

            {/* Corner Before / After Indicators */}
            <div className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 rounded-xl bg-white/95 backdrop-blur-sm px-3 py-1.5 text-[11px] font-semibold text-[#0f172a] shadow-lg">
              <EyeOff className="w-3.5 h-3.5 text-[#64748b]" />
              <span>{active.beforeLabel}</span>
            </div>
            <div className="pointer-events-none absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-xl bg-[#0f172a]/92 backdrop-blur-sm px-3 py-1.5 text-[11px] font-semibold text-[#e9d5ff] shadow-lg">
              <ShieldCheck className="w-3.5 h-3.5 text-[#34d399]" />
              <span>{active.afterLabel}</span>
            </div>

            {/* Clearly Visible Scrollable Divider Line + Handle */}
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-[4px] -translate-x-1/2 bg-white shadow-[0_0_18px_rgba(167,139,250,0.95),0_0_8px_rgba(255,255,255,0.95)]"
              style={{ left: `${splitPct}%` }}
            >
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3 h-3 rounded-b-full bg-white shadow" />
              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-3 h-3 rounded-t-full bg-white shadow" />

              {/* Center Draggable Knob */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-14 rounded-full bg-white text-[#0f172a] shadow-[0_10px_30px_rgba(15,23,42,0.45),0_0_0_3px_rgba(167,139,250,0.85)] flex flex-col items-center justify-center gap-0.5">
                <MoveHorizontal className="w-5 h-5 text-[#7c3aed]" />
                <span className="text-[8px] font-mono font-bold uppercase tracking-tighter text-[#334155]">
                  Slide
                </span>
              </div>
            </div>

            {/* Full-Surface Interactive Range Slider */}
            <input
              type="range"
              suppressHydrationWarning
              min={8}
              max={92}
              step={0.5}
              value={splitPct}
              onPointerDown={() => {
                isDraggingRef.current = true;
              }}
              onPointerUp={() => {
                isDraggingRef.current = false;
                pauseUntilRef.current = performance.now() + 3000;
              }}
              onPointerCancel={() => {
                isDraggingRef.current = false;
              }}
              onChange={(e) => handleManualSplitChange(Number(e.target.value))}
              aria-label="Scroll left or right to compare Before and After stealth interview overlay"
              className="absolute inset-0 z-30 w-full h-full opacity-0 cursor-ew-resize"
            />
          </div>

          {/* Bottom Controls & Quick Presets */}
          <div className="px-4 py-3.5 rounded-b-2xl bg-[#f8fafc] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-5 text-[#475569] font-medium">
              <span className="inline-flex items-center gap-1.5">
                <EyeOff className="w-3.5 h-3.5 text-[#7c3aed]" />
                <span>Overlay disappears cleanly on the Before (Interviewer) side</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#059669]" />
                <span>Screen-share protected desktop &amp; browser workflow</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => handleManualSplitChange(84)}
                className="px-3 py-1.5 rounded-xl bg-white text-[#334155] font-medium shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:bg-[#f5f3ff] hover:text-[#6d28d9] transition-all cursor-pointer whitespace-nowrap"
              >
                Before (Clean)
              </button>
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => handleManualSplitChange(50)}
                className="px-3 py-1.5 rounded-xl bg-white text-[#334155] font-medium shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:bg-[#f5f3ff] hover:text-[#6d28d9] transition-all cursor-pointer whitespace-nowrap"
              >
                50 / 50 Split
              </button>
              <button
                type="button"
                suppressHydrationWarning
                onClick={() => handleManualSplitChange(16)}
                className="px-3 py-1.5 rounded-xl bg-white text-[#334155] font-medium shadow-[0_2px_8px_rgba(15,23,42,0.06)] hover:bg-[#fff1f2] hover:text-[#e11d48] transition-all cursor-pointer whitespace-nowrap"
              >
                After (Full Chat)
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

interface OverlayPoint {
  label: string;
  beforeCode: string;
  code?: string;
  afterCode?: string;
}

function InterviewHelpOverlayCard({
  modeLabel,
  question,
  timestamp,
  summary,
  points
}: {
  modeLabel: string;
  question: string;
  timestamp: string;
  summary: string;
  points: OverlayPoint[];
}) {
  return (
    <div className="w-full max-w-[660px] rounded-2xl border border-[#a78bfa]/40 bg-[#090e1a]/58 backdrop-blur-md shadow-[0_24px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.14)] overflow-hidden flex flex-col text-left font-landing-sans">
      {/* Top Bar */}
      <div className="px-3.5 py-2 border-b border-white/15 bg-[#0b1120]/50 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[11px] font-mono text-[#d8b4fe] [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#34d399]" />
          <span>Quick Round AI · Stealth Active</span>
        </div>
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/20 bg-[#0f172a]/60 text-[11px] font-medium text-white shadow-sm">
          <span>{modeLabel}</span>
          <ChevronDown className="w-3 h-3 text-[#cbd5e1]" />
        </div>
      </div>

      {/* Chat Feed Area */}
      <div className="p-2.5 sm:p-3.5 space-y-2 sm:space-y-2.5">
        <div className="flex justify-end">
          <div className="rounded-xl border border-[#a78bfa]/40 bg-[#3b2266]/65 px-3 py-1.5 text-xs font-semibold text-white shadow-sm [text-shadow:0_1px_2px_rgba(0,0,0,0.75)]">
            {question}
          </div>
        </div>

        <div className="rounded-xl border border-white/15 bg-[#090e1a]/55 p-2.5 sm:p-3 space-y-1.5 [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#c4b5fd]">Quick Round AI</span>
            <span className="font-mono text-[#cbd5e1]">{timestamp}</span>
          </div>

          <div className="pt-0.5 border-b border-white/15 pb-1">
            <h3 className="font-landing-sans text-sm font-bold text-white">
              Quick Summary
            </h3>
          </div>
          <p className="text-[11px] sm:text-xs text-[#f8fafc] leading-snug sm:leading-relaxed">
            {summary}
          </p>

          <div className="pt-0.5 border-b border-white/15 pb-1 hidden sm:block">
            <h4 className="font-landing-sans text-xs font-bold text-white">
              Key Talking Points
            </h4>
          </div>
          <ul className="space-y-1 text-[11px] sm:text-xs text-[#f1f5f9] hidden sm:block">
            {points.map((pt) => (
              <li key={pt.label} className="flex items-start gap-2">
                <span className="text-[#fbbf24] mt-0.5" aria-hidden="true">
                  •
                </span>
                <span>
                  <strong className="text-[#fde68a] font-semibold">{pt.label}</strong>{" "}
                  {pt.beforeCode}
                  {pt.code && (
                    <code className="bg-[#2e1d52]/75 text-[#e9d5ff] px-1.5 py-0.5 rounded border border-[#a78bfa]/40 font-mono text-[10.5px]">
                      {pt.code}
                    </code>
                  )}
                  {pt.afterCode}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Bottom Composer Bar */}
      <div className="px-2.5 sm:px-3 pb-2.5 pt-0.5">
        <div className="rounded-xl border border-white/15 bg-[#090e1a]/55 p-2 space-y-1.5 [text-shadow:0_1px_2px_rgba(0,0,0,0.75)]">
          <div className="flex items-center gap-2 text-[11px] text-[#cbd5e1]">
            <Paperclip className="w-3.5 h-3.5 text-[#e2e8f0] shrink-0" />
            <span className="truncate">
              Ask an interview question, paste an image (Ctrl+V), or attach code files...
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/15 bg-[#0f172a]/60 text-[10.5px] font-medium text-[#f8fafc]">
                <Headphones className="w-3 h-3 text-[#34d399]" />
                <span>Listen</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/15 bg-[#0f172a]/60 text-[10.5px] font-medium text-[#f8fafc]">
                <RotateCcw className="w-3 h-3 text-[#a78bfa]" />
                <span>Last 30s</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-white/15 bg-[#0f172a]/60 text-[10.5px] font-medium text-[#f8fafc]">
                <Camera className="w-3 h-3 text-[#f0abfc]" />
                <span>Read Screen</span>
              </span>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#fb7185] text-[10.5px] font-bold text-[#0f172a] shrink-0 shadow-sm">
              <Send className="w-3 h-3" />
              <span>Send</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
