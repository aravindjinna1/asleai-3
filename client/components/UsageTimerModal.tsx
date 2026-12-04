"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock,
  Lock,
  PauseCircle,
  Play,
  Sparkles,
  X
} from "lucide-react";
import { formatInr, formatUsd } from "@/shared/pricing";
import { formatCountdownClock, type UsageTimerState } from "@/shared/usage-timer";
import { useLiveStorefront } from "../lib/use-live-pricing";

export type UsageTimerModalReason = "initial" | "paused" | "expired" | null;

interface UsageTimerModalProps {
  open: boolean;
  reason: UsageTimerModalReason;
  timer: UsageTimerState | null;
  remainingSeconds: number;
  busy?: boolean;
  errorMessage?: string | null;
  onDismiss: () => void;
  onResume: () => Promise<void>;
  onGoToPricing: (planId?: string) => void;
}

export function UsageTimerModal(props: UsageTimerModalProps) {
  const { cards, loading } = useLiveStorefront();
  const { open, reason, onDismiss } = props;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && reason !== "expired") {
        onDismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, reason, onDismiss]);

  if (!props.open || !props.reason || !props.timer) return null;

  const paidPlans = cards.filter((c) => !c.isTrial && c.isActive !== false && c.id !== "trial");
  const isExpired = props.reason === "expired" || props.timer.isExpired;
  const isPaused = props.reason === "paused" && !isExpired;
  const clockLabel = formatCountdownClock(props.remainingSeconds);

  const badgeText = isExpired
    ? props.timer.tier === "free"
      ? "30-Minute Free Limit Reached"
      : `${props.timer.planName} Monthly Limit Reached`
    : isPaused
      ? "Countdown Paused · Workspace Locked"
      : "Free Trial Active · Upgrade Anytime";

  const headingText = isExpired
    ? "Upgrade to Pro or Premium to Continue"
    : isPaused
      ? "Your Workspace Countdown is Paused"
      : "Unlock Full-Length Monthly AI Sessions";

  const subtitleText = isExpired
    ? props.timer.tier === "free"
      ? "Your 30-minute free workspace trial has ended. Choose Pro (10 hrs/mo) or Premium (35 hrs/mo) on our Pricing page to keep using AI Chat, Listen, and Read Screen."
      : `You have used all included active AI hours for your ${props.timer.planName} plan this period. Upgrade or renew on our Pricing page to unlock more hours.`
    : isPaused
      ? `AI Chat, Send, Listen, and Read Screen are disabled while paused. You have ${props.timer.pausesRemaining} of ${props.timer.maxPauses} free pauses remaining, with ${clockLabel} left on your timer.`
      : `Your ${clockLabel} free trial starts on your first AI question and stops automatically when you leave the workspace (up to ${props.timer.maxPauses} manual pauses allowed). Upgrade to Pro or Premium anytime.`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="usage-timer-modal-title"
      data-testid="usage-timer-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/75 backdrop-blur-md overflow-hidden"
    >
      <div className="w-full max-w-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] rounded-2xl sm:rounded-3xl bg-[#161922] ring-1 ring-white/15 shadow-[0_32px_90px_-18px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col">
        {/* Pinned Header Band (Close X button is always visible regardless of window height) */}
        <div className="px-3.5 py-3 sm:px-6 sm:pt-5 sm:pb-4 border-b border-white/10 bg-gradient-to-br from-[#231b3a]/90 via-[#181b25] to-[#161922] flex items-start justify-between gap-2 sm:gap-4 shrink-0">
          <div className="space-y-1 sm:space-y-2 min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-xl bg-white/[0.08] ring-1 ring-white/12 text-[10.5px] sm:text-[11px] font-semibold text-[#e9d5ff]">
              {isExpired ? (
                <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#fb7185] shrink-0" />
              ) : isPaused ? (
                <PauseCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#fbbf24] shrink-0" />
              ) : (
                <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#a78bfa] shrink-0" />
              )}
              <span className="truncate">{badgeText}</span>
            </div>

            <h2
              id="usage-timer-modal-title"
              className="font-landing-display text-base sm:text-xl font-semibold tracking-tight text-white leading-snug [text-wrap:balance]"
            >
              {headingText}
            </h2>

            <p className="text-[11px] sm:text-xs text-[#cbd5e1] leading-relaxed max-w-2xl line-clamp-3 sm:line-clamp-none">
              {subtitleText}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl bg-black/35 ring-1 ring-white/12 text-right">
              <div className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#94a3b8]">
                Remaining
              </div>
              <div
                data-testid="modal-remaining-clock"
                className={`font-mono tabular-nums text-sm sm:text-lg font-bold ${
                  isExpired
                    ? "text-[#fb7185]"
                    : isPaused
                      ? "text-[#fbbf24]"
                      : "text-[#34d399]"
                }`}
              >
                {clockLabel}
              </div>
            </div>

            {!isExpired && (
              <button
                type="button"
                onClick={props.onDismiss}
                data-testid="usage-modal-close-btn"
                aria-label="Close upgrade dialog"
                className="p-2 rounded-xl bg-white/[0.08] text-[#cbd5e1] hover:text-white hover:bg-white/15 ring-1 ring-white/12 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Middle Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
          {props.errorMessage && (
            <div className="rounded-xl bg-[#4c0519]/80 ring-1 ring-[#fb7185]/50 px-3 py-2 text-xs text-[#fecdd3]">
              {props.errorMessage}
            </div>
          )}

          {props.timer.tier === "free" && (
            <div className="grid grid-cols-3 gap-2 rounded-xl sm:rounded-2xl bg-white/[0.04] ring-1 ring-white/10 p-2.5 sm:p-3 text-[11px] sm:text-xs">
              <div>
                <div className="text-[#94a3b8] text-[10px] sm:text-[11px]">Free Quota</div>
                <div className="font-semibold text-white font-mono tabular-nums">30m total</div>
              </div>
              <div>
                <div className="text-[#94a3b8] text-[10px] sm:text-[11px]">Pauses Used</div>
                <div className="font-semibold text-white font-mono tabular-nums">
                  {props.timer.pauseCount} / {props.timer.maxPauses}
                </div>
              </div>
              <div>
                <div className="text-[#94a3b8] text-[10px] sm:text-[11px]">Pauses Left</div>
                <div className="font-semibold text-[#c4b5fd] font-mono tabular-nums">
                  {props.timer.pausesRemaining} left
                </div>
              </div>
            </div>
          )}

          {/* Paid Plans Grid (Pro & Premium from DB pricing_cards) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {loading && paidPlans.length === 0 ? (
              <div className="col-span-2 py-6 text-center text-xs text-[#94a3b8]">
                Loading Pro &amp; Premium plans...
              </div>
            ) : (
              paidPlans.map((plan, idx) => {
                const isPro = plan.id === "pro" || idx === 0;
                const hours = Number(plan.listenHoursLimit ?? (isPro ? 10 : 35));
                return (
                  <div
                    key={plan.id}
                    data-testid={`usage-modal-plan-${plan.id}`}
                    className={`rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between gap-3 transition-all ${
                      isPro
                        ? "bg-gradient-to-b from-[#2a1f4d]/80 to-[#1a1d28] ring-2 ring-[#a78bfa]/65 shadow-[0_18px_40px_-14px_rgba(124,58,237,0.35)]"
                        : "bg-[#1b1f2a] ring-1 ring-white/14 hover:ring-[#f0abfc]/60"
                    }`}
                  >
                    <div className="space-y-2 sm:space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-landing-sans text-base sm:text-lg font-bold text-white">
                          {plan.name}
                        </h3>
                        {plan.tierHighlight && (
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase tracking-wide ${
                              isPro
                                ? "bg-[#7c3aed]/35 text-[#e9d5ff] ring-1 ring-[#a78bfa]/50"
                                : "bg-white/10 text-[#cbd5e1] ring-1 ring-white/15"
                            }`}
                          >
                            {plan.tierHighlight}
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="font-landing-sans text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                          {formatInr(plan.launchInr)}
                        </span>
                        <span className="text-[11px] sm:text-xs text-[#94a3b8]">
                          first month · then {formatInr(plan.regularInr)}/mo ({formatUsd(plan.regularUsd)})
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#34d399]">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{hours} hrs / month · Starts on First Question</span>
                      </div>

                      <p className="text-[11px] sm:text-xs text-[#cbd5e1] leading-relaxed">{plan.tagline}</p>

                      <ul className="space-y-1 pt-0.5">
                        {plan.features.slice(0, 3).map((feat) => (
                          <li
                            key={feat}
                            className="flex items-start gap-2 text-[11px] sm:text-xs text-[#e2e8f0]"
                          >
                            <Check className="w-3.5 h-3.5 text-[#34d399] shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => props.onGoToPricing(plan.id)}
                      className={`w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                        isPro
                          ? "bg-[#7c3aed] hover:bg-[#e11d48] text-white shadow-[0_10px_24px_-8px_rgba(124,58,237,0.6)]"
                          : "bg-white/12 hover:bg-[#7c3aed] text-white ring-1 ring-white/15"
                      }`}
                    >
                      <span>Purchase {plan.name}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Pinned Footer Action Row */}
        <div className="px-3.5 py-2.5 sm:px-5 sm:py-3.5 border-t border-white/10 bg-black/30 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {isPaused && props.timer.canResume && (
              <button
                type="button"
                disabled={props.busy}
                onClick={() => void props.onResume()}
                data-testid="modal-resume-countdown-btn"
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#10b981] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{props.busy ? "Resuming..." : "Resume Countdown"}</span>
              </button>
            )}

            {!isExpired && !isPaused && (
              <button
                type="button"
                onClick={props.onDismiss}
                data-testid="modal-continue-free-btn"
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
              >
                <span>Continue Free Usage ({clockLabel})</span>
              </button>
            )}

            {isExpired && (
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-white/12 text-xs font-medium text-[#cbd5e1] hover:text-white whitespace-nowrap transition-colors"
              >
                <span>View Profile &amp; Billing</span>
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => props.onGoToPricing()}
            data-testid="modal-view-pricing-btn"
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white shadow-[0_8px_22px_-6px_rgba(124,58,237,0.5)] cursor-pointer whitespace-nowrap transition-colors"
          >
            <span>View Pricing Page</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
