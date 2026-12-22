import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Loader2,
  PanelRight,
  Reply,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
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
  onConsumeExternalDraft: () => void;
  onSendMessage: (payload: {
    content: string;
    replyToId: string | null;
    invokeModelId: string | null;
  }) => Promise<void>;
  onOpenAddAi: () => void;
  onOpenPanelTab: (tab: PanelTab) => void;
  onDecideApproval: (approvalId: string, decision: 'approved' | 'denied') => Promise<void>;
  onTyping: (isTyping: boolean) => void;
  onOpenArtifact: (artifactId: string) => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

const RichText: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 text-[14px] leading-relaxed break-words text-[var(--ws-text)]">
      {parts.map((part, i) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const nl = inner.indexOf('\n');
          const lang = nl >= 0 ? inner.slice(0, nl).trim() : '';
          const code = nl >= 0 ? inner.slice(nl + 1) : inner;
          return (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-bg-sidebar)]"
            >
              {lang && (
                <div className="border-b border-[var(--ws-border)] px-3 py-1 font-mono text-[10.5px] uppercase text-[var(--ws-text-muted)]">
                  {lang}
                </div>
              )}
              <pre className="code-scroll max-h-80 overflow-auto p-3 font-mono text-xs leading-5 text-[var(--ws-text)]">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        return (
          <div key={i} className="space-y-1 whitespace-pre-wrap">
            {part.split('\n').map((line, lIdx) => {
              const tokens = line.split(/(\*\*.*?\*\*|`[^`]+`)/g);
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
                          className="rounded-md bg-[var(--ws-accent-soft)] px-1.5 py-0.5 font-mono text-[12.5px] text-[var(--ws-accent-text)]"
                        >
                          {tok.slice(1, -1)}
                        </code>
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
  onConsumeExternalDraft,
  onSendMessage,
  onOpenAddAi,
  onOpenPanelTab,
  onDecideApproval,
  onTyping,
  onOpenArtifact,
}) => {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [sending, setSending] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [mentionIdx, setMentionIdx] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (externalDraftAppend) {
      setDraft((prev) => (prev ? `${prev} ${externalDraftAppend}` : externalDraftAppend));
      onConsumeExternalDraft();
    }
  }, [externalDraftAppend, onConsumeExternalDraft]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, approvals.length, status.state]);

  // Detect active @mention query at end of draft for autocomplete popup
  const mentionQueryMatch = draft.match(/(?:^|\s)@([a-zA-Z0-9_-]*)$/);
  const mentionSuggestions = mentionQueryMatch
    ? chat.aiModels.filter(
        (m) =>
          m.mention.toLowerCase().includes(`@${mentionQueryMatch[1].toLowerCase()}`) ||
          m.label.toLowerCase().includes(mentionQueryMatch[1].toLowerCase()),
      )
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
    setMentionIdx(0);
    textareaRef.current?.focus();
  };

  const pendingApprovals = approvals.filter((a) => a.status === 'pending');
  const msgById = Object.fromEntries(messages.map((m) => [m.id, m]));
  const memberNames = chat.memberProfiles.map((m) => m.name).join(', ') || user.name;

  const copyCode = async () => {
    await navigator.clipboard.writeText(chat.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      await onSendMessage({
        content: trimmed,
        replyToId: replyTo?.id || null,
        invokeModelId: null, // Strict @mention-only triggering!
      });
      setDraft('');
      setReplyTo(null);
      onTyping(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="ws-island flex h-full min-w-0 flex-1 flex-col overflow-hidden rounded-[26px] border">
      {/* Calm Workbench Header — preserving the exact swift Chat <-> Code toggle */}
      <header className="ws-header flex items-center justify-between gap-3 border-b px-6 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h2 className="truncate text-[16px] font-semibold text-[var(--ws-text)]">{chat.name}</h2>
            <button
              onClick={copyCode}
              title="Copy Invite Code to share with friends"
              className="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--ws-border)] bg-[var(--ws-bg-card)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--ws-text-muted)] transition hover:border-[var(--ws-border-strong)] hover:text-[var(--ws-text)]"
            >
              {copiedCode ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              {chat.inviteCode}
            </button>
          </div>
          <p className="mt-0.5 truncate text-xs text-[var(--ws-text-muted)]">
            {memberNames}
            {chat.aiModels.length > 0 && (
              <span className="font-medium text-[var(--ws-accent-text)]">
                {' '}
                · {chat.aiModels.map((m) => m.label).join(', ')}
              </span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={onOpenAddAi}
            className="ws-accent-soft flex items-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] px-3.5 py-2 text-xs font-semibold transition hover:brightness-110"
          >
            <Sparkles className="h-4 w-4" />
            {chat.aiModels.length > 0 ? 'AI' : 'Add AI'}
          </button>

          <button
            onClick={() => onOpenPanelTab('code')}
            title="Switch between Chat & Live Code Editor (Ctrl+E)"
            className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              panelOpen && activePanelTab === 'code'
                ? 'border-emerald-500/45 bg-emerald-500/20 text-emerald-400'
                : 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]'
            }`}
          >
            <Code2
              className={`h-4 w-4 ${chat.folderPath ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'}`}
            />
            Code
          </button>

          <button
            onClick={() => onOpenPanelTab('info')}
            title="Invite Friends, Changes & Chat Details"
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              panelOpen && activePanelTab !== 'code'
                ? 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] text-[var(--ws-text)]'
                : 'border-[var(--ws-border)] bg-[var(--ws-bg-card)] text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
            }`}
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Messages */}
      <div className="code-scroll flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto max-w-3xl space-y-4">
          {messages.length === 0 && (
            <div className="py-16 text-center">
              <p className="text-base font-semibold text-[var(--ws-text)]">
                Start chatting in {chat.name}
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-[var(--ws-text-muted)]">
                Share code{' '}
                <code className="rounded-md bg-[var(--ws-accent-soft)] px-1.5 py-0.5 font-mono text-[var(--ws-accent-text)]">
                  {chat.inviteCode}
                </code>{' '}
                with teammates to talk together. Whenever you&apos;re ready, click{' '}
                <strong className="text-[var(--ws-accent-text)]">Add AI</strong> and it will read
                the entire conversation and build what you discussed.
              </p>
            </div>
          )}

          {messages.map((msg) => {
            const isMe = msg.senderType === 'human' && msg.senderId === user.id;
            const isAi = msg.senderType === 'ai';
            const isSys = msg.senderType === 'system';
            const replied = msg.replyToId ? msgById[msg.replyToId] : null;
            const stepsOpen = !!expandedSteps[msg.id];

            if (isSys) {
              return (
                <div key={msg.id} className="flex justify-center py-1">
                  <div className="rounded-full border border-[var(--ws-border)] bg-[var(--ws-bg-card)] px-4 py-1 text-xs text-[var(--ws-text-muted)]">
                    <RichText text={msg.content} />
                  </div>
                </div>
              );
            }

            if (isAi) {
              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <div className="ws-accent-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[var(--ws-border-strong)]">
                    <Bot className="h-4 w-4" />
                  </div>
                  <div className="ws-card min-w-0 flex-1 rounded-2xl rounded-tl-sm border px-4 py-3.5 shadow-sm">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ws-accent-text)]">
                        {msg.senderName}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-[var(--ws-text-muted)]">
                          {formatTime(msg.createdAt)}
                        </span>
                        <button
                          onClick={() => setReplyTo(msg)}
                          className="text-[var(--ws-text-muted)] transition hover:text-[var(--ws-text)]"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {msg.toolEvents && msg.toolEvents.length > 0 && (
                      <div className="mb-2.5 rounded-xl border border-[var(--ws-border)] bg-[var(--ws-bg-sidebar)]">
                        <button
                          onClick={() =>
                            setExpandedSteps((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                          }
                          className="flex w-full items-center justify-between px-3 py-2 text-xs text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                        >
                          <span className="flex items-center gap-1.5">
                            <Wrench className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                            Used {msg.toolEvents.length} tool{msg.toolEvents.length > 1 ? 's' : ''}
                          </span>
                          {stepsOpen ? (
                            <ChevronDown className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {stepsOpen && (
                          <div className="space-y-1.5 border-t border-[var(--ws-border)] p-2.5 text-xs">
                            {msg.toolEvents.map((ev, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between rounded-lg bg-[var(--ws-bg-hover)] px-2.5 py-1.5"
                              >
                                <span
                                  className={`font-mono ${ev.ok ? 'text-emerald-500' : 'text-rose-500'}`}
                                >
                                  {ev.tool}
                                </span>
                                {ev.artifactId && (
                                  <button
                                    onClick={() => onOpenArtifact(ev.artifactId!)}
                                    className="ws-accent-soft rounded-md px-2 py-0.5 text-[11px] font-medium hover:brightness-110"
                                  >
                                    View Output
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <RichText text={msg.content} />
                  </div>
                </div>
              );
            }

            // Human Bubble (WhatsApp-style, themed cleanly for dark & light)
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${isMe ? 'flex-row-reverse' : ''}`}
              >
                <div
                  style={{
                    background: isMe ? 'var(--ws-bubble-me)' : 'var(--ws-bubble-peer)',
                    borderColor: isMe ? 'var(--ws-bubble-me-border)' : 'var(--ws-border)',
                  }}
                  className={`group max-w-[80%] rounded-[22px] border px-4 py-3 shadow-sm ${
                    isMe ? 'rounded-br-md' : 'rounded-bl-md'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between gap-4">
                    <span
                      className={`text-xs font-semibold ${
                        isMe ? 'text-emerald-500' : 'text-[var(--ws-text-secondary)]'
                      }`}
                    >
                      {msg.senderName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] text-[var(--ws-text-muted)]">
                        {formatTime(msg.createdAt)}
                      </span>
                      <button
                        onClick={() => setReplyTo(msg)}
                        className="text-[var(--ws-text-muted)] opacity-0 transition hover:text-[var(--ws-text)] group-hover:opacity-100"
                      >
                        <Reply className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  {replied && (
                    <div className="mb-1.5 rounded-lg border-l-2 border-emerald-500/60 bg-[var(--ws-bg-hover)] px-2.5 py-1 text-xs text-[var(--ws-text-muted)]">
                      <strong className="text-[var(--ws-text)]">{replied.senderName}</strong>:{' '}
                      {replied.content.slice(0, 75)}
                    </div>
                  )}
                  <RichText text={msg.content} />
                </div>
              </div>
            );
          })}

          {/* Inline Approval Cards */}
          {pendingApprovals.map((appr) => {
            const canDecide = appr.targetUserId === user.id;
            return (
              <div
                key={appr.id}
                className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
                    <div className="text-xs text-[var(--ws-text)]">
                      <strong className="text-amber-500">{appr.modelLabel}</strong> wants to run{' '}
                      <code className="rounded bg-[var(--ws-bg-card)] px-1.5 py-0.5 font-mono text-amber-500">
                        {appr.toolName}
                      </code>
                      <span className="text-[var(--ws-text-muted)]">
                        {' '}
                        (requested by {appr.triggeredByName})
                      </span>
                    </div>
                  </div>
                </div>

                {appr.previewDiff && (
                  <pre className="code-scroll mt-3 max-h-56 overflow-auto rounded-xl border border-[var(--ws-border)] bg-[var(--ws-bg-sidebar)] p-3 font-mono text-xs text-[var(--ws-text)]">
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
                        className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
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
                        className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Deny
                      </button>
                    </>
                  ) : (
                    <span className="text-xs text-amber-500">
                      Waiting for <strong>{appr.targetName}</strong> to approve...
                    </span>
                  )}
                </div>
              </div>
            );
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Subtle Live Status */}
      {(status.state !== 'idle' || typingNames.length > 0) && (
        <div className="px-5 py-1.5 text-xs">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            {status.state !== 'idle' ? (
              <span className="flex items-center gap-2 font-medium text-[var(--ws-accent-text)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {status.detail || 'AI is working...'}
              </span>
            ) : (
              <span />
            )}
            {typingNames.length > 0 && (
              <span className="text-xs text-[var(--ws-text-muted)]">
                {typingNames.join(', ')} typing...
              </span>
            )}
          </div>
        </div>
      )}

      {/* Pill Composer with Interactive @mention Autocomplete & Circular Gradient Send */}
      <form onSubmit={handleSubmit} className="px-6 pb-5 pt-2">
        <div className="ws-input relative mx-auto max-w-3xl rounded-[28px] border px-4 py-2.5 shadow-md transition focus-within:border-[var(--ws-accent-hover)]">
          {/* @mention Autocomplete Popup */}
          {mentionSuggestions.length > 0 && (
            <div className="ws-elevated absolute bottom-full left-2 mb-2 w-72 overflow-hidden rounded-2xl border p-1.5 shadow-2xl">
              <div className="px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                Mention AI Model
              </div>
              {mentionSuggestions.map((m, idx) => (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMention(m.mention);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                    idx === mentionIdx
                      ? 'bg-[var(--ws-accent-soft)] text-[var(--ws-text)]'
                      : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)]'
                  }`}
                >
                  <span className="font-medium">{m.label}</span>
                  <span className="font-mono text-[11px] text-[var(--ws-accent-text)]">
                    {m.mention}
                  </span>
                </button>
              ))}
            </div>
          )}

          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-xl bg-[var(--ws-bg-hover)] px-3 py-1.5 text-xs text-[var(--ws-text-muted)]">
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

          {/* Subtle quick @mention pills only when AI models are in this chat */}
          {chat.aiModels.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[var(--ws-text-muted)]">Call AI:</span>
              {chat.aiModels.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => insertMention(m.mention)}
                  className="ws-accent-soft rounded-full border border-[var(--ws-border)] px-2.5 py-0.5 font-mono text-[11px] font-medium transition hover:brightness-110"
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
                setMentionIdx(0);
                onTyping(e.target.value.length > 0);
              }}
              onKeyDown={(e) => {
                if (mentionSuggestions.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setMentionIdx((i) => (i + 1) % mentionSuggestions.length);
                    return;
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setMentionIdx(
                      (i) => (i - 1 + mentionSuggestions.length) % mentionSuggestions.length,
                    );
                    return;
                  }
                  if (e.key === 'Tab' || e.key === 'Enter') {
                    e.preventDefault();
                    insertMention(mentionSuggestions[mentionIdx].mention);
                    return;
                  }
                }
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={
                chat.aiModels.length > 0
                  ? `Message ${chat.name} (mention ${chat.aiModels
                      .map((m) => m.mention)
                      .slice(0, 3)
                      .join(', ')} to ask AI)...`
                  : `Message ${chat.name}...`
              }
              className="max-h-36 min-h-[38px] flex-1 resize-none bg-transparent py-1.5 text-sm text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="ws-accent-btn flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-md transition disabled:opacity-30"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </form>
    </main>
  );
};
