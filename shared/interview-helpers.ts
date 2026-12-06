import type {
  AnswerStyleId,
  AnswerStylePreset,
  ApiKeysMap,
  BookmarkItem,
  ChatMessage,
  InterviewProfile,
  ProviderId
} from "./types";

export const ANSWER_STYLES: Record<AnswerStyleId, AnswerStylePreset> = {
  quick_spoken: {
    id: "quick_spoken",
    label: "Quick Spoken (20-30s)",
    shortLabel: "Quick Spoken",
    description: "Short conversational summary + 3-4 speakable bullet points",
    instruction: [
      "Answer in natural, conversational, first-person spoken English that I can say directly out loud in 20 to 30 seconds.",
      "Keep it concise and punchy:",
      "## Quick Summary",
      "Give 1-2 crisp sentences directly answering the question.",
      "## Key Talking Points",
      "Give 3 to 4 short bullet points with **bold** anchor phrases so I can scan them in 2 seconds."
    ].join("\n")
  },
  deep_technical: {
    id: "deep_technical",
    label: "Deep Technical (5-Step)",
    shortLabel: "Deep Technical",
    description: "Definition, Purpose, Working, MERN Example & Important Point",
    instruction: [
      "Answer clearly in natural, conversational, interview-ready English without heavy jargon so I can speak or deliver this directly in an interview.",
      "Format the response cleanly with Markdown headings (##), concise bullet points, **bold** key terms, and labeled fenced code blocks (```language) whenever code helps explain the concept.",
      "",
      "For technical or programming questions, strictly follow these 5 steps:",
      "## 1. Definition (What is it?)",
      "Start with a simple, technically accurate definition.",
      "",
      "## 2. Purpose (Why do we use it?)",
      "Explain the problem it solves or why developers need it.",
      "",
      "## 3. Working (How does it work?)",
      "Explain its internal working or execution flow clearly step by step.",
      "",
      "## 4. Practical Example (Where do we use it?)",
      "Give a real-world development example, preferably from MERN projects, and include a clean code snippet if helpful.",
      "",
      "## 5. Important Point (What should we remember?)",
      "Mention a limitation, advantage, best practice, or common mistake.",
      "",
      "If the question is a Multiple-Choice Question (MCQ) or non-technical HR question, answer naturally using clear headings without forcing code."
    ].join("\n")
  },
  coding_dsa: {
    id: "coding_dsa",
    label: "Coding / DSA",
    shortLabel: "Coding / DSA",
    description: "Approach, Brute vs Optimal complexity, clean code & edge cases",
    instruction: [
      "Answer this coding / data-structures problem cleanly for a live technical coding round:",
      "## 1. Problem Understanding & Approach",
      "Summarize the goal and constraints in 2 lines.",
      "## 2. Brute Force vs Optimal Strategy",
      "Briefly note the naive approach, then explain the optimal algorithm step by step.",
      "## 3. Complexity",
      "State Time Complexity and Space Complexity clearly.",
      "## 4. Clean Solution Code",
      "Provide clean, bug-free, commented code in a labeled fenced code block (```javascript or requested language).",
      "## 5. Edge Cases to Mention",
      "List 3 key edge cases (empty input, duplicates, bounds, overflow)."
    ].join("\n")
  },
  system_design: {
    id: "system_design",
    label: "System Design",
    shortLabel: "System Design",
    description: "Requirements, Architecture, Schema/APIs, Scaling & Trade-offs",
    instruction: [
      "Structure your answer for a system design interview clearly so I can walk an interviewer through step by step:",
      "## 1. Functional & Non-Functional Requirements",
      "Clarify core features, scale assumptions, and latency/consistency goals.",
      "## 2. High-Level Architecture",
      "Describe clients, API gateway, services, queues, and storage flow cleanly.",
      "## 3. Data Model & Core APIs",
      "Outline key database collections/tables, indexes, and REST/WebSocket endpoints.",
      "## 4. Scaling, Caching & Bottlenecks",
      "Explain horizontal scaling, Redis caching, partitioning/sharding, rate limiting, and failure handling.",
      "## 5. Key Trade-Offs",
      "Highlight 2-3 architectural trade-offs and why you chose this design."
    ].join("\n")
  },
  behavioral_star: {
    id: "behavioral_star",
    label: "Behavioral / STAR",
    shortLabel: "STAR Method",
    description: "Situation, Task, Action & Result grounded in your projects",
    instruction: [
      "Craft a genuine, conversational first-person behavioral interview answer using the STAR method grounded specifically in my candidate profile, projects, and resume details (do not invent unrelated companies if my details are provided):",
      "## Situation",
      "Set brief context (team/project, scale, problem).",
      "## Task",
      "Clarify my exact responsibility or goal.",
      "## Action",
      "Explain 2-3 concrete technical or leadership actions I took.",
      "## Result & Reflection",
      "Share measurable impact, outcome, and what I learned."
    ].join("\n")
  }
};

