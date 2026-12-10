"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Loader2, MessageSquarePlus, X } from "lucide-react";
import type { HiringTrack } from "@/shared/placement-reviews";
import { apiUrl } from "../../lib/backend-url";

interface AddReviewModalProps {
  open: boolean;
  onClose: () => void;
}

interface ReviewFormState {
  name: string;
  city: string;
  country: string;
  company: string;
  role: string;
  track: HiringTrack;
  roundsCleared: string;
  workflowUsed: string;
  breakthrough: string;
  shortQuote: string;
  description: string;
}

const INITIAL_FORM: ReviewFormState = {
  name: "",
  city: "",
  country: "",
  company: "",
  role: "",
  track: "product",
  roundsCleared: "",
  workflowUsed: "",
  breakthrough: "",
  shortQuote: "",
  description: ""
};

export function AddReviewModal({ open, onClose }: AddReviewModalProps) {
  const [form, setForm] = useState<ReviewFormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  function handleResetAndClose() {
    setError(null);
    setSubmittedMessage(null);
    setForm(INITIAL_FORM);
    onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (form.name.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (form.city.trim().length < 2 || form.country.trim().length < 2) {
      setError("Please enter your city/address and country.");
      return;
    }
    if (!form.company.trim() || form.role.trim().length < 2) {
      setError("Please enter the company name and your role.");
      return;
    }
    if (form.description.trim().length < 15) {
      setError("Please describe your interview experience in at least 15 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiUrl("/api/reviews"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: form.name.trim(),
          city: form.city.trim(),
          country: form.country.trim(),
          company: form.company.trim(),
          role: form.role.trim(),
          track: form.track,
          roundsCleared: form.roundsCleared.trim(),
          workflowUsed: form.workflowUsed.trim(),
          breakthrough: form.breakthrough.trim(),
          shortQuote: form.shortQuote.trim(),
          description: form.description.trim()
        })
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Could not submit your review. Please check your details.");
      }
      setSubmittedMessage(
        data.message ||
          "Thank you for sharing your story! Our team reviews every submission before publishing."
      );
      setForm(INITIAL_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit review.");
    } finally {
      setSubmitting(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-review-modal-title"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0f172a]/55 backdrop-blur-sm p-3 sm:p-4"
      onClick={handleResetAndClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_32px_90px_-16px_rgba(15,23,42,0.38)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-7 py-4 border-b border-[#f1f5f9] bg-gradient-to-br from-[#f5f3ff] via-white to-[#faf5ff] flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#7c3aed] text-white flex items-center justify-center shrink-0 shadow-sm">
              <MessageSquarePlus className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#6d28d9]">
                Candidate Story Submission
              </p>
              <h3
                id="add-review-modal-title"
                className="font-landing-display text-lg sm:text-xl font-semibold text-[#0f172a] leading-tight mt-0.5"
              >
                Share Your Interview Experience
              </h3>
              <p className="text-xs text-[#64748b] mt-0.5">
                Submissions are reviewed manually by our team before being featured.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close add review dialog"
            className="p-2 rounded-xl bg-white/90 text-[#475569] hover:text-[#0f172a] hover:bg-white shadow-[0_4px_12px_-4px_rgba(15,23,42,0.12)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedMessage ? (
          <div className="px-6 sm:px-8 py-10 text-center space-y-4 overflow-y-auto">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h4 className="font-landing-display text-xl font-semibold text-[#0f172a]">
              Review Received
            </h4>
            <p className="text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
              {submittedMessage}
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="px-5 py-2.5 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-xs font-semibold text-white cursor-pointer transition-colors"
              >
                Back to Stories
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col min-h-0 flex-1 text-xs">
            <div className="px-5 sm:px-7 py-4 space-y-3 overflow-y-auto flex-1">
              {error && (
                <div
                  role="alert"
                  className="rounded-xl bg-[#fff1f2] border border-[#fecdd3] px-3.5 py-2 text-xs font-medium text-[#be123c]"
                >
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rev-name" className="block font-semibold text-[#0f172a] mb-1">
                    Full Name <span className="text-[#e11d48]">*</span>
                  </label>
                  <input
                    id="rev-name"
                    type="text"
                    required
                    maxLength={80}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-company" className="block font-semibold text-[#0f172a] mb-1">
                    Company <span className="text-[#e11d48]">*</span>
                  </label>
                  <input
                    id="rev-company"
                    type="text"
                    required
                    maxLength={80}
                    value={form.company}
                    onChange={(e) => setForm({ ...form, company: e.target.value })}
                    placeholder="e.g. Google, Amazon, Deloitte"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-role" className="block font-semibold text-[#0f172a] mb-1">
                    Role / Position <span className="text-[#e11d48]">*</span>
                  </label>
                  <input
                    id="rev-role"
                    type="text"
                    required
                    maxLength={100}
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder="e.g. Senior Software Engineer"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-track" className="block font-semibold text-[#0f172a] mb-1">
                    Hiring Track <span className="text-[#e11d48]">*</span>
                  </label>
                  <select
                    id="rev-track"
                    value={form.track}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        track: e.target.value === "consulting" ? "consulting" : "product"
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  >
                    <option value="product">Product Firms / Engineering</option>
                    <option value="consulting">Big 4 &amp; Global Services</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="rev-city" className="block font-semibold text-[#0f172a] mb-1">
                    City / Address <span className="text-[#e11d48]">*</span>
                  </label>
                  <input
                    id="rev-city"
                    type="text"
                    required
                    maxLength={80}
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="e.g. Bengaluru, India"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-country" className="block font-semibold text-[#0f172a] mb-1">
                    Country <span className="text-[#e11d48]">*</span>
                  </label>
                  <input
                    id="rev-country"
                    type="text"
                    required
                    maxLength={60}
                    value={form.country}
                    onChange={(e) => setForm({ ...form, country: e.target.value })}
                    placeholder="e.g. India, United States, UK"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-rounds" className="block font-semibold text-[#0f172a] mb-1">
                    Rounds Covered <span className="text-[#94a3b8] font-normal">(Optional)</span>
                  </label>
                  <input
                    id="rev-rounds"
                    type="text"
                    maxLength={240}
                    value={form.roundsCleared}
                    onChange={(e) => setForm({ ...form, roundsCleared: e.target.value })}
                    placeholder="e.g. Coding · System Design · Behavioral"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-workflow" className="block font-semibold text-[#0f172a] mb-1">
                    Workflow Used <span className="text-[#94a3b8] font-normal">(Optional)</span>
                  </label>
                  <input
                    id="rev-workflow"
                    type="text"
                    maxLength={200}
                    value={form.workflowUsed}
                    onChange={(e) => setForm({ ...form, workflowUsed: e.target.value })}
                    placeholder="e.g. 16kHz Listen + Read Screen OCR"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-breakthrough" className="block font-semibold text-[#0f172a] mb-1">
                    Key Breakthrough <span className="text-[#94a3b8] font-normal">(Optional)</span>
                  </label>
                  <input
                    id="rev-breakthrough"
                    type="text"
                    maxLength={320}
                    value={form.breakthrough}
                    onChange={(e) => setForm({ ...form, breakthrough: e.target.value })}
                    placeholder="What helped you most during the interview?"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="rev-quote" className="block font-semibold text-[#0f172a] mb-1">
                    Short Headline Quote <span className="text-[#94a3b8] font-normal">(Optional)</span>
                  </label>
                  <input
                    id="rev-quote"
                    type="text"
                    maxLength={280}
                    value={form.shortQuote}
                    onChange={(e) => setForm({ ...form, shortQuote: e.target.value })}
                    placeholder="One-line takeaway for your story card"
                    className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rev-description" className="block font-semibold text-[#0f172a] mb-1">
                  Review Description / Full Story <span className="text-[#e11d48]">*</span>
                </label>
                <textarea
                  id="rev-description"
                  required
                  rows={3}
                  maxLength={2000}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Describe the interview panel, how Quick Round AI helped you prepare or respond, and your outcome..."
                  className="w-full px-3 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0] text-sm text-[#0f172a] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] focus:bg-white resize-y"
                />
              </div>
            </div>

            <div className="px-5 sm:px-7 py-3.5 border-t border-[#f1f5f9] bg-white flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleResetAndClose}
                className="px-4 py-2 rounded-xl bg-[#f8fafc] hover:bg-[#f1f5f9] text-xs font-semibold text-[#475569] cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="submit-review-btn"
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] disabled:opacity-60 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(124,58,237,0.4)] cursor-pointer transition-colors"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? "Submitting..." : "Submit Review"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}
