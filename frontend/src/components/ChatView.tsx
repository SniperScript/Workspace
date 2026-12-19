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
    <div className="space-y-2 text-[13.5px] leading-relaxed break-words text-zinc-200">
      {parts.map((part, i) => {
        if (part.startsWith('```') && part.endsWith('```')) {
          const inner = part.slice(3, -3);
          const nl = inner.indexOf('\n');
          const lang = nl >= 0 ? inner.slice(0, nl).trim() : '';
          const code = nl >= 0 ? inner.slice(nl + 1) : inner;
          return (
            <div key={i} className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#030406]">
              {lang && (
                <div className="border-b border-white/[0.05] px-3 py-1 font-mono text-[10px] uppercase text-zinc-500">
                  {lang}
                </div>
              )}
              <pre className="code-scroll max-h-80 overflow-auto p-3 font-mono text-xs leading-5 text-zinc-200">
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
                        <strong key={tIdx} className="font-semibold text-white">
                          {tok.slice(2, -2)}
                        </strong>
                      );
                    }
                    if (tok.startsWith('`') && tok.endsWith('`')) {
                      return (
                        <code
                          key={tIdx}
                          className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[12px] text-violet-200"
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
    <main className="flex h-full min-w-0 flex-1 flex-col bg-[#050608]">
      {/* Simple, Calm Header */}
      <header className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-[#07080B] px-5 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h2 className="truncate text-[15px] font-semibold text-white">{chat.name}</h2>
            <button
              onClick={copyCode}
              title="Copy Invite Code to share with friends"
              className="flex shrink-0 items-center gap-1 rounded-md bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-400 transition hover:bg-white/[0.1] hover:text-zinc-200"
            >
              {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {chat.inviteCode}
            </button>
          </div>
          <p className="mt-0.5 truncate text-[11.5px] text-zinc-500">
            {memberNames}
            {chat.aiModels.length > 0 && (
              <span className="text-violet-400">
                {' '}
                · {chat.aiModels.map((m) => m.label).join(', ')}
              </span>
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            onClick={onOpenAddAi}
            className="flex items-center gap-1.5 rounded-xl bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-200 ring-1 ring-violet-500/35 transition hover:bg-violet-600/30"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {chat.aiModels.length > 0 ? 'AI' : 'Add AI'}
          </button>

          <button
            onClick={() => onOpenPanelTab('code')}
            title="Open Live Code Explorer & Editor"
            className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium ring-1 transition ${
              panelOpen && activePanelTab === 'code'
                ? 'bg-emerald-500/20 text-emerald-200 ring-emerald-500/40'
                : 'bg-white/[0.04] text-zinc-300 ring-white/[0.07] hover:bg-white/[0.09] hover:text-white'
            }`}
          >
            <Code2 className={`h-3.5 w-3.5 ${chat.folderPath ? 'text-emerald-400' : 'text-zinc-400'}`} />
            Code
          </button>

          <button
            onClick={() => onOpenPanelTab('info')}
            title="Invite Friends, Changes & Chat Details"
            className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium ring-1 transition ${
              panelOpen && activePanelTab !== 'code'
                ? 'bg-white/[0.12] text-white ring-white/[0.18]'
                : 'bg-white/[0.04] text-zinc-400 ring-white/[0.07] hover:text-zinc-100'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-5">
        <div className="mx-auto max-w-3xl space-y-3.5">
          {messages.length === 0 && (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-zinc-300">Start chatting in {chat.name}</p>
              <p className="mt-1.5 text-xs text-zinc-500">
                Share code <code className="rounded bg-white/[0.07] px-1.5 py-0.5 text-zinc-300">{chat.inviteCode}</code> with teammates to talk together.
                Whenever you&apos;re ready, click <strong className="text-violet-300">Add AI</strong> and it will read the entire conversation and build what you discussed.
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
                  <div className="rounded-full bg-white/[0.04] px-3.5 py-1 text-[11.5px] text-zinc-400">
                    <RichText text={msg.content} />
                  </div>
                </div>
              );
            }

            if (isAi) {
              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-600/20 ring-1 ring-violet-500/35">
                    <Bot className="h-4 w-4 text-violet-300" />
                  </div>
                  <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-white/[0.07] bg-[#0C0E14] px-4 py-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-violet-300">{msg.senderName}</span>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-zinc-600">{formatTime(msg.createdAt)}</span>
                        <button
                          onClick={() => setReplyTo(msg)}
                          className="text-zinc-600 transition hover:text-zinc-300"
                        >
                          <Reply className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {msg.toolEvents && msg.toolEvents.length > 0 && (
                      <div className="mb-2.5 rounded-xl border border-white/[0.06] bg-[#06070A]">
                        <button
                          onClick={() =>
                            setExpandedSteps((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                          }
                          className="flex w-full items-center justify-between px-3 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-200"
                        >
                          <span className="flex items-center gap-1.5">
                            <Wrench className="h-3 w-3 text-violet-400" />
                            Used {msg.toolEvents.length} tool{msg.toolEvents.length > 1 ? 's' : ''}
                          </span>
                          {stepsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        </button>
                        {stepsOpen && (
                          <div className="space-y-1.5 border-t border-white/[0.06] p-2.5 text-[11px]">
                            {msg.toolEvents.map((ev, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2.5 py-1.5"
                              >
                                <span className={`font-mono ${ev.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {ev.tool}
                                </span>
                                {ev.artifactId && (
                                  <button
                                    onClick={() => onOpenArtifact(ev.artifactId!)}
                                    className="rounded bg-violet-500/20 px-2 py-0.5 text-[10px] text-violet-200 hover:bg-violet-500/30"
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

            // Human Bubble (WhatsApp-style)
            return (
              <div key={msg.id} className={`flex items-end gap-2 ${isMe ? 'flex-row-reverse' : ''}`}>
                <div
                  className={`group max-w-[78%] rounded-2xl px-3.5 py-2.5 ${
                    isMe
                      ? 'rounded-br-sm bg-[#0F221C] ring-1 ring-emerald-500/20'
                      : 'rounded-bl-sm bg-[#11131A] ring-1 ring-white/[0.06]'
                  }`}
                >
                  <div className="mb-0.5 flex items-center justify-between gap-4">
                    <span className={`text-[11px] font-semibold ${isMe ? 'text-emerald-300' : 'text-zinc-300'}`}>
                      {msg.senderName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-zinc-500">{formatTime(msg.createdAt)}</span>
                      <button
                        onClick={() => setReplyTo(msg)}
                        className="opacity-0 transition group-hover:opacity-100 text-zinc-500 hover:text-zinc-200"
                      >
                        <Reply className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  {replied && (
                    <div className="mb-1.5 rounded border-l-2 border-emerald-400/50 bg-black/30 px-2 py-1 text-[11px] text-zinc-400">
                      <strong>{replied.senderName}</strong>: {replied.content.slice(0, 75)}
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
                className="rounded-2xl border border-amber-500/30 bg-[#141008] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                    <div className="text-xs text-zinc-200">
                      <strong className="text-amber-200">{appr.modelLabel}</strong> wants to run{' '}
                      <code className="rounded bg-black/40 px-1.5 py-0.5 text-amber-200">{appr.toolName}</code>
                      <span className="text-zinc-400"> (requested by {appr.triggeredByName})</span>
                    </div>
                  </div>
                </div>

                {appr.previewDiff && (
                  <pre className="code-scroll mt-3 max-h-56 overflow-auto rounded-xl bg-[#040507] p-3 font-mono text-xs text-zinc-300">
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
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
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
                        className="flex items-center gap-1.5 rounded-lg bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/15 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                        Deny
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] text-amber-200/80">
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
        <div className="px-5 py-1 text-xs">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            {status.state !== 'idle' ? (
              <span className="flex items-center gap-2 text-violet-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {status.detail || 'AI is working...'}
              </span>
            ) : (
              <span />
            )}
            {typingNames.length > 0 && (
              <span className="text-[11px] text-zinc-500">{typingNames.join(', ')} typing...</span>
            )}
          </div>
        </div>
      )}

      {/* Ultra-Simple Input Bar with Interactive @mention Autocomplete */}
      <form onSubmit={handleSubmit} className="px-4 pb-4 pt-2">
        <div className="relative mx-auto max-w-3xl rounded-2xl border border-white/[0.08] bg-[#0B0D12] px-3 py-2 focus-within:border-white/[0.18]">
          {/* @mention Autocomplete Popup */}
          {mentionSuggestions.length > 0 && (
            <div className="absolute bottom-full left-2 mb-2 w-72 overflow-hidden rounded-xl border border-white/[0.1] bg-[#0E1119] p-1 shadow-2xl">
              <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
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
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                    idx === mentionIdx ? 'bg-violet-600/25 text-white' : 'text-zinc-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="font-medium">{m.label}</span>
                  <span className="font-mono text-[11px] text-violet-300">{m.mention}</span>
                </button>
              ))}
            </div>
          )}

          {replyTo && (
            <div className="mb-2 flex items-center justify-between rounded-lg bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-400">
              <span className="truncate">
                Replying to <strong className="text-zinc-200">{replyTo.senderName}</strong>:{' '}
                {replyTo.content.slice(0, 80)}
              </span>
              <button type="button" onClick={() => setReplyTo(null)} className="text-zinc-500 hover:text-white">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Subtle quick @mention pills only when AI models are in this chat */}
          {chat.aiModels.length > 0 && (
            <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] text-zinc-600">Call AI:</span>
              {chat.aiModels.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => insertMention(m.mention)}
                  className="rounded-md bg-white/[0.04] px-2 py-0.5 font-mono text-[10.5px] text-violet-300 ring-1 ring-white/[0.06] transition hover:bg-violet-600/20 hover:text-white"
                >
                  {m.mention}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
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
                    setMentionIdx((i) => (i - 1 + mentionSuggestions.length) % mentionSuggestions.length);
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
                  ? `Message ${chat.name} (mention ${chat.aiModels.map((m) => m.mention).slice(0, 3).join(', ')} to ask AI)...`
                  : `Message ${chat.name}...`
              }
              className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
            />

            <button
              type="submit"
              disabled={!draft.trim() || sending}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white transition hover:bg-violet-500 disabled:opacity-30"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </div>
      </form>
    </main>
  );
};
