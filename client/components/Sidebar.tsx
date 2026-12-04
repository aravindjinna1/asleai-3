"use client";

import { useEffect, useState } from "react";
import {
  Bookmark,
  Check,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import type { BookmarkItem, ChatSummary, PublicUser } from "@/shared/types";

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  tab: "chats" | "revision";
  onTabChange: (tab: "chats" | "revision") => void;
  chats: ChatSummary[];
  chatsLoading: boolean;
  activeChatId: string | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onRenameChat: (chatId: string, title: string) => Promise<void>;
  onDeleteChat: (chatId: string) => Promise<void>;
  bookmarks: BookmarkItem[];
  bookmarksLoading: boolean;
  onReuseBookmark: (bookmark: BookmarkItem) => void;
  onDeleteBookmark: (bookmarkId: string) => Promise<void>;
  onGenerateQuiz: () => Promise<void>;
  user: PublicUser | null;
  onLogout: () => Promise<void>;
  workspaceLocked?: boolean;
}

function groupChatsByDate(chats: ChatSummary[], nowMs: number | null) {
  if (nowMs === null) {
    return chats.length > 0 ? ([["Recent", chats]] as Array<[string, ChatSummary[]]>) : [];
  }
  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const oneDay = 86400000;
  const startOfYesterday = startOfToday - oneDay;
  const startOfSevenDays = startOfToday - 7 * oneDay;

  const groups: Record<"Today" | "Yesterday" | "Previous 7 Days" | "Older", ChatSummary[]> = {
    Today: [],
    Yesterday: [],
    "Previous 7 Days": [],
    Older: []
  };

  for (const chat of chats) {
    const ts = new Date(chat.updatedAt || chat.createdAt || nowMs).getTime();
    if (ts >= startOfToday) groups.Today.push(chat);
    else if (ts >= startOfYesterday) groups.Yesterday.push(chat);
    else if (ts >= startOfSevenDays) groups["Previous 7 Days"].push(chat);
    else groups.Older.push(chat);
  }

  return Object.entries(groups).filter(([, items]) => items.length > 0) as Array<
    [string, ChatSummary[]]
  >;
}

