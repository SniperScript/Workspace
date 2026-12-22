import React, { useState } from 'react';
import { Building2, FolderOpen, Globe, KeyRound, Sparkles, Terminal, X } from 'lucide-react';
import { parseInviteInput } from '../api';
import type { AiModel, Chat, SettingsData } from '../types';

const DEPARTMENTS = [
  'Engineering',
  'Backend',
  'Frontend',
  'DevOps',
  'QA & Security',
  'Incident',
  'General',
];

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title,
  onClose,
  children,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    onMouseDown={onClose}
  >
    <div
      onMouseDown={(e) => e.stopPropagation()}
      className="ws-elevated w-full max-w-lg rounded-3xl border shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--ws-border)] px-6 py-4">
        <h3 className="text-base font-semibold text-[var(--ws-text)]">{title}</h3>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="p-6">{children}</div>
    </div>
  </div>
);

export const NewChatModal: React.FC<{
  onCreate: (payload: { name: string; folderPath?: string; department?: string }) => Promise<void>;
  onClose: () => void;
}> = ({ onCreate, onClose }) => {
  const isDesktop = Boolean(window.workspaceDesktop?.isDesktop);
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [folderPath, setFolderPath] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreate({
      name: name.trim(),
      department,
      folderPath: folderPath.trim() || undefined,
    });
    onClose();
  };

  return (
    <Modal title="New Team Channel" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block font-semibold text-[var(--ws-text-secondary)]">
              Channel Name
            </label>
            <input
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. auth-service, release-v2, incident-402"
              className="ws-input w-full rounded-xl border px-3.5 py-2.5 text-sm focus:border-[var(--ws-accent-hover)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1 font-semibold text-[var(--ws-text-secondary)]">
              <Building2 className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
              Department
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="ws-input w-full rounded-xl border px-2.5 py-2.5 text-xs focus:border-[var(--ws-accent-hover)] focus:outline-none"
            >
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block font-semibold text-[var(--ws-text-secondary)]">
            Codebase Folder{' '}
            <span className="font-normal text-[var(--ws-text-muted)]">(optional — link now or later)</span>
          </label>
          <div className="flex gap-2">
            <input
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              placeholder="/path/to/repository"
              className="ws-input flex-1 rounded-xl border px-3 py-2 font-mono text-xs focus:border-[var(--ws-accent-hover)] focus:outline-none"
            />
            {isDesktop && (
              <button
                type="button"
                onClick={async () => {
                  const picked = await window.workspaceDesktop?.pickFolder();
                  if (picked) setFolderPath(picked);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Browse
              </button>
            )}
          </div>
        </div>

        <p className="text-xs text-[var(--ws-text-muted)]">
          Channels start human-only. Click <strong className="text-[var(--ws-text)]">Add AI</strong> anytime later to bring in Gemini, ChatGPT, Claude, DeepSeek, or CLI agents.
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 font-medium text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="ws-accent-btn rounded-xl px-5 py-2 font-semibold shadow-sm"
          >
            Create Channel
          </button>
        </div>
      </form>
    </Modal>
  );
};

export const JoinChatModal: React.FC<{
  currentHostUrl: string;
  onJoin: (payload: { hostUrl: string; inviteCode: string; joinSecret: string }) => Promise<void>;
  onClose: () => void;
}> = ({ currentHostUrl, onJoin, onClose }) => {
  const [pasteBox, setPasteBox] = useState('');
  const [hostUrl, setHostUrl] = useState(currentHostUrl);
  const [code, setCode] = useState('');
  const [joinSecret, setJoinSecret] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  const handleSmartPaste = (value: string) => {
    setPasteBox(value);
    const parsed = parseInviteInput(value);
    if (parsed.hostUrl) setHostUrl(parsed.hostUrl);
    if (parsed.inviteCode) setCode(parsed.inviteCode);
    if (parsed.joinSecret) setJoinSecret(parsed.joinSecret);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;
    setJoining(true);
    setError('');
    try {
      await onJoin({ hostUrl: hostUrl.trim(), inviteCode: cleanCode, joinSecret });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setJoining(false);
    }
  };

  return (
    <Modal title="Join a Teammate's Channel" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="mb-1.5 block font-semibold text-[var(--ws-text-secondary)]">
            Paste Secure Token or Invite Link{' '}
            <span className="font-normal text-[var(--ws-text-muted)]">(auto-fills Host &amp; Code)</span>
          </label>
          <input
            autoFocus
            value={pasteBox}
            onChange={(e) => handleSmartPaste(e.target.value)}
            placeholder="ws1:... or https://xxxx.loca.lt/?join=XSN2MV"
            className="ws-input w-full rounded-xl border px-3.5 py-2.5 font-mono text-xs focus:border-[var(--ws-accent-hover)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 flex items-center gap-1 font-semibold text-[var(--ws-text-secondary)]">
              <Globe className="h-3.5 w-3.5 text-emerald-500" />
              Host Address (URL)
            </label>
            <input
              value={hostUrl}
              onChange={(e) => setHostUrl(e.target.value)}
              placeholder="https://xxxx.loca.lt or http://192.168.x.x:4848"
              className="ws-input w-full rounded-xl border px-3 py-2 font-mono text-xs focus:border-[var(--ws-accent-hover)] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-semibold text-[var(--ws-text-secondary)]">
              Invite Code
            </label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="XSN2MV"
              className="ws-input w-full rounded-xl border px-3 py-2 font-mono text-sm tracking-widest focus:border-[var(--ws-accent-hover)] focus:outline-none"
            />
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[var(--ws-text-muted)]">
          On different Wi-Fi networks? Ask the host to open{' '}
          <strong className="text-[var(--ws-text)]">Invite &amp; Info</strong> → click{' '}
          <strong className="text-[var(--ws-text)]">Go Public</strong> →{' '}
          <strong className="text-[var(--ws-text)]">Copy Secure Token</strong>.
        </p>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-400">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 font-medium text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={joining || !code.trim()}
            className="rounded-xl bg-emerald-500 px-5 py-2 font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
          >
            {joining ? 'Connecting...' : 'Join Channel'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

function providerAccent(provider: AiModel['provider']): string {
  switch (provider) {
    case 'gemini':
      return 'text-violet-500';
    case 'chatgpt':
      return 'text-emerald-500';
    case 'claude':
      return 'text-amber-500';
    case 'deepseek':
      return 'text-sky-500';
    case 'cli':
      return 'text-rose-500';
    default:
      return 'text-[var(--ws-text-secondary)]';
  }
}

export const AddAiModal: React.FC<{
  chat: Chat;
  models: AiModel[];
  onAddAi: (modelId: string, readHistoryAndAct: boolean) => Promise<void>;
  onOpenSettings: () => void;
  onClose: () => void;
}> = ({ chat, models, onAddAi, onOpenSettings, onClose }) => {
  const [readHistoryAndAct, setReadHistoryAndAct] = useState(chat.messageCount > 0);
  const [addingId, setAddingId] = useState<string | null>(null);

  return (
    <Modal title={`Add AI Models & CLI Agents to "${chat.name}"`} onClose={onClose}>
      <div className="code-scroll max-h-[72vh] space-y-4 overflow-y-auto pr-1 text-xs">
        {chat.messageCount > 0 && (
          <label className="ws-accent-soft flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[var(--ws-border-strong)] p-3.5">
            <input
              type="checkbox"
              checked={readHistoryAndAct}
              onChange={(e) => setReadHistoryAndAct(e.target.checked)}
              className="mt-0.5 accent-violet-500"
            />
            <div>
              <div className="font-semibold text-[var(--ws-text)]">
                Read entire chat history ({chat.messageCount}{' '}
                {chat.messageCount === 1 ? 'message' : 'messages'}) &amp; act now
              </div>
              <p className="mt-0.5 text-[11.5px] text-[var(--ws-text-secondary)]">
                Ingests the full discussion from Message #1 without repeating already-completed tasks. Afterward, it answers only when called with <code>@mention</code>.
              </p>
            </div>
          </label>
        )}

        <div className="space-y-2">
          {models.map((m) => {
            const alreadyIn = chat.aiModels.some((x) => x.id === m.id);
            const isCli = m.provider === 'cli';
            return (
              <div
                key={m.id}
                className="ws-card flex items-center justify-between gap-3 rounded-2xl border p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--ws-text)]">
                    {isCli ? (
                      <Terminal className={`h-4 w-4 shrink-0 ${providerAccent(m.provider)}`} />
                    ) : (
                      <Sparkles className={`h-4 w-4 shrink-0 ${providerAccent(m.provider)}`} />
                    )}
                    <span className="truncate">{m.label}</span>
                    <code className="rounded-md bg-[var(--ws-bg-hover)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--ws-text-secondary)]">
                      {m.mention}
                    </code>
                  </div>
                  <div className="mt-0.5 truncate text-[11.5px] text-[var(--ws-text-muted)]">
                    {m.note}
                  </div>
                </div>

                {alreadyIn ? (
                  <span className="shrink-0 rounded-xl bg-[var(--ws-bg-hover)] px-3 py-1.5 text-xs font-medium text-[var(--ws-text-muted)]">
                    Added
                  </span>
                ) : m.ready ? (
                  <button
                    disabled={addingId === m.id}
                    onClick={async () => {
                      setAddingId(m.id);
                      try {
                        await onAddAi(m.id, readHistoryAndAct);
                        onClose();
                      } finally {
                        setAddingId(null);
                      }
                    }}
                    className="ws-accent-btn shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    Add
                  </button>
                ) : isCli ? (
                  <span className="shrink-0 rounded-xl bg-[var(--ws-bg-hover)] px-2.5 py-1.5 text-[11px] text-[var(--ws-text-muted)]">
                    CLI Not Found
                  </span>
                ) : (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="shrink-0 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-500 hover:bg-amber-500/20"
                  >
                    Set API Key
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};

export const SettingsModal: React.FC<{
  settings: SettingsData;
  onSave: (payload: {
    geminiApiKey?: string;
    chatgptApiKey?: string;
    claudeApiKey?: string;
    deepseekApiKey?: string;
    ollamaUrl?: string;
    openaiBaseUrl?: string;
    openaiApiKey?: string;
    openaiModel?: string;
  }) => Promise<void>;
  onClose: () => void;
}> = ({ settings, onSave, onClose }) => {
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [chatgptApiKey, setChatgptApiKey] = useState('');
  const [claudeApiKey, setClaudeApiKey] = useState('');
  const [deepseekApiKey, setDeepseekApiKey] = useState('');
  const [ollamaUrl, setOllamaUrl] = useState(settings.ollamaUrl);
  const [openaiBaseUrl, setOpenaiBaseUrl] = useState(settings.openaiBaseUrl);
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [openaiModel, setOpenaiModel] = useState(settings.openaiModel);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        ...(geminiApiKey.trim() ? { geminiApiKey: geminiApiKey.trim() } : {}),
        ...(chatgptApiKey.trim() ? { chatgptApiKey: chatgptApiKey.trim() } : {}),
        ...(claudeApiKey.trim() ? { claudeApiKey: claudeApiKey.trim() } : {}),
        ...(deepseekApiKey.trim() ? { deepseekApiKey: deepseekApiKey.trim() } : {}),
        ollamaUrl: ollamaUrl.trim(),
        openaiBaseUrl: openaiBaseUrl.trim(),
        ...(openaiApiKey.trim() ? { openaiApiKey: openaiApiKey.trim() } : {}),
        openaiModel: openaiModel.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="AI Providers & API Keys" onClose={onClose}>
      <form onSubmit={handleSubmit} className="code-scroll max-h-[72vh] space-y-3.5 overflow-y-auto pr-1 text-xs">
        <div>
          <label className="mb-1 flex items-center justify-between font-semibold text-[var(--ws-text-secondary)]">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-violet-500" />
              Google Gemini (@gemini, @gemini-pro)
            </span>
            <span className={settings.geminiConfigured ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'}>
              {settings.geminiConfigured ? `Saved (${settings.geminiApiKeyMasked})` : 'Not set'}
            </span>
          </label>
          <input
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="AIza... (Google AI Studio key)"
            className="ws-input w-full rounded-xl border px-3 py-2 focus:border-[var(--ws-accent-hover)] focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between font-semibold text-[var(--ws-text-secondary)]">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-emerald-500" />
              OpenAI ChatGPT (@chatgpt, @chatgpt-mini)
            </span>
            <span className={settings.chatgptConfigured ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'}>
              {settings.chatgptConfigured ? `Saved (${settings.chatgptApiKeyMasked})` : 'Not set'}
            </span>
          </label>
          <input
            type="password"
            value={chatgptApiKey}
            onChange={(e) => setChatgptApiKey(e.target.value)}
            placeholder="sk-... (OpenAI API key)"
            className="ws-input w-full rounded-xl border px-3 py-2 focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between font-semibold text-[var(--ws-text-secondary)]">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-amber-500" />
              Anthropic Claude (@claude, @claude-haiku)
            </span>
            <span className={settings.claudeConfigured ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'}>
              {settings.claudeConfigured ? `Saved (${settings.claudeApiKeyMasked})` : 'Not set'}
            </span>
          </label>
          <input
            type="password"
            value={claudeApiKey}
            onChange={(e) => setClaudeApiKey(e.target.value)}
            placeholder="sk-ant-... (Anthropic API key)"
            className="ws-input w-full rounded-xl border px-3 py-2 focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between font-semibold text-[var(--ws-text-secondary)]">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-sky-500" />
              DeepSeek V3 &amp; R1 (@deepseek, @deepseek-r1)
            </span>
            <span className={settings.deepseekConfigured ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'}>
              {settings.deepseekConfigured ? `Saved (${settings.deepseekApiKeyMasked})` : 'Not set'}
            </span>
          </label>
          <input
            type="password"
            value={deepseekApiKey}
            onChange={(e) => setDeepseekApiKey(e.target.value)}
            placeholder="sk-... (DeepSeek platform API key)"
            className="ws-input w-full rounded-xl border px-3 py-2 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block font-semibold text-[var(--ws-text-secondary)]">
            Local Ollama URL{' '}
            <span className="font-normal text-[var(--ws-text-muted)]">(auto-detects local air-gapped models)</span>
          </label>
          <input
            value={ollamaUrl}
            onChange={(e) => setOllamaUrl(e.target.value)}
            className="ws-input w-full rounded-xl border px-3 py-2 focus:border-[var(--ws-accent-hover)] focus:outline-none"
          />
        </div>

        <div className="space-y-2 border-t border-[var(--ws-border)] pt-3">
          <div className="text-[11.5px] font-semibold text-[var(--ws-text-secondary)]">
            Custom OpenAI-Compatible Endpoint (LM Studio, vLLM, OpenRouter, Groq)
          </div>
          <input
            value={openaiBaseUrl}
            onChange={(e) => setOpenaiBaseUrl(e.target.value)}
            placeholder="Base URL (e.g. http://127.0.0.1:1234/v1)"
            className="ws-input w-full rounded-xl border px-3 py-2 focus:border-[var(--ws-accent-hover)] focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={openaiModel}
              onChange={(e) => setOpenaiModel(e.target.value)}
              placeholder="Model name"
              className="ws-input rounded-xl border px-3 py-2 focus:border-[var(--ws-accent-hover)] focus:outline-none"
            />
            <input
              type="password"
              value={openaiApiKey}
              onChange={(e) => setOpenaiApiKey(e.target.value)}
              placeholder="API key (optional)"
              className="ws-input rounded-xl border px-3 py-2 focus:border-[var(--ws-accent-hover)] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2 font-medium text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="ws-accent-btn rounded-xl px-5 py-2 font-semibold shadow-sm disabled:opacity-50"
          >
            Save Providers
          </button>
        </div>
      </form>
    </Modal>
  );
};
