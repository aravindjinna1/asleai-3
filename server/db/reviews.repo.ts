import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import { BadRequestError, NotFoundError } from "../utils/errors";
import type { CandidateReviewStatus, CandidateReviewSubmission } from "../../shared/types";

export interface CreateCandidateReviewInput {
  userId?: string | null;
  submitterEmail?: string | null;
  name: string;
  city: string;
  country: string;
  company: string;
  role: string;
  track: "product" | "consulting";
  roundsCleared?: string;
  workflowUsed?: string;
  breakthrough?: string;
  shortQuote?: string;
  description: string;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function computeReviewInitials(name: string): string {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "QR";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ""}${words[words.length - 1][0] || ""}`.toUpperCase() || "QR";
}

export function deriveShortQuote(shortQuote: string | undefined, description: string): string {
  const explicit = String(shortQuote || "").trim();
  if (explicit) return explicit.slice(0, 280);
  const clean = String(description || "").replace(/\s+/g, " ").trim();
  if (clean.length <= 220) return clean;
  return `${clean.slice(0, 217).trimEnd()}...`;
}

function resolveTrackLabel(track: "product" | "consulting"): string {
  return track === "consulting" ? "Big 4 & Consulting" : "Product Engineering";
}

function docToReviewSubmission(doc: Record<string, unknown>): CandidateReviewSubmission {
  const track = doc.track === "consulting" ? "consulting" : "product";
  const status: CandidateReviewStatus =
    doc.status === "approved" || doc.status === "rejected" ? doc.status : "pending";
  const name = String(doc.name || "");
  return {
    id: String(doc._id || ""),
    name,
    initials: String(doc.initials || computeReviewInitials(name)),
    city: String(doc.city || ""),
    country: String(doc.country || ""),
    company: String(doc.company || ""),
    role: String(doc.role || ""),
    track,
    trackLabel: String(doc.trackLabel || resolveTrackLabel(track)),
    roundsCleared: String(doc.roundsCleared || ""),
    workflowUsed: String(doc.workflowUsed || ""),
    breakthrough: String(doc.breakthrough || ""),
    shortQuote: String(doc.shortQuote || ""),
    fullStory: String(doc.fullStory || doc.description || ""),
    status,
    submitterEmail: typeof doc.submitterEmail === "string" ? doc.submitterEmail : null,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt || ""),
    updatedAt: doc.updatedAt instanceof Date ? doc.updatedAt.toISOString() : String(doc.updatedAt || "")
  };
}

export async function createReviewRepo(
  input: CreateCandidateReviewInput
): Promise<CandidateReviewSubmission> {
  const { reviews } = await getCollections();
  const now = new Date();
  const track = input.track === "consulting" ? "consulting" : "product";
  const name = String(input.name || "").trim().slice(0, 80);
  const description = String(input.description || "").trim().slice(0, 2000);
  const shortQuote = deriveShortQuote(input.shortQuote, description);

  const normalizedUserId =
    input.userId && ObjectId.isValid(input.userId) ? new ObjectId(input.userId) : null;

  const doc = {
    userId: normalizedUserId,
    submitterEmail: input.submitterEmail
      ? String(input.submitterEmail).trim().toLowerCase().slice(0, 160)
      : null,
    name,
    initials: computeReviewInitials(name),
    city: String(input.city || "").trim().slice(0, 80),
    country: String(input.country || "").trim().slice(0, 60),
    company: String(input.company || "").trim().slice(0, 80),
    role: String(input.role || "").trim().slice(0, 100),
    track,
    trackLabel: resolveTrackLabel(track),
    roundsCleared: String(input.roundsCleared || "").trim().slice(0, 240),
    workflowUsed: String(input.workflowUsed || "").trim().slice(0, 200),
    breakthrough: String(input.breakthrough || "").trim().slice(0, 320),
    shortQuote,
    fullStory: description,
    status: "pending" as CandidateReviewStatus,
    createdAt: now,
    updatedAt: now
  };

  const result = await reviews.insertOne(doc);
  return docToReviewSubmission({ ...doc, _id: result.insertedId });
}

export async function listAdminReviewsRepo(options: {
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
} = {}): Promise<{
  reviews: CandidateReviewSubmission[];
  total: number;
  counts: { all: number; pending: number; approved: number; rejected: number };
}> {
  const { reviews } = await getCollections();
  const query: Record<string, unknown> = {};

  if (options.status === "pending" || options.status === "approved" || options.status === "rejected") {
    query.status = options.status;
  }

  const q = String(options.q || "").trim().slice(0, 120);
  if (q) {
    const safe = escapeRegex(q);
    query.$or = [
      { name: { $regex: safe, $options: "i" } },
      { company: { $regex: safe, $options: "i" } },
      { role: { $regex: safe, $options: "i" } },
      { city: { $regex: safe, $options: "i" } },
      { country: { $regex: safe, $options: "i" } }
    ];
  }

  const rawLimit = Number(options.limit);
  const rawPage = Number(options.page);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 50;
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const skip = (page - 1) * limit;

  const [docs, total, allCount, pendingCount, approvedCount, rejectedCount] = await Promise.all([
    reviews.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    reviews.countDocuments(query),
    reviews.countDocuments({}),
    reviews.countDocuments({ status: "pending" }),
    reviews.countDocuments({ status: "approved" }),
    reviews.countDocuments({ status: "rejected" })
  ]);

  return {
    reviews: docs.map((d) => docToReviewSubmission(d as Record<string, unknown>)),
    total,
    counts: {
      all: allCount,
      pending: pendingCount,
      approved: approvedCount,
      rejected: rejectedCount
    }
  };
}

export async function updateAdminReviewStatusRepo(options: {
  reviewId: string;
  status: CandidateReviewStatus;
}): Promise<CandidateReviewSubmission> {
  if (!ObjectId.isValid(options.reviewId)) {
    throw new BadRequestError("Invalid review ID.");
  }
  const { reviews } = await getCollections();
  const query = { _id: new ObjectId(options.reviewId) };
  const updated = await reviews.findOneAndUpdate(
    query,
    { $set: { status: options.status, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!updated) {
    throw new NotFoundError("Candidate review not found.");
  }
  return docToReviewSubmission(updated as Record<string, unknown>);
}

export async function deleteAdminReviewRepo(reviewId: string): Promise<void> {
  if (!ObjectId.isValid(reviewId)) {
    throw new BadRequestError("Invalid review ID.");
  }
  const { reviews } = await getCollections();
  const result = await reviews.deleteOne({ _id: new ObjectId(reviewId) });
  if (!result.deletedCount) {
    throw new NotFoundError("Candidate review not found.");
  }
}