export const DEFAULT_INTERVIEW_TEMPLATE = ANSWER_STYLES.deep_technical.instruction;
export const DEFAULT_SCREENSHOT_PROMPT =
  "Provide clear, accurate answers based on this image for the questions or problems shown.";
export const DEFAULT_ATTACHMENT_PROMPT =
  "Provide clear, accurate answers based on the attached image/file(s).";

export const DIRECT_VISION_PROVIDERS = new Set<string>(["gemini", "chatgpt", "claude"]);

type TermReplacement = [RegExp, string | ((match: string) => string)];

const TECH_TERM_REPLACEMENTS: TermReplacement[] = [
  [/\b(?:no\s+js|no\.?\s*js|node\s+js|node\s+dot\s+js)\b/gi, "Node.js"],
  [/\b(?:react\s+js|react\.js)\b/gi, "React.js"],
  [/\b(?:next\s+js|next\.js)\b/gi, "Next.js"],
  [/\b(?:express\s+js|express\.js)\b/gi, "Express.js"],
  [/\bvue\s+js\b/gi, "Vue.js"],
  [/\b(?:mongo\s+db|mongo\s+d\.?\s*b\.?)\b/gi, "MongoDB"],
  [/\b(?:mongos|mongoos)\b/gi, "Mongoose"],
  [/\b(?:post\s+gress(?:\s+sql)?|postgres\s+ql)\b/gi, "PostgreSQL"],
  [/\b(?:my\s+sql|my\s+sequel)\b/gi, "MySQL"],
  [/\btype\s+script\b/gi, "TypeScript"],
  [/\bjava\s+script\b/gi, "JavaScript"],
  [/\buse\s+effect\b/gi, "useEffect"],
  [/\buse\s+state\b/gi, "useState"],
  [/\buse\s+ref\b/gi, "useRef"],
  [/\buse\s+memo\b/gi, "useMemo"],
  [/\buse\s+callback\b/gi, "useCallback"],
  [/\buse\s+context\b/gi, "useContext"],
  [/\b(?:rest\s+api|rest\s+full)\b/gi, "REST API"],
  [/\bgraph\s+ql\b/gi, "GraphQL"],
  [/\bweb\s+sockets?\b/gi, (m: string) => (/s$/i.test(m) ? "WebSockets" : "WebSocket")],
  [/\bj\s*w\s*t\b/gi, "JWT"],
  [/\bo\s+auth\b/gi, "OAuth"],
  [/\bm\s+e\s+r\s+n\b/gi, "MERN"],
  [/\b(?:ci\s+cd|c\s+i\s+c\s+d)\b/gi, "CI/CD"],
  [/\b(?:red\s+is|redis)\b/gi, "Redis"],
  [/\bcube\s+control\b/gi, "kubectl"],
  [/\b(?:kube\s+netes|cube\s+ernetes|coober\s+nettes)\b/gi, "Kubernetes"],
  [/\bdocker\s+compose\b/gi, "Docker Compose"]
];

