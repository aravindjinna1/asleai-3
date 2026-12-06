"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Layers,
  Mic,
  Plus,
  Sparkles,
  X
} from "lucide-react";
import {
  cyclePlacementReviewIndex,
  filterPlacementReviews,
  PLACEMENT_REVIEWS,
  type HiringTrack,
  type PlacementReview,
  type ReviewAccent
} from "@/shared/placement-reviews";
import { AddReviewModal } from "./AddReviewModal";
import { CompanyLogoBadge } from "./CompanyLogo";

const ACCENT_STYLES: Record<
  ReviewAccent,
  {
    avatar: string;
    cardHoverShadow: string;
    monogramBg: string;
    ctaText: string;
    modalHeaderWash: string;
    subtleSurface: string;
  }
> = {
  violet: {
    avatar: "bg-gradient-to-br from-[#7c3aed] to-[#a78bfa] text-white",
    cardHoverShadow:
      "hover:shadow-[0_24px_54px_-14px_rgba(124,58,237,0.22),0_4px_12px_-2px_rgba(15,23,42,0.05)]",
    monogramBg: "bg-[#f5f3ff] text-[#6d28d9]",
    ctaText: "text-[#7c3aed]",
    modalHeaderWash: "bg-gradient-to-br from-[#f5f3ff] via-white to-[#faf5ff]",
    subtleSurface: "bg-[#f5f3ff]/65"
  },
  emerald: {
    avatar: "bg-gradient-to-br from-[#059669] to-[#34d399] text-white",
    cardHoverShadow:
      "hover:shadow-[0_24px_54px_-14px_rgba(5,150,105,0.2),0_4px_12px_-2px_rgba(15,23,42,0.05)]",
    monogramBg: "bg-[#ecfdf5] text-[#047857]",
    ctaText: "text-[#059669]",
    modalHeaderWash: "bg-gradient-to-br from-[#ecfdf5] via-white to-[#f0fdf4]",
    subtleSurface: "bg-[#ecfdf5]/65"
  },
  magenta: {
    avatar: "bg-gradient-to-br from-[#c026d3] to-[#f0abfc] text-white",
    cardHoverShadow:
      "hover:shadow-[0_24px_54px_-14px_rgba(192,38,211,0.2),0_4px_12px_-2px_rgba(15,23,42,0.05)]",
    monogramBg: "bg-[#fdf4ff] text-[#a21caf]",
    ctaText: "text-[#a21caf]",
    modalHeaderWash: "bg-gradient-to-br from-[#fdf4ff] via-white to-[#faf5ff]",
    subtleSurface: "bg-[#fdf4ff]/70"
  },
  amber: {
    avatar: "bg-gradient-to-br from-[#d97706] to-[#fbbf24] text-white",
    cardHoverShadow:
      "hover:shadow-[0_24px_54px_-14px_rgba(217,119,6,0.2),0_4px_12px_-2px_rgba(15,23,42,0.05)]",
    monogramBg: "bg-[#fffbeb] text-[#b45309]",
    ctaText: "text-[#b45309]",
    modalHeaderWash: "bg-gradient-to-br from-[#fffbeb] via-white to-[#fef3c7]/35",
    subtleSurface: "bg-[#fffbeb]/75"
  },
  coral: {
    avatar: "bg-gradient-to-br from-[#e11d48] to-[#fb7185] text-white",
    cardHoverShadow:
      "hover:shadow-[0_24px_54px_-14px_rgba(225,29,72,0.2),0_4px_12px_-2px_rgba(15,23,42,0.05)]",
    monogramBg: "bg-[#fff1f2] text-[#be123c]",
    ctaText: "text-[#e11d48]",
    modalHeaderWash: "bg-gradient-to-br from-[#fff1f2] via-white to-[#ffe4e6]/30",
    subtleSurface: "bg-[#fff1f2]/65"
  }
};

