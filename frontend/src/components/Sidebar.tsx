import React from 'react';
import {
  Folder,
  Globe,
  LogIn,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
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
  collapsed: boolean;
  remoteHostUrl: string;
  onToggleCollapse: () => void;
  onDisconnectRemoteHost: () => void;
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
  collapsed,
  remoteHostUrl,
  onToggleCollapse,
  onDisconnectRemoteHost,
  onSelectChat,
  onNewChat,
  onJoinChat,
  onOpenSettings,
}) => {
  // Compact icon rail when collapsed (gives huge room for Chat + Code Editor!)
  if (collapsed) {
    return (
      <aside className="flex h-full w-14 shrink-0 flex-col items-center border-r border-white/[0.06] bg-[#08090C] py-3">
        <button
          onClick={onToggleCollapse}
          title="Expand chats menu"
          className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600/20 text-violet-300 ring-1 ring-violet-500/35 transition hover:bg-violet-600/30"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>

        <button
          onClick={onNewChat}
          title="New Chat"
          className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.07] text-zinc-200 transition hover:bg-white/[0.14]"
        >
          <MessageSquarePlus className="h-4 w-4" />
        </button>

        <button
          onClick={onJoinChat}
          title="Join a Chat"
          className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04] text-zinc-400 transition hover:bg-white/[0.1] hover:text-white"
        >
          <LogIn className="h-4 w-4" />
        </button>

        <div className="h-px w-7 bg-white/[0.06]" />

        <div className="mt-3 flex flex-1 flex-col items-center gap-2 overflow-y-auto">
          {chats.map((chat) => {
            const active = chat.id === activeChatId;
            return (
              <button
                key={chat.id}
                onClick={() => onSelectChat(chat.id)}
                title={chat.name}
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl text-xs font-semibold uppercase transition ${
                  active
                    ? 'bg-[#191D29] text-white ring-1 ring-violet-500/50'
                    : 'bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                {chat.name.slice(0, 2)}
                {chat.folderPath && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#08090C]" />
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={onOpenSettings}
          title="Settings & AI Providers"
          className="mt-2 flex h-9 w-9 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
        >
          <Settings className="h-4 w-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-white/[0.06] bg-[#08090C] transition-all">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600/20 ring-1 ring-violet-500/40">
            <Sparkles className="h-4 w-4 text-violet-300" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight text-white">Workspace</h1>
            <p className="truncate text-[11px] text-zinc-500">
              {user.name} · {onlineCount} online
            </p>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={onOpenSettings}
            title="Settings & AI Providers"
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleCollapse}
            title="Collapse sidebar for more space"
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Remote Host Indicator */}
      {remoteHostUrl && (
        <div className="mx-3 mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-2.5 py-2 text-[11px]">
          <div className="min-w-0">
            <div className="flex items-center gap-1 font-medium text-emerald-300">
              <Globe className="h-3 w-3 shrink-0" />
              Joined Host
            </div>
            <div className="truncate font-mono text-[10px] text-zinc-400">
              {remoteHostUrl.replace(/^https?:\/\//, '')}
            </div>
          </div>
          <button
            onClick={onDisconnectRemoteHost}
            className="shrink-0 rounded-md bg-white/[0.08] px-2 py-1 text-[10px] font-medium text-zinc-200 hover:bg-white/[0.15]"
          >
            My PC
          </button>
        </div>
      )}

      {/* Action Buttons */}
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

      {/* Chat List */}
      <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
        {chats.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs leading-relaxed text-zinc-500">
            No chats yet.
            <br />
            Start a chat or click <strong>Join</strong> with a friend&apos;s invite link.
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
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium text-zinc-100">
                      {chat.name}
                    </span>
                    {chat.department && (
                      <span className="shrink-0 rounded bg-white/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium text-zinc-400">
                        {chat.department}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 text-[10px] text-zinc-600">
                    {shortTime(chat.lastActivityAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11.5px] text-zinc-500">
                    {chat.lastMessagePreview}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {chat.folderPath && <Folder className="h-3 w-3 text-emerald-400/80" />}
                    {chat.aiModels.length > 0 && <Sparkles className="h-3 w-3 text-violet-400" />}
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
