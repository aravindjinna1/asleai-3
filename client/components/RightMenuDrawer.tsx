"use client";

import Link from "next/link";
import { ArrowRight, Clock, Monitor, Settings, ShieldCheck, Sparkles, User, X } from "lucide-react";
import { isStrictAdminEmail } from "@/shared/admin";
import { ANSWER_STYLES } from "@/shared/interview-helpers";
import { formatListenDuration } from "@/shared/profile";
import type { AnswerStyleId, PublicUser, TemplateSettings } from "@/shared/types";
import { formatCountdownClock, type UsageTimerState } from "@/shared/usage-timer";
import { OpacityRangeControl } from "./OpacityRangeControl";

interface RightMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  user: PublicUser | null;
  settings: TemplateSettings;
  onUpdateSettings: (patch: Partial<TemplateSettings>) => Promise<void>;
  onOpenSettingsModal: () => void;
  usageTimer?: UsageTimerState | null;
  remainingSeconds?: number;
  timerRunning?: boolean;
  onOpenUpgradeModal?: () => void;
  isElectron: boolean;
  opacity: number;
  onOpacityChange: (val: number) => void;
  alwaysOnTop: boolean;
  onAlwaysOnTopChange: (flag: boolean) => void;
  hideFromScreenShare: boolean;
  onHideFromScreenShareChange: (flag: boolean) => void;
}

