"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  ImagePlus,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Paperclip,
  Play,
  RotateCcw,
  Send,
  Square,
  X
} from "lucide-react";
import type { ChatAttachment } from "@/shared/types";
import type { ListenAudioSource } from "../lib/audio-listen";

interface ComposerBarProps {
  workspaceLocked?: boolean;
  lockReason?: "paused" | "expired" | null;
  onResumeTimer?: () => void;
  onOpenUpgradeModal?: () => void;
  prompt: string;
  onPromptChange: (value: string) => void;
  attachments: ChatAttachment[];
  onAddFiles: (files: FileList | File[], source?: "upload" | "paste") => Promise<void>;
  onRemoveAttachment: (idOrIdx: string | number) => void;
  onSend: () => void;
  onStopStreaming: () => void;
  isStreaming: boolean;
  isListening: boolean;
  listenSource: ListenAudioSource | null;
  onToggleListen: () => Promise<void>;
  onToggleMic: () => Promise<void>;
  onReplayLast30s: () => Promise<void>;
  hasRingAudio: boolean;
  onReadScreen: () => Promise<void>;
  isReadingScreen: boolean;
  hasCachedScreen: boolean;
  onStopCachedScreen: () => void;
  interimTranscript: string;
  statusBanner: {
    text: string;
    tone: "info" | "success" | "warn" | "error";
    actionLink?: { label: string; href: string };
  } | null;
  onDismissBanner: () => void;
  showFallbackBar: boolean;
  onToggleFallbackBar: (open: boolean) => void;
  onOcrActiveTab: () => Promise<void>;
  onOcrUrl: (url: string) => Promise<void>;
}

