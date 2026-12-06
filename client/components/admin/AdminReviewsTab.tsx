"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, MessageSquareQuote, RefreshCw, Search, Trash2, X, XCircle } from "lucide-react";
import type { CandidateReviewStatus, CandidateReviewSubmission } from "@/shared/types";
import { authFetch } from "../../lib/api-client";

const STATUS_BADGE: Record<CandidateReviewStatus, string> = {
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  rejected: "bg-rose-50 text-rose-800 border-rose-200"
};

export function AdminReviewsTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [reviews, setReviews] = useState<CandidateReviewSubmission[]>([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | CandidateReviewStatus>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedReview, setSelectedReview] = useState<CandidateReviewSubmission | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "100" });
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());
      const res = await authFetch(`/api/admin/reviews?${params.toString()}`, {
        cache: "no-store"
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reviews?: CandidateReviewSubmission[];
        counts?: { all: number; pending: number; approved: number; rejected: number };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load user-submitted reviews.");
      setReviews(data.reviews || []);
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load reviews.", "error");
    } finally {
      setLoading(false);
    }
  }, [onToast, search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadReviews();
    }, 150);
    return () => clearTimeout(t);
  }, [loadReviews]);

  async function handleStatusUpdate(review: CandidateReviewSubmission, nextStatus: CandidateReviewStatus) {
    setBusyId(review.id);
    try {
      const res = await authFetch(`/api/admin/reviews/${encodeURIComponent(review.id)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus })
      });
      const data = (await res.json()) as {
        ok?: boolean;
        review?: CandidateReviewSubmission;
        error?: string;
      };
      if (!res.ok || !data.review) throw new Error(data.error || "Failed to update status.");
      if (selectedReview?.id === review.id) {
        setSelectedReview(data.review);
      }
      onToast(`Marked ${review.name}'s review as ${nextStatus}.`, "success");
      await loadReviews();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Status update failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(review: CandidateReviewSubmission) {
    setBusyId(review.id);
    try {
      const res = await authFetch(`/api/admin/reviews/${encodeURIComponent(review.id)}`, {
        method: "DELETE"
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to delete review.");
      if (selectedReview?.id === review.id) setSelectedReview(null);
      onToast(`Deleted review by ${review.name}.`, "success");
      await loadReviews();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Delete failed.", "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">User-Submitted Reviews</h1>
          <p className="text-xs text-slate-500">
            Real candidate reviews submitted from the &ldquo;Add Review&rdquo; form (kept private for your manual moderation—not auto-published to homepage cards).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadReviews()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "pending", label: `Pending (${counts.pending})` },
              { id: "approved", label: `Approved (${counts.approved})` },
              { id: "rejected", label: `Rejected (${counts.rejected})` }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, company, role, city..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Reviews List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Loading user-submitted reviews...
          </div>
        ) : reviews.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <MessageSquareQuote className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">No user-submitted reviews yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Submissions from the &ldquo;Add Review&rdquo; button on the homepage will appear here for you to inspect and moderate manually.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                  <th className="py-2.5 px-4">Candidate</th>
                  <th className="py-2.5 px-4">Company &amp; Role</th>
                  <th className="py-2.5 px-4">Location</th>
                  <th className="py-2.5 px-4">Review Summary</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Submitted</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reviews.map((rev) => {
                  const busy = busyId === rev.id;
                  return (
                    <tr key={rev.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{rev.name}</div>
                        {rev.submitterEmail && (
                          <div className="text-[11px] font-mono text-slate-500">
                            {rev.submitterEmail}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{rev.company}</div>
                        <div className="text-[11px] text-slate-500">
                          {rev.role} · {rev.trackLabel}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{rev.city}</div>
                        <div className="text-[11px] text-slate-400">{rev.country}</div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <p className="text-slate-700 line-clamp-2">{rev.shortQuote || rev.fullStory}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize ${
                            STATUS_BADGE[rev.status]
                          }`}
                        >
                          {rev.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {rev.createdAt
                          ? new Date(rev.createdAt).toLocaleDateString()
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedReview(rev)}
                            title="Inspect full review"
                            aria-label={`Inspect review by ${rev.name}`}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {rev.status !== "approved" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleStatusUpdate(rev, "approved")}
                              title="Mark approved"
                              aria-label={`Approve review by ${rev.name}`}
                              className="p-1.5 rounded-lg border border-emerald-200 hover:bg-emerald-50 text-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {rev.status !== "rejected" && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleStatusUpdate(rev, "rejected")}
                              title="Mark rejected"
                              aria-label={`Reject review by ${rev.name}`}
                              className="p-1.5 rounded-lg border border-amber-200 hover:bg-amber-50 text-amber-700 disabled:opacity-50 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(rev)}
                            title="Delete review"
                            aria-label={`Delete review by ${rev.name}`}
                            className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Review Inspection Modal */}
      {selectedReview && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => setSelectedReview(null)}
        >
          <div
            className="w-full max-w-xl max-h-[88vh] overflow-y-auto bg-white rounded-2xl border border-slate-200 shadow-xl p-6 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
                  {selectedReview.trackLabel} · {selectedReview.company}
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">
                  {selectedReview.name}
                </h2>
                <p className="text-slate-600">
                  {selectedReview.role} · {selectedReview.city}, {selectedReview.country}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReview(null)}
                aria-label="Close review details"
                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {selectedReview.shortQuote && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="font-semibold text-slate-700 mb-1">Short Headline Quote</div>
                  <p className="text-slate-800">&ldquo;{selectedReview.shortQuote}&rdquo;</p>
                </div>
              )}

              <div>
                <div className="font-semibold text-slate-700 mb-1">Full Story / Description</div>
                <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {selectedReview.fullStory}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                  <div className="font-semibold text-slate-700 mb-1">Rounds Covered</div>
                  <p className="text-slate-600">{selectedReview.roundsCleared || "—"}</p>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                  <div className="font-semibold text-slate-700 mb-1">Workflow Used</div>
                  <p className="text-slate-600">{selectedReview.workflowUsed || "—"}</p>
                </div>
                <div className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                  <div className="font-semibold text-slate-700 mb-1">Key Breakthrough</div>
                  <p className="text-slate-600">{selectedReview.breakthrough || "—"}</p>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <span
                className={`inline-flex px-2.5 py-1 rounded-md border text-[11px] font-semibold capitalize ${
                  STATUS_BADGE[selectedReview.status]
                }`}
              >
                Status: {selectedReview.status}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyId === selectedReview.id}
                  onClick={() => void handleStatusUpdate(selectedReview, "approved")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busyId === selectedReview.id}
                  onClick={() => void handleStatusUpdate(selectedReview, "rejected")}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={busyId === selectedReview.id}
                  onClick={() => void handleDelete(selectedReview)}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