export function RightMenuDrawer(props: RightMenuDrawerProps) {
  if (!props.open) return null;

  const answerStyleList = Object.values(ANSWER_STYLES);
  const timer = props.usageTimer || null;
  const isPaidTier = Boolean(timer && timer.tier !== "free");
  const effectiveRemaining = Math.max(0, props.remainingSeconds ?? timer?.remainingSeconds ?? 0);
  const effectiveTotal = Math.max(1, timer?.totalSeconds ?? 1);
  const effectiveUsed = Math.max(0, effectiveTotal - effectiveRemaining);
  const remainingPct = Math.max(0, Math.min(100, Math.round((effectiveRemaining / effectiveTotal) * 100)));
  const isExpired = Boolean(timer?.isExpired || effectiveRemaining <= 0);
  const isRunning = Boolean(props.timerRunning && !timer?.isPaused && !isExpired);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
        onClick={props.onClose}
        aria-hidden="true"
      />

      <aside
        className="relative z-10 w-[320px] sm:w-[355px] max-w-[92vw] h-full bg-[#16181e]/92 backdrop-blur-xl border-l border-white/10 shadow-[-16px_0_40px_-16px_rgba(0,0,0,0.65)] text-white flex flex-col overflow-hidden"
        aria-label="Workspace controls and configuration"
      >
        <div className="px-3.5 py-3 sm:px-4 sm:py-3.5 border-b border-white/10 flex items-center justify-between shrink-0">
          <h2 className="font-landing-display text-sm font-semibold text-white">Workspace Controls</h2>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close menu drawer"
            className="p-2 rounded-xl bg-white/[0.06] text-[#cbd5e1] hover:text-white hover:bg-white/15 ring-1 ring-white/10 cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-3.5 sm:p-4 space-y-4 sm:space-y-5 text-xs">
          {/* Pro & Premium Plan Countdown (kept inside right menu so main chat stays distraction-free) */}
          {timer && isPaidTier && (
            <section
              data-testid="drawer-usage-timer-card"
              data-timer-running={isRunning ? "true" : "false"}
              className={`rounded-2xl p-3.5 ring-1 space-y-3 ${
                isExpired
                  ? "bg-[#4c0519]/60 ring-[#fb7185]/50"
                  : isRunning
                    ? "bg-gradient-to-br from-[#1f1b38]/90 via-[#181b25] to-[#161922] ring-[#34d399]/40"
                    : "bg-white/[0.06] ring-white/12"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Clock className="w-3.5 h-3.5 text-[#c4b5fd] shrink-0" />
                  <span>{timer.planName} Plan Timer</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[10px] font-semibold uppercase tracking-wide ${
                    isExpired
                      ? "bg-[#fb7185]/20 text-[#fecdd3] ring-1 ring-[#fb7185]/40"
                      : isRunning
                        ? "bg-[#059669]/25 text-[#6ee7b7] ring-1 ring-[#34d399]/45"
                        : "bg-white/10 text-[#cbd5e1] ring-1 ring-white/15"
                  }`}
                >
                  {isRunning && (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#34d399] animate-pulse shrink-0"
                    />
                  )}
                  <span>{isExpired ? "Limit Reached" : isRunning ? "Running" : "Ready"}</span>
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">
                    Time Remaining
                  </div>
                  <div
                    data-testid="drawer-countdown-clock"
                    className={`font-mono tabular-nums text-2xl font-extrabold tracking-tight ${
                      isExpired ? "text-[#fb7185]" : "text-white"
                    }`}
                  >
                    {formatCountdownClock(effectiveRemaining)}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums text-[11px] text-[#cbd5e1]">
                  <div>{formatListenDuration(effectiveUsed)} used</div>
                  <div className="text-[#94a3b8]">
                    of {Math.round((timer.totalSeconds / 3600) * 10) / 10}h total
                  </div>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    isExpired ? "bg-[#fb7185]" : "bg-gradient-to-r from-[#a78bfa] to-[#34d399]"
                  }`}
                  style={{ width: `${remainingPct}%` }}
                />
              </div>

              <p className="text-[11px] text-[#cbd5e1] leading-relaxed">
                {isExpired
                  ? `Your ${timer.planName} monthly limit has ended. Renew or upgrade to continue.`
                  : "Starts on your 1st AI question and pauses automatically when you leave the workspace."}
              </p>

              <div className="flex items-center gap-2 pt-0.5">
                <Link
                  href="/profile"
                  onClick={props.onClose}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-white/12 text-[11px] font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <User className="w-3 h-3 text-[#c4b5fd]" />
                  <span>Check in Profile</span>
                </Link>
                {props.onOpenUpgradeModal && (
                  <button
                    type="button"
                    onClick={() => {
                      props.onClose();
                      props.onOpenUpgradeModal?.();
                    }}
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{isExpired ? "Renew" : "Plans"}</span>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Interview Mode & Round Style */}
          <section className="space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-semibold text-white">Interview Mode</div>
                <div className="text-[11px] text-[#cbd5e1]">
                  Wraps prompts with resume, JD, and style template
                </div>
              </div>
              <input
                type="checkbox"
                checked={props.settings.interviewMode}
                onChange={(e) => void props.onUpdateSettings({ interviewMode: e.target.checked })}
                className="w-4 h-4 accent-[#a78bfa] cursor-pointer"
              />
            </label>

            <div>
              <label
                htmlFor="drawer-answer-style"
                className="block font-semibold text-white mb-1.5"
              >
                Round Preset
              </label>
              <select
                id="drawer-answer-style"
                value={props.settings.answerStyle}
                onChange={(e) =>
                  void props.onUpdateSettings({ answerStyle: e.target.value as AnswerStyleId })
                }
                className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/15 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
              >
                {answerStyleList.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#181b21] text-white">
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white/[0.06] ring-1 ring-white/10 rounded-2xl p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-white">Candidate Profile</div>
                <div className="text-[11px] text-[#cbd5e1] truncate">
                  {props.settings.role || props.settings.companyName || props.settings.techStack
                    ? [props.settings.role, props.settings.companyName].filter(Boolean).join(" · ")
                    : "Configure role, resume & JD"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  props.onClose();
                  props.onOpenSettingsModal();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-[#7c3aed] ring-1 ring-white/15 hover:ring-[#a78bfa] text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap shrink-0 transition-all"
              >
                Personalize
              </button>
            </div>
          </section>

          {/* Live Call & Reliability Toggles */}
          <section className="pt-4 border-t border-white/10 space-y-2.5">
            <div className="font-semibold text-white">Live Call &amp; Reliability</div>

            {[
              {
                key: "autoSendOnSilence" as const,
                label: "Auto-Send on Silence (1.8s)",
                desc: "Submits spoken question after a natural pause"
              },
              {
                key: "contextWindowEnabled" as const,
                label: "Conversation Follow-Up Memory",
                desc: "Includes recent turns for multi-part follow-ups"
              },
              {
                key: "teleprompterMode" as const,
                label: "Teleprompter Bold Anchors",
                desc: "Emphasizes scannable key phrases inside answers"
              },
              {
                key: "regionSelectBeforeOcr" as const,
                label: "Crop Before Read Screen",
                desc: "Open interactive region cropper before sending"
              },
              {
                key: "compactMode" as const,
                label: "Compact Bubble Density",
                desc: "Reduces vertical padding for smaller viewports"
              }
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-3 py-1 cursor-pointer"
              >
                <div>
                  <div className="text-xs font-medium text-white">{item.label}</div>
                  <div className="text-[11px] text-[#9ca3af]">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(props.settings[item.key])}
                  onChange={(e) =>
                    void props.onUpdateSettings({ [item.key]: e.target.checked })
                  }
                  className="mt-0.5 w-4 h-4 accent-[#a78bfa] cursor-pointer shrink-0"
                />
              </label>
            ))}
          </section>

          {/* Overlay & Desktop Window Controls */}
          <section className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center gap-1.5 font-semibold text-white">
              <Monitor className="w-3.5 h-3.5 text-[#a78bfa]" />
              <span>Overlay &amp; Window Controls</span>
            </div>

            {!props.isElectron && (
              <p className="text-[11px] text-[#cbd5e1]">
                Workspace overlay translucency applies only to this AI chat view. Always On Top &amp; Screen Share hiding apply in Electron (<span className="font-mono text-[#c4b5fd]">npm run electron</span>).
              </p>
            )}

            <OpacityRangeControl
              variant="drawer"
              opacity={props.opacity}
              onChange={props.onOpacityChange}
            />

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-[#e2e8f0]">Always On Top</span>
              <input
                type="checkbox"
                disabled={!props.isElectron}
                checked={props.alwaysOnTop}
                onChange={(e) => props.onAlwaysOnTopChange(e.target.checked)}
                className="w-4 h-4 accent-[#a78bfa] disabled:opacity-45"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs text-[#e2e8f0]">Hide from Screen Share</span>
              <input
                type="checkbox"
                disabled={!props.isElectron}
                checked={props.hideFromScreenShare}
                onChange={(e) => props.onHideFromScreenShareChange(e.target.checked)}
                className="w-4 h-4 accent-[#a78bfa] disabled:opacity-45"
              />
            </label>
          </section>

          {/* Keyboard Shortcuts */}
          <section className="pt-4 border-t border-white/10 space-y-2">
            <div className="font-semibold text-white">Keyboard Shortcuts</div>
            <div className="space-y-1.5 text-[11px] text-[#cbd5e1]">
              {[
                ["Start / Stop Listening", "Alt+L"],
                ["Outside Mic Toggle", "Alt+V"],
                ["Ask Last 30s Audio", "Alt+A"],
                ["Read Screen", "Alt+R"],
                ["Clear Input", "Alt+X"],
                ["Toggle Controls Drawer", "Alt+M"],
                ["Submit / Generate", "Ctrl+Enter"],
                ["Analyze Screen and Generate", "Ctrl+Shift+Enter"],
                ["Toggle Chat Mode", "Ctrl+Alt+Enter"],
                ["Capture Screen", "Ctrl+Shift+S"],
                ["Delete Last Screenshot", "Ctrl+Delete"],
                ["Hide / Show Overlay", "Ctrl+/ · Alt+H"],
                ["Quit Application", "Ctrl+Q"],
                ["Relaunch Application", "Ctrl+Shift+R"],
                ["Move Window Vertically", "Ctrl+Shift+Up / Down"],
                ["Move Window Horizontally", "Ctrl+Shift+Left / Right"],
                ["Increase Transparency", "Ctrl+Plus / ="],
                ["Decrease Transparency", "Ctrl+Minus"]
              ].map(([label, key]) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span>{label}</span>
                  <kbd className="font-mono px-1.5 py-0.5 rounded-md bg-white/[0.08] ring-1 ring-white/15 text-white whitespace-nowrap shrink-0">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </section>

          {/* Footer links */}
          <section className="pt-4 border-t border-white/10 flex flex-col gap-2">
            {props.user?.isAdmin && isStrictAdminEmail(props.user.email) && (
              <Link
                href="/admin"
                onClick={props.onClose}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-xs font-semibold text-white transition-all"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Console</span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                props.onClose();
                props.onOpenSettingsModal();
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-[#7c3aed]/25 ring-1 ring-white/12 hover:ring-[#a78bfa] text-xs font-semibold text-white cursor-pointer transition-all"
            >
              <Settings className="w-3.5 h-3.5 text-[#c4b5fd]" />
              <span>Settings, Resume &amp; Template</span>
            </button>
            <Link
              href="/profile"
              onClick={props.onClose}
              className="relative w-full inline-flex items-center justify-center gap-2 py-2.5 px-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] ring-1 ring-white/12 text-xs font-medium text-[#e2e8f0] hover:text-white transition-all"
            >
              <User className="w-3.5 h-3.5 text-[#c4b5fd] shrink-0" />
              <span>Profile &amp; Remaining Time</span>
              <ArrowRight className="w-3 h-3 opacity-75 absolute right-3 top-1/2 -translate-y-1/2" />
            </Link>
            <Link
              href="/"
              className="w-full text-center py-2.5 px-3 rounded-xl ring-1 ring-white/12 text-xs font-medium text-[#e2e8f0] hover:text-white hover:bg-white/[0.08] transition-all"
            >
              Overview Page
            </Link>
          </section>
        </div>
      </aside>
    </div>
  );
}
