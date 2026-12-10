import { getProviderLabel } from "./providers";

export interface DailyUsagePoint {
  date: string;
  label: string;
  chats: number;
  messages: number;
  audioTranscriptions: number;
  audioMinutes: number;
  ocrOperations: number;
}

export interface ProviderUsagePoint {
  provider: string;
  label: string;
  chats: number;
  messages: number;
}

export interface UsageDistributionSlice {
  key: "chats" | "audioTranscriptions" | "ocrOperations" | "bookmarks";
  label: string;
  count: number;
  color: string;
}

export interface UsageAnalyticsTotals {
  totalChats: number;
  totalMessages: number;
  audioTranscriptions: number;
  listenSeconds: number;
  ocrOperations: number;
  totalBookmarks: number;
}

export interface UsageAnalyticsPayload {
  daysRange: number;
  totals: UsageAnalyticsTotals;
  dailySeries: DailyUsagePoint[];
  providerBreakdown: ProviderUsagePoint[];
  activityMix: UsageDistributionSlice[];
}

export interface RawDailyUsageBucket {
  audioTranscriptions?: number;
  listenSeconds?: number;
  ocrReads?: number;
}

export interface RawDailyChatBucket {
  chats?: number;
  messages?: number;
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec"
];

export function toUtcDateKey(input: Date | string | number = Date.now()): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    return fallback.toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

export function formatShortUtcDayLabel(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || "").trim());
  if (!match) return String(dateKey || "");
  const monthIdx = Math.max(0, Math.min(11, Number.parseInt(match[2], 10) - 1));
  const day = Number.parseInt(match[3], 10);
  return `${SHORT_MONTHS[monthIdx]} ${day}`;
}

export function buildDailyUsageSeries(options: {
  days?: number;
  chatDailyMap?: Record<string, RawDailyChatBucket>;
  usageDailyMap?: Record<string, RawDailyUsageBucket>;
  nowMs?: number;
}): DailyUsagePoint[] {
  const totalDays = Math.min(90, Math.max(1, Math.trunc(options.days ?? 30)));
  const nowMs = options.nowMs ?? Date.now();
  const chatMap = options.chatDailyMap || {};
  const usageMap = options.usageDailyMap || {};
  const points: DailyUsagePoint[] = [];

  for (let offset = totalDays - 1; offset >= 0; offset--) {
    const dayMs = nowMs - offset * 24 * 60 * 60 * 1000;
    const dateKey = toUtcDateKey(dayMs);
    const chatBucket = chatMap[dateKey] || {};
    const usageBucket = usageMap[dateKey] || {};
    const listenSec = Math.max(0, Number(usageBucket.listenSeconds || 0));

    points.push({
      date: dateKey,
      label: formatShortUtcDayLabel(dateKey),
      chats: Math.max(0, Math.trunc(Number(chatBucket.chats || 0))),
      messages: Math.max(0, Math.trunc(Number(chatBucket.messages || 0))),
      audioTranscriptions: Math.max(0, Math.trunc(Number(usageBucket.audioTranscriptions || 0))),
      audioMinutes: Math.round((listenSec / 60) * 10) / 10,
      ocrOperations: Math.max(0, Math.trunc(Number(usageBucket.ocrReads || 0)))
    });
  }

  return points;
}

export function sliceDailySeries(
  series: DailyUsagePoint[],
  days: number
): DailyUsagePoint[] {
  if (!Array.isArray(series) || series.length === 0) return [];
  const count = Math.max(1, Math.trunc(days));
  return series.length <= count ? series : series.slice(series.length - count);
}

export function buildUsageActivityMix(totals: {
  totalChats: number;
  audioTranscriptions: number;
  ocrOperations: number;
  totalBookmarks: number;
}): UsageDistributionSlice[] {
  return [
    {
      key: "chats",
      label: "Total Chats",
      count: Math.max(0, Math.trunc(Number(totals.totalChats || 0))),
      color: "#7c3aed"
    },
    {
      key: "audioTranscriptions",
      label: "Audio Transcriptions",
      count: Math.max(0, Math.trunc(Number(totals.audioTranscriptions || 0))),
      color: "#0284c7"
    },
    {
      key: "ocrOperations",
      label: "OCR Operations",
      count: Math.max(0, Math.trunc(Number(totals.ocrOperations || 0))),
      color: "#059669"
    },
    {
      key: "bookmarks",
      label: "Saved Bookmarks",
      count: Math.max(0, Math.trunc(Number(totals.totalBookmarks || 0))),
      color: "#d97706"
    }
  ];
}

export function buildProviderUsagePoints(
  rows: Array<{ provider: string; chats: number; messages: number }>
): ProviderUsagePoint[] {
  return (rows || []).map((row) => ({
    provider: String(row.provider || "gemini"),
    label: getProviderLabel(row.provider),
    chats: Math.max(0, Math.trunc(Number(row.chats || 0))),
    messages: Math.max(0, Math.trunc(Number(row.messages || 0)))
  }));
}
