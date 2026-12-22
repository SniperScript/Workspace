import React, { useMemo, useState } from 'react';
import {
  Folder,
  Globe,
  LogIn,
  MessageSquarePlus,
  PanelLeftClose,
  Search,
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
}) => {
  const [search, setSearch] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('All');

  const departments = useMemo(() => {
    const set = new Set<string>();
    chats.forEach((c) => {
      if (c.department) set.add(c.department);
    });
    return ['All', ...Array.from(set)];
  }, [chats]);

  const filteredChats = useMemo(() => {
    const q = search.trim().toLowerCase();
    return chats.filter((c) => {
      const deptOk = selectedDept === 'All' || c.department === selectedDept;
      const queryOk =
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.department || '').toLowerCase().includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q);
      return deptOk && queryOk;
    });
  }, [chats, search, selectedDept]);

  // ActivityBar handles the permanent far-left rail, so collapsed cleanly hides the explorer drawer
  if (collapsed) return null;

  return (
    <aside className="ws-sidebar flex h-full w-72 shrink-0 flex-col border-r transition-all">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3.5">
        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-[var(--ws-text)]">
            Workspace
          </h1>
          <p className="truncate text-xs text-[var(--ws-text-muted)]">
            {user.name} · {onlineCount} online
          </p>
        </div>
        <button
          onClick={onToggleCollapse}
          title="Hide channels sidebar (Ctrl+B)"
          className="rounded-lg p-1.5 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Remote Host Indicator */}
      {remoteHostUrl && (
        <div className="mx-3.5 mb-3 flex items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-500">
              <Globe className="h-3.5 w-3.5 shrink-0" />
              Joined Host
            </div>
            <div className="truncate font-mono text-[11px] text-[var(--ws-text-muted)]">
              {remoteHostUrl.replace(/^https?:\/\//, '')}
            </div>
          </div>
          <button
            onClick={onDisconnectRemoteHost}
            className="shrink-0 rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
          >
            My PC
          </button>
        </div>
      )}

      {/* Primary Action Buttons */}
      <div className="flex gap-2 px-3.5 pb-3">
        <button
          onClick={onNewChat}
          className="ws-accent-btn flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold shadow-sm transition"
        >
          <MessageSquarePlus className="h-4 w-4" />
          New Chat
        </button>
        <button
          onClick={onJoinChat}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-3.5 py-2.5 text-xs font-semibold text-[var(--ws-text)] transition hover:bg-[var(--ws-bg-hover)]"
        >
          <LogIn className="h-4 w-4" />
          Join
        </button>
      </div>

      {/* Quick Search */}
      {chats.length > 2 && (
        <div className="px-3.5 pb-2.5">
          <div className="ws-input flex items-center gap-2 rounded-xl border px-3 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ws-text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter channels..."
              className="w-full bg-transparent text-xs text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Pinterest-style Department Filter Pills */}
      {departments.length > 2 && (
        <div className="code-scroll flex gap-1.5 overflow-x-auto px-3.5 pb-2.5">
          {departments.map((dept) => {
            const active = selectedDept === dept;
            return (
              <button
                key={dept}
                onClick={() => setSelectedDept(dept)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'ws-accent-btn'
                    : 'border border-[var(--ws-border)] bg-[var(--ws-bg-card)] text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
                }`}
              >
                {dept}
              </button>
            );
          })}
        </div>
      )}

      {/* Chat List */}
      <div className="code-scroll flex-1 space-y-1.5 overflow-y-auto px-3 pb-4">
        {filteredChats.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs leading-relaxed text-[var(--ws-text-muted)]">
            {chats.length === 0 ? (
              <>
                No chats yet.
                <br />
                Start a chat or click <strong className="text-[var(--ws-text)]">Join</strong> with a friend&apos;s invite link.
              </>
            ) : (
              'No channels match your filter.'
            )}
          </div>
        ) : (
          filteredChats.map((chat) => {
            const active = chat.id === activeChatId;
            return (
              <button
                key={chat.id}
                onClick={() => onSelectChat(chat.id)}
                className={`flex w-full flex-col gap-1.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                  active
                    ? 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] text-[var(--ws-text)] shadow-sm'
                    : 'border-transparent text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[13.5px] font-semibold text-[var(--ws-text)]">
                      {chat.name}
                    </span>
                    {chat.department && (
                      <span className="shrink-0 rounded-full bg-[var(--ws-accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--ws-accent-text)]">
                        {chat.department}
                      </span>
                    )}
                  </div>
                  <span className="shrink-0 text-[10.5px] text-[var(--ws-text-muted)]">
                    {shortTime(chat.lastActivityAt)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-[var(--ws-text-muted)]">
                    {chat.lastMessagePreview}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {chat.folderPath && <Folder className="h-3.5 w-3.5 text-emerald-500" />}
                    {chat.aiModels.length > 0 && (
                      <Sparkles className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                    )}
                    {chat.members.length > 1 && (
                      <span className="flex items-center gap-0.5 text-[11px] text-[var(--ws-text-muted)]">
                        <Users className="h-3 w-3" />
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
