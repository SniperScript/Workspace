import React from 'react';
import {
  ArrowRight,
  Code2,
  FolderGit2,
  Globe,
  KeyRound,
  LogIn,
  MessageSquarePlus,
  MessagesSquare,
  Palette,
  Radio,
  Sparkles,
  Terminal,
  Users,
} from 'lucide-react';
import { useWorkspaceTheme } from '../themeContext';
import type { AiModel, Chat, NetworkInfo, UserProfile } from '../types';

interface DashboardViewProps {
  user: UserProfile;
  chats: Chat[];
  models: AiModel[];
  network: NetworkInfo | null;
  onlineCount: number;
  remoteHostUrl: string;
  onOpenChat: (chatId: string) => void;
  onOpenChatCode: (chatId: string) => void;
  onNewChat: () => void;
  onJoinChat: () => void;
  onOpenThemeStudio: () => void;
  onOpenSettings: () => void;
}

const CARD_GRADIENTS = [
  'linear-gradient(135deg, #7C3AED 0%, #3B82F6 100%)',
  'linear-gradient(135deg, #EC4899 0%, #F43F5E 100%)',
  'linear-gradient(135deg, #10B981 0%, #06B6D4 100%)',
  'linear-gradient(135deg, #F59E0B 0%, #EA580C 100%)',
  'linear-gradient(135deg, #6366F1 0%, #A855F7 100%)',
  'linear-gradient(135deg, #14B8A6 0%, #3B82F6 100%)',
];

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function shortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
  onNewChat,
  onJoinChat,
  onOpenThemeStudio,
  onOpenSettings,
}) => {
  const { theme } = useWorkspaceTheme();
  const readyModels = models.filter((m) => m.ready);
  const linkedRepos = chats.filter((c) => Boolean(c.folderPath)).length;
  const tunnelLive = Boolean(network?.tunnel?.publicUrl);
  const heroTextLight = theme.id === 'coral-blossom' || theme.id === 'alabaster-studio' || !theme.isLight;

  return (
    <main className="ws-island code-scroll flex h-full min-w-0 flex-1 flex-col overflow-y-auto rounded-[26px] border p-6 lg:p-8">
      <div className="mx-auto w-full max-w-6xl space-y-7">
        {/* Vibrant Hero Banner */}
        <section
          style={{ background: 'var(--ws-hero-grad)' }}
          className="relative overflow-hidden rounded-[28px] border border-[var(--ws-border-strong)] p-7 shadow-xl lg:p-9"
        >
          {/* Decorative soft ambient orbs */}
          <div className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full bg-white/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-white/10 blur-3xl" />

          <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/15 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                {remoteHostUrl
                  ? 'Connected to Teammate Host'
                  : tunnelLive
                    ? 'Public Internet Tunnel Live'
                    : 'Local Engine Ready · Zero-Latency'}
              </div>
              <h1
                className={`text-2xl font-bold tracking-tight lg:text-3xl ${
                  heroTextLight ? 'text-white' : 'text-[var(--ws-text)]'
                }`}
              >
                {greeting()}, {user.name}
              </h1>
              <p
                className={`max-w-xl text-sm leading-relaxed ${
                  heroTextLight ? 'text-white/85' : 'text-[var(--ws-text-secondary)]'
                }`}
              >
                Your multiplayer human + AI coding headquarters. Jump into any channel, summon{' '}
                <span className="font-semibold">@gemini</span>, <span className="font-semibold">@claude</span>,{' '}
                <span className="font-semibold">@chatgpt</span>, or flip into the embedded code editor in one click.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                onClick={onNewChat}
                className="flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-slate-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-white/95"
              >
                <MessageSquarePlus className="h-4 w-4" />
                New Channel
              </button>
              <button
                onClick={onJoinChat}
                className="flex items-center gap-2 rounded-full border border-white/30 bg-black/20 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/30"
              >
                <LogIn className="h-4 w-4" />
                Join Teammate
              </button>
              <button
                onClick={onOpenThemeStudio}
                className="flex items-center gap-2 rounded-full border border-white/30 bg-black/20 px-4 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/30"
              >
                <Palette className="h-4 w-4" />
                Themes
              </button>
            </div>
          </div>
        </section>

        {/* 4 Bento KPI Cards */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="ws-bento rounded-3xl border p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ws-text-muted)]">Active Channels</span>
              <span
                style={{ background: CARD_GRADIENTS[0] }}
                className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md"
              >
                <MessagesSquare className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-bold tracking-tight text-[var(--ws-text)]">
              {chats.length}
            </div>
            <div className="mt-1 text-xs text-[var(--ws-text-muted)]">
              {linkedRepos} linked {linkedRepos === 1 ? 'codebase' : 'codebases'}
            </div>
          </div>

          <div className="ws-bento rounded-3xl border p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ws-text-muted)]">AI Agents Ready</span>
              <span
                style={{ background: CARD_GRADIENTS[1] }}
                className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md"
              >
                <Sparkles className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-bold tracking-tight text-[var(--ws-text)]">
              {readyModels.length}
            </div>
            <div className="mt-1 text-xs text-[var(--ws-text-muted)]">
              of {models.length} providers available
            </div>
          </div>

          <div className="ws-bento rounded-3xl border p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ws-text-muted)]">Teammates Online</span>
              <span
                style={{ background: CARD_GRADIENTS[2] }}
                className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md"
              >
                <Users className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 text-3xl font-bold tracking-tight text-[var(--ws-text)]">
              {onlineCount}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-500">
              <Radio className="h-3.5 w-3.5" />
              Live WebSocket sync
            </div>
          </div>

          <div className="ws-bento rounded-3xl border p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ws-text-muted)]">Host Network</span>
              <span
                style={{ background: CARD_GRADIENTS[3] }}
                className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-md"
              >
                <Globe className="h-5 w-5" />
              </span>
            </div>
            <div className="mt-3 text-xl font-bold tracking-tight text-[var(--ws-text)]">
              {remoteHostUrl ? 'Remote' : tunnelLive ? 'Public' : 'Local LAN'}
            </div>
            <div className="mt-1 truncate font-mono text-[11px] text-[var(--ws-text-muted)]">
              {remoteHostUrl
                ? remoteHostUrl.replace(/^https?:\/\//, '')
                : tunnelLive
                  ? network?.tunnel?.provider || 'localtunnel'
                  : `Port ${network?.port || 4848}`}
            </div>
          </div>
        </section>

        {/* Active Channels Bento Grid */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-[var(--ws-text)]">Your Channels</h2>
              <p className="text-xs text-[var(--ws-text-muted)]">
                Jump straight into a conversation or open its linked repository in the editor.
              </p>
            </div>
            <button
              onClick={onNewChat}
              className="ws-accent-soft flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:brightness-110"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              Create Channel
            </button>
          </div>

          {chats.length === 0 ? (
            <div className="ws-card flex flex-col items-center justify-center rounded-3xl border border-dashed p-12 text-center">
              <div className="ws-accent-soft mb-3 flex h-14 w-14 items-center justify-center rounded-2xl">
                <MessageSquarePlus className="h-7 w-7" />
              </div>
              <h3 className="text-base font-semibold text-[var(--ws-text)]">No channels yet</h3>
              <p className="mt-1 max-w-sm text-xs text-[var(--ws-text-muted)]">
                Create your first team channel or paste a teammate&apos;s Secure Token to collaborate live.
              </p>
              <div className="mt-5 flex gap-2.5">
                <button
                  onClick={onNewChat}
                  className="ws-accent-btn rounded-full px-5 py-2.5 text-xs font-semibold"
                >
                  + New Channel
                </button>
                <button
                  onClick={onJoinChat}
                  className="rounded-full border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-5 py-2.5 text-xs font-semibold text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                >
                  Join Channel
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {chats.map((chat, i) => (
                <div
                  key={chat.id}
                  className="ws-bento group flex flex-col justify-between rounded-3xl border p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          style={{ background: CARD_GRADIENTS[i % CARD_GRADIENTS.length] }}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold uppercase text-white shadow-md"
                        >
                          {chat.name.slice(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-bold text-[var(--ws-text)]">
                            {chat.name}
                          </h3>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--ws-text-muted)]">
                            {chat.department && (
                              <span className="rounded-full bg-[var(--ws-accent-soft)] px-2 py-0.5 font-semibold text-[var(--ws-accent-text)]">
                                {chat.department}
                              </span>
                            )}
                            <span>{shortTime(chat.lastActivityAt)}</span>
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full border border-[var(--ws-border)] px-2.5 py-0.5 font-mono text-[10.5px] text-[var(--ws-text-muted)]">
                        {chat.inviteCode}
                      </span>
                    </div>

                    <p className="mt-3.5 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-[var(--ws-text-secondary)]">
                      {chat.lastMessagePreview || 'Ready for messages and AI collaboration.'}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[var(--ws-text-muted)]">
                      <span className="flex items-center gap-1 rounded-full bg-[var(--ws-bg-hover)] px-2.5 py-0.5">
                        <Users className="h-3 w-3" />
                        {chat.members.length}
                      </span>
                      {chat.aiModels.length > 0 && (
                        <span className="ws-accent-soft flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium">
                          <Sparkles className="h-3 w-3" />
                          {chat.aiModels.length} AI
                        </span>
                      )}
                      {chat.folderPath && (
                        <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-500">
                          <FolderGit2 className="h-3 w-3" />
                          Repo linked
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[var(--ws-border)] pt-3.5">
                    <button
                      onClick={() => onOpenChat(chat.id)}
                      className="ws-accent-btn flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold"
                    >
                      Open Chat
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onOpenChatCode(chat.id)}
                      title="Jump straight to Code Editor"
                      className="flex items-center gap-1.5 rounded-full border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--ws-text)] transition hover:bg-[var(--ws-bg-hover)]"
                    >
                      <Code2 className="h-3.5 w-3.5 text-emerald-500" />
                      Code
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* AI Fleet Overview Strip */}
        <section className="ws-card rounded-3xl border p-5">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--ws-text)]">AI Model &amp; CLI Fleet</h2>
              <p className="text-xs text-[var(--ws-text-muted)]">
                Bring any ready model into a channel and summon it with <code className="font-mono">@mention</code>.
              </p>
            </div>
            <button
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 rounded-full border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-3.5 py-1.5 text-xs font-semibold text-[var(--ws-text)] transition hover:bg-[var(--ws-bg-hover)]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
              Configure API Keys
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {models.map((m) => (
              <div
                key={m.id}
                className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs ${
                  m.ready
                    ? 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] text-[var(--ws-text)]'
                    : 'border-[var(--ws-border)] bg-[var(--ws-bg-hover)] text-[var(--ws-text-muted)] opacity-70'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    m.ready ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-zinc-500'
                  }`}
                />
                {m.provider === 'cli' ? (
                  <Terminal className="h-3.5 w-3.5" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                )}
                <span className="font-semibold">{m.label}</span>
                <span className="font-mono text-[11px] opacity-75">{m.mention}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
};
