import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Command,
  GitBranch,
  Globe,
  Hash,
  LogIn,
  MessageSquarePlus,
  MessagesSquare,
  Palette,
  Radio,
  Search,
  Settings,
  Sparkles,
  Terminal,
  Type,
  Users,
  X,
} from 'lucide-react';
import { GUI_SCALES, WORKSPACE_THEMES, type WorkspaceTheme } from '../themes';
import type { Chat, NetworkInfo, UserProfile } from '../types';
import type { PanelTab } from './WorkspacePanel';

/* -------------------------------------------------------------------------- */
/* ACTIVITY BAR (VS Code / Antigravity far-left rail)                          */
/* -------------------------------------------------------------------------- */

const ActivityButton: React.FC<{
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ title, active, disabled, onClick, children }) => (
  <button
    title={title}
    disabled={disabled}
    onClick={onClick}
    className={`relative flex h-12 w-12 items-center justify-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-30 ${
      active
        ? 'text-[var(--ws-text)]'
        : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]'
    }`}
  >
    {active && (
      <span className="absolute left-0 top-2.5 h-7 w-[3px] rounded-r-full bg-[var(--ws-accent-hover)]" />
    )}
    {children}
  </button>
);

export const ActivityBar: React.FC<{
  user: UserProfile;
  sidebarOpen: boolean;
  panelOpen: boolean;
  activePanelTab: PanelTab;
  hasActiveChat: boolean;
  onToggleSidebar: () => void;
  onOpenPalette: () => void;
  onOpenPanelTab: (tab: PanelTab) => void;
  onOpenThemeStudio: () => void;
  onOpenSettings: () => void;
}> = ({
  user,
  sidebarOpen,
  panelOpen,
  activePanelTab,
  hasActiveChat,
  onToggleSidebar,
  onOpenPalette,
  onOpenPanelTab,
  onOpenThemeStudio,
  onOpenSettings,
}) => (
  <nav className="ws-activity flex h-full w-16 shrink-0 flex-col items-center border-r py-3">
    <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--ws-accent-soft)] ring-1 ring-[var(--ws-border-strong)]">
      <Sparkles className="h-5 w-5 text-[var(--ws-accent-text)]" />
    </div>

    <div className="flex flex-1 flex-col items-center gap-1">
      <ActivityButton title="Chats (Ctrl+B)" active={sidebarOpen} onClick={onToggleSidebar}>
        <MessagesSquare className="h-[22px] w-[22px]" />
      </ActivityButton>
      <ActivityButton title="Command Palette (Ctrl+K)" onClick={onOpenPalette}>
        <Search className="h-[22px] w-[22px]" />
      </ActivityButton>
      <ActivityButton
        title="Code Editor (Ctrl+E)"
        disabled={!hasActiveChat}
        active={panelOpen && activePanelTab === 'code'}
        onClick={() => onOpenPanelTab('code')}
      >
        <Code2 className="h-[22px] w-[22px]" />
      </ActivityButton>
      <ActivityButton
        title="Terminal"
        disabled={!hasActiveChat}
        active={panelOpen && activePanelTab === 'terminal'}
        onClick={() => onOpenPanelTab('terminal')}
      >
        <Terminal className="h-[22px] w-[22px]" />
      </ActivityButton>
      <ActivityButton
        title="Source Control & Changes"
        disabled={!hasActiveChat}
        active={panelOpen && activePanelTab === 'changes'}
        onClick={() => onOpenPanelTab('changes')}
      >
        <GitBranch className="h-[22px] w-[22px]" />
      </ActivityButton>
      <ActivityButton
        title="Invite Teammates & Info"
        disabled={!hasActiveChat}
        active={panelOpen && activePanelTab === 'info'}
        onClick={() => onOpenPanelTab('info')}
      >
        <Users className="h-[22px] w-[22px]" />
      </ActivityButton>
    </div>

    <div className="flex flex-col items-center gap-1">
      <ActivityButton title="Theme Studio" onClick={onOpenThemeStudio}>
        <Palette className="h-[22px] w-[22px]" />
      </ActivityButton>
      <ActivityButton title="AI Providers & Settings" onClick={onOpenSettings}>
        <Settings className="h-[22px] w-[22px]" />
      </ActivityButton>
      <div
        title={user.name}
        className="mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--ws-accent-soft)] text-xs font-bold uppercase text-[var(--ws-accent-text)] ring-1 ring-[var(--ws-border-strong)]"
      >
        {user.name.slice(0, 2)}
      </div>
    </div>
  </nav>
);

/* -------------------------------------------------------------------------- */
/* STATUS BAR (bottom workbench strip)                                         */
/* -------------------------------------------------------------------------- */

