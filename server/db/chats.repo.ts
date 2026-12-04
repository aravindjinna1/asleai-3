import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import type { ChatDetail, ChatMessage, ChatSummary } from "../../shared/types";

export function deriveChatTitle(firstMessage: string): string {
  const clean = String(firstMessage || "")
    .replace(/\[SYSTEM INSTRUCTION FOR SCREEN CONTENT\][\s\S]*?--- END OF SCREEN CONTENT ---/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "New Chat";
  return clean.length > 52 ? `${clean.slice(0, 52).trim()}...` : clean;
}

export interface ListChatsOptions {
  page?: number;
  limit?: number;
  search?: string;
}

export interface ListChatsResult {
  chats: ChatSummary[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export async function listUserChatsRepo(
  userId: string,
  opts: ListChatsOptions = {}
): Promise<ListChatsResult> {
  if (!ObjectId.isValid(userId)) {
    return { chats: [], total: 0, page: 1, limit: 100, hasMore: false };
  }
  const limit = Math.min(100, Math.max(1, Number(opts.limit) || 100));
  const page = Math.max(1, Number(opts.page) || 1);
  const skip = (page - 1) * limit;

  const query: Record<string, unknown> = { userId: new ObjectId(userId) };
  if (opts.search && opts.search.trim()) {
    const escaped = opts.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.title = { $regex: escaped, $options: "i" };
  }

  const { chats } = await getCollections();
  const [docs, total] = await Promise.all([
    chats
      .find(query, {
        projection: {
          title: 1,
          provider: 1,
          updatedAt: 1,
          createdAt: 1,
          messages: { $slice: -1 }
        }
      })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    chats.countDocuments(query)
  ]);

  const mapped: ChatSummary[] = docs.map((d) => {
    const msgs = Array.isArray(d.messages) ? (d.messages as ChatMessage[]) : [];
    return {
      id: String(d._id),
      title: String(d.title || "New Chat"),
      provider: String(d.provider || "gemini"),
      updatedAt: d.updatedAt as Date,
      createdAt: d.createdAt as Date,
      preview: msgs[0]?.text ? String(msgs[0].text).slice(0, 80) : ""
    };
  });

  return {
    chats: mapped,
    total,
    page,
    limit,
    hasMore: skip + mapped.length < total
  };
}

export async function createUserChatRepo(input: {
  userId: string;
  title?: string;
  provider?: string;
}): Promise<ChatDetail> {
  const { chats } = await getCollections();
  const now = new Date();
  const doc = {
    userId: new ObjectId(input.userId),
    title: String(input.title || "New Chat").trim() || "New Chat",
    provider: String(input.provider || "gemini").toLowerCase(),
    messages: [] as ChatMessage[],
    createdAt: now,
    updatedAt: now
  };
  const result = await chats.insertOne(doc);
  return {
    id: String(result.insertedId),
    title: doc.title,
    provider: doc.provider,
    messages: [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt
  };
}

export async function getUserChatByIdRepo(
  userId: string,
  chatId: string
): Promise<ChatDetail | null> {
  if (!ObjectId.isValid(userId) || !ObjectId.isValid(chatId)) {
    return null;
  }
  const { chats } = await getCollections();
  const doc = await chats.findOne({
    _id: new ObjectId(chatId),
    userId: new ObjectId(userId)
  });
  if (!doc) return null;
  return {
    id: String(doc._id),
    title: String(doc.title || "New Chat"),
    provider: String(doc.provider || "gemini"),
    messages: Array.isArray(doc.messages) ? (doc.messages as ChatMessage[]) : [],
    createdAt: doc.createdAt as Date,
    updatedAt: doc.updatedAt as Date
  };
}

export async function appendChatMessageRepo(input: {
  userId: string;
  chatId?: string | null;
  role: "user" | "assistant";
  text: string;
  provider?: string;
}): Promise<{ chatId: string; title?: string; message: ChatMessage }> {
  const { chats } = await getCollections();
  const now = new Date();
  const msg: ChatMessage = {
    id: new ObjectId().toString(),
    role: input.role === "assistant" ? "assistant" : "user",
    text: String(input.text || ""),
    provider: input.provider ? String(input.provider) : undefined,
    createdAt: now
  };

  if (input.chatId && ObjectId.isValid(input.chatId)) {
    const existing = await chats.findOne(
      { _id: new ObjectId(input.chatId), userId: new ObjectId(input.userId) },
      { projection: { title: 1, messages: 1 } }
    );
    if (existing) {
      const setPayload: Record<string, unknown> = { updatedAt: now };
      if (input.provider) setPayload.provider = String(input.provider).toLowerCase();

      const existingMsgs = Array.isArray(existing.messages) ? existing.messages : [];
      if (
        input.role === "user" &&
        (!existing.title || existing.title === "New Chat") &&
        existingMsgs.length === 0
      ) {
        setPayload.title = deriveChatTitle(input.text);
      }

      await chats.updateOne(
        { _id: new ObjectId(input.chatId), userId: new ObjectId(input.userId) },
        { $push: { messages: msg }, $set: setPayload }
      );
      return { chatId: String(input.chatId), message: msg };
    }
  }

  const newChat = {
    userId: new ObjectId(input.userId),
    title: input.role === "user" ? deriveChatTitle(input.text) : "New Chat",
    provider: String(input.provider || "gemini").toLowerCase(),
    messages: [msg],
    createdAt: now,
    updatedAt: now
  };
  const result = await chats.insertOne(newChat);
  return { chatId: String(result.insertedId), title: newChat.title, message: msg };
}

export async function renameUserChatRepo(input: {
  userId: string;
  chatId: string;
  title: string;
}): Promise<{ id: string; title: string; updatedAt: Date } | null> {
  if (!ObjectId.isValid(input.userId) || !ObjectId.isValid(input.chatId)) {
    return null;
  }
  const cleanTitle = String(input.title || "").trim().slice(0, 120);
  if (!cleanTitle) return null;
  const { chats } = await getCollections();
  const result = await chats.findOneAndUpdate(
    { _id: new ObjectId(input.chatId), userId: new ObjectId(input.userId) },
    { $set: { title: cleanTitle, updatedAt: new Date() } },
    { returnDocument: "after", projection: { title: 1, updatedAt: 1 } }
  );
  if (!result) return null;
  return {
    id: String(result._id),
    title: String(result.title),
    updatedAt: result.updatedAt as Date
  };
}

export async function deleteUserChatRepo(input: {
  userId: string;
  chatId: string;
}): Promise<boolean> {
  if (!ObjectId.isValid(input.userId) || !ObjectId.isValid(input.chatId)) {
    return false;
  }
  const { chats } = await getCollections();
  const result = await chats.deleteOne({
    _id: new ObjectId(input.chatId),
    userId: new ObjectId(input.userId)
  });
  return result.deletedCount > 0;
}

export async function getUserChatAnalyticsRepo(userId: string): Promise<{
  totalChats: number;
  totalMessages: number;
  byProvider: Array<{ provider: string; count: number }>;
}> {
  if (!ObjectId.isValid(userId)) {
    return { totalChats: 0, totalMessages: 0, byProvider: [] };
  }
  const { chats } = await getCollections();
  const uid = new ObjectId(userId);
  const rows = await chats
    .aggregate<{ _id: string; chatCount: number; messageCount: number }>([
      { $match: { userId: uid } },
      {
        $group: {
          _id: "$provider",
          chatCount: { $sum: 1 },
          messageCount: { $sum: { $size: "$messages" } }
        }
      },
      { $sort: { chatCount: -1 } }
    ])
    .toArray();

  let totalChats = 0;
  let totalMessages = 0;
  const byProvider = rows.map((r) => {
    totalChats += Number(r.chatCount || 0);
    totalMessages += Number(r.messageCount || 0);
    return { provider: String(r._id || "deepai"), count: Number(r.chatCount || 0) };
  });

  return { totalChats, totalMessages, byProvider };
}

export async function getDetailedChatAnalyticsRepo(userId?: string | null): Promise<{
  totalChats: number;
  totalMessages: number;
  providerRows: Array<{ provider: string; chats: number; messages: number }>;
  dailyChatMap: Record<string, { chats: number; messages: number }>;
}> {
  if (userId && !ObjectId.isValid(userId)) {
    return { totalChats: 0, totalMessages: 0, providerRows: [], dailyChatMap: {} };
  }

  const { chats } = await getCollections();
  const query = userId ? { userId: new ObjectId(userId) } : {};
  const docs = await chats
    .find(query, {
      projection: {
        provider: 1,
        createdAt: 1,
        updatedAt: 1,
        messages: 1
      }
    })
    .toArray();

  let totalChats = 0;
  let totalMessages = 0;
  const providerCounts = new Map<string, { chats: number; messages: number }>();
  const dailyChatMap: Record<string, { chats: number; messages: number }> = {};

  for (const doc of docs) {
    totalChats += 1;
    const provider = String(doc.provider || "gemini").trim().toLowerCase() || "gemini";
    const msgs = Array.isArray(doc.messages) ? (doc.messages as Array<{ createdAt?: unknown }>) : [];
    totalMessages += msgs.length;

    const existingProv = providerCounts.get(provider) || { chats: 0, messages: 0 };
    existingProv.chats += 1;
    existingProv.messages += msgs.length;
    providerCounts.set(provider, existingProv);

    const chatDateRaw = doc.createdAt ?? doc.updatedAt;
    const chatDate = chatDateRaw ? new Date(chatDateRaw as string | Date) : null;
    if (chatDate && !Number.isNaN(chatDate.getTime())) {
      const key = chatDate.toISOString().slice(0, 10);
      if (!dailyChatMap[key]) dailyChatMap[key] = { chats: 0, messages: 0 };
      dailyChatMap[key].chats += 1;
      if (msgs.length === 0) {
        // Empty chat shell still stays counted under chats
      }
    }

    for (const msg of msgs) {
      const mDateRaw = msg?.createdAt ?? chatDateRaw;
      const mDate = mDateRaw ? new Date(mDateRaw as string | Date) : null;
      if (mDate && !Number.isNaN(mDate.getTime())) {
        const key = mDate.toISOString().slice(0, 10);
        if (!dailyChatMap[key]) dailyChatMap[key] = { chats: 0, messages: 0 };
        dailyChatMap[key].messages += 1;
      }
    }
  }

  const providerRows = Array.from(providerCounts.entries())
    .map(([provider, counts]) => ({
      provider,
      chats: counts.chats,
      messages: counts.messages
    }))
    .sort((a, b) => b.chats - a.chats || b.messages - a.messages);

  return { totalChats, totalMessages, providerRows, dailyChatMap };
}

