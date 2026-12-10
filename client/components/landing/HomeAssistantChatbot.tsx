"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  AudioWaveform,
  BotMessageSquare,
  Headset,
  RotateCcw,
  Send,
  X
} from "lucide-react";
import { apiUrl } from "../../lib/backend-url";

interface AssistantChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  isError?: boolean;
}

const STARTER_QUESTIONS = [
  "How does Quick Round AI work?",
  "Does Listen work with earbuds?",
  "Explain Free Trial & pricing plans",
  "Which AI model powers this?"
] as const;

const WELCOME_MESSAGE =
  "Hi! I’m **QuickRound LLM**, your guide for Quick Round AI. Ask me how live audio listening (`Alt+L`), 30s replay (`Alt+A`), stealth screen capture (`Alt+R`), presets, or pricing work.";

function renderInlineSegments(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`\n]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={`b-${idx++}`} className="font-semibold text-[#0f172a]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={`c-${idx++}`}
          className="px-1.5 py-0.5 rounded-md bg-[#f5f3ff] text-[#6d28d9] font-mono text-[11.5px]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function FormattedAssistantText({ text }: { text: string }) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="list-disc pl-4 space-y-1 my-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineSegments(item)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={`ol-${blockKey++}`} className="list-decimal pl-4 space-y-1 my-1.5">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineSegments(item)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${blockKey++}`} className="font-semibold text-[#0f172a] mt-2 mb-1">
          {renderInlineSegments(headingMatch[1])}
        </p>
      );
      i++;
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^([-*•]\s+|\d+[.)]\s+|#{1,4}\s+)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push(
        <p key={`p-${blockKey++}`} className="leading-relaxed">
          {paraLines.map((line, lIdx) => (
            <span key={lIdx}>
              {lIdx > 0 && <br />}
              {renderInlineSegments(line)}
            </span>
          ))}
        </p>
      );
    }
  }

  return <div className="space-y-1.5">{blocks}</div>;
}

interface HomeSseEvent {
  type: "chunk" | "done" | "info" | "error";
  text?: string;
  error?: string;
}

const ASSISTANT_SESSION_STORAGE_KEY = "qr_assistant_session_id";

