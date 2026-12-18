import React, { useState } from 'react';
import { FolderOpen, Globe, KeyRound, Sparkles, X } from 'lucide-react';
import { parseInviteInput } from '../api';
import type { AiModel, Chat, SettingsData } from '../types';

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({
  title,
  onClose,
  children,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
    <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#0C0E14] shadow-2xl">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <button onClick={onClose} className="rounded-lg p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>
);

export const NewChatModal: React.FC<{
  onCreate: (payload: { name: string; folderPath?: string }) => Promise<void>;
  onClose: () => void;
}> = ({ onCreate, onClose }) => {
  const isDesktop = Boolean(window.workspaceDesktop?.isDesktop);
  const [name, setName] = useState('');
  const [folderPath, setFolderPath] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreate({ name: name.trim(), folderPath: folderPath.trim() || undefined });
    onClose();
  };

  return (
    <Modal title="New Chat" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="mb-1.5 block font-medium text-zinc-300">Chat Name</label>
          <input
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Weekend App, Bug Squash, Alex & Sam"
            className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2.5 text-sm text-white focus:border-violet-500/50 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1.5 block font-medium text-zinc-300">
            Project Folder <span className="text-zinc-500">(optional — link now or later)</span>
          </label>
          <div className="flex gap-2">
            <input
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              placeholder="/path/to/your/project"
              className="flex-1 rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 font-mono text-xs text-zinc-200 focus:border-violet-500/50 focus:outline-none"
            />
            {isDesktop && (
              <button
                type="button"
                onClick={async () => {
                  const picked = await window.workspaceDesktop?.pickFolder();
                  if (picked) setFolderPath(picked);
                }}
                className="flex items-center gap-1 rounded-xl bg-white/[0.08] px-3 py-2 text-zinc-200 hover:bg-white/[0.14]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Browse
              </button>
            )}
          </div>
        </div>

        <p className="text-[11px] text-zinc-500">
          Chats start human-only. You can click <strong>Add AI</strong> anytime later.
        </p>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-3.5 py-2 text-zinc-400 hover:bg-white/[0.05]">
            Cancel
          </button>
          <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-500">
            Create Chat
          </button>
        </div>
      </form>
    </Modal>
  );
};