function ReviewProfileCard({
  review,
  onSelect,
  tabIndex
}: {
  review: PlacementReview;
  onSelect: (review: PlacementReview) => void;
  tabIndex?: number;
}) {
  const accent = ACCENT_STYLES[review.accent];

  return (
    <button
      type="button"
      tabIndex={tabIndex}
      suppressHydrationWarning
      onClick={() => onSelect(review)}
      aria-label={`Read ${review.name} review for ${review.role} at ${review.company}`}
      className={`group w-[332px] sm:w-[392px] text-left rounded-3xl bg-white p-6 flex flex-col justify-between gap-4 shrink-0 cursor-pointer shadow-[0_14px_40px_-14px_rgba(15,23,42,0.08),0_2px_8px_-2px_rgba(15,23,42,0.04)] transition-all duration-200 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed] ${accent.cardHoverShadow}`}
    >
      <div>
        {/* Candidate Header + Official Company Logo */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center font-landing-sans text-xs font-bold tracking-wide shrink-0 shadow-sm ${accent.avatar}`}
            >
              {review.initials}
            </span>
            <div className="min-w-0">
              <p className="font-landing-sans text-[15px] font-bold text-[#0f172a] truncate">
                {review.name}
              </p>
              <p className="text-xs text-[#64748b] truncate">{review.city}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <CompanyLogoBadge company={review.company} size="sm" />
            <span className="font-landing-sans text-xs font-bold text-[#0f172a] whitespace-nowrap">
              {review.company}
            </span>
          </div>
        </div>

        {/* Role & Track */}
        <div className="mt-4 pt-3.5 border-t border-[#f1f5f9]">
          <p className="text-[13.5px] font-semibold text-[#0f172a] truncate">{review.role}</p>
          <p className="text-xs text-[#64748b] mt-0.5 truncate">
            {review.country} · {review.trackLabel}
          </p>
        </div>

        {/* Concise Excerpt */}
        <p className="mt-3 text-[13.5px] leading-relaxed text-[#334155] line-clamp-3">
          “{review.shortQuote}”
        </p>
      </div>

      {/* Bottom Workflow + Read Cue */}
      <div className="pt-3 border-t border-[#f1f5f9] flex items-center justify-between gap-3 text-xs">
        <span className="truncate text-[#64748b] font-medium">{review.workflowUsed}</span>
        <span
          className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 ${accent.ctaText}`}
        >
          <span>Full story</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </button>
  );
}

