import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Code2,
  Columns2,
  Files,
  GitBranch,
  Hash,
  Keyboard,
  LayoutGrid,
  LogIn,
  MessageSquarePlus,
  MessagesSquare,
  Palette,
  PanelLeft,
  Radio,
  Search,
  Settings,
  Sparkles,
  Terminal,
  Type,
  Users,
  XCircle,
  AlertTriangle,
} from 'lucide-react';
import type { KeybindMap } from '../preferences';
import type { SettingsTabId } from './SettingsWorkbench';
import { GUI_SCALES, WORKSPACE_THEMES, type WorkspaceTheme } from '../themes';
import type { Chat, NetworkInfo, UserProfile } from '../types';
import type { PanelTab } from './WorkspacePanel';

/* -------------------------------------------------------------------------- */
/* VS CODE TOP TITLE & COMMAND CENTER BAR (34px)                               */
/* -------------------------------------------------------------------------- */

export const TitleCommandBar: React.FC<{
  activeChat: Chat | null;
  viewMode: 'dashboard' | 'chat';
  sidebarOpen: boolean;
  panelOpen: boolean;
  activePanelTab: PanelTab;
  keybinds: KeybindMap;
  onGoBack: () => void;
  onGoForward: () => void;
  onOpenPalette: () => void;
  onNewChat: () => void;
  onToggleSidebar: () => void;
  onOpenPanelTab: (tab: PanelTab) => void;
  onOpenSettingsTab: (tab: SettingsTabId) => void;
}> = ({
  activeChat,
  viewMode,
  sidebarOpen,
  panelOpen,
  activePanelTab,
  keybinds,
  onGoBack,
  onGoForward,
  onOpenPalette,
  onNewChat,
  onToggleSidebar,
  onOpenPanelTab,
  onOpenSettingsTab,
}) => {
  const centerLabel =
    viewMode === 'chat' && activeChat
      ? activeChat.folderPath
        ? activeChat.folderPath.split(/[\\/]/).filter(Boolean).pop() || activeChat.name
        : activeChat.name
      : 'Search';

  return (
    <header className="ws-header flex h-[34px] shrink-0 items-center justify-between gap-2 border-b px-2.5 text-[12px] select-none">
      {/* Left: App Icon + Classic VS Code Menus */}
      <div className="flex min-w-0 items-center gap-0.5">
        <button
          onClick={onGoBack}
          title="Workspace"
          className="mr-1.5 flex h-6 w-6 shrink-0 items-center justify-center rounded text-[var(--ws-accent-text)] transition hover:bg-[var(--ws-bg-hover)]"
        >
          <Code2 className="h-4 w-4" />
        </button>

        {[
          { label: 'File', action: onNewChat },
          { label: 'View', action: onOpenPalette },
          { label: 'Go', action: onGoBack },
          { label: 'Code', action: () => activeChat && onOpenPanelTab('code') },
          { label: 'Terminal', action: () => activeChat && onOpenPanelTab('terminal') },
          { label: 'Preferences', action: () => onOpenSettingsTab('appearance') },
        ].map((item) => (
          <button
            key={item.label}
            onClick={item.action}
            className="hidden rounded px-2 py-0.5 text-[12px] text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)] md:inline-flex"
          >
            {item.label}
          </button>
        ))}

        <div className="ml-2 hidden items-center gap-0.5 lg:flex">
          <button
            onClick={onGoBack}
            title="Welcome / Overview"
            className="rounded p-1 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onGoForward}
            disabled={!activeChat}
            title="Active Room"
            className="rounded p-1 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)] disabled:opacity-30"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Authentic VS Code Command Center Search Input */}
      <button
        onClick={onOpenPalette}
        title={`Command Palette (${keybinds.commandPalette})`}
        className="flex h-[23px] w-full max-w-[420px] items-center justify-center gap-1.5 rounded-[5px] border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-3 text-[11.5px] text-[var(--ws-text-secondary)] transition hover:border-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
      >
        <Search className="h-3 w-3 opacity-60" />
        <span className="truncate">{centerLabel}</span>
      </button>

      {/* Right: Layout Toggles matching VS Code screenshots */}
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          onClick={onToggleSidebar}
          title={`Toggle Primary Side Bar (${keybinds.toggleSidebar})`}
          className={`rounded p-1 transition hover:bg-[var(--ws-bg-hover)] ${
            sidebarOpen ? 'text-[var(--ws-text)]' : 'text-[var(--ws-text-muted)]'
          }`}
        >
          <PanelLeft className="h-[15px] w-[15px]" />
        </button>
        <button
          disabled={!activeChat}
          onClick={() => onOpenPanelTab('code')}
          title={`Toggle Code Editor (${keybinds.toggleCode})`}
          className={`rounded p-1 transition hover:bg-[var(--ws-bg-hover)] disabled:opacity-30 ${
            panelOpen && activePanelTab === 'code'
              ? 'text-[var(--ws-accent-text)]'
              : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
          }`}
        >
          <Columns2 className="h-[15px] w-[15px]" />
        </button>
        <button
          disabled={!activeChat}
          onClick={() => onOpenPanelTab('terminal')}
          title={`Toggle Terminal (${keybinds.toggleTerminal})`}
          className={`rounded p-1 transition hover:bg-[var(--ws-bg-hover)] disabled:opacity-30 ${
            panelOpen && activePanelTab === 'terminal'
              ? 'text-[var(--ws-accent-text)]'
              : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
          }`}
        >
          <Terminal className="h-[15px] w-[15px]" />
        </button>
        <button
          onClick={() => onOpenSettingsTab('themes')}
          title={`Color Themes (${keybinds.openThemes})`}
          className="rounded p-1 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
        >
          <Palette className="h-[15px] w-[15px]" />
        </button>
        <button
          onClick={() => onOpenSettingsTab('appearance')}
          title={`Settings (${keybinds.openSettings})`}
          className="rounded p-1 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
        >
          <Settings className="h-[15px] w-[15px]" />
        </button>
      </div>
    </header>
  );
};