export function ComposerBar(props: ComposerBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadOcrInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [fallbackUrl, setFallbackUrl] = useState("");
  const [urlBusy, setUrlBusy] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const minH = window.innerWidth < 640 ? 38 : 52;
    const nextHeight = Math.min(148, Math.max(minH, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
    if (props.isListening) {
      el.scrollTop = el.scrollHeight;
    }
  }, [props.prompt, props.isListening]);

  async function handleCopyFullUrl() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {}
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (props.workspaceLocked) {
      e.preventDefault();
      return;
    }
    // Electron owns modified Enter shortcuts globally; don't also submit the composer here.
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey || e.altKey)) {
      e.preventDefault();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!props.isStreaming) {
        props.onSend();
      }
    }
  }

  async function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    if (props.workspaceLocked) {
      e.preventDefault();
      return;
    }
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      await props.onAddFiles(files, "paste");
    }
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    if (props.workspaceLocked) return;
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      await props.onAddFiles(e.dataTransfer.files, "upload");
    }
  }

  async function submitFallbackUrl(e: React.FormEvent) {
    e.preventDefault();
    if (props.workspaceLocked || !fallbackUrl.trim()) return;
    setUrlBusy(true);
    try {
      await props.onOcrUrl(fallbackUrl.trim());
    } finally {
      setUrlBusy(false);
    }
  }

  const isLocked = Boolean(props.workspaceLocked);
  const canSend = !isLocked && Boolean(props.prompt.trim() || props.attachments.length > 0);

  return (
    <div
      style={{ backgroundColor: "rgba(20, 22, 27, var(--ws-chrome-alpha, 0.84))" }}
      className="backdrop-blur-xl border-t border-white/10 px-2.5 sm:px-4 py-2 sm:py-3 shrink-0"
    >
      <div className="max-w-[860px] mx-auto space-y-2">
        {isLocked && (
          <div
            data-testid="workspace-locked-banner"
            className={`rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-3 shadow-sm ${
              props.lockReason === "paused"
                ? "bg-[#451a03]/85 ring-1 ring-[#fbbf24]/55 text-[#fde68a]"
                : "bg-[#4c0519]/85 ring-1 ring-[#fb7185]/55 text-[#fecdd3]"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium">
                {props.lockReason === "paused"
                  ? "Workspace paused — AI chat, Listen, and Read Screen are disabled until you resume."
                  : "Usage limit reached — upgrade to Pro or Premium on the Pricing page to continue."}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {props.lockReason === "paused" && props.onResumeTimer && (
                <button
                  type="button"
                  onClick={props.onResumeTimer}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#059669] hover:bg-[#10b981] text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Resume</span>
                </button>
              )}
              {props.onOpenUpgradeModal && (
                <button
                  type="button"
                  onClick={props.onOpenUpgradeModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7c3aed] hover:bg-[#e11d48] text-[11px] font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <span>View Plans</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Status feedback */}
        {props.statusBanner && (
          <div className="space-y-1.5">
            <div
              className={`rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-3 shadow-sm ${
                props.statusBanner.tone === "error"
                  ? "bg-[#4c0519]/85 ring-1 ring-[#fb7185]/60 text-[#fecdd3]"
                  : props.statusBanner.tone === "warn"
                    ? "bg-[#451a03]/85 ring-1 ring-[#fbbf24]/60 text-[#fde68a]"
                    : props.statusBanner.tone === "success"
                      ? "bg-[#064e3b]/85 ring-1 ring-[#34d399]/60 text-[#a7f3d0]"
                      : "bg-[#2e1065]/85 ring-1 ring-[#a78bfa]/60 text-[#e9d5ff]"
              }`}
            >
              <span className="truncate font-medium">{props.statusBanner.text}</span>
              <div className="flex items-center gap-2 shrink-0">
                {props.statusBanner.actionLink && (
                  <a
                    href={props.statusBanner.actionLink.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#7c3aed] hover:bg-[#e11d48] text-[11px] font-semibold text-white whitespace-nowrap transition-colors"
                  >
                    {props.statusBanner.actionLink.label}
                  </a>
                )}
                <button
                  type="button"
                  onClick={props.onDismissBanner}
                  aria-label="Dismiss status message"
                  className="p-0.5 text-white/75 hover:text-white cursor-pointer shrink-0 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Capture Fallback Bar */}
        {props.showFallbackBar && (
          <div className="rounded-2xl bg-[#181b21]/92 backdrop-blur-lg ring-1 ring-white/12 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.55)] p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">
                Screen &amp; Window Capture Options
              </span>
              <button
                type="button"
                onClick={() => props.onToggleFallbackBar(false)}
                className="text-[#cbd5e1] hover:text-white cursor-pointer transition-colors"
                aria-label="Close capture helper"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={uploadOcrInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void props.onAddFiles(e.target.files, "upload");
                    e.target.value = "";
                  }
                }}
              />
              <button
                type="button"
                onClick={() => uploadOcrInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-white/12 hover:ring-[#a78bfa]/70 text-white font-medium cursor-pointer transition-all"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#c4b5fd]" />
                <span>Upload Screenshot</span>
              </button>
              <button
                type="button"
                onClick={() => void props.onOcrActiveTab()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-white/12 hover:ring-[#a78bfa]/70 text-white font-medium cursor-pointer transition-all"
              >
                <Globe className="w-3.5 h-3.5 text-[#c4b5fd]" />
                <span>Read Active Tab</span>
              </button>
              <a
                href="/workspace"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white whitespace-nowrap transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Full Window</span>
              </a>
              <button
                type="button"
                onClick={() => void handleCopyFullUrl()}
                title="Copy workspace URL to open in a new tab"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] ring-1 ring-white/12 text-[#e2e8f0] hover:text-white font-medium cursor-pointer transition-all"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#34d399]" />
                    <span className="text-[#6ee7b7]">Copied URL</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-[#c4b5fd]" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
            <form onSubmit={submitFallbackUrl} className="flex items-center gap-2">
              <input
                type="url"
                value={fallbackUrl}
                onChange={(e) => setFallbackUrl(e.target.value)}
                placeholder="https://... extract text from a web page URL"
                className="flex-1 px-3 py-2 rounded-xl bg-black/30 ring-1 ring-white/15 text-xs text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
              />
              <button
                type="submit"
                disabled={urlBusy || !fallbackUrl.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] disabled:opacity-50 text-xs font-semibold text-white cursor-pointer whitespace-nowrap transition-colors"
              >
                {urlBusy ? "Capturing..." : "Read URL"}
              </button>
            </form>
          </div>
        )}

        {/* Composer Input Surface */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => void handleDrop(e)}
          style={{
            backgroundColor: dragActive
              ? "rgba(124, 58, 237, 0.24)"
              : "rgba(28, 31, 38, var(--ws-glass-alpha, 0.76))"
          }}
          className={`rounded-2xl backdrop-blur-lg transition-all ${
            dragActive
              ? "ring-2 ring-[#a78bfa] shadow-[0_14px_34px_-12px_rgba(0,0,0,0.5)]"
              : props.isListening
                ? props.listenSource === "mic"
                  ? "ring-1 ring-[#38bdf8]/65 shadow-[0_0_24px_-8px_rgba(56,189,248,0.45)]"
                  : "ring-1 ring-[#34d399]/65 shadow-[0_0_24px_-8px_rgba(52,211,153,0.45)]"
                : "ring-1 ring-white/14 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.5)]"
          }`}
        >
          {/* Attachment Preview Strip */}
          {props.attachments.length > 0 && (
            <div className="px-3 pt-2.5 flex flex-wrap gap-2">
              {props.attachments.map((att, idx) => (
                <div
                  key={att.id || `${att.name}-${idx}`}
                  className="inline-flex items-center gap-2 bg-white/[0.08] ring-1 ring-white/14 rounded-xl px-2.5 py-1.5 text-xs max-w-[230px]"
                >
                  {att.kind === "image" && att.imageDataUrl ? (
                    <img
                      src={att.imageDataUrl}
                      alt={att.name}
                      className="w-7 h-7 rounded-lg object-cover shrink-0 ring-1 ring-white/15"
                    />
                  ) : (
                    <FileText className="w-4 h-4 text-[#c4b5fd] shrink-0" />
                  )}
                  <span className="truncate text-white font-medium text-[11px]">{att.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${att.name}`}
                    onClick={() => props.onRemoveAttachment(att.id || idx)}
                    className="p-0.5 text-[#cbd5e1] hover:text-[#fb7185] cursor-pointer shrink-0 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Left paperclip + textarea */}
          <div className="flex items-end gap-1.5 sm:gap-2 px-2.5 sm:px-3 pt-2 pb-1.5 sm:pt-2.5 sm:pb-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.txt,.md,.js,.jsx,.ts,.tsx,.py,.java,.go,.rs,.cpp,.c,.h,.json,.yaml,.yml,.sql,.html,.css,.csv,.log"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void props.onAddFiles(e.target.files, "upload");
                  e.target.value = "";
                }
              }}
            />
            <button
              type="button"
              disabled={isLocked}
              onClick={() => fileInputRef.current?.click()}
              title="Attach image, screenshot, or code file"
              aria-label="Attach image or file"
              className="p-1.5 sm:p-2 rounded-xl text-[#cbd5e1] hover:text-[#c4b5fd] hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              disabled={isLocked}
              value={props.prompt}
              onChange={(e) => props.onPromptChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={(e) => void handlePaste(e)}
              placeholder={
                isLocked
                  ? props.lockReason === "paused"
                    ? "Countdown is paused — click Resume to unlock workspace..."
                    : "Usage timer ended — upgrade to Pro or Premium to continue..."
                  : props.isListening
                    ? props.listenSource === "mic"
                      ? "Listening via outside microphone — words stream here live..."
                      : "Listening to system audio — words stream here live..."
                    : "Ask an interview question, paste an image (Ctrl+V), or attach code files..."
              }
              className="flex-1 bg-transparent resize-none text-xs sm:text-sm text-white placeholder:text-[#9ca3af] disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none py-1.5 max-h-36 custom-scroll"
            />
          </div>

          {/* Action Toolbar Row */}
          <div className="px-2.5 sm:px-3 py-1.5 sm:py-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Mutually exclusive Audio Source Cluster: System-Only vs Outside Mic */}
              <div
                role="group"
                aria-label="Live Speech Source"
                className="inline-flex items-center gap-1 p-0.5 rounded-xl bg-white/[0.04] ring-1 ring-white/10"
              >
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => void props.onToggleListen()}
                  title="Listen to System Audio Only (speakers & earphones — zero outside room noise) · Alt+L"
                  aria-label={
                    props.isListening && props.listenSource === "system"
                      ? "Stop System Audio Listen"
                      : "Listen to System Audio Only"
                  }
                  aria-pressed={props.isListening && props.listenSource === "system"}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] ring-1 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    props.isListening && props.listenSource === "system"
                      ? "bg-[#fb7185]/22 ring-[#fb7185]/60 text-[#fecdd3] hover:bg-[#fb7185]/32"
                      : "bg-[#34d399]/18 hover:bg-[#34d399]/28 ring-[#34d399]/50 text-[#6ee7b7]"
                  }`}
                >
                  {props.isListening && props.listenSource === "system" ? (
                    <>
                      <Square className="w-3 h-3 fill-[#fb7185] text-[#fb7185]" />
                      <span>Stop Listen</span>
                    </>
                  ) : (
                    <>
                      <Headphones className="w-3.5 h-3.5 text-[#34d399]" />
                      <span>Listen</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => void props.onToggleMic()}
                  title="Capture Outside Voice via Microphone (noise suppressed — switches off system audio) · Alt+V"
                  aria-label={
                    props.isListening && props.listenSource === "mic"
                      ? "Stop Outside Mic"
                      : "Listen via Outside Mic"
                  }
                  aria-pressed={props.isListening && props.listenSource === "mic"}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] ring-1 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    props.isListening && props.listenSource === "mic"
                      ? "bg-[#fb7185]/22 ring-[#fb7185]/60 text-[#fecdd3] hover:bg-[#fb7185]/32"
                      : "bg-[#38bdf8]/16 hover:bg-[#38bdf8]/26 ring-[#38bdf8]/45 text-[#7dd3fc]"
                  }`}
                >
                  {props.isListening && props.listenSource === "mic" ? (
                    <>
                      <MicOff className="w-3.5 h-3.5 text-[#fb7185]" />
                      <span>Stop Mic</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-[#38bdf8]" />
                      <span>Outside Mic</span>
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                disabled={isLocked}
                onClick={() => void props.onReplayLast30s()}
                title={
                  props.hasRingAudio
                    ? "Transcribe the last 30 seconds of captured audio"
                    : "Start Listen or Outside Mic first to buffer audio"
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#a78bfa]/18 hover:bg-[#a78bfa]/28 ring-1 ring-[#a78bfa]/45 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-[#ddd6fe] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#c4b5fd]" />
                <span>Last 30s</span>
              </button>

              <button
                type="button"
                disabled={isLocked || props.isReadingScreen}
                onClick={() => void props.onReadScreen()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#f0abfc]/16 hover:bg-[#f0abfc]/26 ring-1 ring-[#f0abfc]/45 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-[#f5d0fe] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                {props.isReadingScreen ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f0abfc]" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-[#f0abfc]" />
                )}
                <span>Read Screen</span>
              </button>

              {props.hasCachedScreen && (
                <button
                  type="button"
                  onClick={props.onStopCachedScreen}
                  title="Stop cached browser screen and system audio share"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl ring-1 ring-white/15 bg-white/[0.08] text-[11px] font-medium text-[#e2e8f0] hover:text-[#fecdd3] hover:ring-[#fb7185]/55 cursor-pointer whitespace-nowrap shrink-0 transition-all"
                >
                  <span>Share linked · Stop</span>
                </button>
              )}

              {props.isListening && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-medium whitespace-nowrap shrink-0 ${
                    props.listenSource === "mic"
                      ? "bg-[#0c4a6e]/65 ring-1 ring-[#38bdf8]/45 text-[#bae6fd]"
                      : "bg-[#064e3b]/65 ring-1 ring-[#34d399]/40 text-[#a7f3d0]"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      props.listenSource === "mic" ? "bg-[#38bdf8]" : "bg-[#34d399]"
                    }`}
                  />
                  <span>
                    {props.listenSource === "mic"
                      ? props.interimTranscript
                        ? "Outside Mic · Dictating..."
                        : "Outside Mic · Live"
                      : props.interimTranscript
                        ? "System Audio · Dictating..."
                        : "System Audio · Live"}
                  </span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {props.isStreaming ? (
                <button
                  type="button"
                  onClick={props.onStopStreaming}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#e11d48] hover:bg-[#be123c] text-xs font-semibold text-white shadow-[0_6px_16px_-6px_rgba(225,29,72,0.55)] transition-all cursor-pointer whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={props.onSend}
                  data-testid="composer-send-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-white shadow-[0_6px_18px_-6px_rgba(124,58,237,0.5)] transition-all cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
