"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ProductConfigDoc } from "@/shared/admin";
import type { PricingPlan } from "@/shared/pricing";
import { apiUrl } from "./backend-url";

export interface PublicCouponSummary {
  code: string;
  description: string;
  discountType: "percent" | "flat_inr";
  discountValue: number;
  applicablePlanIds: string[];
  expiresAt: string | null;
}

export interface LiveStorefrontData {
  cards: PricingPlan[];
  coupons: PublicCouponSummary[];
  config: ProductConfigDoc | null;
  updatedAt: string | null;
}

const EMPTY_STATE: LiveStorefrontData = {
  cards: [],
  coupons: [],
  config: null,
  updatedAt: null
};

export function useLiveStorefront() {
  const [data, setData] = useState<LiveStorefrontData>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [streamConnected, setStreamConnected] = useState(false);
  const [recentlyUpdatedIds, setRecentlyUpdatedIds] = useState<string[]>([]);
  const prevCardsRef = useRef<PricingPlan[]>([]);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyPayload = useCallback((incoming: Partial<LiveStorefrontData>, fromStreamUpdate: boolean) => {
    const nextCards = Array.isArray(incoming.cards) ? incoming.cards : [];
    const prevCards = prevCardsRef.current;

    if (fromStreamUpdate && prevCards.length > 0) {
      const changedIds: string[] = [];
      for (const nextCard of nextCards) {
        const oldCard = prevCards.find((c) => c.id === nextCard.id);
        if (
          !oldCard ||
          oldCard.launchInr !== nextCard.launchInr ||
          oldCard.regularInr !== nextCard.regularInr ||
          oldCard.regularUsd !== nextCard.regularUsd ||
          oldCard.yearlyInr !== nextCard.yearlyInr ||
          oldCard.yearlyUsd !== nextCard.yearlyUsd ||
          oldCard.discountPercent !== nextCard.discountPercent ||
          oldCard.trialDays !== nextCard.trialDays
        ) {
          changedIds.push(nextCard.id);
        }
      }
      if (changedIds.length > 0) {
        setRecentlyUpdatedIds(changedIds);
        if (highlightTimerRef.current) {
          clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = setTimeout(() => {
          setRecentlyUpdatedIds([]);
        }, 4500);
      }
    }

    prevCardsRef.current = nextCards;
    setData({
      cards: nextCards,
      coupons: Array.isArray(incoming.coupons) ? incoming.coupons : [],
      config: incoming.config ?? null,
      updatedAt: incoming.updatedAt ?? new Date().toISOString()
    });
    setLoading(false);
  }, []);

  const fetchLatest = useCallback(async () => {
    try {
      const res = await fetch(apiUrl("/api/pricing"), {
        cache: "no-store",
        headers: { "Cache-Control": "no-cache" }
      });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const json = (await res.json()) as {
        ok?: boolean;
        cards?: PricingPlan[];
        coupons?: PublicCouponSummary[];
        config?: ProductConfigDoc;
        updatedAt?: string;
      };
      if (json.ok && Array.isArray(json.cards)) {
        applyPayload(json, prevCardsRef.current.length > 0);
      }
    } catch {
      setLoading(false);
    }
  }, [applyPayload]);

  useEffect(() => {
    let active = true;
    void fetchLatest();

    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return () => {
        active = false;
      };
    }

    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelayMs = 3000;

    const connectSse = () => {
      if (!active) return;
      if (source) {
        source.close();
      }
      source = new EventSource(apiUrl("/api/pricing/stream"));

      source.onopen = () => {
        if (!active) return;
        reconnectDelayMs = 3000;
        setStreamConnected(true);
      };

      const handleEvent = (isMutationEvent: boolean) => (evt: MessageEvent<string>) => {
        if (!active) return;
        try {
          const parsed = JSON.parse(evt.data) as LiveStorefrontData;
          if (Array.isArray(parsed.cards)) {
            applyPayload(parsed, isMutationEvent);
          }
        } catch {
          // Ignore malformed event chunk
        }
      };

      source.addEventListener("snapshot", handleEvent(false));
      source.addEventListener("pricing_update", handleEvent(true));
      source.addEventListener("config_update", handleEvent(false));

      source.onerror = () => {
        if (!active) return;
        setStreamConnected(false);
        source?.close();
        source = null;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        const delay = reconnectDelayMs;
        reconnectDelayMs = Math.min(30_000, reconnectDelayMs * 2);
        reconnectTimer = setTimeout(connectSse, delay);
      };
    };

    connectSse();

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchLatest();
      }
    };
    window.addEventListener("focus", fetchLatest);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      source?.close();
      window.removeEventListener("focus", fetchLatest);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [applyPayload, fetchLatest]);

  return {
    cards: data.cards,
    coupons: data.coupons,
    config: data.config,
    updatedAt: data.updatedAt,
    loading,
    streamConnected,
    recentlyUpdatedIds,
    refresh: fetchLatest
  };
}
