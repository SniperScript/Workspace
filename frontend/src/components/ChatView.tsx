import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronRight,
  ChevronDown,
  Code2,
  Copy,
  Hash,
  Loader2,
  MoreHorizontal,
  Pin,
  Plus,
  Reply,
  ShieldAlert,
  Terminal,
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

const SLASH_COMMANDS = [
  { cmd: '/code', desc: 'Toggle code editor split' },
  { cmd: '/terminal', desc: 'Open integrated terminal' },
  { cmd: '/changes', desc: 'Inspect git diffs' },
  { cmd: '/invite', desc: 'Multiplayer & public tunnel' },
  { cmd: '/ai', desc: 'Attach or manage AI models' },
  { cmd: '/theme', desc: 'Switch color scheme' },
  { cmd: '/keys', desc: 'Customize keyboard shortcuts' },
  { cmd: '/overview', desc: 'Return to welcome screen' },
];

const QUICK_REACTIONS = ['👍', '🔥', '✅'];

function shortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

const CodeBlock: React.FC<{ lang: string; code: string; onOpenEditor: () => void }> = ({
  lang,
  code,
  onOpenEditor,
}) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="my-2 overflow-hidden rounded-[6px] border border-[var(--ws-border-strong)] bg-[var(--ws-bg-input)]">
      <div className="flex items-center justify-between border-b border-[var(--ws-border)] px-3 py-1 font-mono text-[11px] text-[var(--ws-text-muted)]">
        <span>{lang || 'text'}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenEditor}
            className="hover:text-[var(--ws-text)]"
          >
            Editor
          </button>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1400);
            }}
            className="flex items-center gap-1 hover:text-[var(--ws-text)]"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="code-scroll max-h-80 overflow-auto p-3 font-mono text-[12px] leading-relaxed text-[var(--ws-text)]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const RichText: React.FC<{ text: string; onOpenEditor: () => void }> = ({ text, onOpenEditor }) => {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-1.5 text-[13px] leading-[1.6] break-words text-[var(--ws-text)]">
      {parts.map((part, i) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const nl = inner.indexOf('\n');
          const lang = nl >= 0 ? inner.slice(0, nl).trim() : '';
          const code = nl >= 0 ? inner.slice(nl + 1) : inner;
          return <CodeBlock key={i} lang={lang} code={code} onOpenEditor={onOpenEditor} />;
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
                          className="rounded-[4px] bg-white/[0.06] px-1.5 py-[1px] font-mono text-[12px] text-[var(--ws-text)]"
                        >
                          {tok.slice(1, -1)}
                        </code>
                      );
                    }
                    if (/^@[a-zA-Z0-9_-]+$/.test(tok)) {
                      return (
                        <span
                          key={tIdx}
                          className="rounded-[4px] bg-[var(--ws-accent-soft)] px-1 py-[1px] font-mono text-[12px] text-[var(--ws-accent-text)]"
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
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [popupIdx, setPopupIdx] = useState(0);
  const [showPins, setShowPins] = useState(false);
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

  const mentionMatch = draft.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
  const mentionSuggestions = mentionMatch
    ? chat.aiModels.filter(
        (m) =>
          m.mention.toLowerCase().includes(`@${mentionMatch[1].toLowerCase()}`) ||
          m.label.toLowerCase().includes(mentionMatch[1].toLowerCase()),
      )
    : [];

  const slashMatch = draft.match(/^\/([a-zA-Z]*)$/);
  const slashSuggestions = slashMatch
    ? SLASH_COMMANDS.filter((s) => s.cmd.startsWith(`/${slashMatch[1].toLowerCase()}`))
    : [];

  const insertMention = (mention: string) => {
    if (mentionMatch) {
      setDraft(
        draft.replace(/(?:^|\s)@[a-zA-Z0-9_-]*$/, (m) => `${m.startsWith(' ') ? ' ' : ''}${mention} `),
      );
    } else {
      setDraft((prev) => (prev ? `${mention} ${prev}` : `${mention} `));
    }
    setPopupIdx(0);
    textareaRef.current?.focus();
  };

  const runSlash = (cmd: string) => {
    setDraft('');
    setPopupIdx(0);
    if (cmd === '/code') onOpenPanelTab('code');
    else if (cmd === '/terminal') onOpenPanelTab('terminal');
    else if (cmd === '/changes') onOpenPanelTab('changes');
    else if (cmd === '/invite') onOpenPanelTab('info');
    else if (cmd === '/ai') onOpenAddAi();
    else if (cmd === '/theme') onOpenThemes();
    else if (cmd === '/keys') onOpenKeybinds();
    else if (cmd === '/overview') onOpenDashboard();
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    if (SLASH_COMMANDS.some((s) => s.cmd === trimmed.toLowerCase())) {
      runSlash(trimmed.toLowerCase());
      return;
    }
    setSending(true);
    try {
      await onSendMessage({ content: trimmed, replyToId: replyTo?.id || null, invokeModelId: null });
      setDraft('');
      setReplyTo(null);
      onTyping(false);
    } finally {
      setSending(false);
    }
  };

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');
  const pinnedMessages = messages.filter((m) => m.pinned);
  const msgById = Object.fromEntries(messages.map((m) => [m.id, m]));

  return (
    <main className="ws-canvas flex h-full min-w-0 flex-1 flex-col">
      {/* Slim Flat VS Code Tab Bar (35px) matching Screenshots 3 & 4 */}
      <header className="ws-header flex h-[35px] shrink-0 items-center justify-between gap-2 border-b px-3 select-none">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-full items-center gap-1.5 border-b-2 border-[var(--ws-accent)] px-1 text-[12.5px] font-medium text-[var(--ws-text)]">
            <Hash className="h-3.5 w-3.5 text-[var(--ws-text-muted)]" />
            <span className="truncate">{chat.name}</span>
          </div>

          <button
            onClick={async () => {
              await navigator.clipboard.writeText(chat.inviteCode);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 1400);
            }}
            title="Copy Invite Code"
            className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {chat.inviteCode}
          </button>

          {pinnedMessages.length > 0 && (
            <button
              onClick={() => setShowPins((v) => !v)}
              className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--ws-accent-text)] hover:bg-[var(--ws-bg-hover)]"
            >
              <Pin className="h-3 w-3" />
              {pinnedMessages.length}
            </button>
          )}
        </div>

        {/* Clean borderless icon & toggle actions (keeps swift Chat <-> Code!) */}
        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={onOpenAddAi}
            title="Attach AI Model"
            className="flex items-center gap-1 rounded px-2 py-1 text-[11.5px] text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{chat.aiModels.length > 0 ? `AI (${chat.aiModels.length})` : 'Add AI'}</span>
          </button>

          <button
            onClick={() => onOpenPanelTab('code')}
            title={`Toggle Code Editor (${keybinds.toggleCode})`}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11.5px] font-medium transition ${
              panelOpen && activePanelTab === 'code'
                ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)]'
                : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Code</span>
          </button>

          <button
            onClick={() => onOpenPanelTab('terminal')}
            title={`Terminal (${keybinds.toggleTerminal})`}
            className={`rounded p-1.5 transition hover:bg-[var(--ws-bg-hover)] ${
              panelOpen && activePanelTab === 'terminal'
                ? 'text-[var(--ws-accent-text)]'
                : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => onOpenPanelTab('info')}
            title="Invite & Room Details"
            className="rounded p-1.5 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Optional compact pinned bar */}
      {showPins && pinnedMessages.length > 0 && (
        <div className="ws-header border-b px-4 py-2 text-[11.5px]">
          <div className="mx-auto max-w-3xl space-y-1">
            {pinnedMessages.map((pm) => (
              <div key={pm.id} className="flex items-center justify-between gap-2 truncate">
                <span className="truncate text-[var(--ws-text-secondary)]">
                  <Pin className="mr-1.5 inline h-3 w-3 text-[var(--ws-accent-text)]" />
                  <strong className="text-[var(--ws-text)]">{pm.senderName}:</strong>{' '}
                  {pm.content.slice(0, 110)}
                </span>
                <button
                  onClick={() => onTogglePin(pm.id)}
                  className="shrink-0 text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                >
                  Unpin
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fluid Borderless Antigravity Conversation Stream */}
      <div className="code-scroll flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto max-w-3xl space-y-5">
          {messages.length === 0 && (
            <div className="py-16 text-center text-[13px] text-[var(--ws-text-muted)]">
              <p className="font-medium text-[var(--ws-text-secondary)]">
                #{chat.name} is ready
              </p>
              <p className="mt-1 text-[12px]">
                Send a message to teammates, click <strong className="text-[var(--ws-text)]">+ Add AI</strong> to bring in Gemini / Claude / ChatGPT, or open <strong className="text-[var(--ws-text)]">Code</strong>.
              </p>
            </div>
          )}

          {messages.map((msg) => {
            const isMe = msg.senderType === 'human' && msg.senderId === user.id;
            const isAi = msg.senderType === 'ai';
            const isSys = msg.senderType === 'system';
            const replied = msg.replyToId ? msgById[msg.replyToId] : null;
            const stepsOpen = expandedSteps[msg.id] ?? prefs.autoExpandToolSteps;
            const reactionEntries = Object.entries(msg.reactions || {}).filter(
              ([, uids]) => uids.length > 0,
            );
            const firstArtifactId = msg.toolEvents?.find((e) => e.artifactId)?.artifactId || null;

            if (isSys) {
              return (
                <div key={msg.id} className="text-center text-[11.5px] text-[var(--ws-text-muted)]">
                  <RichText text={msg.content} onOpenEditor={() => onOpenPanelTab('code')} />
                </div>
              );
            }

            // AI MESSAGE — Borderless Antigravity Flow (matches Screenshot 4!)
            if (isAi) {
              return (
                <article key={msg.id} className="group space-y-2">
                  {/* Top muted collapsible "Worked with N tools >" line */}
                  {msg.toolEvents && msg.toolEvents.length > 0 ? (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSteps((prev) => ({ ...prev, [msg.id]: !stepsOpen }))
                        }
                        className="flex items-center gap-1 text-[12px] text-[var(--ws-text-muted)] transition hover:text-[var(--ws-text-secondary)]"
                      >
                        <span>
                          {msg.senderName} · Worked with {msg.toolEvents.length}{' '}
                          {msg.toolEvents.length === 1 ? 'tool' : 'tools'}
                        </span>
                        {stepsOpen ? (
                          <ChevronDown className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {stepsOpen && (
                        <div className="mt-1.5 space-y-1 border-l border-[var(--ws-border-strong)] pl-3 font-mono text-[11.5px] text-[var(--ws-text-muted)]">
                          {msg.toolEvents.map((ev, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  ev.ok ? 'bg-emerald-400' : 'bg-rose-400'
                                }`}
                              />
                              <span>{ev.tool}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11.5px] text-[var(--ws-text-muted)]">
                      {msg.senderName}
                    </div>
                  )}

                  {/* Direct, borderless readable prose */}
                  <RichText text={msg.content} onOpenEditor={() => onOpenPanelTab('code')} />

                  {/* Antigravity compact change summary bar */}
                  {firstArtifactId && (
                    <div className="flex items-center justify-between rounded-[6px] border border-[var(--ws-border)] bg-[var(--ws-bg-elevated)] px-3 py-1.5 text-[12px]">
                      <span className="text-[var(--ws-text-secondary)]">
                        {msg.toolEvents?.filter((e) => e.artifactId).length || 1} workspace output
                        ready
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenArtifact(firstArtifactId)}
                        className="rounded-[4px] border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-2.5 py-0.5 text-[11.5px] text-[var(--ws-text)] transition hover:border-[var(--ws-text-muted)]"
                      >
                        Review
                      </button>
                    </div>
                  )}

                  {/* Reactions */}
                  {reactionEntries.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {reactionEntries.map(([emoji, uids]) => (
                        <button
                          key={emoji}
                          onClick={() => onToggleReaction(msg.id, emoji)}
                          className={`rounded-full px-2 py-0.5 text-[11px] transition ${
                            uids.includes(user.id)
                              ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-accent-text)]'
                              : 'bg-white/[0.05] text-[var(--ws-text-secondary)] hover:bg-white/[0.09]'
                          }`}
                        >
                          {emoji} {uids.length}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Whisper-quiet Antigravity footer actions */}
                  <div className="flex items-center gap-2.5 pt-0.5 text-[11px] text-[var(--ws-text-muted)]">
                    <button
                      onClick={async () => {
                        await navigator.clipboard.writeText(msg.content);
                        setCopiedMsgId(msg.id);
                        setTimeout(() => setCopiedMsgId(null), 1400);
                      }}
                      title="Copy"
                      className="transition hover:text-[var(--ws-text)]"
                    >
                      {copiedMsgId === msg.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      onClick={() => setReplyTo(msg)}
                      title="Reply"
                      className="transition hover:text-[var(--ws-text)]"
                    >
                      <Reply className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onTogglePin(msg.id)}
                      title={msg.pinned ? 'Unpin' : 'Pin'}
                      className={`transition hover:text-[var(--ws-text)] ${
                        msg.pinned ? 'text-[var(--ws-accent-text)]' : ''
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <span className="opacity-0 transition group-hover:opacity-100">
                      {QUICK_REACTIONS.map((e) => (
                        <button
                          key={e}
                          onClick={() => onToggleReaction(msg.id, e)}
                          className="mr-1 hover:scale-110"
                        >
                          {e}
                        </button>
                      ))}
                    </span>
                    <span className="ml-auto">{shortTime(msg.createdAt)}</span>
                  </div>
                </article>
              );
            }

            // HUMAN MESSAGE — Sleek soft pill bubble (no heavy outer box/border!)
            return (
              <article
                key={msg.id}
                className={`group flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
              >
                {!isMe && (
                  <span className="mb-1 px-1 text-[11px] font-medium text-[var(--ws-text-muted)]">
                    {msg.senderName}
                  </span>
                )}
                <div
                  style={{
                    backgroundColor: isMe ? 'var(--ws-bubble-me)' : 'var(--ws-bubble-peer)',
                  }}
                  className="max-w-[82%] rounded-[10px] px-3.5 py-2.5"
                >
                  {replied && (
                    <div className="mb-1.5 border-l-2 border-[var(--ws-accent)] pl-2 text-[11.5px] text-[var(--ws-text-muted)]">
                      <strong>{replied.senderName}:</strong> {replied.content.slice(0, 75)}
                    </div>
                  )}
                  <RichText text={msg.content} onOpenEditor={() => onOpenPanelTab('code')} />
                </div>

                {reactionEntries.length > 0 && (
                  <div className="mt-1 flex gap-1">
                    {reactionEntries.map(([emoji, uids]) => (
                      <button
                        key={emoji}
                        onClick={() => onToggleReaction(msg.id, emoji)}
                        className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] text-[var(--ws-text-secondary)]"
                      >
                        {emoji} {uids.length}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-0.5 flex items-center gap-2 px-1 text-[10.5px] text-[var(--ws-text-muted)] opacity-0 transition group-hover:opacity-100">
                  {QUICK_REACTIONS.map((e) => (
                    <button key={e} onClick={() => onToggleReaction(msg.id, e)}>
                      {e}
                    </button>
                  ))}
                  <button onClick={() => setReplyTo(msg)} className="hover:text-[var(--ws-text)]">
                    Reply
                  </button>
                  <button onClick={() => onTogglePin(msg.id)} className="hover:text-[var(--ws-text)]">
                    {msg.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <span>{shortTime(msg.createdAt)}</span>
                </div>
              </article>
            );
          })}

          {/* Inline Approval Gate */}
          {pendingApprovals.map((appr) => {
            const canDecide = appr.targetUserId === user.id;
            return (
              <div
                key={appr.id}
                className="rounded-[8px] border border-amber-500/35 bg-amber-500/10 p-3.5 text-[12px]"
              >
                <div className="flex items-center gap-2 text-[var(--ws-text)]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    <strong>{appr.modelLabel}</strong> wants to run{' '}
                    <code className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-amber-300">
                      {appr.toolName}
                    </code>
                  </span>
                </div>
                {appr.previewDiff && (
                  <pre className="code-scroll mt-2.5 max-h-48 overflow-auto rounded bg-black/30 p-2.5 font-mono text-[11px] text-[var(--ws-text)]">
                    {appr.previewDiff}
                  </pre>
                )}
                <div className="mt-2.5 flex items-center gap-2">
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
                        className="ws-accent-btn px-3 py-1 text-[11.5px] font-semibold"
                      >
                        Approve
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
                        className="rounded-[4px] border border-[var(--ws-border-strong)] px-3 py-1 text-[11.5px] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]"
                      >
                        Deny
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-amber-300">
                      Waiting for {appr.targetName} to approve...
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Live status line */}
      {(status.state !== 'idle' || typingNames.length > 0) && (
        <div className="px-5 py-1">
          <div className="mx-auto flex max-w-3xl items-center justify-between text-[11.5px] text-[var(--ws-text-muted)]">
            {status.state !== 'idle' ? (
              <span className="flex items-center gap-1.5 text-[var(--ws-accent-text)]">
                <Loader2 className="h-3 w-3 animate-spin" />
                {status.detail || 'Working...'}
              </span>
            ) : (
              <span />
            )}
            {typingNames.length > 0 && <span>{typingNames.join(', ')} typing...</span>}
          </div>
        </div>
      )}

      {/* Antigravity Unified Sleek Bottom Composer (Screenshot 4!) */}
      <form onSubmit={handleSubmit} className="px-4 pb-3 pt-1">
        <div className="ws-input relative mx-auto max-w-3xl rounded-[10px] border px-3.5 pb-2 pt-2.5 transition-colors focus-within:border-[var(--ws-text-muted)]">
          {/* @Mention autocomplete */}
          {mentionSuggestions.length > 0 && (
            <div className="ws-elevated absolute bottom-full left-1 mb-2 w-64 overflow-hidden rounded-[6px] border p-1 shadow-xl">
              {mentionSuggestions.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMention(m.mention);
                  }}
                  className={`flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[12px] ${
                    idx === popupIdx
                      ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)]'
                      : 'text-[var(--ws-text-secondary)]'
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="font-mono text-[11px] text-[var(--ws-accent-text)]">{m.mention}</span>
                </button>
              ))}
            </div>
          )}

          {/* /Slash autocomplete */}
          {slashSuggestions.length > 0 && mentionSuggestions.length === 0 && (
            <div className="ws-elevated absolute bottom-full left-1 mb-2 w-72 overflow-hidden rounded-[6px] border p-1 shadow-xl">
              {slashSuggestions.map((s, idx) => (
                <button
                  key={s.cmd}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    runSlash(s.cmd);
                  }}
                  className={`flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-[12px] ${
                    idx === popupIdx
                      ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)]'
                      : 'text-[var(--ws-text-secondary)]'
                  }`}
                >
                  <span className="font-mono text-[var(--ws-accent-text)]">{s.cmd}</span>
                  <span className="text-[11px] text-[var(--ws-text-muted)]">{s.desc}</span>
                </button>
              ))}
            </div>
          )}

          {replyTo && (
            <div className="mb-1.5 flex items-center justify-between rounded bg-white/[0.04] px-2.5 py-1 text-[11px] text-[var(--ws-text-muted)]">
              <span className="truncate">
                Replying to <strong className="text-[var(--ws-text)]">{replyTo.senderName}:</strong>{' '}
                {replyTo.content.slice(0, 70)}
              </span>
              <button type="button" onClick={() => setReplyTo(null)}>
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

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
              const list = mentionSuggestions.length > 0 ? mentionSuggestions : slashSuggestions;
              if (list.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setPopupIdx((i) => (i + 1) % list.length);
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setPopupIdx((i) => (i - 1 + list.length) % list.length);
                  return;
                }
                if (e.key === 'Tab' || e.key === 'Enter') {
                  e.preventDefault();
                  if (mentionSuggestions.length > 0) insertMention(mentionSuggestions[popupIdx].mention);
                  else runSlash(slashSuggestions[popupIdx].cmd);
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
            placeholder="Ask anything, @ to mention, / for actions"
            className="max-h-32 min-h-[26px] w-full resize-none bg-transparent text-[13px] text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
          />

          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenAddAi}
                title="Add AI Model"
                className="flex h-6 w-6 items-center justify-center rounded text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              {chat.aiModels.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => insertMention(m.mention)}
                  title={`Mention ${m.mention}`}
                  className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11.5px] text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--ws-accent)]" />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!draft.trim() || sending}
              title={prefs.sendWithEnter ? 'Send (Enter)' : 'Send (Ctrl+Enter)'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--ws-accent)] text-[var(--ws-accent-fg)] transition hover:bg-[var(--ws-accent-hover)] disabled:opacity-25"
            >
              <ArrowUp className="h-3.5 w-3.5 stroke-[2.2]" />
            </button>
          </div>
        </div>
      </form>
    </main>
  );
};
