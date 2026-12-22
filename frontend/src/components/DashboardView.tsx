import React from 'react';
import { Code2, FolderGit2, Hash } from 'lucide-react';
import { useWorkspaceTheme } from '../themeContext';
import type { SettingsTabId } from './SettingsWorkbench';
import type { AiModel, Chat, NetworkInfo, TunnelState, UserProfile } from '../types';

interface DashboardViewProps {
  user: UserProfile;
  chats: Chat[];
  models: AiModel[];
  network: NetworkInfo | null;
  onlineCount: number;
  remoteHostUrl: string;
  onOpenChat: (chatId: string) => void;
  onOpenChatCode: (chatId: string) => void;
  onOpenChatTerminal: (chatId: string) => void;
  onNewChat: () => void;
  onJoinChat: () => void;
  onOpenPalette: () => void;
  onOpenSettingsTab: (tab: SettingsTabId) => void;
  onStartTunnel: (provider: 'auto' | 'localtunnel' | 'cloudflared' | 'localhost.run') => Promise<TunnelState>;
  onStopTunnel: () => Promise<TunnelState>;
}

const KeyCombo: React.FC<{ combo: string }> = ({ combo }) => (
  <span className="flex items-center gap-1">
    {combo.split('+').map((part, i, arr) => (
      <React.Fragment key={`${part}-${i}`}>
        <kbd className="ws-kbd">{part.trim()}</kbd>
        {i < arr.length - 1 && <span className="text-[10px] text-[var(--ws-text-muted)]">+</span>}
      </React.Fragment>
    ))}
  </span>
);

export const DashboardView: React.FC<DashboardViewProps> = ({
  chats,
  onOpenChat,
  onNewChat,
  onJoinChat,
  onOpenPalette,
  onOpenSettingsTab,
}) => {
  const { keybinds } = useWorkspaceTheme();

  const shortcuts = [
    { label: 'Show All Commands', combo: keybinds.commandPalette, action: onOpenPalette },
    { label: 'New Room', combo: keybinds.newChannel, action: onNewChat },
    { label: 'Join Teammate Room', combo: keybinds.joinChannel, action: onJoinChat },
    { label: 'Preferences & Themes', combo: keybinds.openSettings, action: () => onOpenSettingsTab('themes') },
    { label: 'Keyboard Shortcuts', combo: keybinds.openKeybinds, action: () => onOpenSettingsTab('keybinds') },
  ];

  return (
    <main className="ws-canvas flex h-full min-w-0 flex-1 flex-col items-center justify-center px-6 select-none">
      {/* Subtle VS Code-style translucent center watermark */}
      <Code2 className="mb-10 h-40 w-40 stroke-[1.1] text-[var(--ws-text)] opacity-[0.045]" />

      {/* Centered Shortcut Quick Table */}
      <div className="w-full max-w-[360px] space-y-2.5 text-[13px]">
        {shortcuts.map((s) => (
          <button
            key={s.label}
            onClick={s.action}
            className="flex w-full items-center justify-between gap-4 rounded-[4px] px-2 py-1 text-left transition-colors hover:bg-[var(--ws-bg-hover)]"
          >
            <span className="text-[var(--ws-text-secondary)]">{s.label}</span>
            <KeyCombo combo={s.combo} />
          </button>
        ))}
      </div>

      {/* Whisper-clean borderless Recent list */}
      {chats.length > 0 && (
        <div className="mt-10 w-full max-w-[420px]">
          <div className="mb-2 px-2 text-[11px] font-medium uppercase tracking-wider text-[var(--ws-text-muted)]">
            Recent
          </div>
          <div className="space-y-1">
            {chats.slice(0, 5).map((chat) => (
              <button
                key={chat.id}
                onClick={() => onOpenChat(chat.id)}
                className="flex w-full items-center justify-between gap-4 rounded-[4px] px-2 py-1 text-left text-[12.5px] transition-colors hover:bg-[var(--ws-bg-hover)]"
              >
                <span className="flex min-w-0 items-center gap-1.5 text-[var(--ws-accent-text)] hover:underline">
                  {chat.folderPath ? (
                    <FolderGit2 className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Hash className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  )}
                  <span className="truncate">{chat.name}</span>
                </span>
                <span className="max-w-[200px] truncate font-mono text-[11px] text-[var(--ws-text-muted)]">
                  {chat.folderPath || chat.inviteCode}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
};
