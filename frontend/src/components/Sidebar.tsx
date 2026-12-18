import React from 'react';
import {
  Folder,
  LogIn,
  MessageSquarePlus,
  Settings,
  Sparkles,
  Users,
} from 'lucide-react';
import type { Chat, UserProfile } from '../types';

interface SidebarProps {
  user: UserProfile;
  chats: Chat[];
  activeChatId: string;
  onlineCount: number;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onJoinChat: () => void;
  onOpenSettings: () => void;
}

function shortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  chats,
  activeChatId,
  onlineCount,
  onSelectChat,
  onNewChat,
  onJoinChat,
  onOpenSettings,
}) => {
  return (
    <aside className="flex h-full w-72 shrink-0 flex-col border-r border-white/[0.06] bg-[#08090C]">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-600/20 ring-1 ring-violet-500/40">
            <Sparkles className="h-4 w-4 text-violet-300" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-white">Workspace</h1>
            <p className="text-[11px] text-zinc-500">
              {user.name} · {onlineCount} online
            </p>
          </div>
        </div>
        <button
          onClick={onOpenSettings}
          title="Settings & AI Providers"
          className="rounded-lg p-2 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {/* Simple 2-Button Action Row */}
      <div className="flex gap-2 px-3 pb-3">
        <button
          onClick={onNewChat}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/[0.08] py-2 text-xs font-medium text-white transition hover:bg-white/[0.13]"
        >
          <MessageSquarePlus className="h-3.5 w-3.5" />
          New Chat
        </button>
        <button
          onClick={onJoinChat}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-300 ring-1 ring-white/[0.07] transition hover:bg-white/[0.08] hover:text-white"
        >
          <LogIn className="h-3.5 w-3.5" />
          Join
        </button>
      </div>

      {/* Clean WhatsApp-Style Chat List */}
      <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
        {chats.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs leading-relaxed text-zinc-500">
            No chats yet.
            <br />
            Create a chat to message friends — you can add AI to any chat later.
          </div>
        ) : (
          chats.map((chat) => {
            const active = chat.id === activeChatId;
            return (
              <button
                key={chat.id}
                onClick={() => onSelectChat(chat.id)}
                className={`flex w-full flex-col gap-1 rounded-xl px-3 py-2.5 text-left transition ${
                  active
                    ? 'bg-[#141720] text-white'
                    : 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-zinc-100">
                    {chat.name}
                  </span>
                  <span className="shrink-0 text-[10px] text-zinc-600">
                    {shortTime(chat.lastActivityAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11.5px] text-zinc-500">
                    {chat.lastMessagePreview}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {chat.folderPath && (
                      <Folder className="h-3 w-3 text-emerald-400/80" />
                    )}
                    {chat.aiModels.length > 0 && (
                      <Sparkles className="h-3 w-3 text-violet-400" />
                    )}
                    {chat.members.length > 1 && (
                      <span className="flex items-center gap-0.5 text-[10px] text-zinc-500">
                        <Users className="h-2.5 w-2.5" />
                        {chat.members.length}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
};
