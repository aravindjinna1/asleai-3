"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { BarChart3, Bookmark, MessageSquare, Mic, ScanText } from "lucide-react";
import { sliceDailySeries, type UsageAnalyticsPayload } from "@/shared/analytics";
import { formatListenDuration } from "@/shared/profile";

type RangeDays = 7 | 14 | 30;

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

function ChartTooltipCard({
  active,
  payload,
  label
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string | number;
}) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm text-xs">
      {label !== undefined && label !== "" && (
        <p className="font-semibold text-slate-900 mb-1.5 border-b border-slate-100 pb-1">
          {String(label)}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.name || entry.dataKey || idx}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || "#7c3aed" }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {Number(entry.value ?? 0).toLocaleString("en-IN")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function UsageAnalyticsCharts({
  analytics,
  scope = "personal"
}: {
  analytics: UsageAnalyticsPayload;
  scope?: "personal" | "platform";
}) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const visibleSeries = sliceDailySeries(analytics.dailySeries || [], rangeDays);
  const { totals, activityMix } = analytics;
  const totalOperationsCount = activityMix.reduce((acc, item) => acc + item.count, 0);
  const activeMix = activityMix.filter((s) => s.count > 0);
  const pieData =
    activeMix.length > 0
      ? activeMix
      : [{ key: "empty", label: "No Activity Yet", count: 1, color: "#e2e8f0" }];

  return (
    <section
      data-testid={scope === "platform" ? "admin-usage-analytics" : "profile-usage-analytics"}
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
    >
      {/* Header + Timeframe Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-violet-600 shrink-0" />
            <h3 className="font-landing-sans text-base font-bold text-slate-900">
              {scope === "platform"
                ? "Platform Usage Analytics"
                : "Usage Analytics & Activity Trends"}
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {scope === "platform"
              ? "Aggregated chats, live audio transcriptions, and screen OCR operations across all accounts"
              : "Visual breakdown of your interview chats, audio transcriptions, and screen OCR activity"}
          </p>
        </div>

        <div
          role="group"
          aria-label="Analytics date range"
          className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0 self-start sm:self-auto"
        >
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              data-testid={`analytics-range-${days}d`}
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                rangeDays === days
                  ? "bg-white text-slate-900 shadow-xs border border-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {days}D
            </button>
          ))}
        </div>
      </div>

      {/* 4 Core KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Chats</span>
            <MessageSquare className="w-4 h-4 text-violet-600 shrink-0" />
          </div>
          <p
            data-testid="analytics-kpi-chats"
            className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums"
          >
            {totals.totalChats.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {totals.totalMessages.toLocaleString("en-IN")} total messages
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Audio Transcriptions</span>
            <Mic className="w-4 h-4 text-sky-600 shrink-0" />
          </div>
          <p
            data-testid="analytics-kpi-transcriptions"
            className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums"
          >
            {totals.audioTranscriptions.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {formatListenDuration(totals.listenSeconds)} audio processed
          </p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>OCR Operations</span>
            <ScanText className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p
            data-testid="analytics-kpi-ocr"
            className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums"
          >
            {totals.ocrOperations.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">Screen captures analyzed</p>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Saved Bookmarks</span>
            <Bookmark className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <p
            data-testid="analytics-kpi-bookmarks"
            className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums"
          >
            {totals.totalBookmarks.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tough Q&amp;A flashcards</p>
        </div>
      </div>

      {/* Main Time-Series AreaChart */}
      <div className="rounded-xl border border-slate-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Daily Activity Timeline (Last {rangeDays} Days)
            </h4>
            <p className="text-xs text-slate-500">
              Chats started, speech transcriptions, and OCR scans by day (UTC)
            </p>
          </div>
        </div>

        <div className="h-[260px] w-full">
          {mounted ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={visibleSeries}
                margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="qrChatsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="qrAudioGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="qrOcrGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickMargin={8}
                  tickLine={false}
                  axisLine={{ stroke: "#e2e8f0" }}
                  minTickGap={22}
                />
                <YAxis
                  width={36}
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<ChartTooltipCard />} />
                <Legend
                  wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                  iconType="circle"
                />
                <Area
                  type="monotone"
                  dataKey="chats"
                  name="Chats"
                  stroke="#7c3aed"
                  strokeWidth={2}
                  fill="url(#qrChatsGrad)"
                  activeDot={{ r: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="audioTranscriptions"
                  name="Audio Transcriptions"
                  stroke="#0284c7"
                  strokeWidth={2}
                  fill="url(#qrAudioGrad)"
                  activeDot={{ r: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="ocrOperations"
                  name="OCR Operations"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#qrOcrGrad)"
                  activeDot={{ r: 4 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full rounded-lg bg-slate-50 animate-pulse" />
          )}
        </div>
      </div>

      {/* Bottom Grid: Operations Mix Donut + Daily Activity Volume BarChart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Operations Mix Donut */}
        <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">Feature Usage Mix</h4>
            <p className="text-xs text-slate-500">
              Proportion of chats, audio transcriptions, OCR scans &amp; bookmarks
            </p>
          </div>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-[168px_1fr] gap-3 items-center">
            <div className="h-[184px] w-full">
              {mounted ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="count"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={activeMix.length > 1 ? 3 : 0}
                      stroke="none"
                    >
                      {pieData.map((slice) => (
                        <Cell key={slice.key} fill={slice.color} />
                      ))}
                    </Pie>
                    {totalOperationsCount > 0 && <Tooltip content={<ChartTooltipCard />} />}
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full rounded-lg bg-slate-50 animate-pulse" />
              )}
            </div>

            <div className="space-y-2.5 min-w-0">
              {activityMix.map((slice) => {
                const share =
                  totalOperationsCount > 0
                    ? Math.round((slice.count / totalOperationsCount) * 100)
                    : 0;
                return (
                  <div
                    key={slice.key}
                    className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 pb-1.5 last:border-b-0 last:pb-0"
                  >
                    <span className="flex items-center gap-2 text-slate-700 font-medium min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="truncate">{slice.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-semibold whitespace-nowrap shrink-0">
                      {slice.count.toLocaleString("en-IN")}{" "}
                      <span className="text-slate-400 font-normal">({share}%)</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Daily Messages, Transcriptions & OCR Volume BarChart */}
        <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between">
          <div>
            <h4 className="text-sm font-semibold text-slate-900">
              Daily Responses, Audio &amp; OCR Volume
            </h4>
            <p className="text-xs text-slate-500">
              Chat messages, voice transcriptions, and OCR scans over the last {rangeDays} days
            </p>
          </div>

          <div className="mt-3 h-[210px] w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={visibleSeries}
                  margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    tickLine={false}
                    axisLine={{ stroke: "#e2e8f0" }}
                    minTickGap={18}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<ChartTooltipCard />} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "6px" }} />
                  <Bar
                    dataKey="messages"
                    name="Chat Messages"
                    fill="#7c3aed"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="audioTranscriptions"
                    name="Transcriptions"
                    fill="#0284c7"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="ocrOperations"
                    name="OCR Operations"
                    fill="#059669"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full rounded-lg bg-slate-50 animate-pulse" />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
