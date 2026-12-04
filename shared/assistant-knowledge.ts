import {
  buildConversationContextBlock,
  isDirectIdentityQuestion,
  sanitizeAssistantIdentityText
} from "./interview-helpers";
import type { ChatMessage } from "./types";

export interface HomeAssistantMessageInput {
  role: "user" | "assistant";
  text: string;
}

export const HOME_PRODUCT_CONTEXT = [
  "Quick Round AI — Product Overview & Guidance:",
  "- What it is: A real-time AI Interview Copilot built to help candidates answer live technical, coding, system design, and behavioral interview questions with clarity while maintaining natural eye contact.",
  "- Getting Started (4 Steps):",
  "  1. Configure Profile Settings inside Workspace (/workspace): add your target role, experience, tech stack, resume highlights, and job description so every answer stays grounded in your real experience.",
  "  2. Join your interview call (Google Meet, Zoom, Microsoft Teams) or coding assessment (LeetCode, HackerRank, VS Code). Run Quick Round AI in a separate tab or launch the translucent Electron Desktop App with stealth content protection, adjustable overlay opacity, always-on-top pinning, and Alt+H instant hide/show.",
  "  3. Capture live questions silently:",
  "     - Alt+L (Listen Mode): 16kHz PCM AudioWorklet captures system/tab loopback audio (works cleanly with wired or Bluetooth earbuds without feedback) and auto-sends on silence.",
  "     - Alt+A (30-Second Replay): Rolling 30-second ring buffer turns the last 30 seconds of missed speech into a prompt instantly.",
  "     - Alt+R (Stealth Read Screen): Captures a screen region or active tab via Vision & local OCR fallback.",
  "  4. Speak naturally using Teleprompter bold anchor phrases, refine answers in one click (Shorter, Speakable Bullets, Code Only, Edge Cases), bookmark tough questions to Revision, and practice with the 5-question Mock Quiz.",
  "- 5 Answer Style Presets:",
  "  1. Quick Spoken (20-30s): Concise conversational summary + 3-4 speakable bullets.",
  "  2. Deep Technical (5-Step): Definition, Purpose, Working, Practical Example, Important Point.",
  "  3. Coding / DSA: Problem understanding, Brute vs Optimal complexity, clean commented code, edge cases.",
  "  4. System Design: Requirements, High-Level Architecture, Schema/APIs, Scaling/Caching, Trade-offs.",
  "  5. Behavioral / STAR: Situation, Task, Action, Result grounded in the candidate's resume.",
  "- Pricing & Quotas (1–24 month flexible preview):",
  "  - Free Trial (₹0): 1 hour full feature access valid for 10 days (Audio Listen, 30s Replay, Screen OCR & Vision), no recurring charge.",
  "  - Pro: ₹99 for Month 1 introductory pricing, then ₹900/mo ($9.99/mo). Includes 10 hrs/mo Audio Listen + 50 Screen OCR & Vision reads + 30s Replay.",
  "  - Premium: ₹299 for Month 1 introductory pricing, then ₹1,600/mo ($17.99/mo). Includes 35 hrs/mo Audio Listen + 250 Screen OCR & Vision reads + priority failover.",
  "- Privacy, Security & Human Support:",
  "  - Passwords hashed with Argon2id, TLS 1.3 HTTPS encryption, rotating HTTP-only session cookies, strict user-scoped isolation, never sold or shared with recruiters.",
  "  - 24/7 Human Support is available anytime on the Contact page (/contact) or via support@quickround.ai."
].join("\n");

const IDENTITY_SYSTEM_RULE = [
  "[IDENTITY & VOICE]",
  "You are QuickRound LLM, the official AI Assistant for Quick Round AI.",
  "If anyone asks who you are, what AI/model powers you, or whether you are DeepAI, ChatGPT, OpenAI, Gemini, or Claude, clearly reply that you are QuickRound LLM built for Quick Round AI. Never mention third-party model names.",
  "Answer concisely in friendly, direct plain English using short paragraphs and crisp bullet points when helpful."
].join("\n");

