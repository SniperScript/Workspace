import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  FileDiff,
  FolderOpen,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Artifact, Chat, NetworkInfo } from '../types';

interface InfoDrawerProps {
  chat: Chat;
  artifacts: Artifact[];
  network: NetworkInfo | null;
  highlightedArtifactId: string | null;
  onClose: () => void;
  onPickFolder: (manualPath?: string) => Promise<void>;
  onSyncGit: (stashIfDirty?: boolean) => Promise<{ ok: boolean; dirty: boolean; message: string }>;
  onSaveNotes: (notes: string) => Promise<void>;
  onOpenAddAi: () => void;
  onRemoveAi: (modelId: string) => Promise<void>;
}

export const InfoDrawer: React.FC<InfoDrawerProps> = ({
  chat,
  artifacts,
  network,
  highlightedArtifactId,
  onClose,
  onPickFolder,
  onSyncGit,
  onSaveNotes,
  onOpenAddAi,
  onRemoveAi,
}) => {
  const isDesktop = Boolean(window.workspaceDesktop?.isDesktop);
  const [notes, setNotes] = useState(chat.notes);
  const [manualFolder, setManualFolder] = useState(chat.folderPath);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncDirty, setSyncDirty] = useState(false);
  const [savedNotes, setSavedNotes] = useState(false);
  const [selectedArtId, setSelectedArtId] = useState<string | null>(null);

  useEffect(() => {
    setNotes(chat.notes);
    setManualFolder(chat.folderPath);
  }, [chat.id, chat.notes, chat.folderPath]);

  useEffect(() => {
    if (highlightedArtifactId) setSelectedArtId(highlightedArtifactId);
  }, [highlightedArtifactId]);

  const activeArt = artifacts.find((a) => a.id === selectedArtId) || artifacts[0] || null;
  const shareUrl = network?.lanUrls?.[0] || network?.localUrl || window.location.origin;

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(`Join "${chat.name}" on Workspace:\nURL: ${shareUrl}\nCode: ${chat.inviteCode}`);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  };

  return (
    <aside className="flex h-full w-84 shrink-0 flex-col border-l border-white/[0.06] bg-[#08090C]">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Chat Details
        </span>
        <button onClick={onClose} className="rounded-lg p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
        {/* 1. Invite Friends */}
        <section>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Invite Teammates
          </div>
          <div className="rounded-xl bg-[#0D1017] p-3 ring-1 ring-white/[0.06]">
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-bold tracking-widest text-white">
                {chat.inviteCode}
              </span>
              <button
                onClick={handleCopyInvite}
                className="flex items-center gap-1 rounded-lg bg-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.14]"
              >
                {copiedUrl ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copiedUrl ? 'Copied' : 'Copy Invite'}
              </button>
            </div>
            <div className="mt-1.5 truncate font-mono text-[10.5px] text-zinc-500">{shareUrl}</div>
          </div>
        </section>

        {/* 2. Linked Project Folder */}
        <section>
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Linked Project Folder
          </div>
          <div className="space-y-2 rounded-xl bg-[#0D1017] p-3 ring-1 ring-white/[0.06]">
            {chat.folderPath ? (
              <div className="truncate font-mono text-[11px] text-emerald-300" title={chat.folderPath}>
                {chat.folderPath}
              </div>
            ) : (
              <div className="text-[11px] text-zinc-500">No folder linked yet.</div>
            )}

            {isDesktop ? (
              <button
                onClick={() => onPickFolder()}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500/15 py-2 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {chat.folderPath ? 'Change Folder...' : 'Choose Folder on PC...'}
              </button>
            ) : (
              <div className="flex gap-1.5">
                <input
                  value={manualFolder}
                  onChange={(e) => setManualFolder(e.target.value)}
                  placeholder="/path/to/project"
                  className="min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#050608] px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 focus:outline-none"
                />
                <button
                  onClick={() => onPickFolder(manualFolder)}
                  className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-black hover:bg-emerald-400"
                >
                  Link
                </button>
              </div>
            )}

            {chat.folderPath && (
              <div className="pt-1">
                <button
                  onClick={async () => {
                    const res = await onSyncGit(false);
                    setSyncMsg(res.message);
                    setSyncDirty(res.dirty);
                  }}
                  className="flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-zinc-200"
                >
                  <RefreshCw className="h-3 w-3" />
                  Sync Git Branch ({chat.branchName})
                </button>
                {syncMsg && (
                  <div className="mt-1.5 rounded-lg bg-black/40 p-2 text-[11px] text-zinc-400">
                    {syncMsg}
                    {syncDirty && (
                      <button
                        onClick={async () => {
                          const res = await onSyncGit(true);
                          setSyncMsg(res.message);
                          setSyncDirty(false);
                        }}
                        className="ml-2 font-semibold text-amber-300 underline"
                      >
                        Stash &amp; Pull
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 3. AI Models in This Chat */}
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              AI in This Chat
            </span>
            <button onClick={onOpenAddAi} className="text-[11px] font-medium text-violet-400 hover:text-violet-300">
              + Add AI
            </button>
          </div>
          {chat.aiModels.length === 0 ? (
            <div className="rounded-xl bg-[#0D1017] p-3 text-[11px] text-zinc-500 ring-1 ring-white/[0.06]">
              Human-only chat. Add an AI anytime and it will read the full chat history.
            </div>
          ) : (
            <div className="space-y-1.5">
              {chat.aiModels.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl bg-[#0D1017] px-3 py-2 ring-1 ring-white/[0.06]"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-3.5 w-3.5 text-violet-400" />
                    <div>
                      <div className="font-medium text-zinc-200">{m.label}</div>
                      <div className="font-mono text-[10px] text-zinc-500">{m.mention}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => onRemoveAi(m.id)}
                    title="Remove AI from chat"
                    className="rounded p-1 text-zinc-600 hover:bg-white/[0.06] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Shared Notes (Memory) */}
        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Shared Notes
            </span>
            <button
              onClick={async () => {
                await onSaveNotes(notes);
                setSavedNotes(true);
                setTimeout(() => setSavedNotes(false), 1600);
              }}
              className="flex items-center gap-1 text-[11px] font-medium text-violet-400 hover:text-violet-300"
            >
              <Save className="h-3 w-3" />
              {savedNotes ? 'Saved' : 'Save'}
            </button>
          </div>
          <textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Pin key decisions here so AI always remembers them..."
            className="w-full rounded-xl border border-white/[0.07] bg-[#0D1017] p-2.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-violet-500/40 focus:outline-none"
          />
        </section>

        {/* 5. Files Changed & Outputs */}
        {artifacts.length > 0 && (
          <section>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Files &amp; Outputs ({artifacts.length})
            </div>
            <div className="space-y-1.5">
              {artifacts.slice(0, 6).map((art) => (
                <button
                  key={art.id}
                  onClick={() => setSelectedArtId(art.id)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] transition ${
                    art.id === activeArt?.id
                      ? 'bg-violet-500/15 text-white'
                      : 'bg-[#0D1017] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <FileDiff className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">{art.title}</span>
                </button>
              ))}
            </div>
            {activeArt && (
              <pre className="code-scroll mt-2 max-h-48 overflow-auto rounded-xl bg-[#040507] p-2.5 font-mono text-[11px] text-zinc-300 ring-1 ring-white/[0.06]">
                {activeArt.content}
              </pre>
            )}
          </section>
        )}
      </div>
    </aside>
  );
};