/* -------------------------------------------------------------------------- */
/* SLIM VS CODE ACTIVITY BAR (46px flat rail)                                  */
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
    className={`relative flex h-11 w-full items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
      active
        ? 'text-[var(--ws-text)]'
        : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
    }`}
  >
    {active && (
      <span className="absolute left-0 top-0 h-full w-[2px] bg-[var(--ws-text)]" />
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
    className={`ws-activity flex h-full w-[46px] shrink-0 flex-col items-center justify-between py-1 select-none ${
      borderSide === 'right' ? 'border-r' : 'border-l'
    }`}
  >
    <div className="flex w-full flex-col items-center">
      <RailButton
        title="Explorer / Rooms"
        shortcut={keybinds.toggleSidebar}
        active={sidebarOpen}
        onClick={onOpenRoomsView}
      >
        <Files className="h-[20px] w-[20px] stroke-[1.6]" />
      </RailButton>

      <RailButton
        title="Search / Command Palette"
        shortcut={keybinds.commandPalette}
        onClick={onOpenPalette}
      >
        <Search className="h-[20px] w-[20px] stroke-[1.6]" />
      </RailButton>

      <RailButton
        title="Source Control & Diffs"
        shortcut={keybinds.toggleChanges}
        disabled={!hasActiveChat}
        active={viewMode === 'chat' && panelOpen && activePanelTab === 'changes'}
        onClick={() => onOpenPanelTab('changes')}
      >
        <GitBranch className="h-[20px] w-[20px] stroke-[1.6]" />
      </RailButton>

      <RailButton
        title="Code Editor"
        shortcut={keybinds.toggleCode}
        disabled={!hasActiveChat}
        active={viewMode === 'chat' && panelOpen && activePanelTab === 'code'}
        onClick={() => onOpenPanelTab('code')}
      >
        <Code2 className="h-[20px] w-[20px] stroke-[1.6]" />
      </RailButton>

      <RailButton
        title="Welcome / Overview"
        shortcut={keybinds.goDashboard}
        active={viewMode === 'dashboard'}
        onClick={onOpenDashboard}
      >
        <LayoutGrid className="h-[20px] w-[20px] stroke-[1.6]" />
      </RailButton>

      <RailButton
        title="Multiplayer & Tunnel"
        shortcut={keybinds.toggleInvite}
        disabled={!hasActiveChat}
        active={viewMode === 'chat' && panelOpen && activePanelTab === 'info'}
        onClick={() => onOpenPanelTab('info')}
      >
        <Users className="h-[20px] w-[20px] stroke-[1.6]" />
      </RailButton>

      <RailButton
        title="AI Providers & API Keys"
        onClick={() => onOpenSettingsTab('providers')}
      >
        <Sparkles className="h-[20px] w-[20px] stroke-[1.6]" />
      </RailButton>
    </div>

    <div className="flex w-full flex-col items-center pb-1">
      <button
        onClick={() => onOpenSettingsTab('profile')}
        title={`${user.name} — Profile`}
        className="flex h-10 w-full items-center justify-center transition hover:opacity-80"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ws-accent-soft)] text-[10px] font-semibold uppercase text-[var(--ws-accent-text)]">
          {user.name.slice(0, 2)}
        </span>
      </button>

      <RailButton
        title="Keyboard Shortcuts"
        shortcut={keybinds.openKeybinds}
        onClick={() => onOpenSettingsTab('keybinds')}
      >
        <Keyboard className="h-[19px] w-[19px] stroke-[1.6]" />
      </RailButton>

      <RailButton
        title="Manage / Settings"
        shortcut={keybinds.openSettings}
        onClick={() => onOpenSettingsTab('appearance')}
      >
        <Settings className="h-[19px] w-[19px] stroke-[1.6]" />
      </RailButton>
    </div>
  </nav>
);