export function HomeAssistantChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [launcherHovered, setLauncherHovered] = useState(false);
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [bridgeReadyState, setBridgeReadyState] = useState<"idle" | "warming" | "ready" | "error">(
    "idle"
  );

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionIdRef = useRef<string>("");
  const bridgeStateRef = useRef<"idle" | "warming" | "ready" | "error">("idle");
  bridgeStateRef.current = bridgeReadyState;
  const prewarmInFlightRef = useRef(false);

  const getAssistantSessionId = useCallback((): string => {
    if (sessionIdRef.current) return sessionIdRef.current;
    if (typeof window !== "undefined") {
      try {
        const existing = window.sessionStorage.getItem(ASSISTANT_SESSION_STORAGE_KEY);
        if (existing && existing.trim()) {
          sessionIdRef.current = existing.trim();
          return sessionIdRef.current;
        }
      } catch {}
    }
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `visitor-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionIdRef.current = generated;
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(ASSISTANT_SESSION_STORAGE_KEY, generated);
      } catch {}
    }
    return generated;
  }, []);

  const triggerAssistantPrewarm = useCallback(async () => {
    if (prewarmInFlightRef.current || bridgeStateRef.current === "ready") return;
    prewarmInFlightRef.current = true;
    setBridgeReadyState("warming");
    try {
      const res = await fetch(apiUrl("/api/assistant/prewarm"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: getAssistantSessionId() })
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        status?: { ready?: boolean };
      };
      if (res.ok && data?.status?.ready) {
        setBridgeReadyState("ready");
      } else {
        setBridgeReadyState("error");
      }
    } catch {
      setBridgeReadyState("error");
    } finally {
      prewarmInFlightRef.current = false;
    }
  }, [getAssistantSessionId]);

  useEffect(() => {
    if (!isOpen) return;
    void triggerAssistantPrewarm();
  }, [isOpen, triggerAssistantPrewarm]);

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [isOpen, messages.length, streamingText, isStreaming]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  function handleResetConversation() {
    abortRef.current?.abort();
    setIsStreaming(false);
    setStreamingText("");
    setStatusNote("");
    setMessages([]);
  }

  async function submitQuestion(rawText?: string) {
    const cleanText = String(rawText ?? inputValue).trim();
    if (!cleanText || isStreaming) return;

    const userMsg: AssistantChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: cleanText
    };
    const nextConversation = [...messages.filter((m) => !m.isError), userMsg];
    setMessages((prev) => [...prev, userMsg]);
    if (rawText === undefined) {
      setInputValue("");
    }
    setIsStreaming(true);
    setStreamingText("");
    setStatusNote("Connecting to QuickRound LLM...");

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let accumulated = "";

    try {
      const payloadMessages = nextConversation.slice(-14).map((m) => ({
        role: m.role,
        text: m.text
      }));

      const res = await fetch(apiUrl("/api/assistant/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          messages: payloadMessages,
          sessionId: getAssistantSessionId()
        })
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Assistant unavailable (${res.status}).`);
      }

      const reader = res.body?.getReader();
      if (!reader) {
        throw new Error("Streaming response unavailable.");
      }

      const decoder = new TextDecoder();
      let sseBuffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split("\n\n");
        sseBuffer = events.pop() || "";

        for (const rawEvent of events) {
          for (const line of rawEvent.split("\n")) {
            if (!line.startsWith("data:")) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            let evt: HomeSseEvent | null = null;
            try {
              evt = JSON.parse(jsonStr) as HomeSseEvent;
            } catch {
              continue;
            }
            if (!evt) continue;
            if (evt.type === "info") {
              setStatusNote(evt.text || "Thinking...");
            } else if (evt.type === "chunk" && typeof evt.text === "string") {
              accumulated = evt.text;
              setStreamingText(accumulated);
              setStatusNote("");
            } else if (evt.type === "done" && typeof evt.text === "string") {
              accumulated = evt.text || accumulated;
            } else if (evt.type === "error") {
              throw new Error(evt.error || "Unable to respond right now.");
            }
          }
        }
      }

      const finalAnswer = accumulated.trim();
      if (finalAnswer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: finalAnswer
          }
        ]);
      } else {
        throw new Error(
          "No reply arrived from QuickRound LLM. You can retry or click Talk to a human anytime."
        );
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : "QuickRound AI Assistant could not reply right now.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: message,
          isError: true
        }
      ]);
    } finally {
      setIsStreaming(false);
      setStreamingText("");
      setStatusNote("");
      abortRef.current = null;
    }
  }

  return (
    <div
      data-bridge-ready={bridgeReadyState}
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end pointer-events-none"
    >
      {/* Popup Chat Box */}
      {isOpen && (
        <section
          aria-label="quickRoundAi Ai Assistant chat window"
          className="pointer-events-auto qr-chat-panel-in mb-3.5 w-[calc(100vw-2rem)] sm:w-[410px] h-[min(560px,calc(100vh-7.5rem))] rounded-[26px] bg-white shadow-[0_28px_80px_-16px_rgba(15,23,42,0.28),0_8px_24px_-6px_rgba(124,58,237,0.22)] ring-1 ring-[#e2e8f0]/80 flex flex-col overflow-hidden"
        >
          {/* Editorial Header */}
          <div className="shrink-0 bg-gradient-to-r from-[#faf5ff] via-white to-[#fff1f2] border-b border-[#f1f5f9]">
            <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-[#7c3aed] via-[#9333ea] to-[#e11d48] flex items-center justify-center shadow-[0_10px_22px_-6px_rgba(124,58,237,0.5)] ring-1 ring-inset ring-white/35 shrink-0">
                  <BotMessageSquare className="w-5 h-5 text-white" strokeWidth={2.1} />
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#34d399] ring-2 ring-white"
                  />
                </div>

                <div className="min-w-0">
                  <h2 className="font-landing-sans text-[14px] font-bold text-[#0f172a] leading-tight">
                    quickRoundAi Ai Assistant
                  </h2>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-[#059669] whitespace-nowrap">
                    <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#34d399]" />
                    <span>Online</span>
                    <span className="text-[#64748b] font-medium">· QuickRound LLM</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    suppressHydrationWarning
                    aria-label="Reset conversation"
                    title="New chat"
                    onClick={handleResetConversation}
                    className="p-1.5 rounded-xl text-[#64748b] hover:text-[#7c3aed] hover:bg-[#f5f3ff] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  suppressHydrationWarning
                  aria-label="Close chat assistant"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-xl text-[#64748b] hover:text-[#0f172a] hover:bg-[#f1f5f9] transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Dedicated 24/7 Human Support Strip */}
            <div className="px-4 py-2 bg-[#f8fafc]/90 border-t border-[#f1f5f9] flex items-center justify-between gap-3">
              <span className="text-[11px] font-medium text-[#475569] truncate">
                24/7 Engineering &amp; Setup Help
              </span>
              <Link
                href="/contact"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#0f172a] hover:bg-[#7c3aed] text-white text-[11px] font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <Headset className="w-3.5 h-3.5 text-[#34d399]" />
                <span>Talk to a human</span>
              </Link>
            </div>
          </div>

          {/* Scrollable Message Thread */}
          <div className="flex-1 overflow-y-auto custom-scroll px-4 py-4 space-y-3.5 bg-[#fcfbff]">
            {/* Initial Greeting Bubble */}
            <div className="flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#c026d3] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                <AudioWaveform className="w-3.5 h-3.5" />
              </div>
              <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 text-[13px] text-[#334155] shadow-[0_6px_20px_-8px_rgba(15,23,42,0.1)] ring-1 ring-[#e2e8f0]/80">
                <FormattedAssistantText text={WELCOME_MESSAGE} />
              </div>
            </div>

            {/* Starter Quick Prompts before first question */}
            {messages.length === 0 && !isStreaming && (
              <div className="pl-9 flex flex-wrap gap-1.5">
                {STARTER_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    suppressHydrationWarning
                    onClick={() => submitQuestion(q)}
                    className="text-left text-[11.5px] font-medium text-[#4c1d95] bg-[#f5f3ff] hover:bg-[#ede9fe] px-2.5 py-1.5 rounded-xl shadow-xs ring-1 ring-[#ddd6fe]/75 transition-all hover:-translate-y-0.5 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {/* Conversation History */}
            {messages.map((msg) =>
              msg.role === "user" ? (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[84%] rounded-2xl rounded-tr-md bg-[#7c3aed] px-3.5 py-2.5 text-[13px] text-white leading-relaxed shadow-[0_8px_20px_-8px_rgba(124,58,237,0.45)]">
                    {msg.text}
                  </div>
                </div>
              ) : (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#c026d3] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                    <AudioWaveform className="w-3.5 h-3.5" />
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl rounded-tl-md px-3.5 py-2.5 text-[13px] shadow-[0_6px_20px_-8px_rgba(15,23,42,0.1)] ring-1 ${
                      msg.isError
                        ? "bg-[#fff1f2] text-[#9f1239] ring-[#fecdd3]"
                        : "bg-white text-[#334155] ring-[#e2e8f0]/80"
                    }`}
                  >
                    <FormattedAssistantText text={msg.text} />
                    {msg.isError && (
                      <Link
                        href="/contact"
                        className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#7c3aed] hover:text-[#e11d48] transition-colors"
                      >
                        <span>Talk to a human</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              )
            )}

            {/* Live Streaming Bubble */}
            {isStreaming && (
              <div className="flex items-start gap-2.5">
                <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#7c3aed] to-[#c026d3] text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
                  <AudioWaveform className="w-3.5 h-3.5" />
                </div>
                <div className="max-w-[85%] rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 text-[13px] text-[#334155] shadow-[0_6px_20px_-8px_rgba(15,23,42,0.1)] ring-1 ring-[#ddd6fe]">
                  {streamingText ? (
                    <FormattedAssistantText text={streamingText} />
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#6d28d9] font-medium">
                      <span className="inline-flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#7c3aed] animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#c026d3] animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48] animate-bounce [animation-delay:240ms]" />
                      </span>
                      <span>{statusNote || "QuickRound LLM is typing..."}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitQuestion();
            }}
            className="p-3 bg-white border-t border-[#f1f5f9] shrink-0"
          >
            <div className="flex items-center gap-2 rounded-2xl bg-[#f8fafc] px-3 py-1.5 ring-1 ring-[#e2e8f0] focus-within:ring-2 focus-within:ring-[#7c3aed] focus-within:bg-white transition-all">
              <input
                ref={inputRef}
                type="text"
                suppressHydrationWarning
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask anything about Quick Round AI..."
                maxLength={1200}
                disabled={isStreaming}
                className="flex-1 min-w-0 bg-transparent text-[13px] text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none py-1.5"
              />
              <button
                type="submit"
                suppressHydrationWarning
                disabled={isStreaming || !inputValue.trim()}
                aria-label="Send question"
                className="w-8 h-8 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] disabled:bg-[#cbd5e1] text-white flex items-center justify-center shadow-sm transition-colors shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="mt-1.5 px-1 flex items-center justify-between text-[10.5px] text-[#64748b]">
              <span>Powered by QuickRound LLM</span>
              <Link
                href="/contact"
                className="font-semibold text-[#7c3aed] hover:text-[#e11d48] transition-colors inline-flex items-center gap-0.5"
              >
                <span>Need human help?</span>
                <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
          </form>
        </section>
      )}

      {/* Bottom-Right Floating Launcher with Wave Rings & "Need Help ?" Callout */}
      <div
        className="pointer-events-auto relative flex flex-col items-end"
        onMouseEnter={() => {
          setLauncherHovered(true);
          void triggerAssistantPrewarm();
        }}
        onFocusCapture={() => {
          void triggerAssistantPrewarm();
        }}
        onMouseLeave={() => setLauncherHovered(false)}
      >
        {/* Floating "Need Help ?" Message Above Logo */}
        {!isOpen && (
          <button
            type="button"
            suppressHydrationWarning
            onClick={() => {
              void triggerAssistantPrewarm();
              setIsOpen(true);
            }}
            className={`qr-chat-float relative mb-3 px-3.5 py-2 rounded-2xl bg-white text-[#0f172a] shadow-[0_14px_34px_-10px_rgba(124,58,237,0.32),0_4px_12px_-2px_rgba(15,23,42,0.08)] ring-1 ring-[#ede9fe] transition-all duration-200 cursor-pointer flex items-center gap-2 ${
              launcherHovered
                ? "-translate-y-1 shadow-[0_18px_40px_-10px_rgba(225,29,72,0.34)] ring-[#ddd6fe]"
                : ""
            }`}
          >
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#34d399] shrink-0" />
            <span className="font-landing-sans text-xs font-bold tracking-tight whitespace-nowrap">
              {launcherHovered ? "Ask QuickRound AI · Online" : "Need Help ?"}
            </span>
            {/* Pointer Triangle facing down toward the logo */}
            <span
              aria-hidden="true"
              className="absolute -bottom-1.5 right-6 w-3 h-3 rotate-45 bg-white border-r border-b border-[#ede9fe]"
            />
          </button>
        )}

        {/* Concentric Expanding Wave Rings + Designer Emblem Launcher Button */}
        <div className="relative flex items-center justify-center">
          {!isOpen && (
            <>
              <span
                aria-hidden="true"
                className="qr-chat-wave-ring pointer-events-none absolute inset-0 rounded-[22px] bg-[#a78bfa]/25 ring-2 ring-[#a78bfa]/55"
              />
              <span
                aria-hidden="true"
                className="qr-chat-wave-ring-delay pointer-events-none absolute inset-0 rounded-[22px] bg-[#34d399]/18 ring-2 ring-[#34d399]/50"
              />
            </>
          )}

          <button
            type="button"
            suppressHydrationWarning
            aria-label={
              isOpen
                ? "Close quickRoundAi Ai Assistant"
                : "Open quickRoundAi Ai Assistant"
            }
            aria-expanded={isOpen}
            onClick={() => setIsOpen((v) => !v)}
            className="relative w-[60px] h-[60px] rounded-[22px] bg-gradient-to-br from-[#7c3aed] via-[#9333ea] to-[#e11d48] text-white shadow-[0_18px_40px_-10px_rgba(124,58,237,0.58),0_6px_16px_-4px_rgba(225,29,72,0.36)] hover:shadow-[0_22px_48px_-10px_rgba(225,29,72,0.62)] ring-1 ring-inset ring-white/35 flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 active:scale-95 cursor-pointer"
          >
            {isOpen ? (
              <X className="w-6 h-6 text-white" strokeWidth={2.2} />
            ) : (
              <div className="relative flex items-center justify-center">
                <BotMessageSquare className="w-7 h-7 text-white drop-shadow-sm" strokeWidth={2} />
              </div>
            )}

            {/* Emerald Online Indicator */}
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#34d399] ring-2 ring-white shadow-sm"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
