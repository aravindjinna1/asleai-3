"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, Code2, ListChecks, Minimize2, Sparkles } from "lucide-react";
import type { ChatMessage } from "@/shared/types";
import { formatMarkdown } from "../lib/markdown";

export interface UiChatMessage extends ChatMessage {
  pending?: boolean;
  bookmarkSaved?: boolean;
}

interface ChatFeedProps {
  messages: UiChatMessage[];
  streamingText: string;
  streamingProvider: string;
  streamingInfo: string;
  isStreaming: boolean;
  workspaceLocked?: boolean;
  teleprompterMode: boolean;
  onQuickPrompt: (prompt: string) => void;
  onFollowUp: (instruction: string, userQuestion: string, assistantAnswer: string) => void;
  onSaveBookmark: (msgId: string, question: string, answer: string, provider: string) => Promise<void>;
}

const STARTER_PROMPTS = [
  "Explain React reconciliation and Fiber scheduling in 30 seconds",
  "How does Node.js event loop handle microtasks vs timers?",
  "Design a rate limiter for an API gateway using Redis"
];

export function ChatFeed(props: ChatFeedProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [props.messages.length, props.streamingText, props.isStreaming]);

  function handleContainerClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const copyBtn = target.closest(".copy-code-btn") as HTMLButtonElement | null;
    if (!copyBtn) return;
    const card = copyBtn.closest(".code-block-card");
    const codeEl = card?.querySelector("pre code");
    if (!codeEl) return;
    const codeText = codeEl.textContent || "";
    navigator.clipboard
      .writeText(codeText)
      .then(() => {
        const prev = copyBtn.textContent;
        copyBtn.textContent = "Copied";
        setTimeout(() => {
          copyBtn.textContent = prev || "Copy code";
        }, 1400);
      })
      .catch(() => {});
  }

  function findPrecedingUserQuestion(idx: number): string {
    for (let i = idx - 1; i >= 0; i--) {
      if (props.messages[i]?.role === "user") {
        return props.messages[i].text || "";
      }
    }
    return "";
  }

  return (
    <div
      ref={feedRef}
      onClick={handleContainerClick}
      className={`flex-1 min-h-0 overflow-y-auto custom-scroll px-3 sm:px-4 py-3 sm:py-6 ${
        props.teleprompterMode ? "teleprompter-on" : ""
      }`}
    >
      <div className="max-w-[860px] mx-auto space-y-3 sm:space-y-5">
        {props.messages.length === 0 && !props.isStreaming ? (
          <div className="py-3 sm:py-10 px-1 sm:px-4 text-center space-y-3 sm:space-y-6">
            <div className="max-w-lg mx-auto space-y-1.5 sm:space-y-2.5">
              <h1 className="font-landing-display text-lg sm:text-[1.85rem] font-semibold tracking-tight text-white [text-wrap:balance]">
                Ready for your interview question
              </h1>
              <p className="text-xs sm:text-sm text-[#e2e8f0] leading-relaxed">
                Click <span className="text-[#34d399] font-semibold">Listen</span> to transcribe live speaker audio, use{" "}
                <span className="text-[#c4b5fd] font-semibold">Read Screen</span> to attach a stealth screenshot, or drop code files directly into the composer below.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3.5 max-w-2xl mx-auto text-left">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={props.workspaceLocked}
                  onClick={() => props.onQuickPrompt(prompt)}
                  style={{ backgroundColor: "rgba(30, 33, 40, var(--ws-glass-alpha, 0.72))" }}
                  className="text-left backdrop-blur-md rounded-xl sm:rounded-2xl p-2.5 sm:p-4 text-[11.5px] sm:text-xs font-medium text-[#f1f5f9] hover:text-white leading-snug sm:leading-relaxed shadow-[0_12px_30px_-12px_rgba(0,0,0,0.48)] hover:shadow-[0_16px_36px_-12px_rgba(167,139,250,0.3)] ring-1 ring-white/12 hover:ring-[#a78bfa]/75 disabled:opacity-45 disabled:cursor-not-allowed transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          props.messages.map((msg, idx) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="bubble-card max-w-[85%] bg-[#7c3aed]/90 ring-1 ring-[#a78bfa]/45 rounded-2xl px-4 py-3 text-sm text-white shadow-[0_12px_28px_-10px_rgba(124,58,237,0.48)] space-y-2.5">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {msg.attachments.map((att, aIdx) =>
                          att.kind === "image" && att.imageDataUrl ? (
                            <div
                              key={`${att.name}-${aIdx}`}
                              className="rounded-xl overflow-hidden border border-white/25 bg-black/35 max-w-[180px]"
                            >
                              <img
                                src={att.imageDataUrl}
                                alt={att.name}
                                className="max-h-28 w-auto object-cover block"
                              />
                              <div className="px-2 py-1 text-[10px] font-mono text-white/90 truncate">
                                {att.name}
                              </div>
                            </div>
                          ) : (
                            <span
                              key={`${att.name}-${aIdx}`}
                              className="text-[11px] font-mono text-white bg-white/15 border border-white/25 rounded-md px-2 py-0.5"
                            >
                              {att.name}
                            </span>
                          )
                        )}
                      </div>
                    )}
                    <div className="whitespace-pre-wrap break-words leading-relaxed">{msg.text}</div>
                  </div>
                </div>
              );
            }

            const prevQuestion = findPrecedingUserQuestion(idx);
            const providerLabel = "Quick Round AI";

            return (
              <div key={msg.id} className="space-y-2.5">
                <div
                  style={{ backgroundColor: "rgba(26, 29, 36, var(--ws-glass-alpha, 0.74))" }}
                  className="bubble-card bubble-ai backdrop-blur-xl rounded-2xl px-5 py-4 shadow-[0_16px_42px_-14px_rgba(0,0,0,0.55)] ring-1 ring-white/12"
                >
                  <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10 text-xs text-[#9ca3af]">
                    <span className="font-semibold text-[#c4b5fd]">{providerLabel}</span>
                    <span className="font-mono text-[11px] tabular-nums" suppressHydrationWarning>
                      {mounted && msg.createdAt
                        ? new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit"
                          })
                        : ""}
                    </span>
                  </div>

                  <div
                    className="bubble-content text-[14.5px] leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: formatMarkdown(msg.text) }}
                  />
                </div>

                {/* Follow-up Action Bar */}
                <div className="flex flex-wrap items-center gap-1.5 pl-1">
                  <button
                    type="button"
                    disabled={props.isStreaming || props.workspaceLocked}
                    onClick={() =>
                      props.onFollowUp(
                        "Make the previous answer much shorter (around 3 crisp sentences I can speak in 15 seconds).",
                        prevQuestion,
                        msg.text
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/[0.08] hover:bg-[#7c3aed]/25 ring-1 ring-white/12 hover:ring-[#a78bfa]/70 text-[11px] font-semibold text-[#f1f5f9] hover:text-white shadow-[0_4px_12px_-4px_rgba(0,0,0,0.4)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-all"
                  >
                    <Minimize2 className="w-3 h-3" />
                    <span>Shorter</span>
                  </button>

                  <button
                    type="button"
                    disabled={props.isStreaming || props.workspaceLocked}
                    onClick={() =>
                      props.onFollowUp(
                        "Convert the previous answer into 4 short speakable bullet points with bold anchor words.",
                        prevQuestion,
                        msg.text
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/[0.08] hover:bg-[#7c3aed]/25 ring-1 ring-white/12 hover:ring-[#a78bfa]/70 text-[11px] font-semibold text-[#f1f5f9] hover:text-white shadow-[0_4px_12px_-4px_rgba(0,0,0,0.4)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-all"
                  >
                    <ListChecks className="w-3 h-3" />
                    <span>Speakable Bullets</span>
                  </button>

                  <button
                    type="button"
                    disabled={props.isStreaming || props.workspaceLocked}
                    onClick={() =>
                      props.onFollowUp(
                        "Show only clean, production-ready code for the previous answer with minimal inline comments.",
                        prevQuestion,
                        msg.text
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/[0.08] hover:bg-[#7c3aed]/25 ring-1 ring-white/12 hover:ring-[#a78bfa]/70 text-[11px] font-semibold text-[#f1f5f9] hover:text-white shadow-[0_4px_12px_-4px_rgba(0,0,0,0.4)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-all"
                  >
                    <Code2 className="w-3 h-3" />
                    <span>Code Only</span>
                  </button>

                  <button
                    type="button"
                    disabled={props.isStreaming || props.workspaceLocked}
                    onClick={() =>
                      props.onFollowUp(
                        "List the top edge cases, bottlenecks, and follow-up traps interviewers ask about the previous topic.",
                        prevQuestion,
                        msg.text
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/[0.08] hover:bg-[#f0abfc]/15 ring-1 ring-white/12 hover:ring-[#f0abfc]/70 text-[11px] font-semibold text-[#f1f5f9] hover:text-[#fae8ff] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.4)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-all"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Edge Cases</span>
                  </button>

                  <button
                    type="button"
                    disabled={msg.bookmarkSaved}
                    onClick={() =>
                      void props.onSaveBookmark(
                        msg.id,
                        prevQuestion || "Interview Q&A",
                        msg.text,
                        providerLabel
                      )
                    }
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl ring-1 text-[11px] font-semibold shadow-[0_4px_12px_-4px_rgba(0,0,0,0.4)] transition-all ${
                      msg.bookmarkSaved
                        ? "bg-[#34d399]/20 ring-[#34d399]/60 text-[#6ee7b7]"
                        : "bg-white/[0.08] hover:bg-[#34d399]/20 ring-white/12 hover:ring-[#34d399]/65 text-[#f1f5f9] hover:text-[#6ee7b7] cursor-pointer"
                    }`}
                  >
                    {msg.bookmarkSaved ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3 h-3" />
                        <span>Save Bookmark</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}

        {/* Active SSE Streaming Bubble */}
        {props.isStreaming && (
          <div
            style={{ backgroundColor: "rgba(26, 29, 36, var(--ws-glass-alpha, 0.76))" }}
            className="bubble-card bubble-ai backdrop-blur-xl rounded-2xl px-5 py-4 shadow-[0_16px_42px_-14px_rgba(0,0,0,0.55)] ring-2 ring-[#a78bfa]/55"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10 text-xs text-[#9ca3af]">
              <span className="font-semibold text-[#c4b5fd]">
                Quick Round AI
              </span>
              <span className="font-mono text-[11px] text-[#c4b5fd]">
                {props.streamingInfo || "Streaming response..."}
              </span>
            </div>
            {props.streamingText ? (
              <div className="bubble-content text-[14.5px] leading-relaxed">
                <div
                  dangerouslySetInnerHTML={{
                    __html: formatMarkdown(props.streamingText)
                  }}
                />
                <span className="cursor-blink" aria-hidden="true" />
              </div>
            ) : (
              <div className="text-xs text-[#e2e8f0] flex items-center gap-2 py-2">
                <span>Generating answer</span>
                <span className="cursor-blink" aria-hidden="true" />
              </div>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