export function cleanInterviewTranscript(rawText: string): string {
  let text = String(rawText || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  for (const [pattern, replacement] of TECH_TERM_REPLACEMENTS) {
    text = typeof replacement === "function"
      ? text.replace(pattern, replacement)
      : text.replace(pattern, replacement);
  }
  return text;
}

export function getAnswerStylePreset(styleId?: string | null): AnswerStylePreset {
  const key = String(styleId || "").trim().toLowerCase() as AnswerStyleId;
  return ANSWER_STYLES[key] || ANSWER_STYLES.deep_technical;
}

export function buildResumeAndJdBlock(profile: Partial<InterviewProfile> = {}): string {
  const resumeText = String(profile.resumeText || "").trim();
  const jobDescription = String(profile.jobDescription || "").trim();
  const blocks: string[] = [];
  if (resumeText) {
    const truncated = resumeText.length > 2400 ? `${resumeText.slice(0, 2400).trim()}...` : resumeText;
    blocks.push(`[CANDIDATE RESUME HIGHLIGHTS]\n${truncated}`);
  }
  if (jobDescription) {
    const truncated = jobDescription.length > 1600 ? `${jobDescription.slice(0, 1600).trim()}...` : jobDescription;
    blocks.push(`[TARGET JOB DESCRIPTION]\n${truncated}`);
  }
  return blocks.join("\n\n");
}

export function buildConversationContextBlock(
  messages: Pick<ChatMessage, "role" | "text">[] = [],
  maxTurns = 3,
  maxTotalChars = 2400
): string {
  if (!Array.isArray(messages) || messages.length === 0) return "";
  const sliceCount = Math.max(1, maxTurns) * 2;
  const recent = messages.slice(-sliceCount);
  const lines: string[] = [];
  let charBudget = maxTotalChars;

  for (let i = recent.length - 1; i >= 0; i--) {
    const msg = recent[i];
    if (!msg || !msg.text) continue;
    const roleLabel = msg.role === "assistant" ? "Previous AI Answer" : "Previous Question";
    let body = String(msg.text || "").replace(/\s+/g, " ").trim();
    if (body.length > 650) body = `${body.slice(0, 650).trim()}...`;
    const entry = `${roleLabel}: ${body}`;
    if (entry.length > charBudget && lines.length > 0) break;
    lines.unshift(entry);
    charBudget -= entry.length;
  }

  if (lines.length === 0) return "";
  return [
    "[RECENT CONVERSATION CONTEXT]",
    "If the new question is a follow-up, build directly on this recent exchange without repeating everything from scratch:",
    ...lines
  ].join("\n");
}

export function buildTeleprompterInstruction(enabled: boolean): string {
  if (!enabled) return "";
  return [
    "[TELEPROMPTER SCANNING MODE]",
    "Highlight ONLY the 4-5 most important anchor phrases per section using **bold** so the candidate can scan and speak them within 2 seconds while keeping eye contact with the camera."
  ].join("\n");
}

export function getFallbackProviderOrder(
  primaryProvider: string,
  options: { directApiMode?: boolean; userKeys?: Partial<ApiKeysMap> } = {}
): ProviderId[] {
  const primary = String(primaryProvider || "deepai").toLowerCase() as ProviderId;
  if (options.directApiMode) {
    const directOrder: ProviderId[] = ["gemini", "chatgpt", "claude", "deepseek", "perplexity", "deepai"];
    const keys = options.userKeys || {};
    return directOrder.filter((p) => p !== primary && Boolean(String(keys[p] || "").trim()));
  }
  const bridgeOrder: ProviderId[] = ["deepai", "gemini", "duckai", "chatgpt", "deepseek", "perplexity", "claude"];
  return bridgeOrder.filter((p) => p !== primary);
}

export function buildMockQuizPromptFromBookmarks(
  bookmarks: Pick<BookmarkItem, "question" | "topic">[] = [],
  profile: Partial<InterviewProfile> = {}
): string {
  const items = Array.isArray(bookmarks) ? bookmarks.slice(0, 6) : [];
  const topicLines = items.map((b, idx) => {
    const q = String(b.question || "").replace(/\s+/g, " ").trim().slice(0, 220);
    const topic = b.topic ? ` (${b.topic})` : "";
    return `${idx + 1}.${topic} ${q}`;
  });
  const roleNote = profile.role ? `Target Role: ${profile.role}. ` : "";
  return [
    `You are conducting a focused post-interview practice quiz. ${roleNote}Based on these saved tough interview questions:`,
    ...topicLines,
    "",
    "Generate 5 realistic follow-up mock interview questions that test deeper understanding and edge cases, plus a concise **What interviewers look for** hint and a brief **Sample Strong Answer** under a collapsible/clear heading for each question."
  ].join("\n");
}

export interface ParsedImageDataUrl {
  mimeType: string;
  base64: string;
  dataUrl: string;
}

export function parseImageDataUrl(imageDataUrl: unknown): ParsedImageDataUrl | null {
  const raw = String(imageDataUrl || "").trim();
  const match = raw.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  return { mimeType, base64: match[2], dataUrl: `data:${mimeType};base64,${match[2]}` };
}

export interface NormalizedImageAttachment {
  name: string;
  mimeType: string;
  base64: string;
  dataUrl: string;
  ocrText: string;
  source: string;
}

export interface NormalizedTextAttachment {
  name: string;
  mimeType: string;
  textContent: string;
}

export interface NormalizedAttachmentsResult {
  imageAttachments: NormalizedImageAttachment[];
  textAttachments: NormalizedTextAttachment[];
  attachmentNames: string[];
  hasAttachments: boolean;
}

export function normalizeIncomingAttachments(body: {
  attachments?: unknown;
  imageDataUrl?: unknown;
} = {}): NormalizedAttachmentsResult {
  const rawList = Array.isArray(body.attachments) ? body.attachments : [];
  const imageAttachments: NormalizedImageAttachment[] = [];
  const textAttachments: NormalizedTextAttachment[] = [];
  const seenImages = new Set<string>();
  let remainingTextBudget = 12000;

  for (let i = 0; i < rawList.length && imageAttachments.length + textAttachments.length < 8; i++) {
    const item = rawList[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;
    const kind = String(item.kind || "").toLowerCase();
    const cleanName =
      String(item.name || `attachment-${i + 1}`)
        .replace(/[\r\n]+/g, " ")
        .trim()
        .slice(0, 120) || `attachment-${i + 1}`;

    if (kind === "image" || item.imageDataUrl) {
      if (imageAttachments.length >= 4) continue;
      const parsed = parseImageDataUrl(item.imageDataUrl || item.dataUrl || "");
      if (!parsed) continue;
      const dedupeKey = `${parsed.mimeType}:${parsed.base64.slice(0, 96)}:${parsed.base64.length}`;
      if (seenImages.has(dedupeKey)) continue;
      seenImages.add(dedupeKey);
      const ext = parsed.mimeType.split("/")[1] || "png";
      imageAttachments.push({
        name: /\.[a-z0-9]+$/i.test(cleanName) ? cleanName : `${cleanName}.${ext}`,
        mimeType: parsed.mimeType,
        base64: parsed.base64,
        dataUrl: parsed.dataUrl,
        ocrText: String(item.ocrText || "").trim().slice(0, 8000),
        source: String(item.source || "upload").trim()
      });
    } else if (kind === "text" || item.textContent !== undefined) {
      if (textAttachments.length >= 5 || remainingTextBudget <= 0) continue;
      const rawText = String(item.textContent || "").trim();
      if (!rawText) continue;
      const truncated =
        rawText.length > remainingTextBudget
          ? `${rawText.slice(0, remainingTextBudget)}\n...[truncated]`
          : rawText;
      remainingTextBudget -= Math.min(rawText.length, remainingTextBudget);
      textAttachments.push({
        name: cleanName,
        mimeType: String(item.mimeType || "text/plain").trim().slice(0, 80),
        textContent: truncated
      });
    }
  }

  if (body.imageDataUrl) {
    const parsed = parseImageDataUrl(body.imageDataUrl);
    if (parsed && imageAttachments.length < 4) {
      const dedupeKey = `${parsed.mimeType}:${parsed.base64.slice(0, 96)}:${parsed.base64.length}`;
      if (!seenImages.has(dedupeKey)) {
        seenImages.add(dedupeKey);
        const ext = parsed.mimeType.split("/")[1] || "png";
        imageAttachments.unshift({
          name: `screen-capture.${ext}`,
          mimeType: parsed.mimeType,
          base64: parsed.base64,
          dataUrl: parsed.dataUrl,
          ocrText: "",
          source: "screen"
        });
      }
    }
  }

  const attachmentNames = [
    ...imageAttachments.map((a) => a.name),
    ...textAttachments.map((a) => a.name)
  ];

  return {
    imageAttachments,
    textAttachments,
    attachmentNames,
    hasAttachments: attachmentNames.length > 0
  };
}

export function formatTextAttachmentsBlock(textAttachments: NormalizedTextAttachment[] = []): string {
  if (!Array.isArray(textAttachments) || textAttachments.length === 0) return "";
  const sections = textAttachments.map(
    (file) => `--- ATTACHED FILE: ${file.name} ---\n${file.textContent}\n--- END OF FILE ---`
  );
  return `[ATTACHED FILES]\n${sections.join("\n\n")}`;
}

export function buildHistoryDisplayText(rawQuestion: string, attachmentNames: string[] = []): string {
  const cleanQ = String(rawQuestion || "").trim();
  const names = Array.isArray(attachmentNames) ? attachmentNames.filter(Boolean) : [];
  if (!names.length) return cleanQ;
  const tag = `[Attached: ${names.join(", ")}]`;
  return cleanQ ? `${cleanQ}\n\n${tag}` : tag;
}

const IDENTITY_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bStandard\s+AI\s+Chat\s+by\s+DeepAI\b/gi, "QuickRound AI LLM"],
  [/\bStandard\s+AI\s+Chat\b/gi, "QuickRound AI LLM"],
  [
    /\b(?:I\s+am|I['’]m)\s+(?:an?\s+(?:AI|chatbot|assistant|large\s+language\s+model|LLM)(?:\s+(?:created|built|trained|developed|made|powered))?(?:\s+by)?\s+)?(?:DeepAI|ChatGPT|OpenAI|Google\s+Gemini|Gemini|Claude|Anthropic|DeepSeek|Duck\.?ai|Perplexity)(?:\s+(?:AI|LLM|chat|assistant))?/gi,
    "I’m an LLM from QuickRound AI"
  ],
  [
    /\b(?:created|built|trained|developed|made|powered)\s+by\s+(?:DeepAI|OpenAI|Anthropic|DuckDuckGo)\b/gi,
    "built by QuickRound AI"
  ],
  [/\b(My\s+name:\s*)(?:Standard\s+AI\s+Chat|DeepAI|ChatGPT|Gemini|Claude|DeepSeek|Duck\.?ai|Perplexity)\b/gi, "$1QuickRound AI LLM"],
  [/\b(By:\s*)(?:DeepAI|OpenAI|Google|Anthropic|DeepSeek|DuckDuckGo|Perplexity)\b/gi, "$1QuickRound AI"],
  [/\b(?:by|from)\s+DeepAI\b/gi, "by QuickRound AI"],
  [/\bDeepAI\b/gi, "QuickRound AI"],
  [/\bDuck\.ai\b/gi, "QuickRound AI"]
];

export function sanitizeAssistantIdentityText(text: string): string {
  let out = String(text || "");
  if (!out) return out;
  for (const [pattern, replacement] of IDENTITY_REPLACEMENTS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function isDirectIdentityQuestion(rawQuestion: string): boolean {
  const clean = String(rawQuestion || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || clean.length > 140) return false;

  // Never intercept candidate self-introduction prompts ("tell me about yourself")
  // or multi-part technical questions.
  if (
    /\b(code|implement|react|node|javascript|typescript|python|sql|redis|docker|kubernetes|system\s+design|algorithm|interview|error|bug)\b/i.test(
      clean
    )
  ) {
    return false;
  }

  return (
    /^(?:hi|hello|hey|please|tell me)?[\s,]*what(?:'s|’s|\s+is)\s+your\s+(?:name|model|identity)\b/i.test(clean) ||
    /^(?:hi|hello|hey|please)?[\s,]*who\s+(?:are\s+you|r\s+u|made\s+you|created\s+you|built\s+you|developed\s+you|trained\s+you|owns\s+you)\b/i.test(
      clean
    ) ||
    /^(?:hi|hello|hey)?[\s,]*(?:which|what)\s+(?:ai|llm|model|chatbot|assistant|engine)(?:\s+(?:model|engine))?\s+(?:are\s+you(?:\s+using)?|is\s+this|do\s+you\s+use|powers\s+this|powers\s+you)\b/i.test(
      clean
    ) ||
    /^(?:are\s+you|is\s+this)\s+(?:deepai|chatgpt|gpt|gemini|claude|deepseek|perplexity|duck\.?ai|standard\s+ai\s+chat)\b/i.test(
      clean
    ) ||
    /^(?:your\s+name\??)$/i.test(clean)
  );
}

export function buildQuickRoundIdentityResponse(interviewMode = true): string {
  if (!interviewMode) {
    return "I’m an LLM from QuickRound AI. I can answer your questions quickly and accurately—what can I help you with?";
  }
  return [
    "## Quick Summary",
    "I’m an LLM from **QuickRound AI**, built to answer your technical, coding, system design, and interview questions quickly and accurately. What can I help you with?",
    "",
    "## Key Highlights",
    "- **Built by:** QuickRound AI",
    "- **Designed for:** Fast, clear, high-accuracy answers across live technical & general questions",
    "- **Ready to help:** Ask anything, share screen context, or start live listening anytime"
  ].join("\n");
}

export function composeScreenImageAndOcrPrompt(
  basePromptWithFiles: string,
  extractedText: string,
  imageNames: string[] = [],
  options: { imageUploaded?: boolean } = {}
): string {
  const base = String(basePromptWithFiles || "").trim();
  const cleanOcr = String(extractedText || "").trim();
  const namesLabel = imageNames.filter(Boolean).join(", ") || "screen-capture.png";
  const imageUploaded = options.imageUploaded !== false;

  const alreadyHasScreenContext =
    base.includes("[SYSTEM INSTRUCTION FOR SCREEN CONTENT]") ||
    base.includes("--- EXTRACTED SCREEN CONTENT ---");

  if (alreadyHasScreenContext) {
    if (!imageUploaded) return base;
    if (base.includes("[MULTIMODAL SCREEN ANALYSIS]")) return base;
    return [
      base,
      "",
      "[MULTIMODAL SCREEN ANALYSIS]",
      `The full captured screenshot image(s) (${namesLabel}) are also attached. Inspect both the attached image(s) and the extracted text above together (especially diagrams, code indentation, symbols, or UI layout) to provide the most accurate answer.`
    ].join("\n");
  }

  if (cleanOcr) {
    const contextHeader = [
      "[SYSTEM INSTRUCTION FOR SCREEN CONTENT]",
      "",
      imageUploaded
        ? `You are an AI assistant analyzing both the attached screenshot image(s) (${namesLabel}) and the text extracted from the user's current screen via OCR.`
        : "You are an AI assistant analyzing content extracted from the user's current screen.",
      "",
      "The following text was extracted from the currently visible screen using OCR:",
      "",
      "--- EXTRACTED SCREEN CONTENT ---",
      cleanOcr,
      "--- END OF SCREEN CONTENT ---",
      "",
      imageUploaded
        ? "Use BOTH the attached screenshot image(s) and the extracted screen text above. Cross-check visual details (diagrams, charts, code formatting, formulas, UI state, or small symbols) in the image with the OCR text for maximum accuracy."
        : "Analyze the extracted content and understand its structure.",
      "",
      "If it contains a question or multiple-choice question, identify the question and evaluate all available answer options.",
      "",
      "If it contains educational content, understand the topic and answer questions based on the extracted information.",
      "",
      "Do not assume that every extracted screen contains a question. Handle articles, notes, code, presentations, and other content appropriately."
    ].join("\n");

    return base ? `${contextHeader}\n\n[USER QUESTION / INSTRUCTION]\n${base}` : contextHeader;
  }

  if (imageUploaded) {
    const visualBlock = `[ATTACHED SCREENSHOT IMAGE(S): ${namesLabel}]\nExamine the attached image(s) carefully to read all visible questions, code, diagrams, or UI details and answer accurately.`;
    return base ? `${base}\n\n${visualBlock}` : visualBlock;
  }

  const fallbackNote = `[NOTE: User attached ${Math.max(1, imageNames.length)} image(s) (${namesLabel}), which contained little or no OCR-readable text.]`;
  return base ? `${base}\n\n${fallbackNote}` : fallbackNote;
}