export function PlacementReviewsMarquee() {
  const [trackFilter, setTrackFilter] = useState<"all" | HiringTrack>("all");
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);
  const [addReviewOpen, setAddReviewOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const visibleReviews = filterPlacementReviews(PLACEMENT_REVIEWS, trackFilter);
  const selectedIndex = selectedReviewId
    ? PLACEMENT_REVIEWS.findIndex((item) => item.id === selectedReviewId)
    : -1;
  const activeReview = selectedIndex >= 0 ? PLACEMENT_REVIEWS[selectedIndex] : null;
  const activeAccent = activeReview ? ACCENT_STYLES[activeReview.accent] : null;

  useEffect(() => {
    if (!activeReview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedReviewId(null);
      } else if (e.key === "ArrowRight") {
        setSelectedReviewId((curr) => {
          const idx = PLACEMENT_REVIEWS.findIndex((item) => item.id === curr);
          if (idx < 0) return null;
          const next = cyclePlacementReviewIndex(PLACEMENT_REVIEWS.length, idx, 1);
          return PLACEMENT_REVIEWS[next]?.id ?? null;
        });
      } else if (e.key === "ArrowLeft") {
        setSelectedReviewId((curr) => {
          const idx = PLACEMENT_REVIEWS.findIndex((item) => item.id === curr);
          if (idx < 0) return null;
          const prev = cyclePlacementReviewIndex(PLACEMENT_REVIEWS.length, idx, -1);
          return PLACEMENT_REVIEWS[prev]?.id ?? null;
        });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeReview]);

  function handleCycle(delta: 1 | -1) {
    if (selectedIndex < 0) return;
    const nextIdx = cyclePlacementReviewIndex(PLACEMENT_REVIEWS.length, selectedIndex, delta);
    const nextItem = PLACEMENT_REVIEWS[nextIdx];
    if (nextItem) {
      setSelectedReviewId(nextItem.id);
    }
  }

  return (
    <section
      id="reviews"
      aria-label="Global candidate stories and role reviews"
      className="scroll-mt-24 py-16 lg:py-20 bg-gradient-to-b from-white via-[#faf8ff] to-white overflow-hidden"
    >
      {/* Header Container */}
      <div className="max-w-[1200px] mx-auto px-6 mb-9">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.16em] text-[#6d28d9] mb-2">
              Global Candidate Stories · Product &amp; Consulting Hiring Tracks
            </p>
            <h2 className="font-landing-display text-2xl sm:text-3xl lg:text-[2.35rem] font-semibold tracking-tight text-[#0f172a] [text-wrap:balance]">
              Candidates preparing for top global offers.
            </h2>
            <p className="mt-2.5 text-sm sm:text-[15px] text-[#475569] leading-relaxed">
              Representative workflows spanning leading product teams and Big 4 consulting panels across the US, Europe, Asia, and the UK. Hover any card to pause or click to inspect the full round breakdown.
            </p>
          </div>

          {/* Interactive Track Filter + Add Review Button on the Same Line */}
          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
              <div
                role="group"
                aria-label="Filter candidate stories by company track"
                className="inline-flex items-center gap-1 p-1.5 rounded-2xl bg-[#f1f5f9] shadow-[inset_0_1px_2px_rgba(15,23,42,0.06)]"
              >
                {(
                  [
                    { id: "all", label: "All Stories" },
                    { id: "product", label: "Product Firms" },
                    { id: "consulting", label: "Big 4 & Services" }
                  ] as const
                ).map((tab) => {
                  const isActive = trackFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      suppressHydrationWarning
                      aria-pressed={isActive}
                      onClick={() => setTrackFilter(tab.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? "bg-white text-[#6d28d9] shadow-[0_4px_12px_-4px_rgba(15,23,42,0.14)]"
                          : "text-[#475569] hover:text-[#0f172a]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                suppressHydrationWarning
                data-testid="open-add-review-btn"
                onClick={() => setAddReviewOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#7c3aed] hover:bg-[#6d28d9] text-xs font-semibold text-white shadow-[0_10px_22px_-8px_rgba(124,58,237,0.45)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Review</span>
              </button>
            </div>
            <p className="text-[11px] font-medium text-[#64748b]">
              Hover to pause motion · Click any card for role &amp; interview breakdown
            </p>
          </div>
        </div>
      </div>

      {/* Infinite Slow Right-to-Left Marquee */}
      <div className="qr-marquee-group relative overflow-hidden py-4">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-4 sm:w-16 bg-gradient-to-r from-[#fcfbff] via-[#fcfbff]/50 to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-4 sm:w-16 bg-gradient-to-l from-[#fcfbff] via-[#fcfbff]/50 to-transparent z-10"
        />

        <div
          key={trackFilter}
          data-paused={activeReview ? "true" : "false"}
          data-testid="reviews-marquee-track"
          className="qr-reviews-track gap-5 px-3"
        >
          <div className="flex items-stretch gap-5">
            {visibleReviews.map((review) => (
              <ReviewProfileCard
                key={`primary-${review.id}`}
                review={review}
                onSelect={(r) => setSelectedReviewId(r.id)}
              />
            ))}
          </div>

          <div className="qr-marquee-duplicate flex items-stretch gap-5" aria-hidden="true">
            {visibleReviews.map((review) => (
              <ReviewProfileCard
                key={`dup-${review.id}`}
                review={review}
                tabIndex={-1}
                onSelect={(r) => setSelectedReviewId(r.id)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Accessible Profile Detail Popup */}
      {mounted &&
        activeReview &&
        activeAccent &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="placement-review-modal-title"
            className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-sm p-4"
            onClick={() => setSelectedReviewId(null)}
          >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white shadow-[0_32px_90px_-16px_rgba(15,23,42,0.38)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className={`px-6 sm:px-8 pt-7 pb-6 border-b border-[#f1f5f9] ${activeAccent.modalHeaderWash}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center font-landing-sans text-base font-bold shrink-0 shadow-md ${activeAccent.avatar}`}
                  >
                    {activeReview.initials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6d28d9]">
                      {activeReview.trackLabel} · {activeReview.company}
                    </p>
                    <h3
                      id="placement-review-modal-title"
                      className="font-landing-display text-2xl sm:text-[1.65rem] font-semibold text-[#0f172a] leading-tight mt-0.5"
                    >
                      {activeReview.name}
                    </h3>
                    <p className="text-sm font-medium text-[#334155] mt-1">
                      {activeReview.role} at <span className="font-bold text-[#0f172a]">{activeReview.company}</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedReviewId(null)}
                  aria-label="Close candidate profile modal"
                  className="p-2.5 rounded-xl bg-white/90 text-[#475569] hover:text-[#0f172a] hover:bg-white shadow-[0_4px_12px_-4px_rgba(15,23,42,0.12)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#475569]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#0f172a]">
                  <Globe2 className="w-3.5 h-3.5 text-[#7c3aed]" />
                  <span>{activeReview.city}</span>
                </span>
                <span aria-hidden="true" className="text-[#cbd5e1]">
                  ·
                </span>
                <span>{activeReview.country}</span>
                <span aria-hidden="true" className="text-[#cbd5e1]">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[#64748b]">
                  Profile {selectedIndex + 1} of {PLACEMENT_REVIEWS.length}
                </span>
              </div>
            </div>

            {/* Modal Body */}
            <div className="px-6 sm:px-8 py-6 space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#64748b] mb-2">
                  Interview Story
                </p>
                <p className="text-[15px] leading-relaxed text-[#1e293b]">
                  “{activeReview.fullStory}”
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className={`rounded-2xl p-4 ${activeAccent.subtleSurface}`}>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0f172a] mb-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>Rounds Covered</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#334155]">
                    {activeReview.roundsCleared}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#f8fafc] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0f172a] mb-1.5">
                    <Mic className="w-3.5 h-3.5 text-[#059669]" />
                    <span>Workflow Used</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#334155]">
                    {activeReview.workflowUsed}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#f8fafc] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0f172a] mb-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#e11d48]" />
                    <span>Key Breakthrough</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#334155]">
                    {activeReview.breakthrough}
                  </p>
                </div>
              </div>

              {/* Modal Footer Controls */}
              <div className="pt-4 border-t border-[#f1f5f9] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCycle(-1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-semibold text-[#334155] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCycle(1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-xs font-semibold text-[#334155] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedReviewId(null)}
                    className="px-4 py-2 rounded-xl bg-[#f8fafc] hover:bg-[#f1f5f9] text-xs font-semibold text-[#475569] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Close
                  </button>
                  <Link
                    href="/auth?mode=register"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(124,58,237,0.4)] transition-colors whitespace-nowrap"
                  >
                    <span>Start Free Trial</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      <AddReviewModal open={addReviewOpen} onClose={() => setAddReviewOpen(false)} />
    </section>
  );
}
