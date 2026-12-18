import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  FileDiff,
  FilePlus2,
  Folder,
  FolderOpen,
  GitBranch,
  Globe,
  Loader2,
  Maximize2,
  MessageSquareShare,
  Minimize2,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  Artifact,
  Chat,
  FileTreeEntry,
  GitOverview,
  NetworkInfo,
  TunnelState,
  UserProfile,
} from '../types';

export type PanelTab = 'code' | 'changes' | 'info';

interface WorkspacePanelProps {
  user: UserProfile;
  chat: Chat;
  artifacts: Artifact[];
  network: NetworkInfo | null;
  activeTab: PanelTab;
  wideMode: boolean;
  highlightedArtifactId: string | null;
  lastSavedFileEvent: { chatId: string; path: string; content: string; editedByName: string; ts: number } | null;
  onChangeTab: (tab: PanelTab) => void;
  onToggleWide: () => void;
  onClose: () => void;
  onPickFolder: (manualPath?: string) => Promise<void>;
  onToggleTeammateEdit: (allow: boolean) => Promise<void>;
  onSaveNotes: (notes: string) => Promise<void>;
  onOpenAddAi: () => void;
  onRemoveAi: (modelId: string) => Promise<void>;
  onStartTunnel: () => Promise<TunnelState>;
  onStopTunnel: () => Promise<TunnelState>;
  onMentionFileInChat: (filePath: string) => void;
}

const TreeItem: React.FC<{
  node: FileTreeEntry;
  depth: number;
  selectedPath: string;
  expandedDirs: Record<string, boolean>;
  onToggleDir: (path: string) => void;
  onSelectFile: (path: string) => void;
}> = ({ node, depth, selectedPath, expandedDirs, onToggleDir, onSelectFile }) => {
  const isOpen = !!expandedDirs[node.path];
  if (node.type === 'dir') {
    return (
      <div>
        <button
          onClick={() => onToggleDir(node.path)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          className="flex w-full items-center gap-1.5 rounded-lg py-1 pr-2 text-left text-xs text-zinc-400 transition hover:bg-white/[0.04] hover:text-zinc-200"
        >
          {isOpen ? (
            <ChevronDown className="h-3 w-3 shrink-0 text-zinc-500" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0 text-zinc-500" />
          )}
          <Folder className="h-3.5 w-3.5 shrink-0 text-amber-400/75" />
          <span className="truncate">{node.name}</span>
        </button>
        {isOpen &&
          node.children?.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              selectedPath={selectedPath}
              expandedDirs={expandedDirs}
              onToggleDir={onToggleDir}
              onSelectFile={onSelectFile}
            />
          ))}
      </div>
    );
  }

  const active = node.path === selectedPath;
  return (
    <button
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${20 + depth * 12}px` }}
      className={`flex w-full items-center gap-1.5 rounded-lg py-1 pr-2 text-left text-xs transition ${
        active
          ? 'bg-violet-500/20 font-medium text-white'
          : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
      }`}
    >
      <FileCode2 className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-violet-300' : 'text-zinc-500'}`} />
      <span className="truncate">{node.name}</span>
    </button>
  );
};

function filterTree(entries: FileTreeEntry[], query: string): FileTreeEntry[] {
  if (!query.trim()) return entries;
  const q = query.toLowerCase();
  const out: FileTreeEntry[] = [];
  for (const e of entries) {
    if (e.type === 'file') {
      if (e.path.toLowerCase().includes(q)) out.push(e);
    } else {
      const kids = filterTree(e.children || [], q);
      if (kids.length > 0 || e.name.toLowerCase().includes(q)) {
        out.push({ ...e, children: kids });
      }
    }
  }
  return out;
}

