import React, { useMemo, useState } from 'react';
import {
  FolderGit2,
  Globe,
  Hash,
  LogIn,
  PanelLeftClose,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { useWorkspaceTheme } from '../themeContext';
import type { Chat, UserProfile } from '../types';

interface SidebarProps {
  user: UserProfile;
  chats: Chat[];
  activeChatId: string;
  onlineCount: number;
  collapsed: boolean;
  borderSide?: 'right' | 'left';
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
  borderSide = 'right',
  remoteHostUrl,
  onToggleCollapse,
  onDisconnectRemoteHost,
  onSelectChat,
  onNewChat,
  onJoinChat,
}) => {
  const { prefs } = useWorkspaceTheme();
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

  if (collapsed) return null;

  const rowPad =
    prefs.density === 'compact'
      ? 'px-2.5 py-1.5'
      : prefs.density === 'spacious'
        ? 'px-3 py-3'
        : 'px-2.5 py-2';

  return (
    <aside
      className={`ws-sidebar flex h-full w-68 shrink-0 flex-col ${
        borderSide === 'right' ? 'border-r' : 'border-l'
      }`}
    >
      {/* Crisp Architectural Header with Inline Actions */}
      <div className="flex items-center justify-between border-b border-[var(--ws-border)] px-3.5 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold tracking-tight text-[var(--ws-text)]">
              Rooms
            </h1>
            <span className="rounded bg-[var(--ws-bg-hover)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ws-text-muted)]">
              {chats.length}
            </span>
          </div>
          <p className="truncate text-[11px] text-[var(--ws-text-muted)]">
            {user.name} · {onlineCount} online
          </p>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            onClick={onNewChat}
            title="New Room"
            className="rounded-md p-1.5 text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            onClick={onJoinChat}
            title="Join Teammate Room"
            className="rounded-md p-1.5 text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <LogIn className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onToggleCollapse}
            title="Hide Sidebar"
            className="rounded-md p-1.5 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Filter Input */}
      <div className="px-3 py-2.5">
        <div className="ws-input flex items-center gap-2 border px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ws-text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter rooms..."
            className="w-full bg-transparent text-xs text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
          />
        </div>
      </div>

      {/* Remote Host Banner */}
      {remoteHostUrl && (
        <div className="mx-3 mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-2 text-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-1 font-medium text-emerald-500">
              <Globe className="h-3 w-3 shrink-0" />
              Remote Host
            </div>
            <div className="truncate font-mono text-[10.5px] text-[var(--ws-text-muted)]">
              {remoteHostUrl.replace(/^https?:\/\//, '')}
            </div>
          </div>
          <button
            onClick={onDisconnectRemoteHost}
            className="shrink-0 rounded border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
          >
            Local
          </button>
        </div>
      )}

      {/* Department Filter Tabs */}
      {departments.length > 2 && (
        <div className="code-scroll flex gap-1 overflow-x-auto px-3 pb-2">
          {departments.map((dept) => {
            const active = selectedDept === dept;
            return (
              <button
                key={dept}
                onClick={() => setSelectedDept(dept)}
                className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  active
                    ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)] font-semibold'
                    : 'text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                {dept}
              </button>
            );
          })}
        </div>
      )}

      {/* Room List */}
      <div className="code-scroll flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {filteredChats.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs leading-relaxed text-[var(--ws-text-muted)]">
            {chats.length === 0 ? (
              <div className="space-y-3">
                <p>No rooms created yet.</p>
                <div className="flex justify-center gap-2">
                  <button
                    onClick={onNewChat}
                    className="ws-accent-btn px-3 py-1.5 text-xs font-semibold"
                  >
                    + New Room
                  </button>
                  <button
                    onClick={onJoinChat}
                    className="rounded-md border border-[var(--ws-border-strong)] px-3 py-1.5 text-xs text-[var(--ws-text)]"
                  >
                    Join
                  </button>
                </div>
              </div>
            ) : (
              'No rooms match filter.'
            )}
          </div>
        ) : (
          filteredChats.map((chat) => {
            const active = chat.id === activeChatId;
            return (
              <button
                key={chat.id}
                onClick={() => onSelectChat(chat.id)}
                className={`group relative flex w-full flex-col gap-0.5 rounded-lg text-left transition ${rowPad} ${
                  active
                    ? 'bg-[var(--ws-bg-elevated)] text-[var(--ws-text)] ring-1 ring-[var(--ws-border-strong)]'
                    : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 h-5 w-[2.5px] rounded-r bg-[var(--ws-accent)]" />
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {chat.folderPath ? (
                      <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-[var(--ws-accent-text)]" />
                    ) : (
                      <Hash className="h-3.5 w-3.5 shrink-0 text-[var(--ws-text-muted)]" />
                    )}
                    <span className="truncate text-[13px] font-medium text-[var(--ws-text)]">
                      {chat.name}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-[var(--ws-text-muted)]">
                    {shortTime(chat.lastActivityAt)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pl-5">
                  <span className="truncate text-[11.5px] text-[var(--ws-text-muted)]">
                    {chat.lastMessagePreview}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-[var(--ws-text-muted)]">
                    {chat.aiModels.length > 0 && (
                      <span className="rounded bg-[var(--ws-accent-soft)] px-1 text-[var(--ws-accent-text)]">
                        {chat.aiModels.length}AI
                      </span>
                    )}
                    {chat.members.length > 1 && (
                      <span className="flex items-center gap-0.5">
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
