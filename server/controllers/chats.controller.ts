import type { Request, Response } from "express";
import {
  createUserChatRepo,
  deleteUserChatRepo,
  getUserChatAnalyticsRepo,
  getUserChatByIdRepo,
  listUserChatsRepo,
  renameUserChatRepo
} from "../db/chats.repo";
import { NotFoundError } from "../utils/errors";

export async function listChatsController(req: Request, res: Response): Promise<void> {
  const page = Number(req.query?.page) || 1;
  const limit = Number(req.query?.limit) || 100;
  const search = typeof req.query?.q === "string" ? req.query.q : "";
  const result = await listUserChatsRepo(req.user!.userId, { page, limit, search });
  res.json({
    ok: true,
    chats: result.chats,
    total: result.total,
    page: result.page,
    limit: result.limit,
    hasMore: result.hasMore
  });
}

export async function analyticsChatsController(req: Request, res: Response): Promise<void> {
  const analytics = await getUserChatAnalyticsRepo(req.user!.userId);
  res.json({ ok: true, analytics });
}

export async function createChatController(req: Request, res: Response): Promise<void> {
  const { title, provider } = req.body as { title?: string; provider?: string };
  const chat = await createUserChatRepo({
    userId: req.user!.userId,
    title: title || "New Chat",
    provider: provider || "gemini"
  });
  res.status(201).json({ ok: true, chat });
}

export async function getChatController(req: Request, res: Response): Promise<void> {
  const chatId = String(req.params.id || "");
  const chat = await getUserChatByIdRepo(req.user!.userId, chatId);
  if (!chat) throw new NotFoundError("Chat not found.");
  res.json({ ok: true, chat });
}

export async function renameChatController(req: Request, res: Response): Promise<void> {
  const chatId = String(req.params.id || "");
  const { title } = req.body as { title: string };
  const updated = await renameUserChatRepo({
    userId: req.user!.userId,
    chatId,
    title
  });
  if (!updated) throw new NotFoundError("Chat not found.");
  res.json({ ok: true, chat: updated });
}

export async function deleteChatController(req: Request, res: Response): Promise<void> {
  const chatId = String(req.params.id || "");
  const deleted = await deleteUserChatRepo({
    userId: req.user!.userId,
    chatId
  });
  if (!deleted) throw new NotFoundError("Chat not found.");
  res.json({ ok: true });
}