export function Sidebar(props: SidebarProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteBmId, setConfirmDeleteBmId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
  }, [props.chats.length]);

  const groupedChats = groupChatsByDate(props.chats, nowMs);
  const initials = (props.user?.fullName || props.user?.email || "U")
    .trim()
    .slice(0, 2)
    .toUpperCase();

  async function commitRename(chatId: string) {
    const trimmed = renameDraft.trim();
    setRenamingId(null);
    if (!trimmed) return;
    await props.onRenameChat(chatId, trimmed);
  }

  return (
    <>
      {props.open && (
        <div
          onClick={props.onClose}
          className="fixed inset-0 bg-black/55 backdrop-blur-[2px] z-30 md:hidden"
          aria-hidden="true"
        />
      )}

      <aside
        style={{ backgroundColor: "rgba(20, 22, 27, var(--ws-chrome-alpha, 0.84))" }}
        className={`fixed md:static inset-y-0 left-0 z-40 w-[272px] shrink-0 backdrop-blur-xl border-r border-white/10 shadow-[8px_0_32px_-16px_rgba(0,0,0,0.55)] flex flex-col transition-transform duration-200 ${
          props.open ? "translate-x-0" : "-translate-x-full md:hidden"
        }`}
        aria-label="Conversation history and saved revision"
      >
        {/* Top bar */}
        <div className="p-3 border-b border-white/10 flex items-center gap-2">
          <button
            type="button"
            onClick={props.onNewChat}
            className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(124,58,237,0.45)] hover:shadow-[0_10px_22px_-6px_rgba(225,29,72,0.45)] transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New chat</span>
          </button>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close sidebar"
            title="Close sidebar"
            className="p-2 rounded-xl text-[#cbd5e1] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="px-3 pt-2.5 pb-2">
          <div className="grid grid-cols-2 gap-1 p-1 bg-white/[0.06] ring-1 ring-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => props.onTabChange("chats")}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                props.tab === "chats"
                  ? "bg-[#7c3aed] text-white shadow-[0_4px_14px_-3px_rgba(124,58,237,0.5)]"
                  : "text-[#cbd5e1] hover:text-white"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chats</span>
            </button>
            <button
              type="button"
              onClick={() => props.onTabChange("revision")}
              className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                props.tab === "revision"
                  ? "bg-[#7c3aed] text-white shadow-[0_4px_14px_-3px_rgba(124,58,237,0.5)]"
                  : "text-[#cbd5e1] hover:text-white"
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Revision</span>
            </button>
          </div>
        </div>

        {/* Chats Tab */}
        {props.tab === "chats" ? (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="px-3 pb-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#9ca3af] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={props.searchQuery}
                  onChange={(e) => props.onSearchChange(e.target.value)}
                  placeholder="Search chats..."
                  aria-label="Search chats"
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white/[0.07] ring-1 ring-white/12 rounded-xl text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto custom-scroll px-2 pb-4 space-y-4">
              {props.chatsLoading ? (
                <div className="px-2 py-4 space-y-2">
                  <div className="h-8 rounded-xl bg-white/10 animate-pulse" />
                  <div className="h-8 rounded-xl bg-white/[0.07] animate-pulse" />
                  <div className="h-8 rounded-xl bg-white/[0.05] animate-pulse" />
                </div>
              ) : groupedChats.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[#cbd5e1]">
                  {props.searchQuery
                    ? "No matching conversations."
                    : "Start a new chat or click Read Screen / Listen to capture a question."}
                </div>
              ) : (
                groupedChats.map(([label, items]) => (
                  <div key={label}>
                    <div className="px-2.5 pb-1 text-[11px] font-semibold text-[#9ca3af]">
                      {label}
                    </div>
                    <div className="space-y-0.5">
                      {items.map((chat) => {
                        const isActive = chat.id === props.activeChatId;
                        const isRenaming = renamingId === chat.id;
                        const isConfirming = confirmDeleteId === chat.id;

                        return (
                          <div
                            key={chat.id}
                            className={`group flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs transition-all ${
                              isActive
                                ? "bg-white/[0.12] text-white font-semibold shadow-[0_6px_18px_-6px_rgba(167,139,250,0.3)] ring-1 ring-[#a78bfa]/55"
                                : "text-[#e2e8f0] hover:bg-white/[0.08] hover:text-white"
                            }`}
                          >
                            {isRenaming ? (
                              <form
                                className="flex-1 flex items-center gap-1"
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void commitRename(chat.id);
                                }}
                              >
                                <input
                                  autoFocus
                                  type="text"
                                  value={renameDraft}
                                  onChange={(e) => setRenameDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Escape") setRenamingId(null);
                                  }}
                                  className="flex-1 min-w-0 px-2 py-0.5 text-xs bg-[#181b21] ring-2 ring-[#a78bfa] rounded-lg text-white focus:outline-none"
                                />
                                <button
                                  type="submit"
                                  aria-label="Save chat title"
                                  className="p-1 text-[#34d399] hover:text-[#6ee7b7] cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel rename"
                                  onClick={() => setRenamingId(null)}
                                  className="p-1 text-[#cbd5e1] hover:text-white cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </form>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(null);
                                    props.onSelectChat(chat.id);
                                  }}
                                  className="flex-1 min-w-0 text-left truncate cursor-pointer"
                                  title={chat.title}
                                >
                                  {chat.title || "Untitled Chat"}
                                </button>

                                {isConfirming ? (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteId(null);
                                        void props.onDeleteChat(chat.id);
                                      }}
                                      className="px-1.5 py-0.5 rounded-md bg-[#e11d48] hover:bg-[#be123c] text-[10px] font-semibold text-white cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="p-0.5 text-[#cbd5e1] hover:text-white cursor-pointer"
                                      aria-label="Cancel delete"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      aria-label="Rename chat"
                                      onClick={() => {
                                        setConfirmDeleteId(null);
                                        setRenamingId(chat.id);
                                        setRenameDraft(chat.title || "");
                                      }}
                                      className="p-1 rounded text-[#cbd5e1] hover:text-[#c4b5fd] cursor-pointer"
                                    >
                                      <Pencil className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      aria-label="Delete chat"
                                      onClick={() => setConfirmDeleteId(chat.id)}
                                      className="p-1 rounded text-[#cbd5e1] hover:text-[#fb7185] cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          /* Revision Bookmarks Tab */
          <div className="flex-1 flex flex-col min-h-0 px-3 pb-3">
            <button
              type="button"
              onClick={() => void props.onGenerateQuiz()}
              disabled={props.bookmarks.length === 0 || props.workspaceLocked}
              className="mb-3 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#a78bfa]/20 hover:bg-[#7c3aed] disabled:opacity-45 disabled:cursor-not-allowed ring-1 ring-[#a78bfa]/40 text-xs font-semibold text-[#e9d5ff] hover:text-white shadow-[0_4px_12px_-4px_rgba(0,0,0,0.35)] transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate Mock Quiz from Saved</span>
            </button>

            <div className="flex-1 overflow-y-auto custom-scroll space-y-2.5">
              {props.bookmarksLoading ? (
                <div className="space-y-2 py-2">
                  <div className="h-16 rounded-2xl bg-white/10 animate-pulse" />
                  <div className="h-16 rounded-2xl bg-white/[0.06] animate-pulse" />
                </div>
              ) : props.bookmarks.length === 0 ? (
                <div className="py-8 text-center text-xs text-[#cbd5e1] leading-relaxed">
                  No saved bookmarks yet. Click Save on any AI answer to build your interview revision deck.
                </div>
              ) : (
                props.bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="bg-white/[0.06] rounded-2xl p-3 space-y-2 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)] ring-1 ring-white/10"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#9ca3af]">
                      <span className="truncate">{bm.topic || "Interview Q&A"}</span>
                      <span className="shrink-0 text-[#c4b5fd] font-semibold">Quick Round AI</span>
                    </div>
                    <p className="text-xs text-white line-clamp-3 leading-snug">
                      {bm.question || bm.answer}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={props.workspaceLocked}
                        onClick={() => props.onReuseBookmark(bm)}
                        className="text-[11px] font-semibold text-[#c4b5fd] hover:text-[#fb7185] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-colors"
                      >
                        Reuse Prompt
                      </button>

                      {confirmDeleteBmId === bm.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteBmId(null);
                              void props.onDeleteBookmark(bm.id);
                            }}
                            className="px-1.5 py-0.5 rounded bg-[#e11d48] text-[10px] font-semibold text-white cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBmId(null)}
                            className="text-[10px] text-[#cbd5e1] hover:text-white cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteBmId(bm.id)}
                          className="text-[11px] text-[#9ca3af] hover:text-[#fb7185] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* User footer */}
        <div className="p-3 border-t border-white/10 flex items-center justify-between gap-2.5 bg-black/25">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#a78bfa]/20 ring-1 ring-[#a78bfa]/45 flex items-center justify-center text-xs font-bold text-[#e9d5ff] shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {props.user?.fullName || "Account"}
              </div>
              <div className="text-[11px] text-[#9ca3af] truncate">
                {props.user?.email || ""}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void props.onLogout()}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-xl text-[#cbd5e1] hover:text-[#fb7185] hover:bg-[#fb7185]/15 transition-colors cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>
    </>
  );
}
