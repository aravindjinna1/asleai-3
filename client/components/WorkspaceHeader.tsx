"use client";

import { Clock, Menu, Pause, Play, SlidersHorizontal, Sparkles } from "lucide-react";
import { formatCountdownClock, type UsageTimerState } from "@/shared/usage-timer";
import { OpacityRangeControl } from "./OpacityRangeControl";
import { BrandLogo } from "./BrandLogo";

interface WorkspaceHeaderProps {
  sidebarOpen: boolean;
  onOpenSidebar: () => void;
  onOpenMenuDrawer: () => void;
  opacity: number;
  onOpacityChange: (val: number) => void;
  usageTimer: UsageTimerState | null;
  remainingSeconds: number;
  timerRunning?: boolean;
  timerBusy?: boolean;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onOpenUpgradeModal: () => void;
}

export function WorkspaceHeader(props: WorkspaceHeaderProps) {
  const timer = props.usageTimer;
  const clockLabel = formatCountdownClock(props.remainingSeconds);
  const isFree = !timer || timer.tier === "free";
  const isPaused = Boolean(timer?.isPaused);
  const isExpired = Boolean(timer?.isExpired || props.remainingSeconds <= 0);
  const isRunning = Boolean(props.timerRunning && !isPaused && !isExpired);
  const isLow = props.remainingSeconds > 0 && props.remainingSeconds <= 300;

  return (
    <header
      style={{ backgroundColor: "rgba(22, 24, 30, var(--ws-chrome-alpha, 0.84))" }}
      className="qr-electron-drag ws-header-inner backdrop-blur-xl border-b border-white/10 shadow-[0_8px_28px_-14px_rgba(0,0,0,0.45)] px-2 lg:px-3.5 py-1.5 lg:py-2 flex flex-nowrap items-center justify-between gap-1 min-[480px]:gap-1.5 lg:gap-2.5 min-w-0 shrink-0"
    >
      <div className="flex items-center gap-1 min-[480px]:gap-1.5 lg:gap-3 min-w-0 shrink-0 lg:flex-1">
        {!props.sidebarOpen && (
          <button
            type="button"
            onClick={props.onOpenSidebar}
            aria-label="Open sidebar"
            title="Open sidebar"
            className="p-1 min-[480px]:p-1.5 lg:p-2 rounded-xl text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={props.onOpenSidebar}
          aria-label="Toggle sidebar"
          className={`p-1 min-[480px]:p-1.5 lg:p-2 rounded-xl text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0 md:hidden ${
            props.sidebarOpen ? "inline-flex" : "hidden"
          }`}
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-1.5 min-[480px]:gap-2 lg:gap-3 min-w-0">
          <div className="inline-flex items-center gap-1.5 shrink-0 select-none">
            <BrandLogo size={20} variant="dark" />
            <span className="font-landing-sans text-[11.5px] min-[480px]:text-[13px] lg:text-[15px] font-extrabold tracking-tight text-white whitespace-nowrap">
              Quick Round AI
            </span>
          </div>
          <OpacityRangeControl
            variant="header"
            opacity={props.opacity}
            onChange={props.onOpacityChange}
          />
        </div>
      </div>

      {/* Right-aligned single-line cluster: Usage Countdown & Workspace Menu */}
      <div className="flex items-center gap-1 min-[480px]:gap-1.5 lg:gap-2 shrink-0">
        {timer && isFree && (
          <div
            data-testid="workspace-timer-cluster"
            className="flex items-center gap-1 min-[480px]:gap-1.5 shrink-0"
          >
            <div
              data-timer-running={isRunning ? "true" : "false"}
              title={
                isExpired
                  ? "Usage limit reached — upgrade to continue"
                  : isPaused
                    ? `Free countdown paused (${timer.pausesRemaining}/${timer.maxPauses} pauses remaining)`
                    : isRunning
                      ? "Free timer is running continuously until you leave or exit"
                      : "Free timer — starts on your first AI question and stops when you leave"
              }
              className={`inline-flex items-center gap-1 lg:gap-1.5 px-1.5 min-[480px]:px-2 lg:px-2.5 py-1 lg:py-1.5 rounded-xl ring-1 text-[11px] lg:text-xs font-medium whitespace-nowrap shrink-0 ${
                isExpired
                  ? "bg-[#4c0519]/75 ring-[#fb7185]/60 text-[#fecdd3]"
                  : isPaused
                    ? "bg-[#451a03]/75 ring-[#fbbf24]/60 text-[#fde68a]"
                    : isLow
                      ? "bg-[#451a03]/60 ring-[#fbbf24]/45 text-[#fde68a]"
                      : isRunning
                        ? "bg-white/[0.08] ring-[#34d399]/40 text-white"
                        : "bg-white/[0.06] ring-white/14 text-white"
              }`}
            >
              {isRunning ? (
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full bg-[#34d399] animate-pulse shrink-0"
                />
              ) : (
                <Clock className="w-3 h-3 lg:w-3.5 lg:h-3.5 text-[#c4b5fd] shrink-0" />
              )}
              <span className="hidden xl:inline text-[11px] text-[#cbd5e1]">Free</span>
              <span
                data-testid="workspace-countdown-clock"
                className="font-mono tabular-nums font-bold"
              >
                {clockLabel}
              </span>
              {!isRunning && !isPaused && !isExpired && (
                <span
                  data-testid="workspace-timer-idle-badge"
                  className="hidden lg:inline text-[10px] font-medium text-[#94a3b8]"
                >
                  Ready
                </span>
              )}
            </div>

            {!isExpired && (
              isPaused ? (
                <button
                  type="button"
                  disabled={props.timerBusy}
                  onClick={props.onResumeTimer}
                  data-testid="resume-countdown-btn"
                  className="inline-flex items-center gap-1 lg:gap-1.5 px-1.5 min-[480px]:px-2 lg:px-2.5 py-1 lg:py-1.5 rounded-xl bg-[#059669] hover:bg-[#10b981] disabled:opacity-50 text-[11px] lg:text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={props.timerBusy || !timer.canPause}
                  onClick={props.onPauseTimer}
                  data-testid="pause-countdown-btn"
                  title={
                    timer.canPause
                      ? `Pause countdown (${timer.pausesRemaining} of ${timer.maxPauses} pauses left)`
                      : "All 3 free pauses have been used"
                  }
                  className="inline-flex items-center gap-1 lg:gap-1.5 px-1.5 min-[480px]:px-2 lg:px-2.5 py-1 lg:py-1.5 rounded-xl bg-white/[0.08] hover:bg-[#fbbf24]/20 ring-1 ring-white/15 hover:ring-[#fbbf24]/65 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] lg:text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-all"
                >
                  <Pause className="w-3 h-3 text-[#fbbf24]" />
                  <span>
                    {timer.canPause ? (
                      <>
                        Pause ({timer.pausesRemaining}
                        <span className="hidden min-[480px]:inline"> left</span>)
                      </>
                    ) : (
                      <>
                        0<span className="hidden min-[480px]:inline"> pauses</span> left
                      </>
                    )}
                  </span>
                </button>
              )
            )}

            <button
              type="button"
              onClick={props.onOpenUpgradeModal}
              data-testid="header-upgrade-btn"
              className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>Upgrade</span>
            </button>
          </div>
        )}

        {timer && !isFree && isExpired && (
          <div
            data-testid="workspace-timer-cluster"
            className="flex items-center gap-1.5 shrink-0"
          >
            <button
              type="button"
              onClick={props.onOpenUpgradeModal}
              data-testid="header-upgrade-btn"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-[#e11d48] hover:bg-[#be123c] text-[11px] sm:text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>Renew {timer.planName}</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={props.onOpenMenuDrawer}
          aria-label="Workspace menu"
          className="inline-flex items-center gap-1 lg:gap-1.5 px-1.5 min-[440px]:px-2 lg:px-3 py-1 lg:py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-white/15 hover:ring-[#a78bfa]/75 text-[11px] lg:text-xs font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,0,0,0.35)] transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#a78bfa]" />
          <span className="hidden min-[440px]:inline">Menu</span>
        </button>
      </div>
    </header>
  );
}