/* -------------------------------------------------------------------------- */
/* VS CODE BOTTOM STATUS BAR (22px)                                            */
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
  const fg = coloredBar ? 'text-white/95' : 'text-[var(--ws-text-secondary)]';
  const tunnelLive = Boolean(network?.tunnel?.publicUrl);

  return (
    <footer
      style={{ backgroundColor: 'var(--ws-bg-statusbar)' }}
      className={`flex h-[22px] shrink-0 items-center justify-between border-t border-[var(--ws-border)] px-2.5 text-[11px] select-none ${fg}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {activeChat?.folderPath ? (
          <span className="flex items-center gap-1 truncate">
            <GitBranch className="h-3 w-3 opacity-80" />
            {activeChat.branchName}
          </span>
        ) : (
          <span className="flex items-center gap-1 opacity-80">
            <Hash className="h-3 w-3" />
            {activeChat ? activeChat.name : 'Workspace'}
          </span>
        )}
        <span className="hidden items-center gap-1 opacity-75 sm:inline-flex">
          <XCircle className="h-3 w-3" />0
          <AlertTriangle className="ml-0.5 h-3 w-3" />0
        </span>
        <span className="opacity-80">{onlineCount} online</span>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <button
          onClick={onOpenPalette}
          className="hidden rounded px-1 hover:bg-white/10 md:inline-flex"
          title="Command Palette"
        >
          {keybinds.commandPalette}
        </button>
        <button
          onClick={onCycleScale}
          title="Cycle UI Zoom"
          className="flex items-center gap-1 rounded px-1 hover:bg-white/10"
        >
          <Type className="h-3 w-3" />
          {scale}%
        </button>
        <span className="flex items-center gap-1">
          <Radio className={`h-3 w-3 ${tunnelLive || remoteHostUrl ? 'text-emerald-400' : 'opacity-70'}`} />
          {remoteHostUrl ? 'Remote' : tunnelLive ? 'Live' : 'Go Live'}
        </span>
        <button
          onClick={() => onOpenSettingsTab('themes')}
          title="Switch Color Scheme"
          className="rounded px-1.5 hover:bg-white/10"
        >
          {theme.name}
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
      { id: 'dash', group: 'Workbench', label: 'Open Welcome Screen', shortcut: k.goDashboard, icon: <LayoutGrid className="h-3.5 w-3.5" />, run: p.onOpenDashboard },
      { id: 'prefs', group: 'Preferences', label: 'Open Settings', shortcut: k.openSettings, icon: <Settings className="h-3.5 w-3.5" />, run: () => p.onOpenSettingsTab('appearance') },
      { id: 'themes', group: 'Preferences', label: 'Color Theme (15 Schemes)', shortcut: k.openThemes, icon: <Palette className="h-3.5 w-3.5" />, run: () => p.onOpenSettingsTab('themes') },
      { id: 'keys', group: 'Preferences', label: 'Keyboard Shortcuts', shortcut: k.openKeybinds, icon: <Keyboard className="h-3.5 w-3.5" />, run: () => p.onOpenSettingsTab('keybinds') },
      { id: 'providers', group: 'Preferences', label: 'AI Providers & API Keys', icon: <Sparkles className="h-3.5 w-3.5" />, run: () => p.onOpenSettingsTab('providers') },
      { id: 'new', group: 'Rooms', label: 'New Room', shortcut: k.newChannel, icon: <MessageSquarePlus className="h-3.5 w-3.5" />, run: p.onNewChat },
      { id: 'join', group: 'Rooms', label: 'Join Teammate Room', shortcut: k.joinChannel, icon: <LogIn className="h-3.5 w-3.5" />, run: p.onJoinChat },
      { id: 'sidebar', group: 'Workbench', label: 'Toggle Primary Side Bar', shortcut: k.toggleSidebar, icon: <PanelLeft className="h-3.5 w-3.5" />, run: p.onToggleSidebar },
    ];
    if (p.activeChat) {
      list.push(
        { id: 'code', group: 'Editor', label: 'Toggle Code Editor', shortcut: k.toggleCode, icon: <Code2 className="h-3.5 w-3.5" />, run: () => p.onOpenPanelTab('code') },
        { id: 'full', group: 'Editor', label: 'Toggle Full-Screen Code', shortcut: k.toggleFullscreenCode, icon: <Code2 className="h-3.5 w-3.5" />, run: p.onToggleFullScreen },
        { id: 'term', group: 'Editor', label: 'Toggle Terminal', shortcut: k.toggleTerminal, icon: <Terminal className="h-3.5 w-3.5" />, run: () => p.onOpenPanelTab('terminal') },
        { id: 'changes', group: 'Editor', label: 'Source Control & Diffs', shortcut: k.toggleChanges, icon: <GitBranch className="h-3.5 w-3.5" />, run: () => p.onOpenPanelTab('changes') },
        { id: 'invite', group: 'Rooms', label: 'Invite & Public Tunnel', shortcut: k.toggleInvite, icon: <Users className="h-3.5 w-3.5" />, run: () => p.onOpenPanelTab('info') },
        { id: 'addai', group: 'Rooms', label: 'Attach AI Agent to Room', icon: <MessagesSquare className="h-3.5 w-3.5" />, run: p.onOpenAddAi },
      );
    }
    p.chats.forEach((c) =>
      list.push({
        id: `chat-${c.id}`,
        group: 'Recent Rooms',
        label: c.name,
        hint: c.department || '',
        icon: <Hash className="h-3.5 w-3.5" />,
        run: () => p.onSelectChat(c.id),
      }),
    );
    WORKSPACE_THEMES.forEach((t) =>
      list.push({
        id: `theme-${t.id}`,
        group: 'Color Theme',
        label: t.name,
        hint: t.isLight ? 'Light' : 'Dark',
        icon: (
          <span className="flex">
            {t.swatches.slice(0, 3).map((s) => (
              <span
                key={s}
                className="-ml-1 h-2.5 w-2.5 rounded-full ring-1 ring-black/25 first:ml-0"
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
        group: 'Zoom',
        label: `Zoom ${s.label} (${s.desc})`,
        icon: <Type className="h-3.5 w-3.5" />,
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
      className="fixed inset-0 z-[60] flex justify-center bg-black/45 px-4 pt-[5vh]"
      onMouseDown={p.onClose}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="ws-elevated flex max-h-[58vh] w-full max-w-[580px] flex-col overflow-hidden rounded-[6px] border shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[var(--ws-border)] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-[var(--ws-text-muted)]" />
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
            placeholder="Type a command or search rooms..."
            className="flex-1 bg-transparent text-[13px] text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
          />
        </div>
        <div className="code-scroll flex-1 overflow-y-auto p-1">
          {filtered.length === 0 && (
            <div className="px-3 py-6 text-center text-xs text-[var(--ws-text-muted)]">
              No matching commands.
            </div>
          )}
          {filtered.map((a, i) => {
            const showGroup = a.group !== lastGroup;
            lastGroup = a.group;
            return (
              <React.Fragment key={a.id}>
                {showGroup && (
                  <div className="px-2.5 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                    {a.group}
                  </div>
                )}
                <button
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => runAt(i)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[4px] px-2.5 py-1.5 text-left text-[12.5px] transition-colors ${
                    i === idx
                      ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)]'
                      : 'text-[var(--ws-text-secondary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="shrink-0 opacity-75">{a.icon}</span>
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