export const StatusBar: React.FC<{
  theme: WorkspaceTheme;
  scale: number;
  onlineCount: number;
  remoteHostUrl: string;
  activeChat: Chat | null;
  network: NetworkInfo | null;
  onOpenThemeStudio: () => void;
  onCycleScale: () => void;
  onOpenPalette: () => void;
}> = ({
  theme,
  scale,
  onlineCount,
  remoteHostUrl,
  activeChat,
  network,
  onOpenThemeStudio,
  onCycleScale,
  onOpenPalette,
}) => {
  const isAccentBar = theme.id === 'vscode-dark-modern' || theme.isLight;
  const fg = isAccentBar ? 'text-white/90' : 'text-[var(--ws-text-muted)]';
  const tunnelLive = Boolean(network?.tunnel?.publicUrl);

  return (
    <footer
      style={{ backgroundColor: 'var(--ws-bg-statusbar)' }}
      className={`flex h-7 shrink-0 items-center justify-between border-t border-[var(--ws-border)] px-3 text-[0.72rem] ${fg}`}
    >
      <div className="flex min-w-0 items-center gap-4">
        <span className="flex items-center gap-1.5">
          <Radio className="h-3.5 w-3.5 text-emerald-400" />
          {onlineCount} online
        </span>
        <span className="flex items-center gap-1.5 truncate">
          <Globe className={`h-3.5 w-3.5 ${tunnelLive ? 'text-emerald-400' : ''}`} />
          {remoteHostUrl ? 'Joined remote host' : tunnelLive ? 'Hosting · Public' : 'Hosting · Local'}
        </span>
        {activeChat && (
          <>
            <span className="flex items-center gap-1.5 truncate">
              <Hash className="h-3.5 w-3.5" />
              {activeChat.name}
            </span>
            {activeChat.folderPath && (
              <span className="hidden items-center gap-1.5 font-mono md:flex">
                <GitBranch className="h-3.5 w-3.5" />
                {activeChat.branchName}
              </span>
            )}
            {activeChat.aiModels.length > 0 && (
              <span className="hidden items-center gap-1.5 lg:flex">
                <Sparkles className="h-3.5 w-3.5" />
                {activeChat.aiModels.length} AI
              </span>
            )}
          </>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          onClick={onOpenPalette}
          className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-white/10"
        >
          <Command className="h-3 w-3" />K
        </button>
        <button
          onClick={onCycleScale}
          title="Cycle GUI scale"
          className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-white/10"
        >
          <Type className="h-3.5 w-3.5" />
          {scale}%
        </button>
        <button
          onClick={onOpenThemeStudio}
          title="Change theme"
          className="flex items-center gap-1.5 rounded px-2 py-0.5 hover:bg-white/10"
        >
          <Palette className="h-3.5 w-3.5" />
          {theme.name}
        </button>
      </div>
    </footer>
  );
};

/* -------------------------------------------------------------------------- */
/* COMMAND PALETTE (Ctrl+K)                                                    */
/* -------------------------------------------------------------------------- */

export interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon?: React.ReactNode;
  run: () => void;
}

export const CommandPalette: React.FC<{
  chats: Chat[];
  activeChat: Chat | null;
  onClose: () => void;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onJoinChat: () => void;
  onOpenPanelTab: (tab: PanelTab) => void;
  onToggleSidebar: () => void;
  onToggleFullScreen: () => void;
  onOpenThemeStudio: () => void;
  onOpenSettings: () => void;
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
    const list: PaletteAction[] = [
      { id: 'new', group: 'General', label: 'New Channel', hint: 'Create a team chat', icon: <MessageSquarePlus className="h-4 w-4" />, run: p.onNewChat },
      { id: 'join', group: 'General', label: 'Join Teammate Channel', hint: 'Paste ws1: token', icon: <LogIn className="h-4 w-4" />, run: p.onJoinChat },
      { id: 'sidebar', group: 'View', label: 'Toggle Chats Sidebar', hint: 'Ctrl+B', icon: <MessagesSquare className="h-4 w-4" />, run: p.onToggleSidebar },
      { id: 'theme', group: 'View', label: 'Open Theme Studio', hint: 'Colors & GUI scale', icon: <Palette className="h-4 w-4" />, run: p.onOpenThemeStudio },
      { id: 'settings', group: 'General', label: 'AI Providers & API Keys', icon: <Settings className="h-4 w-4" />, run: p.onOpenSettings },
    ];
    if (p.activeChat) {
      list.push(
        { id: 'code', group: 'Workspace', label: 'Open Code Editor', hint: 'Ctrl+E', icon: <Code2 className="h-4 w-4" />, run: () => p.onOpenPanelTab('code') },
        { id: 'full', group: 'Workspace', label: 'Toggle Full-Screen Code', hint: 'Esc to exit', icon: <Code2 className="h-4 w-4" />, run: p.onToggleFullScreen },
        { id: 'term', group: 'Workspace', label: 'Open Terminal', icon: <Terminal className="h-4 w-4" />, run: () => p.onOpenPanelTab('terminal') },
        { id: 'changes', group: 'Workspace', label: 'Source Control & Changes', icon: <GitBranch className="h-4 w-4" />, run: () => p.onOpenPanelTab('changes') },
        { id: 'invite', group: 'Workspace', label: 'Invite Teammates / Go Public', icon: <Users className="h-4 w-4" />, run: () => p.onOpenPanelTab('info') },
        { id: 'addai', group: 'Workspace', label: 'Add AI Model to Channel', icon: <Sparkles className="h-4 w-4" />, run: p.onOpenAddAi },
      );
    }
    p.chats.forEach((c) =>
      list.push({
        id: `chat-${c.id}`,
        group: 'Go to Channel',
        label: c.name,
        hint: c.department || '',
        icon: <Hash className="h-4 w-4" />,
        run: () => p.onSelectChat(c.id),
      }),
    );
    WORKSPACE_THEMES.forEach((t) =>
      list.push({
        id: `theme-${t.id}`,
        group: 'Theme',
        label: `Theme: ${t.name}`,
        icon: (
          <span className="flex">
            {t.swatches.slice(0, 3).map((s) => (
              <span key={s} className="-ml-1 h-3.5 w-3.5 rounded-full ring-1 ring-black/30 first:ml-0" style={{ background: s }} />
            ))}
          </span>
        ),
        run: () => p.onSetTheme(t.id),
      }),
    );
    GUI_SCALES.forEach((s) =>
      list.push({
        id: `scale-${s.id}`,
        group: 'GUI Scale',
        label: `GUI Scale: ${s.label}`,
        hint: s.desc,
        icon: <Type className="h-4 w-4" />,
        run: () => p.onSetScale(s.id),
      }),
    );
    return list;
  }, [p]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => `${a.label} ${a.group} ${a.hint || ''}`.toLowerCase().includes(q));
  }, [actions, query]);

  const runAt = (i: number) => {
    const a = filtered[i];
    if (!a) return;
    p.onClose();
    a.run();
  };

  let lastGroup = '';
  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={p.onClose}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="ws-elevated flex max-h-[64vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[var(--ws-border)] px-4 py-3.5">
          <Search className="h-5 w-5 text-[var(--ws-text-muted)]" />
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
            placeholder="Type a command, channel, or theme..."
            className="flex-1 bg-transparent text-base text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
          />
          <kbd className="rounded-md border border-[var(--ws-border-strong)] px-1.5 py-0.5 text-[0.65rem] text-[var(--ws-text-muted)]">ESC</kbd>
        </div>
        <div className="code-scroll flex-1 overflow-y-auto p-2">
          {filtered.length === 0 && (
            <div className="px-3 py-8 text-center text-sm text-[var(--ws-text-muted)]">No matching commands.</div>
          )}
          {filtered.map((a, i) => {
            const showGroup = a.group !== lastGroup;
            lastGroup = a.group;
            return (
              <React.Fragment key={a.id}>
                {showGroup && (
                  <div className="px-3 pb-1 pt-2.5 text-[0.65rem] font-semibold uppercase tracking-widest text-[var(--ws-text-muted)]">
                    {a.group}
                  </div>
                )}
                <button
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => runAt(i)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                    i === idx ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)]' : 'text-[var(--ws-text-secondary)]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="shrink-0 text-[var(--ws-text-muted)]">{a.icon}</span>
                    <span className="truncate">{a.label}</span>
                  </span>
                  {a.hint && <span className="shrink-0 text-xs text-[var(--ws-text-muted)]">{a.hint}</span>}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* THEME STUDIO (Pinterest-style masonry gallery)                              */
/* -------------------------------------------------------------------------- */

const ThemePreview: React.FC<{ theme: WorkspaceTheme; tall: boolean }> = ({ theme, tall }) => {
  const v = theme.vars;
  const s = theme.syntax;
  return (
    <div className="flex overflow-hidden rounded-xl" style={{ background: v['--ws-bg-canvas'], height: tall ? 176 : 132 }}>
      <div className="w-5 shrink-0" style={{ background: v['--ws-bg-activity'] }} />
      <div className="flex w-14 shrink-0 flex-col gap-1.5 p-1.5" style={{ background: v['--ws-bg-sidebar'] }}>
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-3 rounded" style={{ background: i === 0 ? v['--ws-bg-elevated'] : v['--ws-bg-hover'] }} />
        ))}
      </div>
      <div className="flex flex-1 flex-col justify-end gap-1.5 p-2">
        <div className="h-3.5 w-3/5 rounded-md" style={{ background: v['--ws-bubble-peer'], border: `1px solid ${v['--ws-border']}` }} />
        <div className="ml-auto h-3.5 w-1/2 rounded-md" style={{ background: v['--ws-bubble-me'], border: `1px solid ${v['--ws-bubble-me-border']}` }} />
        {tall && <div className="h-3.5 w-2/3 rounded-md" style={{ background: v['--ws-bubble-peer'] }} />}
        <div className="mt-1 h-4 rounded-md" style={{ background: v['--ws-bg-input'], border: `1px solid ${v['--ws-border-strong']}` }} />
      </div>
      <div className="flex w-[42%] shrink-0 flex-col gap-1 p-2 font-mono text-[8px] leading-tight" style={{ background: s.bg, borderLeft: `1px solid ${v['--ws-border']}` }}>
        <div><span style={{ color: s.keyword }}>const</span> <span style={{ color: s.variable }}>app</span> <span style={{ color: s.operator }}>=</span> <span style={{ color: s.func }}>build</span>()</div>
        <div><span style={{ color: s.keyword }}>if</span> (<span style={{ color: s.prop }}>ok</span>) <span style={{ color: s.string }}>"ship"</span></div>
        <div style={{ color: s.comment }}>// team + ai</div>
        <div><span style={{ color: s.type }}>Room</span>&lt;<span style={{ color: s.number }}>42</span>&gt;</div>
        {tall && <div><span style={{ color: s.tag }}>&lt;Chat</span> <span style={{ color: s.prop }}>live</span><span style={{ color: s.tag }}>/&gt;</span></div>}
      </div>
    </div>
  );
};

