import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FolderGit2,
  GitBranch,
  Globe,
  Hash,
  Keyboard,
  Loader2,
  LogIn,
  NotebookPen,
  Palette,
  Plus,
  Search,
  Settings2,
  Terminal,
  Users,
} from 'lucide-react';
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

function maskAddress(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//••••••••••${u.port ? `:${u.port}` : ''}`;
  } catch {
    return '••••••••••••';
  }
}

function formatDateHeader(): string {
  return new Date().toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

function relativeTime(iso: string): string {
  try {
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return 'just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  user,
  chats,
  models,
  network,
  onlineCount,
  remoteHostUrl,
  onOpenChat,
  onOpenChatCode,
  onOpenChatTerminal,
  onNewChat,
  onJoinChat,
  onOpenPalette,
  onOpenSettingsTab,
  onStartTunnel,
  onStopTunnel,
}) => {
  const { theme, prefs, keybinds } = useWorkspaceTheme();
  const [scratchpad, setScratchpad] = useState<string>(
    () =>
      localStorage.getItem('workspace_scratchpad_v1') ||
      '// Personal Engineering Scratchpad (stored locally)\n// Jot shell snippets, branch todos, or review notes here.\n',
  );
  const [copiedScratch, setCopiedScratch] = useState(false);
  const [revealHost, setRevealHost] = useState(!prefs.maskHostUrlByDefault);
  const [copiedHost, setCopiedHost] = useState(false);
  const [tunnelBusy, setTunnelBusy] = useState(false);

  useEffect(() => {
    setRevealHost(!prefs.maskHostUrlByDefault);
  }, [prefs.maskHostUrlByDefault]);

  const handleScratchChange = (val: string) => {
    setScratchpad(val);
    localStorage.setItem('workspace_scratchpad_v1', val);
  };

  const lanUrl = network?.lanUrls?.[0] || network?.localUrl || window.location.origin;
  const publicUrl = network?.tunnel?.publicUrl || network?.publicUrl || '';
  const activeHost = remoteHostUrl || publicUrl || lanUrl;
  const readyModels = models.filter((m) => m.ready);

  const shortcutPreview: Array<{ label: string; combo: string }> = [
    { label: 'Command Palette', combo: keybinds.commandPalette },
    { label: 'Toggle Code Editor', combo: keybinds.toggleCode },
    { label: 'Integrated Terminal', combo: keybinds.toggleTerminal },
    { label: 'Color Schemes', combo: keybinds.openThemes },
    { label: 'Preferences', combo: keybinds.openSettings },
  ];

  return (
    <main className="ws-canvas code-scroll flex h-full min-w-0 flex-1 flex-col overflow-y-auto">
      {/* Top Editorial Masthead (Single logical place for Search + Room Actions) */}
      <header className="ws-header sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 border-b px-7 py-4">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ws-text-muted)]">
            {formatDateHeader()} · Operator: {user.name}
          </div>
          <h1 className="ws-heading mt-0.5 text-xl font-semibold tracking-tight text-[var(--ws-text)]">
            Workspace Overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onOpenPalette}
            className="ws-input flex w-64 items-center justify-between border px-3 py-1.5 text-xs text-[var(--ws-text-muted)] transition hover:border-[var(--ws-accent)]"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              Jump or run command...
            </span>
            <kbd className="ws-kbd">{keybinds.commandPalette}</kbd>
          </button>

          <button
            onClick={onJoinChat}
            className="flex items-center gap-1.5 rounded-[var(--ws-radius)] border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-3.5 py-1.5 text-xs font-medium text-[var(--ws-text)] transition hover:bg-[var(--ws-bg-hover)]"
          >
            <LogIn className="h-3.5 w-3.5" />
            Join Room
          </button>

          <button
            onClick={onNewChat}
            className="ws-accent-btn flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            New Room
          </button>
        </div>
      </header>

      {/* Asymmetric 12-Column Engineering Grid */}
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 px-7 py-6 lg:grid-cols-12">
        {/* LEFT / PRIMARY COLUMN (8 cols) */}
        <div className="space-y-6 lg:col-span-8">
          {/* Active Rooms & Linked Worktrees */}
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 className="ws-heading text-sm font-semibold text-[var(--ws-text)]">
                Rooms &amp; Linked Repositories
              </h2>
              <span className="font-mono text-[11px] text-[var(--ws-text-muted)]">
                {chats.length} {chats.length === 1 ? 'room' : 'rooms'}
              </span>
            </div>

            {chats.length === 0 ? (
              <div className="ws-card border p-8 text-center">
                <p className="text-sm font-medium text-[var(--ws-text)]">
                  No active rooms in this workspace
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--ws-text-muted)]">
                  Create a room linked to any local codebase folder, or paste a teammate&apos;s{' '}
                  <code className="font-mono">ws1:</code> invite token to pair-program over LAN or internet tunnel.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    onClick={onNewChat}
                    className="ws-accent-btn px-4 py-2 text-xs font-semibold"
                  >
                    Create First Room
                  </button>
                  <button
                    onClick={onJoinChat}
                    className="rounded-[var(--ws-radius)] border border-[var(--ws-border-strong)] px-4 py-2 text-xs font-medium text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                  >
                    Join via Token
                  </button>
                </div>
              </div>
            ) : (
              <div className="ws-card divide-y divide-[var(--ws-border)] overflow-hidden border">
                {chats.map((chat) => {
                  const repoName = chat.folderPath
                    ? chat.folderPath.split(/[\\/]/).filter(Boolean).pop()
                    : null;

                  return (
                    <div
                      key={chat.id}
                      className="flex flex-col justify-between gap-4 p-4 transition hover:bg-[var(--ws-bg-hover)] sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => onOpenChat(chat.id)}
                            className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ws-text)] hover:text-[var(--ws-accent-text)]"
                          >
                            {repoName ? (
                              <FolderGit2 className="h-4 w-4 text-[var(--ws-accent-text)]" />
                            ) : (
                              <Hash className="h-4 w-4 text-[var(--ws-text-muted)]" />
                            )}
                            <span className="truncate">{chat.name}</span>
                          </button>

                          {chat.department && (
                            <span className="rounded border border-[var(--ws-border-strong)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ws-text-secondary)]">
                              {chat.department}
                            </span>
                          )}

                          {repoName && (
                            <span className="inline-flex items-center gap-1 rounded bg-[var(--ws-bg-input)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--ws-text-secondary)]">
                              <GitBranch className="h-3 w-3 text-emerald-500" />
                              {repoName}:{chat.branchName}
                            </span>
                          )}

                          <span className="font-mono text-[10.5px] text-[var(--ws-text-muted)]">
                            {relativeTime(chat.lastActivityAt)}
                          </span>
                        </div>

                        <p className="truncate text-xs text-[var(--ws-text-muted)]">
                          {chat.lastMessagePreview || 'No messages yet — open thread to begin.'}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-[var(--ws-text-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {chat.memberProfiles.map((m) => m.name).join(', ') || user.name}
                          </span>
                          {chat.aiModels.length > 0 && (
                            <span className="font-mono text-[var(--ws-accent-text)]">
                              {chat.aiModels.map((m) => m.mention).join(' ')}
                            </span>
                          )}
                          <span className="font-mono opacity-75">Code: {chat.inviteCode}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          onClick={() => onOpenChat(chat.id)}
                          className="ws-accent-btn flex items-center gap-1 px-3 py-1.5 text-xs font-semibold"
                        >
                          Thread
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => onOpenChatCode(chat.id)}
                          title="Open Room in Code Editor"
                          className="flex items-center gap-1 rounded-[var(--ws-radius)] border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                        >
                          <Code2 className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                          Editor
                        </button>
                        <button
                          onClick={() => onOpenChatTerminal(chat.id)}
                          title="Open Integrated Terminal"
                          className="rounded-[var(--ws-radius)] border border-[var(--ws-border)] bg-[var(--ws-bg-elevated)] p-1.5 text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]"
                        >
                          <Terminal className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Personal Engineering Scratchpad (Real utility, zero fluff) */}
          <section className="ws-card overflow-hidden border">
            <div className="ws-header flex items-center justify-between border-b px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ws-text)]">
                <NotebookPen className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                Operator Scratchpad
                <span className="font-normal text-[var(--ws-text-muted)]">· auto-saved locally</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10.5px] text-[var(--ws-text-muted)]">
                  {scratchpad.split('\n').length} lines
                </span>
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(scratchpad);
                    setCopiedScratch(true);
                    setTimeout(() => setCopiedScratch(false), 1500);
                  }}
                  className="flex items-center gap-1 rounded border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]"
                >
                  {copiedScratch ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  {copiedScratch ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
            <textarea
              rows={7}
              value={scratchpad}
              onChange={(e) => handleScratchChange(e.target.value)}
              spellCheck={false}
              className="w-full resize-y bg-[var(--ws-bg-input)] p-4 font-mono text-xs leading-relaxed text-[var(--ws-text)] focus:outline-none"
            />
          </section>
        </div>

        {/* RIGHT / INSPECTOR COLUMN (4 cols) */}
        <div className="space-y-5 lg:col-span-4">
          {/* Host & Multiplayer Network Inspector */}
          <section className="ws-card space-y-3 border p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ws-text)]">
                <Globe className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                Host &amp; Multiplayer
              </div>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {onlineCount} online
              </span>
            </div>

            <div className="ws-input flex items-center justify-between gap-2 border px-3 py-2 font-mono text-xs">
              <span className="truncate text-[var(--ws-text-secondary)]">
                {revealHost ? activeHost : maskAddress(activeHost)}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  onClick={() => setRevealHost((v) => !v)}
                  title={revealHost ? 'Mask address' : 'Reveal address'}
                  className="p-1 text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                >
                  {revealHost ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(activeHost);
                    setCopiedHost(true);
                    setTimeout(() => setCopiedHost(false), 1500);
                  }}
                  title="Copy Host URL"
                  className="p-1 text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                >
                  {copiedHost ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {!remoteHostUrl && (
              <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                <span className="text-[var(--ws-text-muted)]">
                  {publicUrl ? `Public (${network?.tunnel?.provider || 'tunnel'})` : 'LAN-only mode'}
                </span>
                {publicUrl ? (
                  <button
                    disabled={tunnelBusy}
                    onClick={async () => {
                      setTunnelBusy(true);
                      try {
                        await onStopTunnel();
                      } finally {
                        setTunnelBusy(false);
                      }
                    }}
                    className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-400 hover:bg-rose-500/20"
                  >
                    Stop Tunnel
                  </button>
                ) : (
                  <button
                    disabled={tunnelBusy}
                    onClick={async () => {
                      setTunnelBusy(true);
                      try {
                        await onStartTunnel('auto');
                      } finally {
                        setTunnelBusy(false);
                      }
                    }}
                    className="flex items-center gap-1.5 rounded border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-3 py-1 text-[11px] font-semibold text-[var(--ws-text)] hover:border-[var(--ws-accent)]"
                  >
                    {tunnelBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                    {tunnelBusy ? 'Opening...' : 'Go Public'}
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Active Palette & Appearance Card */}
          <section className="ws-card space-y-3 border p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-[var(--ws-text)]">
                <Palette className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                Color Scheme
              </span>
              <button
                onClick={() => onOpenSettingsTab('themes')}
                className="text-[11px] font-medium text-[var(--ws-accent-text)] hover:underline"
              >
                All 14 Palettes →
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--ws-border)] bg-[var(--ws-bg-input)] p-3">
              <div>
                <div className="font-mono text-[9.5px] uppercase tracking-widest text-[var(--ws-text-muted)]">
                  {theme.mood}
                </div>
                <div className="text-sm font-semibold text-[var(--ws-text)]">{theme.name}</div>
              </div>
              <div className="flex items-center pl-2">
                {theme.swatches.map((hex) => (
                  <span
                    key={hex}
                    style={{
                      backgroundColor: hex,
                      boxShadow: '0 0 0 2px var(--ws-bg-input)',
                    }}
                    className="-ml-2 h-7 w-7 rounded-full"
                  />
                ))}
              </div>
            </div>
          </section>

          {/* AI Runtimes Diagnostic */}
          <section className="ws-card space-y-2.5 border p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-[var(--ws-text)]">
                <Settings2 className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                AI Runtimes ({readyModels.length}/{models.length})
              </span>
              <button
                onClick={() => onOpenSettingsTab('providers')}
                className="text-[11px] font-medium text-[var(--ws-accent-text)] hover:underline"
              >
                API Keys →
              </button>
            </div>

            <div className="divide-y divide-[var(--ws-border)] text-xs">
              {models.slice(0, 7).map((m) => (
                <div key={m.id} className="flex items-center justify-between py-1.5">
                  <div className="min-w-0 truncate">
                    <span className="font-medium text-[var(--ws-text)]">{m.label}</span>{' '}
                    <span className="font-mono text-[10.5px] text-[var(--ws-text-muted)]">
                      {m.mention}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10.5px] ${
                      m.ready ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'
                    }`}
                  >
                    {m.ready ? 'ready' : 'no key'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Keyboard Shortcuts Cheat Card */}
          <section className="ws-card space-y-2.5 border p-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-semibold text-[var(--ws-text)]">
                <Keyboard className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                Keybindings
              </span>
              <button
                onClick={() => onOpenSettingsTab('keybinds')}
                className="text-[11px] font-medium text-[var(--ws-accent-text)] hover:underline"
              >
                Customize →
              </button>
            </div>

            <div className="space-y-1.5 text-xs">
              {shortcutPreview.map((s) => (
                <div key={s.label} className="flex items-center justify-between">
                  <span className="text-[var(--ws-text-secondary)]">{s.label}</span>
                  <kbd className="ws-kbd">{s.combo}</kbd>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};
