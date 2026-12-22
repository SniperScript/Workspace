import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Code2,
  GitBranch,
  Globe,
  Hash,
  Keyboard,
  LayoutGrid,
  LogIn,
  MessageSquarePlus,
  MessagesSquare,
  Palette,
  Radio,
  Search,
  Settings,
  Terminal,
  Type,
  Users,
} from 'lucide-react';
import type { KeybindMap } from '../preferences';
import type { SettingsTabId } from './SettingsWorkbench';
import { GUI_SCALES, WORKSPACE_THEMES, type WorkspaceTheme } from '../themes';
import type { Chat, NetworkInfo, UserProfile } from '../types';
import type { PanelTab } from './WorkspacePanel';

/* -------------------------------------------------------------------------- */
/* ARCHITECTURAL WORKBENCH RAIL (Clean, human-crafted, zero neon bloat)        */
/* -------------------------------------------------------------------------- */

const RailButton: React.FC<{
  title: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ title, shortcut, active, disabled, onClick, children }) => (
  <button
    title={shortcut ? `${title} (${shortcut})` : title}
    disabled={disabled}
    onClick={onClick}
    className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-30 ${
      active
        ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)]'
        : 'text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
    }`}
  >
    {active && (
      <span className="absolute left-0 top-2 h-6 w-[2.5px] rounded-r bg-[var(--ws-accent)]" />
    )}
    {children}
  </button>
);

export const ActivityBar: React.FC<{
  user: UserProfile;
  viewMode: 'dashboard' | 'chat';
  sidebarOpen: boolean;
  panelOpen: boolean;
  activePanelTab: PanelTab;
  hasActiveChat: boolean;
  keybinds: KeybindMap;
  borderSide?: 'right' | 'left';
  onOpenDashboard: () => void;
  onOpenRoomsView: () => void;
  onOpenPalette: () => void;
  onOpenPanelTab: (tab: PanelTab) => void;
  onOpenSettingsTab: (tab: SettingsTabId) => void;
}> = ({
  user,
  viewMode,
  sidebarOpen,
  panelOpen,
  activePanelTab,
  hasActiveChat,
  keybinds,
  borderSide = 'right',
  onOpenDashboard,
  onOpenRoomsView,
  onOpenPalette,
  onOpenPanelTab,
  onOpenSettingsTab,
}) => (
  <nav
    className={`ws-activity flex h-full w-[52px] shrink-0 flex-col items-center py-2.5 ${
      borderSide === 'right' ? 'border-r' : 'border-l'
    }`}
  >
    {/* Crisp Architectural Monogram */}
    <button
      onClick={onOpenDashboard}
      title="Workspace Overview"
      className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] font-mono text-xs font-bold tracking-tight text-[var(--ws-accent-text)] transition hover:border-[var(--ws-accent)]"
    >
      W
    </button>

    <div className="flex flex-1 flex-col items-center gap-1">
      <RailButton
        title="Overview"
        shortcut={keybinds.goDashboard}
        active={viewMode === 'dashboard'}
        onClick={onOpenDashboard}
      >
        <LayoutGrid className="h-[18px] w-[18px]" />
      </RailButton>

      <RailButton
        title="Rooms & Conversations"
        shortcut={keybinds.toggleSidebar}
        active={viewMode === 'chat' && sidebarOpen}
        onClick={onOpenRoomsView}
      >
        <MessagesSquare className="h-[18px] w-[18px]" />
      </RailButton>

      <RailButton
        title="Command Palette"
        shortcut={keybinds.commandPalette}
        onClick={onOpenPalette}
      >
        <Search className="h-[18px] w-[18px]" />
      </RailButton>

      <div className="my-1.5 h-px w-6 bg-[var(--ws-border)]" />

      <RailButton
        title="Code Editor"
        shortcut={keybinds.toggleCode}
        disabled={!hasActiveChat}
        active={viewMode === 'chat' && panelOpen && activePanelTab === 'code'}
        onClick={() => onOpenPanelTab('code')}
      >
        <Code2 className="h-[18px] w-[18px]" />
      </RailButton>

      <RailButton
        title="Integrated Terminal"
        shortcut={keybinds.toggleTerminal}
        disabled={!hasActiveChat}
        active={viewMode === 'chat' && panelOpen && activePanelTab === 'terminal'}
        onClick={() => onOpenPanelTab('terminal')}
      >
        <Terminal className="h-[18px] w-[18px]" />
      </RailButton>

      <RailButton
        title="Source Control & Diffs"
        shortcut={keybinds.toggleChanges}
        disabled={!hasActiveChat}
        active={viewMode === 'chat' && panelOpen && activePanelTab === 'changes'}
        onClick={() => onOpenPanelTab('changes')}
      >
        <GitBranch className="h-[18px] w-[18px]" />
      </RailButton>

      <RailButton
        title="Multiplayer & Tunnel"
        shortcut={keybinds.toggleInvite}
        disabled={!hasActiveChat}
        active={viewMode === 'chat' && panelOpen && activePanelTab === 'info'}
        onClick={() => onOpenPanelTab('info')}
      >
        <Users className="h-[18px] w-[18px]" />
      </RailButton>
    </div>

    <div className="flex flex-col items-center gap-1">
      <RailButton
        title="Color Schemes"
        shortcut={keybinds.openThemes}
        onClick={() => onOpenSettingsTab('themes')}
      >
        <Palette className="h-[18px] w-[18px]" />
      </RailButton>
      <RailButton
        title="Keyboard Shortcuts"
        shortcut={keybinds.openKeybinds}
        onClick={() => onOpenSettingsTab('keybinds')}
      >
        <Keyboard className="h-[18px] w-[18px]" />
      </RailButton>
      <RailButton
        title="Preferences"
        shortcut={keybinds.openSettings}
        onClick={() => onOpenSettingsTab('appearance')}
      >
        <Settings className="h-[18px] w-[18px]" />
      </RailButton>

      <button
        onClick={() => onOpenSettingsTab('profile')}
        title={`${user.name} — Profile & Privacy`}
        className="mt-1.5 flex h-8 w-8 items-center justify-center rounded-md border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] font-mono text-[11px] font-semibold uppercase text-[var(--ws-text)] transition hover:border-[var(--ws-accent)]"
      >
        {user.name.slice(0, 2)}
      </button>
    </div>
  </nav>
);

/* -------------------------------------------------------------------------- */
/* STATUS BAR (Crisp VS Code / Zed bottom strip)                               */
/* -------------------------------------------------------------------------- */

export const StatusBar: React.FC<{
  theme: WorkspaceTheme;
  scale: number;
  keybinds: KeybindMap;
  onlineCount: number;
  remoteHostUrl: string;
  activeChat: Chat | null;
  network: NetworkInfo | null;
  onOpenSettingsTab: (tab: SettingsTabId) => void;
  onCycleScale: () => void;
  onOpenPalette: () => void;
}> = ({
  theme,
  scale,
  keybinds,
  onlineCount,
  remoteHostUrl,
  activeChat,
  network,
  onOpenSettingsTab,
  onCycleScale,
  onOpenPalette,
}) => {
  const coloredBar =
    theme.isLight || theme.id === 'natural-forest' || theme.id === 'oceanic-cerulean';
  const fg = coloredBar ? 'text-white/95' : 'text-[var(--ws-text-muted)]';
  const tunnelLive = Boolean(network?.tunnel?.publicUrl);

  return (
    <footer
      style={{ backgroundColor: 'var(--ws-bg-statusbar)' }}
      className={`flex h-6 shrink-0 items-center justify-between border-t border-[var(--ws-border)] px-3 font-mono text-[11px] select-none ${fg}`}
    >
      <div className="flex min-w-0 items-center gap-3.5">
        <span className="flex items-center gap-1.5">
          <Radio className="h-3 w-3 text-emerald-400" />
          {onlineCount} online
        </span>
        <span className="flex items-center gap-1.5 truncate">
          <Globe className={`h-3 w-3 ${tunnelLive ? 'text-emerald-400' : ''}`} />
          {remoteHostUrl ? 'remote-host' : tunnelLive ? 'public-tunnel' : `127.0.0.1:${network?.port || 4848}`}
        </span>
        {activeChat && (
          <>
            <span className="flex items-center gap-1 truncate">
              <Hash className="h-3 w-3 opacity-70" />
              {activeChat.name}
            </span>
            {activeChat.folderPath && (
              <span className="hidden items-center gap-1 md:flex">
                <GitBranch className="h-3 w-3 opacity-70" />
                {activeChat.branchName}
              </span>
            )}
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          onClick={onOpenPalette}
          className="rounded px-2 py-0.5 transition hover:bg-white/10"
          title="Command Palette"
        >
          {keybinds.commandPalette}
        </button>
        <button
          onClick={() => onOpenSettingsTab('keybinds')}
          className="hidden rounded px-2 py-0.5 transition hover:bg-white/10 sm:inline-flex"
          title="Keyboard Shortcuts"
        >
          Keybinds
        </button>
        <button
          onClick={onCycleScale}
          title="Cycle UI Zoom Scale"
          className="flex items-center gap-1 rounded px-2 py-0.5 transition hover:bg-white/10"
        >
          <Type className="h-3 w-3" />
          {scale}%
        </button>
        <button
          onClick={() => onOpenSettingsTab('themes')}
          title="Switch Color Scheme"
          className="flex items-center gap-1.5 rounded px-2 py-0.5 transition hover:bg-white/10"
        >
          <span className="flex">
            {theme.swatches.slice(0, 3).map((sw) => (
              <span
                key={sw}
                className="-ml-1 h-2.5 w-2.5 rounded-full ring-1 ring-black/25 first:ml-0"
                style={{ backgroundColor: sw }}
              />
            ))}
          </span>
          <span>{theme.name}</span>
        </button>
      </div>
    </footer>
  );
};

/* -------------------------------------------------------------------------- */
/* COMMAND PALETTE (Reads live user keybindings)                               */
/* -------------------------------------------------------------------------- */

export interface PaletteAction {
  id: string;
  label: string;
  shortcut?: string;
  hint?: string;
  group: string;
  icon?: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<{
  chats: Chat[];
  activeChat: Chat | null;
  keybinds: KeybindMap;
  onClose: () => void;
  onOpenDashboard: () => void;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onJoinChat: () => void;
  onOpenPanelTab: (tab: PanelTab) => void;
  onToggleSidebar: () => void;
  onToggleFullScreen: () => void;
  onOpenSettingsTab: (tab: SettingsTabId) => void;
  onOpenAddAi: () => void;
  onSetTheme: (id: string) => void;
  onSetScale: (scale: number) => void;
}> = (p) => {
  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const actions = useMemo<PaletteAction[]>(() => {
    const k = p.keybinds;
    const list: PaletteAction[] = [
      { id: 'dash', group: 'Workbench', label: 'Switch to Workspace Overview', shortcut: k.goDashboard, icon: <LayoutGrid className="h-4 w-4" />, run: p.onOpenDashboard },
      { id: 'prefs', group: 'Preferences', label: 'Open Preferences', shortcut: k.openSettings, icon: <Settings className="h-4 w-4" />, run: () => p.onOpenSettingsTab('appearance') },
      { id: 'themes', group: 'Preferences', label: 'Preferences: Color Schemes (14 Palettes)', shortcut: k.openThemes, icon: <Palette className="h-4 w-4" />, run: () => p.onOpenSettingsTab('themes') },
      { id: 'keys', group: 'Preferences', label: 'Preferences: Keyboard Shortcuts', shortcut: k.openKeybinds, icon: <Keyboard className="h-4 w-4" />, run: () => p.onOpenSettingsTab('keybinds') },
      { id: 'providers', group: 'Preferences', label: 'Preferences: AI Providers & API Keys', icon: <Settings className="h-4 w-4" />, run: () => p.onOpenSettingsTab('providers') },
      { id: 'new', group: 'Rooms', label: 'Create New Room', shortcut: k.newChannel, icon: <MessageSquarePlus className="h-4 w-4" />, run: p.onNewChat },
      { id: 'join', group: 'Rooms', label: 'Join Teammate Room', shortcut: k.joinChannel, icon: <LogIn className="h-4 w-4" />, run: p.onJoinChat },
      { id: 'sidebar', group: 'Workbench', label: 'Toggle Rooms Sidebar', shortcut: k.toggleSidebar, icon: <MessagesSquare className="h-4 w-4" />, run: p.onToggleSidebar },
    ];
    if (p.activeChat) {
      list.push(
        { id: 'code', group: 'Editor & Terminal', label: 'Toggle Code Editor', shortcut: k.toggleCode, icon: <Code2 className="h-4 w-4" />, run: () => p.onOpenPanelTab('code') },
        { id: 'full', group: 'Editor & Terminal', label: 'Toggle Full-Screen Code Editor', shortcut: k.toggleFullscreenCode, icon: <Code2 className="h-4 w-4" />, run: p.onToggleFullScreen },
        { id: 'term', group: 'Editor & Terminal', label: 'Toggle Integrated Terminal', shortcut: k.toggleTerminal, icon: <Terminal className="h-4 w-4" />, run: () => p.onOpenPanelTab('terminal') },
        { id: 'changes', group: 'Editor & Terminal', label: 'Open Source Control & Diffs', shortcut: k.toggleChanges, icon: <GitBranch className="h-4 w-4" />, run: () => p.onOpenPanelTab('changes') },
        { id: 'invite', group: 'Rooms', label: 'Open Multiplayer & Public Tunnel', shortcut: k.toggleInvite, icon: <Users className="h-4 w-4" />, run: () => p.onOpenPanelTab('info') },
        { id: 'addai', group: 'Rooms', label: 'Attach AI Agent to Room', icon: <MessagesSquare className="h-4 w-4" />, run: p.onOpenAddAi },
      );
    }
    p.chats.forEach((c) =>
      list.push({
        id: `chat-${c.id}`,
        group: 'Switch Room',
        label: c.name,
        hint: c.department || '',
        icon: <Hash className="h-4 w-4" />,
        run: () => p.onSelectChat(c.id),
      }),
    );
    WORKSPACE_THEMES.forEach((t) =>
      list.push({
        id: `theme-${t.id}`,
        group: 'Color Scheme',
        label: `Color Scheme: ${t.name} (${t.mood})`,
        hint: t.isLight ? 'Paper' : 'Dark',
        icon: (
          <span className="flex">
            {t.swatches.map((s) => (
              <span
                key={s}
                className="-ml-1 h-3 w-3 rounded-full ring-1 ring-black/25 first:ml-0"
                style={{ backgroundColor: s }}
              />
            ))}
          </span>
        ),
        run: () => p.onSetTheme(t.id),
      }),
    );
    GUI_SCALES.forEach((s) =>
      list.push({
        id: `scale-${s.id}`,
        group: 'Interface Scale',
        label: `Zoom Scale: ${s.label} (${s.desc})`,
        icon: <Type className="h-4 w-4" />,
        run: () => p.onSetScale(s.id),
      }),
    );
    return list;
  }, [p]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) =>
      `${a.label} ${a.group} ${a.hint || ''} ${a.shortcut || ''}`.toLowerCase().includes(q),
    );
  }, [actions, query]);

  const runAt = (i: number) => {
    const a = filtered[i];
    if (!a) return;
    p.onClose();
    a.run();
  };

  let lastGroup = '';
  return (
    <div
      className="fixed inset-0 z-[60] flex justify-center bg-black/55 px-4 pt-[11vh] backdrop-blur-xs"
      onMouseDown={p.onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="ws-elevated flex max-h-[64vh] w-full max-w-xl flex-col overflow-hidden border shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[var(--ws-border)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--ws-text-muted)]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIdx((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                runAt(idx);
              } else if (e.key === 'Escape') {
                p.onClose();
              }
            }}
            placeholder="Type a command, room, color scheme, or setting..."
            className="flex-1 bg-transparent text-sm text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
          />
          <kbd className="ws-kbd">Esc</kbd>
        </div>
        <div className="code-scroll flex-1 overflow-y-auto p-1.5">
          {filtered.length === 0 && (
            <div className="px-3 py-8 text-center text-xs text-[var(--ws-text-muted)]">
              No matching commands.
            </div>
          )}
          {filtered.map((a, i) => {
            const showGroup = a.group !== lastGroup;
            lastGroup = a.group;
            return (
              <React.Fragment key={a.id}>
                {showGroup && (
                  <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                    {a.group}
                  </div>
                )}
                <button
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => runAt(i)}
                  className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-xs transition ${
                    i === idx
                      ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)] font-medium'
                      : 'text-[var(--ws-text-secondary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-[var(--ws-text-muted)]">{a.icon}</span>
                    <span className="truncate">{a.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {a.hint && <span className="text-[11px] text-[var(--ws-text-muted)]">{a.hint}</span>}
                    {a.shortcut && <kbd className="ws-kbd">{a.shortcut}</kbd>}
                  </span>
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};
