import type { BrowserId, ProviderId } from "./types";

export const API_KEY_PROVIDERS: readonly ProviderId[] = [
  "gemini",
  "chatgpt",
  "deepseek",
  "claude",
  "perplexity",
  "duckai",
  "deepai"
] as const;

export const DEFAULT_BROWSER_ID: BrowserId = "chrome";

export const BROWSER_IDS: readonly BrowserId[] = [
  "chrome",
  "edge",
  "firefox",
  "safari",
  "opera",
  "brave",
  "camoufox",
  "tilion"
] as const;

export interface BrowserMeta {
  id: BrowserId;
  name: string;
  shortLabel: string;
  engine: "chromium" | "firefox" | "webkit";
  description: string;
}

export const BROWSER_CATALOG: Record<BrowserId, BrowserMeta> = {
  chrome: {
    id: "chrome",
    name: "Google Chrome",
    shortLabel: "Chrome",
    engine: "chromium",
    description: "Default profile & active CDP logins"
  },
  edge: {
    id: "edge",
    name: "Microsoft Edge",
    shortLabel: "Edge",
    engine: "chromium",
    description: "Edge profile & Windows default browser"
  },
  firefox: {
    id: "firefox",
    name: "Mozilla Firefox",
    shortLabel: "Firefox",
    engine: "firefox",
    description: "Gecko engine with Firefox profile support"
  },
  safari: {
    id: "safari",
    name: "Apple Safari",
    shortLabel: "Safari",
    engine: "webkit",
    description: "macOS WebKit / Safari automation bridge"
  },
  opera: {
    id: "opera",
    name: "Opera",
    shortLabel: "Opera",
    engine: "chromium",
    description: "Opera Chromium binary & persistent profile"
  },
  brave: {
    id: "brave",
    name: "Brave Browser",
    shortLabel: "Brave",
    engine: "chromium",
    description: "Brave profile with privacy shield compatibility"
  },
  camoufox: {
    id: "camoufox",
    name: "Camoufox",
    shortLabel: "Camoufox",
    engine: "firefox",
    description: "Anti-detect Firefox build for strict web gates"
  },
  tilion: {
    id: "tilion",
    name: "Tilion",
    shortLabel: "Tilion",
    engine: "chromium",
    description: "Stealth Chromium runtime & isolated session"
  }
};

export interface ProviderMeta {
  id: ProviderId;
  name: string;
  url: string;
  origin: string;
  icon: string;
  supportsDirectApi: boolean;
  supportsDirectVision: boolean;
  placeholder: string;
  landingSummary: string;
}

export const PROVIDER_CATALOG: Record<ProviderId, ProviderMeta> = {
  gemini: {
    id: "gemini",
    name: "Gemini",
    url: "https://gemini.google.com/app",
    origin: "https://gemini.google.com/",
    icon: "✨",
    supportsDirectApi: true,
    supportsDirectVision: true,
    placeholder: "AIzaSy...",
    landingSummary: "Browser Bridge & Direct API streaming"
  },
  deepai: {
    id: "deepai",
    name: "DeepAI",
    url: "https://deepai.org/chat",
    origin: "https://deepai.org/",
    icon: "🤖",
    supportsDirectApi: true,
    supportsDirectVision: false,
    placeholder: "DeepAI api-key...",
    landingSummary: "Fast web bridge without sign-in friction"
  },
  chatgpt: {
    id: "chatgpt",
    name: "ChatGPT",
    url: "https://chatgpt.com/",
    origin: "https://chatgpt.com/",
    icon: "🟢",
    supportsDirectApi: true,
    supportsDirectVision: true,
    placeholder: "sk-...",
    landingSummary: "Browser Bridge & OpenAI Direct API"
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    url: "https://chat.deepseek.com/",
    origin: "https://chat.deepseek.com/",
    icon: "🐋",
    supportsDirectApi: true,
    supportsDirectVision: false,
    placeholder: "sk-...",
    landingSummary: "Code-focused web bridge integration"
  },
  perplexity: {
    id: "perplexity",
    name: "Perplexity",
    url: "https://www.perplexity.ai/",
    origin: "https://www.perplexity.ai/",
    icon: "🔎",
    supportsDirectApi: true,
    supportsDirectVision: false,
    placeholder: "pplx-...",
    landingSummary: "Web-grounded answers via Browser Bridge"
  },
  duckai: {
    id: "duckai",
    name: "Duck.ai",
    url: "https://duck.ai/",
    origin: "https://duck.ai/",
    icon: "🦆",
    supportsDirectApi: false,
    supportsDirectVision: false,
    placeholder: "Optional / Bridge mode",
    landingSummary: "Privacy-focused multi-model web chat"
  },
  claude: {
    id: "claude",
    name: "Claude",
    url: "https://claude.ai/new",
    origin: "https://claude.ai/",
    icon: "🟣",
    supportsDirectApi: true,
    supportsDirectVision: true,
    placeholder: "sk-ant-...",
    landingSummary: "Browser Bridge & Anthropic Direct API"
  }
};

export function isValidProviderId(val: unknown): val is ProviderId {
  return typeof val === "string" && val.toLowerCase() in PROVIDER_CATALOG;
}

export function isValidBrowserId(val: unknown): val is BrowserId {
  return typeof val === "string" && val.toLowerCase() in BROWSER_CATALOG;
}

export function normalizeBrowserId(val: unknown): BrowserId {
  const key = String(val || "").trim().toLowerCase();
  if (key === "msedge") return "edge";
  if (key in BROWSER_CATALOG) return key as BrowserId;
  return DEFAULT_BROWSER_ID;
}

export function getBrowserLabel(browserId: string | undefined | null): string {
  const key = normalizeBrowserId(browserId);
  return BROWSER_CATALOG[key]?.name ?? "Google Chrome";
}

export function getBrowserShortLabel(browserId: string | undefined | null): string {
  const key = normalizeBrowserId(browserId);
  return BROWSER_CATALOG[key]?.shortLabel ?? "Chrome";
}

export function getProviderLabel(provider: string | undefined | null): string {
  const raw = String(provider || "gemini").trim().toLowerCase();
  if (raw === "openai" || raw.startsWith("gpt")) return PROVIDER_CATALOG.chatgpt.name;
  if (raw === "anthropic") return PROVIDER_CATALOG.claude.name;
  const key = raw as ProviderId;
  return PROVIDER_CATALOG[key]?.name ?? "Gemini";
}

export function getProviderBadgeIcon(provider: string | undefined | null): string {
  const key = String(provider || "gemini").toLowerCase() as ProviderId;
  return PROVIDER_CATALOG[key]?.icon ?? "✨";
}

export function getProviderUrl(provider: string | undefined | null): string {
  const key = String(provider || "gemini").toLowerCase() as ProviderId;
  return PROVIDER_CATALOG[key]?.url ?? "https://gemini.google.com/app";
}
