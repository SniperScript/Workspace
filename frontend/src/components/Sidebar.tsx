import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FolderGit2,
  Globe,
  Hash,
  LogIn,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { Chat, NetworkInfo, UserProfile } from '../types';

interface SidebarProps {
  user: UserProfile;
  chats: Chat[];
  activeChatId: string;
  activeChat?: Chat | null;
  network?: NetworkInfo | null;
  onlineCount: number;
  collapsed: boolean;
  borderSide?: 'right' | 'left';
  remoteHostUrl: string;
  onDisconnectRemoteHost: () => void;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onJoinChat: () => void;
  onOpenSettingsTab?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  chats,
  activeChatId,
  activeChat,
  network,
  onlineCount,
  collapsed,
  borderSide = 'right',
  remoteHostUrl,
  onDisconnectRemoteHost,
  onSelectChat,
  onNewChat,
  onJoinChat,
}) => {
  const [roomsOpen, setRoomsOpen] = useState(true);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);

  if (collapsed) return null;

  const tunnelLive = Boolean(network?.tunnel?.publicUrl);

  return (
    <aside
      className={`ws-sidebar flex h-full w-[235px] shrink-0 flex-col text-[12.5px] select-none ${
        borderSide === 'right' ? 'border-r' : 'border-l'
      }`}
    >
      {/* VS Code Explorer Title */}
      <div className="flex h-[34px] shrink-0 items-center justify-between px-3.5 text-[11px] tracking-wide text-[var(--ws-text-secondary)]">
        <span className="uppercase">Explorer</span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={onNewChat}
            title="New Room"
            className="rounded p-1 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onJoinChat}
            title="Join Teammate Room"
            className="rounded p-1 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <LogIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Remote Host Notice */}
      {remoteHostUrl && (
        <div className="mx-2.5 mb-2 flex items-center justify-between gap-2 rounded-[4px] bg-emerald-500/12 px-2.5 py-1.5 text-[11px]">
          <span className="flex min-w-0 items-center gap-1.5 truncate text-emerald-400">
            <Globe className="h-3 w-3 shrink-0" />
            <span className="truncate">{remoteHostUrl.replace(/^https?:\/\//, '')}</span>
          </span>
          <button
            onClick={onDisconnectRemoteHost}
            className="shrink-0 text-[10.5px] text-[var(--ws-text)] underline opacity-80 hover:opacity-100"
          >
            Local
          </button>
        </div>
      )}

      {/* Primary Collapsible Section: ROOMS */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <button
          onClick={() => setRoomsOpen((v) => !v)}
          className="flex h-[24px] w-full shrink-0 items-center gap-1 px-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]"
        >
          {roomsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>{chats.length > 0 ? 'Rooms' : 'No Room Opened'}</span>
        </button>

        {roomsOpen && (
          <div className="code-scroll flex-1 overflow-y-auto py-0.5">
            {chats.length === 0 ? (
              <div className="space-y-3 px-4 py-3 text-[12px] leading-relaxed text-[var(--ws-text-secondary)]">
                <p>You have not yet opened a room.</p>
                <button
                  onClick={onNewChat}
                  className="ws-accent-btn w-full py-1.5 text-[12px] font-medium"
                >
                  New Room
                </button>
                <p className="text-[11.5px] text-[var(--ws-text-muted)]">
                  Or join a teammate&apos;s active session using their invite token.
                </p>
                <button
                  onClick={onJoinChat}
                  className="ws-accent-btn w-full py-1.5 text-[12px] font-medium"
                >
                  Join Room
                </button>
              </div>
            ) : (
              chats.map((chat) => {
                const active = chat.id === activeChatId;
                return (
                  <button
                    key={chat.id}
                    onClick={() => onSelectChat(chat.id)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-[5px] text-left transition-colors ${
                      active
                        ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)]'
                        : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {chat.folderPath ? (
                        <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-[var(--ws-accent-text)]" />
                      ) : (
                        <Hash className="h-3.5 w-3.5 shrink-0 opacity-60" />
                      )}
                      <span className="truncate text-[12.5px]">{chat.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-[10px] text-[var(--ws-text-muted)]">
                      {chat.aiModels.length > 0 && (
                        <Sparkles className="h-3 w-3 text-[var(--ws-accent-text)]" />
                      )}
                      {chat.members.length > 1 && <span>{chat.members.length}</span>}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Bottom VS Code Collapsible Sections: AI Agents & Network */}
      <div className="shrink-0 border-t border-[var(--ws-border)]">
        <button
          onClick={() => setAgentsOpen((v) => !v)}
          className="flex h-[24px] w-full items-center gap-1 px-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]"
        >
          {agentsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>AI Agents</span>
        </button>
        {agentsOpen && (
          <div className="space-y-1 px-4 pb-2 pt-1 text-[11.5px] text-[var(--ws-text-muted)]">
            {activeChat && activeChat.aiModels.length > 0 ? (
              activeChat.aiModels.map((m) => (
                <div key={m.id} className="flex items-center justify-between truncate">
                  <span className="truncate text-[var(--ws-text-secondary)]">{m.label}</span>
                  <span className="font-mono text-[10.5px] text-[var(--ws-accent-text)]">{m.mention}</span>
                </div>
              ))
            ) : (
              <div>No AI attached to active room.</div>
            )}
          </div>
        )}

        <button
          onClick={() => setNetworkOpen((v) => !v)}
          className="flex h-[24px] w-full items-center gap-1 border-t border-[var(--ws-border)] px-1.5 text-[11px] font-bold uppercase tracking-wide text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]"
        >
          {networkOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>Timeline</span>
        </button>
        {networkOpen && (
          <div className="px-4 pb-2.5 pt-1 text-[11.5px] text-[var(--ws-text-muted)]">
            <div>{onlineCount} teammate{onlineCount === 1 ? '' : 's'} online</div>
            <div className="mt-0.5 truncate">
              {remoteHostUrl ? 'Connected to remote host' : tunnelLive ? 'Public tunnel active' : `Local port ${network?.port || 4848}`}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
