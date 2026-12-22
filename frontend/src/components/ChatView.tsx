import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  CornerDownRight,
  FolderGit2,
  GitBranch,
  Hash,
  Loader2,
  PanelRight,
  Pin,
  Plus,
  Reply,
  Send,
  ShieldAlert,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';
import { useWorkspaceTheme } from '../themeContext';
import type { Approval, Chat, ChatStatus, Message, UserProfile } from '../types';
import type { PanelTab } from './WorkspacePanel';

interface ChatViewProps {
  user: UserProfile;
  chat: Chat;
  messages: Message[];
  approvals: Approval[];
  status: ChatStatus;
  typingNames: string[];
  panelOpen: boolean;
  activePanelTab: PanelTab;
  externalDraftAppend: string;
  composerFocusTick?: number;
  onConsumeExternalDraft: () => void;
  onSendMessage: (payload: {
    content: string;
    replyToId: string | null;
    invokeModelId: string | null;
  }) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void>;
  onTogglePin: (messageId: string) => Promise<void>;
  onOpenAddAi: () => void;
  onOpenPanelTab: (tab: PanelTab) => void;
  onOpenDashboard: () => void;
  onOpenThemes: () => void;
  onOpenKeybinds: () => void;
  onDecideApproval: (approvalId: string, decision: 'approved' | 'denied') => Promise<void>;
  onTyping: (isTyping: boolean) => void;
  onOpenArtifact: (artifactId: string) => void;
}

const QUICK_REACTIONS = ['👍', '🔥', '🚀', '✅', '👀'];

const SLASH_COMMANDS = [
  { cmd: '/code', desc: 'Toggle live code editor split' },
  { cmd: '/terminal', desc: 'Open integrated codebase terminal' },
  { cmd: '/changes', desc: 'Inspect git status & uncommitted diffs' },
  { cmd: '/invite', desc: 'Open multiplayer invite & public tunnel' },
  { cmd: '/ai', desc: 'Attach or manage AI models in this room' },
  { cmd: '/theme', desc: 'Switch curated color scheme' },
  { cmd: '/keys', desc: 'Customize keyboard shortcuts' },
  { cmd: '/overview', desc: 'Return to Workspace Overview' },
];

