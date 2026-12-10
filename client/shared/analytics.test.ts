import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDailyUsageSeries,
  buildProviderUsagePoints,
  buildUsageActivityMix,
  formatShortUtcDayLabel,
  sliceDailySeries,
  toUtcDateKey
} from "./analytics";

test("toUtcDateKey and formatShortUtcDayLabel format ISO dates consistently", () => {
  const key = toUtcDateKey("2026-11-29T12:00:00.000Z");
  assert.equal(key, "2026-11-29");
  assert.equal(formatShortUtcDayLabel(key), "Nov 29");
});

test("buildDailyUsageSeries builds continuous zero-filled daily buckets and sliceDailySeries slices cleanly", () => {
  const nowMs = Date.UTC(2026, 10, 29, 12, 0, 0);
  const series = buildDailyUsageSeries({
    days: 30,
    nowMs,
    chatDailyMap: {
      "2026-11-29": { chats: 4, messages: 12 },
      "2026-11-27": { chats: 2, messages: 5 }
    },
    usageDailyMap: {
      "2026-11-29": { audioTranscriptions: 9, listenSeconds: 300, ocrReads: 3 },
      "2026-11-28": { audioTranscriptions: 2, listenSeconds: 90, ocrReads: 6 }
    }
  });

  assert.equal(series.length, 30);
  assert.equal(series[29]?.date, "2026-11-29");
  assert.equal(series[29]?.chats, 4);
  assert.equal(series[29]?.messages, 12);
  assert.equal(series[29]?.audioTranscriptions, 9);
  assert.equal(series[29]?.audioMinutes, 5);
  assert.equal(series[29]?.ocrOperations, 3);
  assert.equal(series[28]?.ocrOperations, 6);
  assert.equal(series[0]?.chats, 0);

  const last7 = sliceDailySeries(series, 7);
  assert.equal(last7.length, 7);
  assert.equal(last7[6]?.date, "2026-11-29");
});

test("buildUsageActivityMix and buildProviderUsagePoints normalize metrics for Recharts", () => {
  const mix = buildUsageActivityMix({
    totalChats: 10,
    audioTranscriptions: 25,
    ocrOperations: 7,
    totalBookmarks: 4
  });
  assert.equal(mix.length, 4);
  assert.deepEqual(
    mix.map((s) => s.count),
    [10, 25, 7, 4]
  );

  const providers = buildProviderUsagePoints([
    { provider: "gemini", chats: 6, messages: 18 },
    { provider: "chatgpt", chats: 4, messages: 11 }
  ]);
  assert.equal(providers[0]?.label, "Gemini");
  assert.equal(providers[1]?.label, "ChatGPT");
});