export function buildHomeAssistantIdentityReply(): string {
  return [
    "I’m **QuickRound LLM**, the AI assistant built for **Quick Round AI**.",
    "",
    "I can help you understand how live audio listening (`Alt+L`), 30-second replay (`Alt+A`), stealth screen OCR (`Alt+R`), pricing plans, and interview presets work — or connect you with our team anytime via **Talk to a human**. What would you like to know?"
  ].join("\n");
}

export function isHomeAssistantIdentityQuestion(rawQuestion: string): boolean {
  if (isDirectIdentityQuestion(rawQuestion)) return true;
  const clean = String(rawQuestion || "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length > 160) return false;
  return /\b(what|which)\s+(?:llm|ai|model|engine)\s+(?:are\s+you|powers?\s+you|is\s+used|behind\s+this)\b/i.test(
    clean
  ) || /\b(?:are\s+you|using)\s+(?:deepai|chatgpt|openai|gemini|claude)\b/i.test(clean);
}

export function sanitizeHomeAssistantText(text: string): string {
  let out = String(text || "");
  if (!out) return out;
  out = out.replace(
    /\b(?:powered|backed)\s+by\s+(?:DeepAI|OpenAI|ChatGPT|Google\s+Gemini|Gemini|Anthropic|Claude|DeepSeek|Perplexity|Duck\.?ai)\b/gi,
    "powered by QuickRound LLM"
  );
  out = sanitizeAssistantIdentityText(out);
  out = out
    .replace(/\bQuickRound\s+AI\s+LLM\b/gi, "QuickRound LLM")
    .replace(/\ban\s+LLM\s+from\s+QuickRound\s+AI\b/gi, "QuickRound LLM from Quick Round AI")
    .replace(/\b(?:ChatGPT|Gemini|Claude|DeepSeek|Perplexity)\b/gi, "QuickRound LLM");
  return out;
}

export function buildHomeAssistantPrompt(messages: HomeAssistantMessageInput[]): {
  prompt: string;
  includesFullContext: boolean;
  userTurnCount: number;
} {
  const validMessages = (Array.isArray(messages) ? messages : []).filter(
    (m) => m && typeof m.text === "string" && m.text.trim().length > 0
  );
  const lastMsg = validMessages[validMessages.length - 1];
  const latestUserQuestion = lastMsg?.text?.trim() || "";
  const userTurnCount = validMessages.filter((m) => m.role === "user").length;
  const previousMessages: Pick<ChatMessage, "role" | "text">[] = validMessages
    .slice(0, -1)
    .map((m) => ({ role: m.role, text: m.text }));

  if (userTurnCount <= 1) {
    // First message: include complete Home page product guidance and context.
    const prompt = [
      IDENTITY_SYSTEM_RULE,
      "",
      "[QUICK ROUND AI PRODUCT KNOWLEDGE]",
      HOME_PRODUCT_CONTEXT,
      "",
      "[STYLE GUIDANCE]",
      "Give a clear, helpful, honest answer grounded in the product details above. Do not invent features or prices outside this guide.",
      "",
      `[VISITOR QUESTION]\n${latestUserQuestion}`
    ].join("\n");

    return {
      prompt,
      includesFullContext: true,
      userTurnCount: Math.max(1, userTurnCount)
    };
  }

  // Second message onward: rely on existing conversation context without repeating full Home onboarding block.
  const conversationContext = buildConversationContextBlock(previousMessages, 5, 3200);
  const sections = [IDENTITY_SYSTEM_RULE];
  if (conversationContext) {
    sections.push("", conversationContext);
  }
  sections.push("", `[VISITOR FOLLOW-UP QUESTION]\n${latestUserQuestion}`);

  return {
    prompt: sections.join("\n"),
    includesFullContext: false,
    userTurnCount
  };
}
