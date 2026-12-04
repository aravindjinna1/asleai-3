import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import type { BookmarkItem } from "../../shared/types";

export interface ListBookmarksOptions {
  page?: number;
  limit?: number;
  topic?: string;
}

export async function listUserBookmarksRepo(
  userId: string,
  opts: ListBookmarksOptions = {}
): Promise<BookmarkItem[]> {
  if (!ObjectId.isValid(userId)) return [];
  const limit = Math.min(100, Math.max(1, Number(opts.limit) || 100));
  const page = Math.max(1, Number(opts.page) || 1);
  const skip = (page - 1) * limit;

  const query: Record<string, unknown> = { userId: new ObjectId(userId) };
  if (opts.topic && opts.topic.trim()) {
    query.topic = opts.topic.trim();
  }

  const { bookmarks } = await getCollections();
  const docs = await bookmarks
    .find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .toArray();

  return docs.map((d) => ({
    id: String(d._id),
    chatId: d.chatId ? String(d.chatId) : null,
    question: String(d.question || ""),
    answer: String(d.answer || ""),
    provider: String(d.provider || ""),
    answerStyle: String(d.answerStyle || "deep_technical"),
    topic: String(d.topic || "General"),
    notes: String(d.notes || ""),
    createdAt: d.createdAt as Date
  }));
}

export async function createUserBookmarkRepo(input: {
  userId: string;
  chatId?: string | null;
  question: string;
  answer: string;
  provider?: string;
  answerStyle?: string;
  topic?: string;
  notes?: string;
}): Promise<BookmarkItem> {
  const { bookmarks } = await getCollections();
  const now = new Date();
  const doc = {
    userId: new ObjectId(input.userId),
    chatId: input.chatId && ObjectId.isValid(input.chatId) ? new ObjectId(input.chatId) : null,
    question: input.question.slice(0, 3000),
    answer: input.answer.slice(0, 12000),
    provider: String(input.provider || "").trim().slice(0, 40),
    answerStyle: String(input.answerStyle || "deep_technical").trim().slice(0, 40) || "deep_technical",
    topic: String(input.topic || "Weak Topic").trim().slice(0, 80) || "Weak Topic",
    notes: String(input.notes || "").trim().slice(0, 1000),
    createdAt: now
  };
  const result = await bookmarks.insertOne(doc);
  return {
    id: String(result.insertedId),
    chatId: doc.chatId ? String(doc.chatId) : null,
    question: doc.question,
    answer: doc.answer,
    provider: doc.provider,
    answerStyle: doc.answerStyle,
    topic: doc.topic,
    notes: doc.notes,
    createdAt: doc.createdAt
  };
}

export async function deleteUserBookmarkRepo(input: {
  userId: string;
  bookmarkId: string;
}): Promise<boolean> {
  if (!ObjectId.isValid(input.userId) || !ObjectId.isValid(input.bookmarkId)) {
    return false;
  }
  const { bookmarks } = await getCollections();
  const res = await bookmarks.deleteOne({
    _id: new ObjectId(input.bookmarkId),
    userId: new ObjectId(input.userId)
  });
  return res.deletedCount > 0;
}