function formatTimestamp(iso: string, mode: 'always' | 'relative' | 'hover'): string {
  try {
    if (mode === 'relative') {
      const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
      if (sec < 60) return 'just now';
      if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
      if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
    }
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function providerBadge(senderName: string): { glyph: string; tag: string } {
  const lower = senderName.toLowerCase();
  if (lower.includes('gemini')) return { glyph: 'G', tag: 'Gemini' };
  if (lower.includes('claude code')) return { glyph: '>_', tag: 'Claude CLI' };
  if (lower.includes('antigravity')) return { glyph: '>_', tag: 'AGY CLI' };
  if (lower.includes('claude')) return { glyph: 'C', tag: 'Claude' };
  if (lower.includes('chatgpt') || lower.includes('gpt')) return { glyph: 'O', tag: 'OpenAI' };
  if (lower.includes('deepseek')) return { glyph: 'D', tag: 'DeepSeek' };
  return { glyph: 'AI', tag: 'Agent' };
}

const CodeFenceBlock: React.FC<{
  lang: string;
  code: string;
  onOpenEditor: () => void;
}> = ({ lang, code, onOpenEditor }) => {
  const [copied, setCopied] = useState(false);
  const lineCount = code.replace(/\n$/, '').split('\n').length;

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)]">
      <div className="ws-header flex items-center justify-between border-b px-3 py-1.5 font-mono text-[11px] text-[var(--ws-text-muted)]">
        <div className="flex items-center gap-2">
          <span className="font-semibold uppercase text-[var(--ws-text-secondary)]">
            {lang || 'code'}
          </span>
          <span>· {lineCount} lines</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenEditor}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <Code2 className="h-3 w-3" />
            Editor
          </button>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="code-scroll max-h-96 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-[var(--ws-text)]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const RichText: React.FC<{ text: string; onOpenEditor: () => void }> = ({
  text,
  onOpenEditor,
}) => {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 text-[13.75px] leading-[1.62] break-words text-[var(--ws-text)]">
      {parts.map((part, i) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const nl = inner.indexOf('\n');
          const lang = nl >= 0 ? inner.slice(0, nl).trim() : '';
          const code = nl >= 0 ? inner.slice(nl + 1) : inner;
          return <CodeFenceBlock key={i} lang={lang} code={code} onOpenEditor={onOpenEditor} />;
        }

        return (
          <div key={i} className="space-y-1 whitespace-pre-wrap">
            {part.split('\n').map((line, lIdx) => {
              const tokens = line.split(/(\*\*.*?\*\*|`[^`]+`|@[a-zA-Z0-9_-]+)/g);
              return (
                <div key={lIdx}>
                  {tokens.map((tok, tIdx) => {
                    if (tok.startsWith('**') && tok.endsWith('**')) {
                      return (
                        <strong key={tIdx} className="font-semibold text-[var(--ws-text)]">
                          {tok.slice(2, -2)}
                        </strong>
                      );
                    }
                    if (tok.startsWith('`') && tok.endsWith('`')) {
                      return (
                        <code
                          key={tIdx}
                          className="rounded border border-[var(--ws-border)] bg-[var(--ws-bg-input)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--ws-accent-text)]"
                        >
                          {tok.slice(1, -1)}
                        </code>
                      );
                    }
                    if (/^@[a-zA-Z0-9_-]+$/.test(tok)) {
                      return (
                        <span
                          key={tIdx}
                          className="rounded bg-[var(--ws-accent-soft)] px-1.5 py-0.5 font-mono text-[12px] font-medium text-[var(--ws-accent-text)]"
                        >
                          {tok}
                        </span>
                      );
                    }
                    return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
                  })}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export const ChatView: React.FC<ChatViewProps> = ({
  user,
  chat,
  messages,
  approvals,
  status,
  typingNames,
  panelOpen,
  activePanelTab,
  externalDraftAppend,
  composerFocusTick,
  onConsumeExternalDraft,
  onSendMessage,
  onToggleReaction,
  onTogglePin,
  onOpenAddAi,
  onOpenPanelTab,
  onOpenDashboard,
  onOpenThemes,
  onOpenKeybinds,
  onDecideApproval,
  onTyping,
  onOpenArtifact,
}) => {
  const { prefs, keybinds } = useWorkspaceTheme();
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [sending, setSending] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [showPinsDrawer, setShowPinsDrawer] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [popupIdx, setPopupIdx] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (composerFocusTick) textareaRef.current?.focus();
  }, [composerFocusTick]);

  useEffect(() => {
    if (externalDraftAppend) {
      setDraft((prev) => (prev ? `${prev} ${externalDraftAppend}` : externalDraftAppend));
      onConsumeExternalDraft();
      textareaRef.current?.focus();
    }
  }, [externalDraftAppend, onConsumeExternalDraft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: prefs.reduceMotion ? 'auto' : 'smooth' });
  }, [messages.length, approvals.length, status.state, prefs.reduceMotion]);

  // Autocomplete 1: @mention AI models
  const mentionQueryMatch = draft.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
  const mentionSuggestions = mentionQueryMatch
    ? chat.aiModels.filter(
        (m) =>
          m.mention.toLowerCase().includes(`@${mentionQueryMatch[1].toLowerCase()}`) ||
          m.label.toLowerCase().includes(mentionQueryMatch[1].toLowerCase()),
      )
    : [];

  // Autocomplete 2: /slash workbench commands
  const slashMatch = draft.match(/^\/([a-zA-Z]*)$/);
  const slashSuggestions = slashMatch
    ? SLASH_COMMANDS.filter((s) => s.cmd.startsWith(`/${slashMatch[1].toLowerCase()}`))
    : [];

  const insertMention = (mention: string) => {
    if (mentionQueryMatch) {
      const updated = draft.replace(/(?:^|\s)@[a-zA-Z0-9_-]*$/, (match) => {
        const leading = match.startsWith(' ') ? ' ' : '';
        return `${leading}${mention} `;
      });
      setDraft(updated);
    } else {
      setDraft((prev) => (prev ? `${mention} ${prev}` : `${mention} `));
    }
    setPopupIdx(0);
    textareaRef.current?.focus();
  };

  const executeSlashCommand = (cmd: string) => {
    setDraft('');
    setPopupIdx(0);
    switch (cmd) {
      case '/code':
        onOpenPanelTab('code');
        break;
      case '/terminal':
        onOpenPanelTab('terminal');
        break;
      case '/changes':
        onOpenPanelTab('changes');
        break;
      case '/invite':
        onOpenPanelTab('info');
        break;
      case '/ai':
        onOpenAddAi();
        break;
      case '/theme':
        onOpenThemes();
        break;
      case '/keys':
        onOpenKeybinds();
        break;
      case '/overview':
        onOpenDashboard();
        break;
      default:
        break;
    }
  };

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');
  const pinnedMessages = messages.filter((m) => m.pinned);
  const msgById = Object.fromEntries(messages.map((m) => [m.id, m]));
  const repoBasename = chat.folderPath
    ? chat.folderPath.split(/[\\/]/).filter(Boolean).pop()
    : null;

  const copyInviteCode = async () => {
    await navigator.clipboard.writeText(chat.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    // Direct slash command execution
    const exactSlash = SLASH_COMMANDS.find((s) => s.cmd === trimmed.toLowerCase());
    if (exactSlash) {
      executeSlashCommand(exactSlash.cmd);
      return;
    }

    setSending(true);
    try {
      await onSendMessage({
        content: trimmed,
        replyToId: replyTo?.id || null,
        invokeModelId: null,
      });
      setDraft('');
      setReplyTo(null);
      onTyping(false);
    } finally {
      setSending(false);
    }
  };

  const renderReactionBar = (msg: Message) => {
    const reactions = msg.reactions || {};
    const entries = Object.entries(reactions).filter(([, uids]) => uids.length > 0);
    if (entries.length === 0) return null;
    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {entries.map(([emoji, uids]) => {
          const mine = uids.includes(user.id);
          return (
            <button
              key={emoji}
              type="button"
              onClick={() => onToggleReaction(msg.id, emoji)}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition ${
                mine
                  ? 'border-[var(--ws-accent)] bg-[var(--ws-accent-soft)] text-[var(--ws-text)] font-medium'
                  : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)] text-[var(--ws-text-secondary)] hover:border-[var(--ws-text-muted)]'
              }`}
            >
              <span>{emoji}</span>
              <span className="font-mono text-[10.5px]">{uids.length}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderHoverToolbar = (msg: Message) => (
    <div className="ws-elevated absolute -top-3 right-3 z-10 hidden items-center gap-0.5 border px-1.5 py-0.5 shadow-md group-hover:flex">
      {QUICK_REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => onToggleReaction(msg.id, emoji)}
          className="rounded px-1 py-0.5 text-xs transition hover:bg-[var(--ws-bg-hover)] hover:scale-110"
          title={`React ${emoji}`}
        >
          {emoji}
        </button>
      ))}
      <span className="mx-1 h-3.5 w-px bg-[var(--ws-border)]" />
      <button
        type="button"
        onClick={() => setReplyTo(msg)}
        title="Reply"
        className="rounded p-1 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
      >
        <Reply className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onTogglePin(msg.id)}
        title={msg.pinned ? 'Unpin message' : 'Pin message'}
        className={`rounded p-1 hover:bg-[var(--ws-bg-hover)] ${
          msg.pinned ? 'text-[var(--ws-accent-text)]' : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
        }`}
      >
        <Pin className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(msg.content);
          setCopiedMsgId(msg.id);
          setTimeout(() => setCopiedMsgId((cur) => (cur === msg.id ? null : cur)), 1500);
        }}
        title="Copy text"
        className="rounded p-1 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
      >
        {copiedMsgId === msg.id ? (
          <Check className="h-3.5 w-3.5 text-emerald-500" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </div>
  );

  return (
    <main className="ws-canvas flex h-full min-w-0 flex-1 flex-col">
      {/* Crisp Architectural Header — keeping the exact swift Chat <-> Code toggle */}
      <header className="ws-header flex items-center justify-between gap-3 border-b px-5 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 text-[15px] font-semibold text-[var(--ws-text)]">
              {repoBasename ? (
                <FolderGit2 className="h-4 w-4 text-[var(--ws-accent-text)]" />
              ) : (
                <Hash className="h-4 w-4 text-[var(--ws-text-muted)]" />
              )}
              <span className="truncate">{chat.name}</span>
            </span>

            {chat.department && (
              <span className="rounded border border-[var(--ws-border-strong)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ws-text-secondary)]">
                {chat.department}
              </span>
            )}

            <button
              onClick={copyInviteCode}
              title="Copy room invite code"
              className="flex shrink-0 items-center gap-1 rounded border border-[var(--ws-border)] bg-[var(--ws-bg-input)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--ws-text-muted)] transition hover:border-[var(--ws-border-strong)] hover:text-[var(--ws-text)]"
            >
              {copiedCode ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              {chat.inviteCode}
            </button>

            {pinnedMessages.length > 0 && (
              <button
                onClick={() => setShowPinsDrawer((v) => !v)}
                className="flex items-center gap-1 rounded bg-[var(--ws-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--ws-accent-text)]"
              >
                <Pin className="h-3 w-3" />
                {pinnedMessages.length} pinned
              </button>
            )}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-2 truncate text-[11.5px] text-[var(--ws-text-muted)]">
            <span>{chat.memberProfiles.map((m) => m.name).join(', ') || user.name}</span>
            {repoBasename && (
              <span className="inline-flex items-center gap-1 font-mono">
                · <GitBranch className="h-3 w-3 text-emerald-500" />
                {repoBasename} ({chat.branchName})
              </span>
            )}
            {chat.aiModels.length > 0 && (
              <span className="font-mono text-[var(--ws-accent-text)]">
                · {chat.aiModels.map((m) => m.mention).join(' ')}
              </span>
            )}
          </div>
        </div>

        {/* Swift Action Cluster: Add AI | Code | Terminal | Info */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={onOpenAddAi}
            title="Attach AI models or CLI agents to this room"
            className="flex items-center gap-1.5 rounded-[var(--ws-radius)] border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-3 py-1.5 text-xs font-medium text-[var(--ws-text)] transition hover:border-[var(--ws-accent)]"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
            {chat.aiModels.length > 0 ? `AI (${chat.aiModels.length})` : 'Add AI'}
          </button>

          <button
            onClick={() => onOpenPanelTab('code')}
            title={`Toggle Live Code Editor (${keybinds.toggleCode})`}
            className={`flex items-center gap-1.5 rounded-[var(--ws-radius)] border px-3 py-1.5 text-xs font-semibold transition ${
              panelOpen && activePanelTab === 'code'
                ? 'ws-accent-btn border-transparent'
                : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Code
          </button>

          <button
            onClick={() => onOpenPanelTab('terminal')}
            title={`Toggle Integrated Terminal (${keybinds.toggleTerminal})`}
            className={`hidden items-center gap-1 rounded-[var(--ws-radius)] border px-2.5 py-1.5 text-xs font-medium transition sm:flex ${
              panelOpen && activePanelTab === 'terminal'
                ? 'border-[var(--ws-accent)] bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)]'
                : 'border-[var(--ws-border)] bg-[var(--ws-bg-card)] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => onOpenPanelTab('info')}
            title="Multiplayer Invite, Public Tunnel & Room Info"
            className={`flex items-center gap-1.5 rounded-[var(--ws-radius)] border px-2.5 py-1.5 text-xs font-medium transition ${
              panelOpen && (activePanelTab === 'info' || activePanelTab === 'changes')
                ? 'border-[var(--ws-accent)] bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)]'
                : 'border-[var(--ws-border)] bg-[var(--ws-bg-card)] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Collapsible Pinned Messages Bar */}
      {showPinsDrawer && pinnedMessages.length > 0 && (
        <div className="ws-header border-b px-5 py-2.5 text-xs">
          <div className="mx-auto max-w-3xl space-y-1.5">
            <div className="flex items-center justify-between font-semibold text-[var(--ws-accent-text)]">
              <span className="flex items-center gap-1.5">
                <Pin className="h-3.5 w-3.5" />
                Pinned Decisions &amp; Snippets
              </span>
              <button
                onClick={() => setShowPinsDrawer(false)}
                className="text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            {pinnedMessages.map((pm) => (
              <div
                key={pm.id}
                className="flex items-center justify-between gap-3 rounded border border-[var(--ws-border)] bg-[var(--ws-bg-card)] px-3 py-1.5"
              >
                <div className="min-w-0 truncate">
                  <strong className="text-[var(--ws-text)]">{pm.senderName}:</strong>{' '}
                  <span className="text-[var(--ws-text-secondary)]">{pm.content.slice(0, 120)}</span>
                </div>
                <button
                  onClick={() => onTogglePin(pm.id)}
                  className="shrink-0 text-[11px] text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                >
                  Unpin
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Conversation Stream */}
      <div className="code-scroll flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto max-w-3xl space-y-4">
          {messages.length === 0 ? (
            <div className="ws-card my-10 border p-7">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--ws-accent-text)]">
                Room Initialized · #{chat.name}
              </div>
              <h3 className="ws-heading mt-1 text-base font-semibold text-[var(--ws-text)]">
                Ready for teammates &amp; on-demand AI agents
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ws-text-secondary)]">
                Talk freely with your team — AI models never interrupt uninvited. Whenever you want an agent to read the room history and write or inspect code, attach one via{' '}
                <strong>+ Add AI</strong> and call it with <code className="font-mono">@gemini</code>,{' '}
                <code className="font-mono">@claude</code>, or <code className="font-mono">@chatgpt</code>.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={onOpenAddAi}
                  className="ws-accent-btn px-3.5 py-1.5 font-semibold"
                >
                  + Attach AI Agent
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPanelTab('code')}
                  className="rounded-[var(--ws-radius)] border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-3.5 py-1.5 font-medium text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                >
                  {chat.folderPath ? 'Open Linked Codebase' : 'Link Local Folder'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenPanelTab('info')}
                  className="rounded-[var(--ws-radius)] border border-[var(--ws-border)] px-3.5 py-1.5 text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]"
                >
                  Invite Teammates ({chat.inviteCode})
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-[var(--ws-border)]" />
              <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--ws-text-muted)]">
                {new Date(messages[0].createdAt).toLocaleDateString([], {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
              <div className="h-px flex-1 bg-[var(--ws-border)]" />
            </div>
          )}

          {messages.map((msg) => {
            const isMe = msg.senderType === 'human' && msg.senderId === user.id;
            const isAi = msg.senderType === 'ai';
            const isSys = msg.senderType === 'system';
            const replied = msg.replyToId ? msgById[msg.replyToId] : null;
            const stepsOpen = expandedSteps[msg.id] ?? prefs.autoExpandToolSteps;
            const timeLabel = formatTimestamp(msg.createdAt, prefs.timestampMode);
            const timeVisibility =
              prefs.timestampMode === 'hover' ? 'opacity-0 group-hover:opacity-100' : '';

            if (isSys) {
              return (
                <div key={msg.id} className="flex items-center justify-center py-1">
                  <div className="rounded-md border border-[var(--ws-border)] bg-[var(--ws-bg-card)] px-3 py-1 text-xs text-[var(--ws-text-muted)]">
                    <RichText text={msg.content} onOpenEditor={() => onOpenPanelTab('code')} />
                  </div>
                </div>
              );
            }

            if (isAi) {
              const badge = providerBadge(msg.senderName);
              return (
                <article key={msg.id} className="group relative flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] font-mono text-xs font-bold text-[var(--ws-accent-text)]">
                    {badge.glyph}
                  </div>

                  <div className="ws-card relative min-w-0 flex-1 border border-l-[3px] border-l-[var(--ws-accent)] px-4 py-3.5">
                    {renderHoverToolbar(msg)}

                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[var(--ws-text)]">
                          {msg.senderName}
                        </span>
                        <span className="rounded bg-[var(--ws-accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--ws-accent-text)]">
                          {badge.tag}
                        </span>
                        {msg.pinned && <Pin className="h-3 w-3 text-[var(--ws-accent-text)]" />}
                      </div>
                      <span className={`font-mono text-[10.5px] text-[var(--ws-text-muted)] transition ${timeVisibility}`}>
                        {timeLabel}
                      </span>
                    </div>

                    {/* Structured Vertical Tool Execution Timeline */}
                    {msg.toolEvents && msg.toolEvents.length > 0 && (
                      <div className="mb-3 overflow-hidden rounded-lg border border-[var(--ws-border)] bg-[var(--ws-bg-input)]">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSteps((prev) => ({ ...prev, [msg.id]: !stepsOpen }))
                          }
                          className="flex w-full items-center justify-between px-3 py-1.5 text-xs text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]"
                        >
                          <span className="flex items-center gap-2 font-mono text-[11px]">
                            <Wrench className="h-3 w-3 text-[var(--ws-accent-text)]" />
                            Executed {msg.toolEvents.length}{' '}
                            {msg.toolEvents.length === 1 ? 'workspace action' : 'workspace actions'}
                          </span>
                          {stepsOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {stepsOpen && (
                          <div className="space-y-1 border-t border-[var(--ws-border)] px-3 py-2 font-mono text-[11px]">
                            {msg.toolEvents.map((ev, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between gap-2 py-0.5"
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                      ev.ok ? 'bg-emerald-500' : 'bg-rose-500'
                                    }`}
                                  />
                                  <span className="truncate text-[var(--ws-text)]">{ev.tool}</span>
                                </span>
                                {ev.artifactId && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenArtifact(ev.artifactId!)}
                                    className="shrink-0 rounded border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-2 py-0.5 text-[10px] text-[var(--ws-accent-text)] hover:border-[var(--ws-accent)]"
                                  >
                                    Inspect Diff
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <RichText text={msg.content} onOpenEditor={() => onOpenPanelTab('code')} />
                    {renderReactionBar(msg)}
                  </div>
                </article>
              );
            }

            // HUMAN MESSAGE — Editorial Flat Stream OR Tactile Left/Right Cards
            const isLeaderAuthor = msg.senderId === chat.leaderUserId;

            if (prefs.chatLayout === 'editorial') {
              return (
                <article
                  key={msg.id}
                  className="group relative flex items-start gap-3 rounded-lg px-2 py-1.5 transition hover:bg-[var(--ws-bg-hover)]"
                >
                  {renderHoverToolbar(msg)}
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] font-mono text-xs font-semibold uppercase text-[var(--ws-text)]">
                    {msg.senderName.slice(0, 2)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--ws-text)]">
                        {msg.senderName}
                      </span>
                      {isLeaderAuthor && (
                        <span className="rounded border border-[var(--ws-border)] px-1.5 py-0.2 font-mono text-[9.5px] text-[var(--ws-text-muted)]">
                          host
                        </span>
                      )}
                      {msg.pinned && <Pin className="h-3 w-3 text-[var(--ws-accent-text)]" />}
                      <span className={`font-mono text-[10.5px] text-[var(--ws-text-muted)] transition ${timeVisibility}`}>
                        {timeLabel}
                      </span>
                    </div>
                    {replied && (
                      <div className="mb-1.5 flex items-center gap-1.5 border-l-2 border-[var(--ws-accent)] pl-2.5 text-xs text-[var(--ws-text-muted)]">
                        <CornerDownRight className="h-3 w-3 shrink-0" />
                        <strong className="text-[var(--ws-text-secondary)]">{replied.senderName}:</strong>
                        <span className="truncate">{replied.content.slice(0, 90)}</span>
                      </div>
                    )}
                    <RichText text={msg.content} onOpenEditor={() => onOpenPanelTab('code')} />
                    {renderReactionBar(msg)}
                  </div>
                </article>
              );
            }

            // Default Tactile Message Cards (Left / Right)
            return (
              <article
                key={msg.id}
                className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono text-[11px] font-semibold uppercase ${
                    isMe
                      ? 'border-[var(--ws-bubble-me-border)] bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)]'
                      : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] text-[var(--ws-text-secondary)]'
                  }`}
                >
                  {msg.senderName.slice(0, 2)}
                </div>

                <div
                  style={{
                    backgroundColor: isMe ? 'var(--ws-bubble-me)' : 'var(--ws-bubble-peer)',
                    borderColor: isMe ? 'var(--ws-bubble-me-border)' : 'var(--ws-border-strong)',
                  }}
                  className="group relative max-w-[80%] min-w-[160px] rounded-[var(--ws-radius)] border px-4 py-2.5 shadow-2xs"
                >
                  {renderHoverToolbar(msg)}

                  <div className="mb-1 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--ws-text)]">
                        {msg.senderName}
                      </span>
                      {isLeaderAuthor && (
                        <span className="font-mono text-[9.5px] uppercase text-[var(--ws-text-muted)]">
                          · host
                        </span>
                      )}
                      {msg.pinned && <Pin className="h-3 w-3 text-[var(--ws-accent-text)]" />}
                    </div>
                    <span className={`font-mono text-[10px] text-[var(--ws-text-muted)] transition ${timeVisibility}`}>
                      {timeLabel}
                    </span>
                  </div>

                  {replied && (
                    <div className="mb-2 rounded border-l-2 border-[var(--ws-accent)] bg-black/10 px-2.5 py-1 text-xs text-[var(--ws-text-secondary)]">
                      <strong>{replied.senderName}</strong>: {replied.content.slice(0, 85)}
                    </div>
                  )}

                  <RichText text={msg.content} onOpenEditor={() => onOpenPanelTab('code')} />
                  {renderReactionBar(msg)}
                </div>
              </article>
            );
          })}

          {/* Host Approval Gate Cards */}
          {pendingApprovals.map((appr) => {
            const canDecide = appr.targetUserId === user.id;
            return (
              <div
                key={appr.id}
                className="rounded-[var(--ws-radius)] border border-amber-500/45 bg-amber-500/10 p-4"
              >
                <div className="flex items-center gap-2 text-xs text-[var(--ws-text)]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <strong>{appr.modelLabel}</strong> requested permission to execute{' '}
                    <code className="rounded bg-[var(--ws-bg-input)] px-1.5 py-0.5 font-mono text-amber-500">
                      {appr.toolName}
                    </code>{' '}
                    <span className="text-[var(--ws-text-muted)]">
                      (triggered by {appr.triggeredByName})
                    </span>
                  </div>
                </div>

                {appr.previewDiff && (
                  <pre className="code-scroll mt-3 max-h-56 overflow-auto rounded-lg border border-[var(--ws-border)] bg-[var(--ws-bg-input)] p-3 font-mono text-xs text-[var(--ws-text)]">
                    {appr.previewDiff}
                  </pre>
                )}

                <div className="mt-3 flex items-center gap-2">
                  {canDecide ? (
                    <>
                      <button
                        disabled={decidingId === appr.id}
                        onClick={async () => {
                          setDecidingId(appr.id);
                          try {
                            await onDecideApproval(appr.id, 'approved');
                          } finally {
                            setDecidingId(null);
                          }
                        }}
                        className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve Execution
                      </button>
                      <button
                        disabled={decidingId === appr.id}
                        onClick={async () => {
                          setDecidingId(appr.id);
                          try {
                            await onDecideApproval(appr.id, 'denied');
                          } finally {
                            setDecidingId(null);
                          }
                        }}
                        className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Deny
                      </button>
                    </>
                  ) : (
                    <span className="font-mono text-xs text-amber-500">
                      Awaiting host approval from {appr.targetName}...
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Live Execution / Typing Indicator Strip */}
      {(status.state !== 'idle' || typingNames.length > 0) && (
        <div className="px-5 py-1 text-xs">
          <div className="mx-auto flex max-w-3xl items-center justify-between font-mono text-[11px]">
            {status.state !== 'idle' ? (
              <span className="flex items-center gap-2 text-[var(--ws-accent-text)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {status.detail || 'Agent working...'}
              </span>
            ) : (
              <span />
            )}
            {typingNames.length > 0 && (
              <span className="text-[var(--ws-text-muted)]">
                {typingNames.join(', ')} typing...
              </span>
            )}
          </div>
        </div>
      )}

      {/* Crafted Composer with @mention + /slash Commands */}
      <form onSubmit={handleSubmit} className="px-5 pb-4 pt-1.5">
        <div className="ws-input relative mx-auto max-w-3xl border px-3.5 py-2.5 transition focus-within:border-[var(--ws-accent)]">
          {/* @Mention Popup */}
          {mentionSuggestions.length > 0 && (
            <div className="ws-elevated absolute bottom-full left-2 mb-2 w-72 overflow-hidden border p-1 shadow-xl">
              <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--ws-text-muted)]">
                Invoke Room Agent
              </div>
              {mentionSuggestions.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMention(m.mention);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs ${
                    idx === popupIdx
                      ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)] font-medium'
                      : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]'
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="font-mono text-[11px] text-[var(--ws-accent-text)]">
                    {m.mention}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* /Slash Command Popup */}
          {slashSuggestions.length > 0 && mentionSuggestions.length === 0 && (
            <div className="ws-elevated absolute bottom-full left-2 mb-2 w-80 overflow-hidden border p-1 shadow-xl">
              <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[var(--ws-text-muted)]">
                Slash Commands
              </div>
              {slashSuggestions.map((s, idx) => (
                <button
                  key={s.cmd}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    executeSlashCommand(s.cmd);
                  }}
                  className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs ${
                    idx === popupIdx
                      ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)] font-medium'
                      : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]'
                  }`}
                >
                  <span className="font-mono text-[var(--ws-accent-text)]">{s.cmd}</span>
                  <span className="text-[11px] text-[var(--ws-text-muted)]">{s.desc}</span>
                </button>
              ))}
            </div>
          )}

          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded border-l-2 border-[var(--ws-accent)] bg-[var(--ws-bg-hover)] px-2.5 py-1 text-xs text-[var(--ws-text-muted)]">
              <span className="truncate">
                Replying to <strong className="text-[var(--ws-text)]">{replyTo.senderName}</strong>:{' '}
                {replyTo.content.slice(0, 80)}
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                className="text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {prefs.showQuickMentionBar && chat.aiModels.length > 0 && (
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10.5px] text-[var(--ws-text-muted)]">Invoke:</span>
              {chat.aiModels.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => insertMention(m.mention)}
                  className="rounded border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--ws-accent-text)] transition hover:border-[var(--ws-accent)]"
                >
                  {m.mention}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2.5">
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setPopupIdx(0);
                onTyping(e.target.value.length > 0);
              }}
              onKeyDown={(e) => {
                const activeList =
                  mentionSuggestions.length > 0 ? mentionSuggestions : slashSuggestions;
                if (activeList.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setPopupIdx((i) => (i + 1) % activeList.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setPopupIdx((i) => (i - 1 + activeList.length) % activeList.length);
                    return;
                  }
                  if (e.key === 'Tab' || e.key === 'Enter') {
                    e.preventDefault();
                    if (mentionSuggestions.length > 0) {
                      insertMention(mentionSuggestions[popupIdx].mention);
                    } else {
                      executeSlashCommand(slashSuggestions[popupIdx].cmd);
                    }
                    return;
                  }
                }

                const shouldSend = prefs.sendWithEnter
                  ? e.key === 'Enter' && !e.shiftKey
                  : e.key === 'Enter' && (e.ctrlKey || e.metaKey);

                if (shouldSend) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                chat.aiModels.length > 0
                  ? `Message #${chat.name} — type @ to call AI or / for commands...`
                  : `Message #${chat.name} — type / for commands...`
              }
              className="max-h-36 min-h-[34px] flex-1 resize-none bg-transparent py-1 text-sm text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="ws-accent-btn flex h-8 w-8 shrink-0 items-center justify-center disabled:opacity-30"
              title={prefs.sendWithEnter ? 'Send (Enter)' : 'Send (Ctrl+Enter)'}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-1.5 flex items-center justify-between border-t border-[var(--ws-border)] pt-1.5 font-mono text-[10px] text-[var(--ws-text-muted)]">
            <span>
              <strong className="font-medium text-[var(--ws-text-secondary)]">**bold**</strong> ·{' '}
              <code>`code`</code> · <code>/commands</code>
              {chat.aiModels.length > 0 && ' · @mention'}
            </span>
            <span>
              {prefs.sendWithEnter ? 'Enter to send · Shift+Enter newline' : 'Ctrl+Enter to send'}
            </span>
          </div>
        </div>
      </form>
    </main>
  );
};