export const JoinChatModal: React.FC<{
  currentHostUrl: string;
  onJoin: (payload: { hostUrl: string; inviteCode: string }) => Promise<void>;
  onClose: () => void;
}> = ({ currentHostUrl, onJoin, onClose }) => {
  const [pasteBox, setPasteBox] = useState('');
  const [hostUrl, setHostUrl] = useState(currentHostUrl);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  const handleSmartPaste = (value: string) => {
    setPasteBox(value);
    const parsed = parseInviteInput(value);
    if (parsed.hostUrl) setHostUrl(parsed.hostUrl);
    if (parsed.inviteCode) setCode(parsed.inviteCode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;
    setJoining(true);
    setError('');
    try {
      await onJoin({ hostUrl: hostUrl.trim(), inviteCode: cleanCode });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setJoining(false);
    }
  };

  return (
    <Modal title="Join a Friend's Chat" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="mb-1.5 block font-medium text-zinc-300">
            Paste Invite Link <span className="text-zinc-500">(fills Host &amp; Code automatically)</span>
          </label>
          <input
            autoFocus
            value={pasteBox}
            onChange={(e) => handleSmartPaste(e.target.value)}
            placeholder="e.g. https://xxxx.lhr.life/?join=CHW682 or http://192.168.1.10:4848/?join=CHW682"
            className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 font-mono text-xs text-zinc-200 focus:border-violet-500/50 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 flex items-center gap-1 font-medium text-zinc-300">
              <Globe className="h-3 w-3 text-emerald-400" />
              Host Address (URL)
            </label>
            <input
              value={hostUrl}
              onChange={(e) => setHostUrl(e.target.value)}
              placeholder="http://192.168.x.x:4848 or https://..."
              className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 font-mono text-xs text-white focus:border-violet-500/50 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-zinc-300">Invite Code</label>
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="CHW682"
              className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 font-mono text-sm tracking-widest text-white focus:border-violet-500/50 focus:outline-none"
            />
          </div>
        </div>

        <p className="text-[11px] leading-relaxed text-zinc-500">
          Joining from another PC? Enter your friend&apos;s Host URL (from their <strong>Invite &amp; Info</strong> panel). If you&apos;re on different Wi-Fi networks, ask them to click <strong>Go Public</strong> first.
        </p>

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[11px] text-rose-200">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-3.5 py-2 text-zinc-400 hover:bg-white/[0.05]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={joining || !code.trim()}
            className="rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
          >
            {joining ? 'Connecting...' : 'Join Chat'}
          </button>
        </div>
      </form>
    </Modal>
  );
};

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
    <Modal title={`Add AI to "${chat.name}"`} onClose={onClose}>
      <div className="space-y-4 text-xs">
        {chat.messageCount > 0 && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-violet-500/25 bg-violet-500/[0.08] p-3">
            <input
              type="checkbox"
              checked={readHistoryAndAct}
              onChange={(e) => setReadHistoryAndAct(e.target.checked)}
              className="mt-0.5 accent-violet-500"
            />
            <div>
              <div className="font-semibold text-violet-200">
                Read entire chat history ({chat.messageCount}{' '}
                {chat.messageCount === 1 ? 'message' : 'messages'}) &amp; act now
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                The AI will read every message from the beginning of this human chat and execute what you discussed.
              </p>
            </div>
          </label>
        )}

        <div className="space-y-2">
          {models.map((m) => {
            const alreadyIn = chat.aiModels.some((x) => x.id === m.id);
            return (
              <div
                key={m.id}
                className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#07090D] p-3"
              >
                <div>
                  <div className="flex items-center gap-1.5 font-medium text-white">
                    <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                    {m.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-500">{m.note}</div>
                </div>

                {alreadyIn ? (
                  <span className="rounded-lg bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-400">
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
                    className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
                  >
                    Add
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="rounded-lg bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-amber-300 hover:bg-white/[0.14]"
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
    ollamaUrl?: string;
    openaiBaseUrl?: string;
    openaiApiKey?: string;
    openaiModel?: string;
  }) => Promise<void>;
  onClose: () => void;
}> = ({ settings, onSave, onClose }) => {
  const [geminiApiKey, setGeminiApiKey] = useState('');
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
    <Modal title="AI Providers" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className="mb-1 flex items-center justify-between font-medium text-zinc-300">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-violet-400" />
              Google Gemini API Key
            </span>
            <span className={settings.geminiConfigured ? 'text-emerald-400' : 'text-zinc-500'}>
              {settings.geminiConfigured ? `Saved (${settings.geminiApiKeyMasked})` : 'Not configured'}
            </span>
          </label>
          <input
            type="password"
            value={geminiApiKey}
            onChange={(e) => setGeminiApiKey(e.target.value)}
            placeholder="Paste AI Studio GEMINI_API_KEY..."
            className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 text-white focus:border-violet-500/50 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block font-medium text-zinc-300">
            Local Ollama URL <span className="text-zinc-500">(auto-detects local models)</span>
          </label>
          <input
            value={ollamaUrl}
            onChange={(e) => setOllamaUrl(e.target.value)}
            className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 text-white focus:border-violet-500/50 focus:outline-none"
          />
        </div>

        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <div className="text-[11px] font-medium text-zinc-400">
            Optional: OpenAI-Compatible Endpoint (LM Studio, vLLM, OpenRouter)
          </div>
          <input
            value={openaiBaseUrl}
            onChange={(e) => setOpenaiBaseUrl(e.target.value)}
            placeholder="Base URL (e.g. http://127.0.0.1:1234/v1)"
            className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 text-white focus:border-violet-500/50 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={openaiModel}
              onChange={(e) => setOpenaiModel(e.target.value)}
              placeholder="Model name"
              className="rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 text-white focus:border-violet-500/50 focus:outline-none"
            />
            <input
              type="password"
              value={openaiApiKey}
              onChange={(e) => setOpenaiApiKey(e.target.value)}
              placeholder="API key (if needed)"
              className="rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 text-white focus:border-violet-500/50 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl px-3.5 py-2 text-zinc-400 hover:bg-white/[0.05]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
};
