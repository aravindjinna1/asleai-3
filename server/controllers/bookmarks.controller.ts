import type { Request, Response } from "express";
import {
  createUserBookmarkRepo,
  deleteUserBookmarkRepo,
  listUserBookmarksRepo
} from "../db/bookmarks.repo";
import { getUserTemplateSettingsRepo } from "../db/templates.repo";
import { buildMockQuizPromptFromBookmarks } from "../../shared/interview-helpers";
import { BadRequestError, NotFoundError } from "../utils/errors";

export async function listBookmarksController(req: Request, res: Response): Promise<void> {
  const page = Number(req.query?.page) || 1;
  const limit = Number(req.query?.limit) || 100;
  const topic = typeof req.query?.topic === "string" ? req.query.topic : "";
  const bookmarks = await listUserBookmarksRepo(req.user!.userId, { page, limit, topic });
  res.json({ ok: true, bookmarks });
}

export async function createBookmarkController(req: Request, res: Response): Promise<void> {
  const body = req.body as {
    chatId?: string | null;
    question?: string;
    answer?: string;
    provider?: string;
    answerStyle?: string;
    topic?: string;
    notes?: string;
  };
  const question = String(body.question || "").trim();
  const answer = String(body.answer || "").trim();
  if (!question && !answer) {
    throw new BadRequestError("Question or answer content is required to save a bookmark.");
  }

  const bookmark = await createUserBookmarkRepo({
    userId: req.user!.userId,
    chatId: body.chatId,
    question,
    answer,
    provider: body.provider,
    answerStyle: body.answerStyle,
    topic: body.topic,
    notes: body.notes
  });
  res.status(201).json({ ok: true, bookmark });
}

export async function deleteBookmarkController(req: Request, res: Response): Promise<void> {
  const bookmarkId = String(req.params.id || "");
  const deleted = await deleteUserBookmarkRepo({
    userId: req.user!.userId,
    bookmarkId
  });
  if (!deleted) throw new NotFoundError("Bookmark not found.");
  res.json({ ok: true });
}

export async function quizBookmarksController(req: Request, res: Response): Promise<void> {
  const [bookmarks, profile] = await Promise.all([
    listUserBookmarksRepo(req.user!.userId),
    getUserTemplateSettingsRepo(req.user!.userId)
  ]);
  if (!bookmarks.length) {
    throw new BadRequestError(
      "Bookmark at least one tough question first to generate a mock quiz."
    );
  }
  const quizPrompt = buildMockQuizPromptFromBookmarks(bookmarks, profile);
  res.json({ ok: true, quizPrompt, bookmarkCount: bookmarks.length });
}