export const WorkspacePanel: React.FC<WorkspacePanelProps> = ({
  user,
  chat,
  artifacts,
  network,
  activeTab,
  wideMode,
  highlightedArtifactId,
  lastSavedFileEvent,
  onChangeTab,
  onToggleWide,
  onClose,
  onPickFolder,
  onToggleTeammateEdit,
  onSaveNotes,
  onOpenAddAi,
  onRemoveAi,
  onStartTunnel,
  onStopTunnel,
  onMentionFileInChat,
}) => {
  const isDesktop = Boolean(window.workspaceDesktop?.isDesktop);
  const isLeader = chat.leaderUserId === user.id;

  // --- Code Explorer & Editor State ---
  const [tree, setTree] = useState<FileTreeEntry[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [treeFilter, setTreeFilter] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [showTree, setShowTree] = useState(true);

  const [selectedPath, setSelectedPath] = useState('');
  const [savedContent, setSavedContent] = useState('');
  const [editorContent, setEditorContent] = useState('');
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState('');
  const [savingFile, setSavingFile] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState<{ by: string; content: string } | null>(null);

  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');

  // --- Changes / Git State ---
  const [gitInfo, setGitInfo] = useState<GitOverview | null>(null);
  const [commitMsg, setCommitMsg] = useState('');
  const [gitActionMsg, setGitActionMsg] = useState('');
  const [selectedArtId, setSelectedArtId] = useState<string | null>(null);

  // --- Invite / Info State ---
  const [manualFolder, setManualFolder] = useState(chat.folderPath);
  const [notes, setNotes] = useState(chat.notes);
  const [savedNotes, setSavedNotes] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [tunnelLoading, setTunnelLoading] = useState(false);

  const isDirty = selectedPath !== '' && editorContent !== savedContent;

  const loadTree = useCallback(async () => {
    if (!chat.folderPath) {
      setTree([]);
      return;
    }
    setTreeLoading(true);
    try {
      const res = await api.listFiles(chat.id);
      if (res.ok) {
        setTree(res.entries);
        // Auto-expand top-level folders lightly if few
        setExpandedDirs((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          const next: Record<string, boolean> = {};
          res.entries.slice(0, 3).forEach((e) => {
            if (e.type === 'dir') next[e.path] = true;
          });
          return next;
        });
      }
    } catch {
      // ignore
    } finally {
      setTreeLoading(false);
    }
  }, [chat.id, chat.folderPath]);

  const openFile = useCallback(
    async (relPath: string) => {
      setSelectedPath(relPath);
      setFileLoading(true);
      setFileError('');
      setSaveNotice('');
      setRemoteUpdateNotice(null);
      try {
        const res = await api.readFile(chat.id, relPath);
        if (res.ok) {
          setSavedContent(res.content);
          setEditorContent(res.content);
        } else {
          setFileError(res.error || 'Could not open file.');
        }
      } catch (err) {
        setFileError(err instanceof Error ? err.message : String(err));
      } finally {
        setFileLoading(false);
      }
    },
    [chat.id],
  );

  const handleSaveFile = useCallback(async () => {
    if (!selectedPath || savingFile) return;
    setSavingFile(true);
    setSaveNotice('');
    try {
      const res = await api.saveFile(chat.id, {
        path: selectedPath,
        content: editorContent,
        editedByUserId: user.id,
      });
      if (res.pendingApproval) {
        setSaveNotice('Sent edit to Leader for approval in chat');
      } else {
        setSavedContent(editorContent);
        setSaveNotice('Saved');
        setTimeout(() => setSaveNotice((cur) => (cur === 'Saved' ? '' : cur)), 2000);
      }
    } catch (err) {
      setFileError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingFile(false);
    }
  }, [chat.id, editorContent, savingFile, selectedPath, user.id]);

  const loadGit = useCallback(async () => {
    if (!chat.folderPath) return;
    try {
      setGitInfo(await api.getGitOverview(chat.id));
    } catch {
      // ignore
    }
  }, [chat.id, chat.folderPath]);

  useEffect(() => {
    setNotes(chat.notes);
    setManualFolder(chat.folderPath);
    setSelectedPath('');
    setSavedContent('');
    setEditorContent('');
    setFileError('');
    setRemoteUpdateNotice(null);
    loadTree();
  }, [chat.id, chat.folderPath, chat.notes, loadTree]);

  useEffect(() => {
    if (activeTab === 'changes') loadGit();
    if (activeTab === 'code' && chat.folderPath && tree.length === 0) loadTree();
  }, [activeTab, chat.folderPath, loadGit, loadTree, tree.length]);

  useEffect(() => {
    if (highlightedArtifactId) {
      setSelectedArtId(highlightedArtifactId);
    }
  }, [highlightedArtifactId]);

  // Live multiplayer code sync notification when teammate or AI saves the open file
  useEffect(() => {
    if (!lastSavedFileEvent || lastSavedFileEvent.chatId !== chat.id) return;
    loadTree();
    if (lastSavedFileEvent.path === selectedPath) {
      if (!isDirty) {
        setSavedContent(lastSavedFileEvent.content);
        setEditorContent(lastSavedFileEvent.content);
        setSaveNotice(`Updated by ${lastSavedFileEvent.editedByName}`);
        setTimeout(() => setSaveNotice(''), 2500);
      } else {
        setRemoteUpdateNotice({
          by: lastSavedFileEvent.editedByName,
          content: lastSavedFileEvent.content,
        });
      }
    }
  }, [lastSavedFileEvent]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredTree = useMemo(() => filterTree(tree, treeFilter), [tree, treeFilter]);
  const lineCount = useMemo(() => Math.max(1, editorContent.split('\n').length), [editorContent]);
  const activeArt = artifacts.find((a) => a.id === selectedArtId) || artifacts[0] || null;

  const lanUrl = network?.lanUrls?.[0] || network?.localUrl || window.location.origin;
  const publicUrl = network?.tunnel?.publicUrl || network?.publicUrl || '';
  const bestShareBase = publicUrl || lanUrl;
  const directJoinLink = `${bestShareBase}/?join=${chat.inviteCode}`;

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? '' : cur)), 1800);
  };

  return (
    <aside
      className={`flex h-full shrink-0 flex-col border-l border-white/[0.07] bg-[#08090C] transition-all duration-200 ${
        wideMode ? 'w-[66%] min-w-[540px]' : 'w-[48%] min-w-[420px] max-w-[680px]'
      }`}
    >
      {/* Top Sliding Panel Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-[#06070A] px-3 py-2.5">
        <div className="flex items-center gap-1 rounded-xl bg-[#0D1017] p-1 ring-1 ring-white/[0.06]">
          <button
            onClick={() => onChangeTab('code')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              activeTab === 'code'
                ? 'bg-violet-600/25 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Code
          </button>
          <button
            onClick={() => onChangeTab('changes')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              activeTab === 'changes'
                ? 'bg-violet-600/25 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <FileDiff className="h-3.5 w-3.5" />
            Changes{artifacts.length > 0 ? ` (${artifacts.length})` : ''}
          </button>
          <button
            onClick={() => onChangeTab('info')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              activeTab === 'info'
                ? 'bg-violet-600/25 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Invite &amp; Info
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={onToggleWide}
            title={wideMode ? 'Split view' : 'Expand workspace panel'}
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
          >
            {wideMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            onClick={onClose}
            title="Close panel"
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* TAB 1: REAL FILE EXPLORER + LIVE CODE EDITOR */}
      {activeTab === 'code' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {!chat.folderPath ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 ring-1 ring-emerald-500/25">
                <FolderOpen className="h-6 w-6 text-emerald-400" />
              </div>
              <h3 className="text-sm font-semibold text-white">Link a Project Folder to Edit Code</h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-400">
                Browse files, edit code live with your teammates, and let AI read &amp; edit real files safely.
              </p>
              {isDesktop ? (
                <button
                  onClick={() => onPickFolder()}
                  className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
                >
                  <FolderOpen className="h-4 w-4" />
                  Choose Folder on PC...
                </button>
              ) : (
                <div className="mt-4 flex w-full max-w-sm gap-2">
                  <input
                    value={manualFolder}
                    onChange={(e) => setManualFolder(e.target.value)}
                    placeholder="/path/to/your/project"
                    className="flex-1 rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 font-mono text-xs text-white focus:outline-none"
                  />
                  <button
                    onClick={() => onPickFolder(manualFolder)}
                    className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
                  >
                    Link
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 overflow-hidden">
              {/* Collapsible File Explorer Tree */}
              {showTree && (
                <div className="flex w-52 shrink-0 flex-col border-r border-white/[0.06] bg-[#06070A]">
                  <div className="flex items-center justify-between gap-1 border-b border-white/[0.05] px-2.5 py-2">
                    <span className="truncate font-mono text-[10.5px] text-zinc-400" title={chat.folderPath}>
                      {chat.folderPath.split(/[\\/]/).filter(Boolean).pop() || 'Files'}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() => setCreatingFile((v) => !v)}
                        title="New File"
                        className="rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={loadTree}
                        title="Refresh files"
                        className="rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${treeLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  {/* Quick Filter */}
                  <div className="border-b border-white/[0.05] p-2">
                    <div className="flex items-center gap-1.5 rounded-lg bg-[#0D1017] px-2 py-1 ring-1 ring-white/[0.06]">
                      <Search className="h-3 w-3 text-zinc-500" />
                      <input
                        value={treeFilter}
                        onChange={(e) => setTreeFilter(e.target.value)}
                        placeholder="Filter files..."
                        className="w-full bg-transparent text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Inline New File Creator */}
                  {creatingFile && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const p = newFilePath.trim();
                        if (!p) return;
                        await api.saveFile(chat.id, { path: p, content: '', editedByUserId: user.id });
                        setNewFilePath('');
                        setCreatingFile(false);
                        await loadTree();
                        openFile(p);
                      }}
                      className="border-b border-white/[0.06] bg-violet-500/[0.07] p-2"
                    >
                      <input
                        autoFocus
                        value={newFilePath}
                        onChange={(e) => setNewFilePath(e.target.value)}
                        placeholder="src/newfile.ts"
                        className="w-full rounded-md border border-white/[0.1] bg-[#050608] px-2 py-1 font-mono text-[11px] text-white focus:outline-none"
                      />
                      <div className="mt-1.5 flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setCreatingFile(false)}
                          className="rounded px-2 py-0.5 text-[10px] text-zinc-400 hover:text-white"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="rounded bg-violet-600 px-2 py-0.5 text-[10px] font-semibold text-white"
                        >
                          Create
                        </button>
                      </div>
                    </form>
                  )}

                  {/* File Tree Items */}
                  <div className="flex-1 overflow-y-auto p-1.5">
                    {filteredTree.length === 0 ? (
                      <div className="px-2 py-6 text-center text-[11px] text-zinc-600">
                        No files found.
                      </div>
                    ) : (
                      filteredTree.map((node) => (
                        <TreeItem
                          key={node.path}
                          node={node}
                          depth={0}
                          selectedPath={selectedPath}
                          expandedDirs={expandedDirs}
                          onToggleDir={(p) =>
                            setExpandedDirs((prev) => ({ ...prev, [p]: !prev[p] }))
                          }
                          onSelectFile={openFile}
                        />
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Live Interactive Code Editor */}
              <div className="flex min-w-0 flex-1 flex-col bg-[#040507]">
                {/* Editor Toolbar */}
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-[#090B0E] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      onClick={() => setShowTree((v) => !v)}
                      title={showTree ? 'Hide file tree' : 'Show file tree'}
                      className="rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                    >
                      <Folder className="h-3.5 w-3.5" />
                    </button>
                    {selectedPath ? (
                      <span className="truncate font-mono text-xs text-zinc-200" title={selectedPath}>
                        {selectedPath}
                        {isDirty && <span className="ml-1.5 text-amber-400">●</span>}
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-500">Select a file to view &amp; edit</span>
                    )}
                  </div>

                  {selectedPath && (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {saveNotice && (
                        <span className="text-[11px] text-emerald-400">{saveNotice}</span>
                      )}
                      <button
                        onClick={() => onMentionFileInChat(selectedPath)}
                        title="Reference this file in chat"
                        className="flex items-center gap-1 rounded-lg bg-white/[0.05] px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
                      >
                        <MessageSquareShare className="h-3 w-3 text-violet-400" />
                        Chat
                      </button>
                      <button
                        disabled={!isDirty || savingFile}
                        onClick={handleSaveFile}
                        title="Save changes (Ctrl+S)"
                        className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-35"
                      >
                        <Save className="h-3 w-3" />
                        {savingFile ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Teammate Conflict / Reload Banner */}
                {remoteUpdateNotice && (
                  <div className="flex items-center justify-between border-b border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                    <span>
                      <strong>{remoteUpdateNotice.by}</strong> saved changes to this file.
                    </span>
                    <button
                      onClick={() => {
                        setSavedContent(remoteUpdateNotice.content);
                        setEditorContent(remoteUpdateNotice.content);
                        setRemoteUpdateNotice(null);
                      }}
                      className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-semibold text-black"
                    >
                      Reload Latest
                    </button>
                  </div>
                )}

                {fileError && (
                  <div className="border-b border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    {fileError}
                  </div>
                )}

                {fileLoading ? (
                  <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading file...
                  </div>
                ) : selectedPath ? (
                  <div className="flex min-h-0 flex-1 overflow-auto font-mono text-[12.5px] leading-6">
                    {/* Line Numbers Gutter */}
                    <div
                      aria-hidden="true"
                      className="select-none border-r border-white/[0.05] bg-[#06080B] px-3 py-3 text-right text-zinc-600"
                    >
                      {Array.from({ length: lineCount }, (_, i) => (
                        <div key={i}>{i + 1}</div>
                      ))}
                    </div>
                    {/* Editable Code Area */}
                    <textarea
                      spellCheck={false}
                      value={editorContent}
                      onChange={(e) => setEditorContent(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                          e.preventDefault();
                          handleSaveFile();
                        } else if (e.key === 'Tab') {
                          e.preventDefault();
                          const el = e.currentTarget;
                          const start = el.selectionStart;
                          const end = el.selectionEnd;
                          const next = `${editorContent.slice(0, start)}  ${editorContent.slice(end)}`;
                          setEditorContent(next);
                          requestAnimationFrame(() => {
                            el.selectionStart = el.selectionEnd = start + 2;
                          });
                        }
                      }}
                      className="min-h-full w-full flex-1 resize-none bg-transparent p-3 text-zinc-100 focus:outline-none"
                      style={{ whiteSpace: 'pre', overflowWrap: 'normal' }}
                    />
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                    <Code2 className="mb-2 h-8 w-8 text-zinc-700" />
                    <p className="font-medium text-zinc-300">Live Collaborative Code Editor</p>
                    <p className="mt-1 max-w-xs leading-relaxed">
                      Pick any file from the tree on the left to view and edit it. Press{' '}
                      <code className="rounded bg-white/[0.07] px-1 py-0.5 text-zinc-300">Ctrl+S</code> to save live to disk.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: GIT CHANGES, DIFFS & ARTIFACTS */}
      {activeTab === 'changes' && (
        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold text-white">
              <GitBranch className="h-4 w-4 text-emerald-400" />
              {gitInfo?.isGit ? `Branch: ${gitInfo.branch}` : 'Git Status'}
            </div>
            <button
              onClick={loadGit}
              className="flex items-center gap-1 rounded-lg bg-white/[0.06] px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.12]"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>

          {gitInfo?.isGit ? (
            <>
              <div className="rounded-xl border border-white/[0.06] bg-[#0D1017] p-3">
                <div className="mb-1.5 text-[11px] font-medium text-zinc-400">Modified Files</div>
                <pre className="font-mono text-[11px] text-zinc-200">
                  {gitInfo.status || 'Working tree clean.'}
                </pre>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!commitMsg.trim()) return;
                  try {
                    const res = await api.commitPush(chat.id, commitMsg.trim());
                    setGitActionMsg(res.output);
                    setCommitMsg('');
                    loadGit();
                  } catch (err) {
                    setGitActionMsg(err instanceof Error ? err.message : String(err));
                  }
                }}
                className="flex gap-2"
              >
                <input
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder="Commit message..."
                  className="flex-1 rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 text-xs text-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
                >
                  Commit &amp; Push
                </button>
              </form>

              {gitActionMsg && (
                <pre className="rounded-xl bg-[#040507] p-2.5 font-mono text-[11px] text-zinc-300 ring-1 ring-white/[0.06]">
                  {gitActionMsg}
                </pre>
              )}

              {gitInfo.diff && (
                <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#040507]">
                  <div className="border-b border-white/[0.06] px-3 py-1.5 text-[11px] font-medium text-zinc-400">
                    Uncommitted Diff
                  </div>
                  <pre className="code-scroll max-h-64 overflow-auto p-3 font-mono text-[11px] leading-5">
                    {gitInfo.diff.split('\n').map((line, i) => (
                      <div
                        key={i}
                        className={
                          line.startsWith('+') && !line.startsWith('+++')
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : line.startsWith('-') && !line.startsWith('---')
                              ? 'bg-rose-500/10 text-rose-300'
                              : line.startsWith('@@')
                                ? 'text-violet-300'
                                : 'text-zinc-400'
                        }
                      >
                        {line}
                      </div>
                    ))}
                  </pre>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl bg-[#0D1017] p-3 text-zinc-500 ring-1 ring-white/[0.06]">
              {chat.folderPath
                ? 'Linked folder is not a git repo yet. You can still browse & edit all files in the Code tab.'
                : 'Link a folder in the Code tab to inspect git diffs.'}
            </div>
          )}

          {artifacts.length > 0 && (
            <section className="space-y-2 pt-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Recent Edit Diffs &amp; Tool Logs
              </div>
              <div className="space-y-1">
                {artifacts.slice(0, 10).map((art) => (
                  <button
                    key={art.id}
                    onClick={() => setSelectedArtId(art.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] transition ${
                      art.id === activeArt?.id
                        ? 'bg-violet-500/20 text-white'
                        : 'bg-[#0D1017] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span className="truncate">{art.title}</span>
                    <span className="ml-2 shrink-0 text-[10px] text-zinc-500">{art.createdBy}</span>
                  </button>
                ))}
              </div>
              {activeArt && (
                <pre className="code-scroll max-h-56 overflow-auto rounded-xl bg-[#040507] p-3 font-mono text-[11px] leading-5 text-zinc-300 ring-1 ring-white/[0.06]">
                  {activeArt.content}
                </pre>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: INVITE (WIFI + 1-CLICK INTERNET TUNNEL) & INFO */}
      {activeTab === 'info' && (
        <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          {/* 1-Click Share & Internet Tunnel */}
          <section className="space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Invite Friends (Linux, Windows &amp; Web)
            </div>

            <div className="space-y-3 rounded-xl bg-[#0D1017] p-3.5 ring-1 ring-white/[0.06]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">Invite Code</div>
                  <div className="font-mono text-base font-bold tracking-widest text-white">
                    {chat.inviteCode}
                  </div>
                </div>
                <button
                  onClick={() => copyText('full', directJoinLink)}
                  className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  {copiedKey === 'full' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'full' ? 'Copied Link!' : 'Copy Invite Link'}
                </button>
              </div>

              <div className="rounded-lg bg-[#050608] p-2 font-mono text-[11px] text-zinc-300 break-all">
                {directJoinLink}
              </div>

              <p className="text-[11px] leading-relaxed text-zinc-400">
                Friends can paste this link inside their Workspace app&apos;s <strong>Join</strong> dialog — or open it straight in Chrome/Edge.
              </p>

              {/* Public Internet Share Tunnel */}
              <div className="border-t border-white/[0.06] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 font-medium text-zinc-200">
                      <Globe className={`h-3.5 w-3.5 ${publicUrl ? 'text-emerald-400' : 'text-zinc-500'}`} />
                      Share Over Internet (Different Wi-Fi)
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-zinc-500">
                      {publicUrl
                        ? `Live via ${network?.tunnel?.provider || 'tunnel'}`
                        : 'Needed if your friend is on a different Wi-Fi / network'}
                    </div>
                  </div>
                  {publicUrl ? (
                    <button
                      onClick={async () => {
                        setTunnelLoading(true);
                        try {
                          await onStopTunnel();
                        } finally {
                          setTunnelLoading(false);
                        }
                      }}
                      className="rounded-lg bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/25"
                    >
                      Stop
                    </button>
                  ) : (
                    <button
                      disabled={tunnelLoading}
                      onClick={async () => {
                        setTunnelLoading(true);
                        try {
                          await onStartTunnel();
                        } finally {
                          setTunnelLoading(false);
                        }
                      }}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
                    >
                      {tunnelLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                      {tunnelLoading ? 'Opening...' : 'Go Public'}
                    </button>
                  )}
                </div>
                {network?.tunnel?.error && (
                  <div className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                    {network.tunnel.error}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Linked Folder & Edit Permissions */}
          <section className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Folder &amp; Edit Permissions
            </div>
            <div className="space-y-2.5 rounded-xl bg-[#0D1017] p-3 ring-1 ring-white/[0.06]">
              <div className="truncate font-mono text-[11px] text-emerald-300" title={chat.folderPath}>
                {chat.folderPath || 'No folder linked'}
              </div>
              {isDesktop ? (
                <button
                  onClick={() => onPickFolder()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/[0.07] py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.12]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-emerald-400" />
                  {chat.folderPath ? 'Change Folder...' : 'Choose Folder...'}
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
                    className="rounded-lg bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-black"
                  >
                    Link
                  </button>
                </div>
              )}

              {isLeader && (
                <label className="flex cursor-pointer items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px] text-zinc-300">
                  <span>Allow teammates to save code edits directly</span>
                  <input
                    type="checkbox"
                    checked={chat.allowTeammateEdit !== false}
                    onChange={(e) => onToggleTeammateEdit(e.target.checked)}
                    className="accent-emerald-500"
                  />
                </label>
              )}
            </div>
          </section>

          {/* AI Models in This Chat */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                AI in This Chat
              </span>
              <button onClick={onOpenAddAi} className="text-[11px] font-medium text-violet-400 hover:text-violet-300">
                + Add AI
              </button>
            </div>
            {chat.aiModels.length === 0 ? (
              <div className="rounded-xl bg-[#0D1017] p-3 text-[11px] text-zinc-500 ring-1 ring-white/[0.06]">
                Human-only chat. Add an AI anytime later.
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
                      className="rounded p-1 text-zinc-600 hover:bg-white/[0.06] hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Shared Notes */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between">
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
              placeholder="Pin decisions so teammates & AI stay aligned..."
              className="w-full rounded-xl border border-white/[0.07] bg-[#0D1017] p-2.5 text-xs text-zinc-200 placeholder:text-zinc-600 focus:border-violet-500/40 focus:outline-none"
            />
          </section>
        </div>
      )}
    </aside>
  );
};