export const ThemeStudioModal: React.FC<{
  themeId: string;
  scale: number;
  onSetTheme: (id: string) => void;
  onSetScale: (scale: number) => void;
  onClose: () => void;
}> = ({ themeId, scale, onSetTheme, onSetScale, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={onClose}>
    <div
      onMouseDown={(e) => e.stopPropagation()}
      className="ws-elevated flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--ws-border)] px-6 py-4">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-semibold text-[var(--ws-text)]">
            <Palette className="h-5 w-5 text-[var(--ws-accent-text)]" />
            Theme Studio
          </h3>
          <p className="text-sm text-[var(--ws-text-muted)]">
            Pick a workbench theme — the chat, panels, and code syntax colors all switch together.
          </p>
        </div>
        <button onClick={onClose} className="rounded-lg p-2 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]">
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="code-scroll flex-1 overflow-y-auto px-6 py-5">
        {/* GUI Scale */}
        <div className="mb-6">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--ws-text)]">
            <Type className="h-4 w-4 text-[var(--ws-accent-text)]" />
            Interface Scale
          </div>
          <div className="flex flex-wrap gap-2">
            {GUI_SCALES.map((s) => (
              <button
                key={s.id}
                onClick={() => onSetScale(s.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  scale === s.id
                    ? 'ws-accent-btn shadow-lg'
                    : 'border border-[var(--ws-border-strong)] text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]'
                }`}
              >
                {s.label} <span className="opacity-70">· {s.desc}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Pinterest-style masonry theme gallery */}
        <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
          {WORKSPACE_THEMES.map((t, i) => {
            const selected = t.id === themeId;
            return (
              <button
                key={t.id}
                onClick={() => onSetTheme(t.id)}
                className={`group mb-4 block w-full break-inside-avoid rounded-2xl border p-2.5 text-left transition hover:-translate-y-0.5 hover:shadow-2xl ${
                  selected
                    ? 'border-[var(--ws-accent-hover)] ring-2 ring-[var(--ws-accent-hover)]'
                    : 'border-[var(--ws-border)] hover:border-[var(--ws-border-strong)]'
                }`}
                style={{ background: t.vars['--ws-bg-card'] }}
              >
                <ThemePreview theme={t} tall={i % 3 === 1} />
                <div className="flex items-start justify-between gap-2 px-1.5 pb-1 pt-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold" style={{ color: t.vars['--ws-text'] }}>
                      {t.name}
                    </div>
                    <div className="mt-0.5 text-xs leading-snug" style={{ color: t.vars['--ws-text-muted'] }}>
                      {t.tagline}
                    </div>
                  </div>
                  {selected ? (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={{ background: t.vars['--ws-accent'], color: t.vars['--ws-accent-fg'] }}>
                      <Check className="h-4 w-4" />
                    </span>
                  ) : (
                    <span className="flex shrink-0 pt-1">
                      {t.swatches.map((sw) => (
                        <span key={sw} className="-ml-1.5 h-4 w-4 rounded-full ring-2 first:ml-0" style={{ background: sw, boxShadow: `0 0 0 2px ${t.vars['--ws-bg-card']}` }} />
                      ))}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  </div>
);
