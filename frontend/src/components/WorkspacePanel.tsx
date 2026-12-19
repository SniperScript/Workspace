import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  FileDiff,
  FilePlus2,
  Folder,
  FolderOpen,
  GitBranch,
  Globe,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  MessageSquareShare,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api, buildSecureInviteToken } from '../api';
import { CodeEditor, detectLanguageLabel } from './CodeEditor';
import type {
  Artifact,
  Chat,
  EditorSettings,
  FileTreeEntry,
  GitOverview,
  NetworkInfo,
  TunnelState,
  UserProfile,
} from '../types';

export type PanelTab = 'code' | 'terminal' | 'changes' | 'info';

interface OpenTab {
  path: string;
  savedContent: string;
  content: string;
  loading: boolean;
  error: string;
}

interface WorkspacePanelProps {
  user: UserProfile;
  chat: Chat;
  artifacts: Artifact[];
  network: NetworkInfo | null;
  activeTab: PanelTab;
  fullScreen: boolean;
  widthPercent: number;
  highlightedArtifactId: string | null;
  lastSavedFileEvent: { chatId: string; path: string; content: string; editedByName: string; ts: number } | null;
  onChangeTab: (tab: PanelTab) => void;
  onToggleFullScreen: () => void;
  onClose: () => void;
  onPickFolder: (manualPath?: string) => Promise<void>;
  onToggleTeammateEdit: (allow: boolean) => Promise<void>;
  onSaveNotes: (notes: string) => Promise<void>;
  onOpenAddAi: () => void;
  onRemoveAi: (modelId: string) => Promise<void>;
  onStartTunnel: (provider: 'auto' | 'localtunnel' | 'cloudflared' | 'localhost.run') => Promise<TunnelState>;
  onStopTunnel: () => Promise<TunnelState>;
  onRotateInvite: () => Promise<void>;
  onMentionFileInChat: (filePath: string) => void;
}

const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  fontSize: 13,
  tabSize: 2,
  wordWrap: false,
  lineNumbers: true,
  theme: 'obsidian',
};

function maskUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//••••••••••••${u.port ? `:${u.port}` : ''}`;
  } catch {
    return '••••••••••••';
  }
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
          <Folder className="h-3.5 w-3.5 shrink-0 text-amber-400/80" />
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
  fullScreen,
  widthPercent,
  highlightedArtifactId,
  lastSavedFileEvent,
  onChangeTab,
  onToggleFullScreen,
  onClose,
  onPickFolder,
  onToggleTeammateEdit,
  onSaveNotes,
  onOpenAddAi,
  onRemoveAi,
  onStartTunnel,
  onStopTunnel,
  onRotateInvite,
  onMentionFileInChat,
}) => {
  const isDesktop = Boolean(window.workspaceDesktop?.isDesktop);
  const isLeader = chat.leaderUserId === user.id;

  // Persistent Editor Settings
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(() => {
    try {
      const saved = localStorage.getItem('workspace_editor_settings');
      return saved ? { ...DEFAULT_EDITOR_SETTINGS, ...JSON.parse(saved) } : DEFAULT_EDITOR_SETTINGS;
    } catch {
      return DEFAULT_EDITOR_SETTINGS;
    }
  });
  const [showEditorSettings, setShowEditorSettings] = useState(false);

  const updateEditorSettings = (patch: Partial<EditorSettings>) => {
    setEditorSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem('workspace_editor_settings', JSON.stringify(next));
      return next;
    });
  };

  // Multi-File Tabs & Tree
  const [tree, setTree] = useState<FileTreeEntry[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [treeFilter, setTreeFilter] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [showTree, setShowTree] = useState(true);

  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const [activeFilePath, setActiveFilePath] = useState('');
  const [savingFile, setSavingFile] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState<{ path: string; by: string; content: string } | null>(null);

  const [creatingFile, setCreatingFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');

  // Changes / Git
  const [gitInfo, setGitInfo] = useState<GitOverview | null>(null);
  const [commitMsg, setCommitMsg] = useState('');
  const [gitActionMsg, setGitActionMsg] = useState('');
  const [selectedArtId, setSelectedArtId] = useState<string | null>(null);

  // Integrated Terminal State
  const [termHistory, setTermHistory] = useState<
    Array<{ id: string; cmd: string; output: string; ok: boolean; pending?: boolean }>
  >([]);
  const [termCmd, setTermCmd] = useState('');
  const [termRunning, setTermRunning] = useState(false);
  const [cmdRecallIdx, setCmdRecallIdx] = useState(-1);

  // Invite / Info
  const [manualFolder, setManualFolder] = useState(chat.folderPath);
  const [notes, setNotes] = useState(chat.notes);
  const [savedNotes, setSavedNotes] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [revealUrl, setRevealUrl] = useState(false);
  const [tunnelProvider, setTunnelProvider] = useState<'auto' | 'localtunnel' | 'cloudflared' | 'localhost.run'>('auto');
  const [tunnelLoading, setTunnelLoading] = useState(false);

  const activeFileTab = openTabs.find((t) => t.path === activeFilePath) || null;
  const isDirty = Boolean(activeFileTab && activeFileTab.content !== activeFileTab.savedContent);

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
      setActiveFilePath(relPath);
      setSaveNotice('');
      setRemoteUpdateNotice(null);

      // If already open in tabs, just focus it
      if (openTabs.some((t) => t.path === relPath)) return;

      setOpenTabs((prev) => [
        ...prev,
        { path: relPath, savedContent: '', content: '', loading: true, error: '' },
      ]);
      try {
        const res = await api.readFile(chat.id, relPath);
        setOpenTabs((prev) =>
          prev.map((t) =>
            t.path === relPath
              ? res.ok
                ? { ...t, savedContent: res.content, content: res.content, loading: false, error: '' }
                : { ...t, loading: false, error: res.error || 'Could not open file.' }
              : t,
          ),
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setOpenTabs((prev) =>
          prev.map((t) => (t.path === relPath ? { ...t, loading: false, error: msg } : t)),
        );
      }
    },
    [chat.id, openTabs],
  );

  const closeFileTab = (relPath: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t.path !== relPath);
      if (activeFilePath === relPath) {
        setActiveFilePath(next.length > 0 ? next[next.length - 1].path : '');
      }
      return next;
    });
  };

  const handleSaveFile = useCallback(async () => {
    if (!activeFileTab || savingFile) return;
    setSavingFile(true);
    setSaveNotice('');
    try {
      const res = await api.saveFile(chat.id, {
        path: activeFileTab.path,
        content: activeFileTab.content,
        editedByUserId: user.id,
      });
      if (res.pendingApproval) {
        setSaveNotice('Sent edit to Leader for approval');
      } else {
        setOpenTabs((prev) =>
          prev.map((t) => (t.path === activeFileTab.path ? { ...t, savedContent: t.content } : t)),
        );
        setSaveNotice('Saved');
        setTimeout(() => setSaveNotice((cur) => (cur === 'Saved' ? '' : cur)), 1800);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setOpenTabs((prev) =>
        prev.map((t) => (t.path === activeFileTab.path ? { ...t, error: msg } : t)),
      );
    } finally {
      setSavingFile(false);
    }
  }, [activeFileTab, chat.id, savingFile, user.id]);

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
    setOpenTabs([]);
    setActiveFilePath('');
    setRemoteUpdateNotice(null);
    loadTree();
  }, [chat.id, chat.folderPath, chat.notes, loadTree]);

  useEffect(() => {
    if (activeTab === 'changes') loadGit();
    if (activeTab === 'code' && chat.folderPath && tree.length === 0) loadTree();
  }, [activeTab, chat.folderPath, loadGit, loadTree, tree.length]);

  useEffect(() => {
    if (highlightedArtifactId) setSelectedArtId(highlightedArtifactId);
  }, [highlightedArtifactId]);

  useEffect(() => {
    if (!lastSavedFileEvent || lastSavedFileEvent.chatId !== chat.id) return;
    loadTree();
    const target = openTabs.find((t) => t.path === lastSavedFileEvent.path);
    if (!target) return;
    const dirty = target.content !== target.savedContent;
    if (!dirty) {
      setOpenTabs((prev) =>
        prev.map((t) =>
          t.path === lastSavedFileEvent.path
            ? { ...t, savedContent: lastSavedFileEvent.content, content: lastSavedFileEvent.content }
            : t,
        ),
      );
      if (activeFilePath === lastSavedFileEvent.path) {
        setSaveNotice(`Updated by ${lastSavedFileEvent.editedByName}`);
        setTimeout(() => setSaveNotice(''), 2500);
      }
    } else if (activeFilePath === lastSavedFileEvent.path) {
      setRemoteUpdateNotice({
        path: lastSavedFileEvent.path,
        by: lastSavedFileEvent.editedByName,
        content: lastSavedFileEvent.content,
      });
    }
  }, [lastSavedFileEvent]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredTree = useMemo(() => filterTree(tree, treeFilter), [tree, treeFilter]);
  const activeArt = artifacts.find((a) => a.id === selectedArtId) || artifacts[0] || null;

  const lanUrl = network?.lanUrls?.[0] || network?.localUrl || window.location.origin;
  const publicUrl = network?.tunnel?.publicUrl || network?.publicUrl || '';
  const bestShareBase = publicUrl || lanUrl;
  const secureToken = buildSecureInviteToken(bestShareBase, chat.inviteCode, chat.joinSecret || '');
  const directWebLink = `${bestShareBase}/?join=${chat.inviteCode}${chat.joinSecret ? `&s=${chat.joinSecret}` : ''}`;

  const copyText = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? '' : cur)), 1800);
  };

  return (
    <aside
      style={fullScreen ? undefined : { width: `${widthPercent}%` }}
      className={
        fullScreen
          ? 'fixed inset-0 z-40 flex h-screen w-screen flex-col bg-[#050608]'
          : 'flex h-full min-w-[360px] shrink-0 flex-col border-l border-white/[0.07] bg-[#08090C]'
      }
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-[#06070A] px-3 py-2">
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
            onClick={() => onChangeTab('terminal')}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              activeTab === 'terminal'
                ? 'bg-violet-600/25 text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Terminal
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

        <div className="flex items-center gap-1.5">
          {fullScreen && (
            <button
              onClick={onToggleFullScreen}
              className="flex items-center gap-1.5 rounded-lg bg-violet-600/20 px-2.5 py-1 text-xs font-medium text-violet-200 ring-1 ring-violet-500/35 hover:bg-violet-600/30"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Back to Chat
            </button>
          )}
          <button
            onClick={onToggleFullScreen}
            title={fullScreen ? 'Exit full screen' : 'Full screen editor'}
            className="flex items-center gap-1 rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
          >
            {fullScreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          {!fullScreen && (
            <button
              onClick={onClose}
              title="Close panel"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: VS CODE-GRADE FILE EXPLORER + CODEMIRROR 6 EDITOR */}
      {activeTab === 'code' && (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {!chat.folderPath ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 ring-1 ring-emerald-500/25">
                <FolderOpen className="h-6 w-6 text-emerald-400" />
              </div>
              <h3 className="text-sm font-semibold text-white">Link a Project Folder to Code</h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-400">
                Browse files, edit code with syntax highlighting, and collaborate live with teammates &amp; AI.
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
              {/* Collapsible File Tree */}
              {showTree && (
                <div className="flex w-52 shrink-0 flex-col border-r border-white/[0.06] bg-[#06070A]">
                  <div className="flex items-center justify-between gap-1 border-b border-white/[0.05] px-2.5 py-2">
                    <span className="truncate font-mono text-[10.5px] font-medium text-zinc-400" title={chat.folderPath}>
                      {chat.folderPath.split(/[\\/]/).filter(Boolean).pop() || 'Explorer'}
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

                  <div className="border-b border-white/[0.05] p-2">
                    <div className="flex items-center gap-1.5 rounded-lg bg-[#0D1017] px-2 py-1 ring-1 ring-white/[0.06]">
                      <Search className="h-3 w-3 text-zinc-500" />
                      <input
                        value={treeFilter}
                        onChange={(e) => setTreeFilter(e.target.value)}
                        placeholder="Search files..."
                        className="w-full bg-transparent text-[11px] text-zinc-200 placeholder:text-zinc-600 focus:outline-none"
                      />
                    </div>
                  </div>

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
                      className="border-b border-white/[0.06] bg-violet-500/[0.08] p-2"
                    >
                      <input
                        autoFocus
                        value={newFilePath}
                        onChange={(e) => setNewFilePath(e.target.value)}
                        placeholder="src/file.ts"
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
                          selectedPath={activeFilePath}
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

              {/* Editor Workspace Area */}
              <div className="relative flex min-w-0 flex-1 flex-col bg-[#040507]">
                {/* Multi-File Tabs + Editor Controls */}
                <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] bg-[#080A0F] px-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1.5">
                    <button
                      onClick={() => setShowTree((v) => !v)}
                      title={showTree ? 'Hide explorer' : 'Show explorer'}
                      className="shrink-0 rounded-md p-1.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
                    >
                      <Folder className="h-3.5 w-3.5" />
                    </button>

                    {openTabs.length === 0 ? (
                      <span className="px-2 text-xs text-zinc-500">Pick a file from the explorer</span>
                    ) : (
                      openTabs.map((tab) => {
                        const isActive = tab.path === activeFilePath;
                        const tabDirty = tab.content !== tab.savedContent;
                        const name = tab.path.split('/').pop() || tab.path;
                        return (
                          <div
                            key={tab.path}
                            onClick={() => setActiveFilePath(tab.path)}
                            title={tab.path}
                            className={`group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition ${
                              isActive
                                ? 'bg-[#141824] text-white ring-1 ring-white/[0.09]'
                                : 'text-zinc-500 hover:bg-white/[0.04] hover:text-zinc-300'
                            }`}
                          >
                            <FileCode2 className={`h-3 w-3 ${isActive ? 'text-violet-400' : 'text-zinc-600'}`} />
                            <span className="max-w-[140px] truncate font-mono text-[11.5px]">{name}</span>
                            {tabDirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                closeFileTab(tab.path);
                              }}
                              className="rounded p-0.5 text-zinc-600 opacity-60 hover:bg-white/[0.1] hover:text-white group-hover:opacity-100"
                            >
                              <X className="h-2.5 w-2.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Right Editor Controls */}
                  <div className="flex shrink-0 items-center gap-1.5 py-1">
                    {saveNotice && (
                      <span className="text-[11px] font-medium text-emerald-400">{saveNotice}</span>
                    )}
                    {activeFileTab && (
                      <>
                        <button
                          onClick={() => onMentionFileInChat(activeFileTab.path)}
                          title="Mention file in chat"
                          className="flex items-center gap-1 rounded-lg bg-white/[0.05] px-2 py-1 text-[11px] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
                        >
                          <MessageSquareShare className="h-3 w-3 text-violet-400" />
                        </button>
                        <button
                          disabled={!isDirty || savingFile}
                          onClick={handleSaveFile}
                          title="Save (Ctrl+S)"
                          className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-35"
                        >
                          <Save className="h-3 w-3" />
                          {savingFile ? '...' : 'Save'}
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => setShowEditorSettings((v) => !v)}
                      title="Editor Settings (Font, Theme, Wrap, Tab Size)"
                      className={`rounded-lg p-1.5 transition ${
                        showEditorSettings
                          ? 'bg-violet-500/20 text-violet-300'
                          : 'text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Editor Settings Popover */}
                {showEditorSettings && (
                  <div className="absolute right-3 top-11 z-30 w-64 space-y-3 rounded-2xl border border-white/[0.1] bg-[#0D1017] p-3.5 text-xs shadow-2xl">
                    <div className="flex items-center justify-between font-semibold text-white">
                      <span>Editor Settings</span>
                      <button onClick={() => setShowEditorSettings(false)} className="text-zinc-500 hover:text-white">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] text-zinc-400">Color Theme</label>
                      <div className="grid grid-cols-3 gap-1">
                        {(['obsidian', 'tokyo', 'emerald'] as const).map((th) => (
                          <button
                            key={th}
                            onClick={() => updateEditorSettings({ theme: th })}
                            className={`rounded-lg py-1 text-[11px] capitalize transition ${
                              editorSettings.theme === th
                                ? 'bg-violet-600 font-semibold text-white'
                                : 'bg-white/[0.05] text-zinc-400 hover:text-white'
                            }`}
                          >
                            {th}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-zinc-400">Font Size ({editorSettings.fontSize}px)</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => updateEditorSettings({ fontSize: Math.max(11, editorSettings.fontSize - 1) })}
                          className="rounded bg-white/[0.07] px-2 py-0.5 text-zinc-200 hover:bg-white/[0.14]"
                        >
                          -
                        </button>
                        <button
                          onClick={() => updateEditorSettings({ fontSize: Math.min(20, editorSettings.fontSize + 1) })}
                          className="rounded bg-white/[0.07] px-2 py-0.5 text-zinc-200 hover:bg-white/[0.14]"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-zinc-400">Tab Size</span>
                      <div className="flex gap-1">
                        {[2, 4].map((sz) => (
                          <button
                            key={sz}
                            onClick={() => updateEditorSettings({ tabSize: sz })}
                            className={`rounded px-2.5 py-0.5 text-[11px] ${
                              editorSettings.tabSize === sz
                                ? 'bg-violet-600 text-white'
                                : 'bg-white/[0.06] text-zinc-400'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between text-[11px] text-zinc-300">
                      <span>Word Wrap</span>
                      <input
                        type="checkbox"
                        checked={editorSettings.wordWrap}
                        onChange={(e) => updateEditorSettings({ wordWrap: e.target.checked })}
                        className="accent-violet-500"
                      />
                    </label>

                    <label className="flex cursor-pointer items-center justify-between text-[11px] text-zinc-300">
                      <span>Line Numbers</span>
                      <input
                        type="checkbox"
                        checked={editorSettings.lineNumbers}
                        onChange={(e) => updateEditorSettings({ lineNumbers: e.target.checked })}
                        className="accent-violet-500"
                      />
                    </label>
                  </div>
                )}

                {remoteUpdateNotice && remoteUpdateNotice.path === activeFilePath && (
                  <div className="flex items-center justify-between border-b border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                    <span>
                      <strong>{remoteUpdateNotice.by}</strong> saved updates to this file.
                    </span>
                    <button
                      onClick={() => {
                        setOpenTabs((prev) =>
                          prev.map((t) =>
                            t.path === remoteUpdateNotice.path
                              ? { ...t, savedContent: remoteUpdateNotice.content, content: remoteUpdateNotice.content }
                              : t,
                          ),
                        );
                        setRemoteUpdateNotice(null);
                      }}
                      className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-semibold text-black"
                    >
                      Reload
                    </button>
                  </div>
                )}

                {activeFileTab?.error && (
                  <div className="border-b border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    {activeFileTab.error}
                  </div>
                )}

                {activeFileTab?.loading ? (
                  <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Opening {activeFileTab.path}...
                  </div>
                ) : activeFileTab ? (
                  <CodeEditor
                    filePath={activeFileTab.path}
                    value={activeFileTab.content}
                    settings={editorSettings}
                    onChange={(val) =>
                      setOpenTabs((prev) =>
                        prev.map((t) => (t.path === activeFileTab.path ? { ...t, content: val } : t)),
                      )
                    }
                    onSave={handleSaveFile}
                  />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-zinc-500">
                    <Code2 className="mb-2.5 h-9 w-9 text-zinc-700" />
                    <p className="font-medium text-zinc-300">Peaceful VS Code-Style Editor</p>
                    <p className="mt-1 max-w-xs leading-relaxed">
                      Open multiple files in tabs, edit with full syntax highlighting, press{' '}
                      <code className="rounded bg-white/[0.07] px-1 py-0.5 text-zinc-300">Ctrl+F</code> to find,{' '}
                      <code className="rounded bg-white/[0.07] px-1 py-0.5 text-zinc-300">Ctrl+S</code> to save, or click{' '}
                      <strong>Full Screen</strong> above.
                    </p>
                  </div>
                )}

                {/* VS Code-style Bottom Status Bar */}
                <div className="flex items-center justify-between border-t border-white/[0.06] bg-[#07090D] px-3 py-1 font-mono text-[10.5px] text-zinc-500">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-emerald-400/90">
                      <GitBranch className="h-3 w-3" />
                      {chat.branchName}
                    </span>
                    {activeFileTab && <span>{activeFileTab.path}</span>}
                  </div>
                  <div className="flex items-center gap-3">
                    {activeFileTab && <span>{detectLanguageLabel(activeFileTab.path)}</span>}
                    <span>Spaces: {editorSettings.tabSize}</span>
                    <span>UTF-8</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1.5: INTEGRATED CODEBASE TERMINAL */}
      {activeTab === 'terminal' && (
        <div className="flex min-h-0 flex-1 flex-col bg-[#040507] font-mono text-xs">
          <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#080A0F] px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2 text-[11px] text-zinc-400">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span className="truncate">
                {chat.folderPath || 'No folder linked — link a folder in Code tab'}
              </span>
            </div>
            {termHistory.length > 0 && (
              <button
                onClick={() => setTermHistory([])}
                className="rounded px-2 py-0.5 text-[10.5px] text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
              >
                Clear
              </button>
            )}
          </div>

          <div className="code-scroll flex-1 space-y-3 overflow-y-auto p-3.5">
            {termHistory.length === 0 ? (
              <div className="text-[11.5px] leading-relaxed text-zinc-600">
                Integrated Workspace Terminal ({chat.branchName}).
                <br />
                Run builds, tests, git commands, or linters directly inside your linked codebase.
              </div>
            ) : (
              termHistory.map((item) => (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center gap-2 text-emerald-400">
                    <span>$</span>
                    <span className="text-zinc-100">{item.cmd}</span>
                  </div>
                  <pre
                    className={`whitespace-pre-wrap break-words pl-3 text-[11.5px] leading-5 ${
                      item.pending
                        ? 'text-amber-300'
                        : item.ok
                          ? 'text-zinc-300'
                          : 'text-rose-300'
                    }`}
                  >
                    {item.output}
                  </pre>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const cmd = termCmd.trim();
              if (!cmd || termRunning || !chat.folderPath) return;
              setTermRunning(true);
              setTermCmd('');
              setCmdRecallIdx(-1);
              try {
                const res = await api.runTerminal(chat.id, cmd, user.id);
                setTermHistory((prev) => [
                  ...prev,
                  {
                    id: `${Date.now()}`,
                    cmd,
                    output: res.output,
                    ok: res.ok,
                    pending: res.pendingApproval,
                  },
                ]);
              } catch (err) {
                setTermHistory((prev) => [
                  ...prev,
                  {
                    id: `${Date.now()}`,
                    cmd,
                    output: err instanceof Error ? err.message : String(err),
                    ok: false,
                  },
                ]);
              } finally {
                setTermRunning(false);
              }
            }}
            className="flex items-center gap-2 border-t border-white/[0.07] bg-[#080A0F] px-3.5 py-2.5"
          >
            <span className="text-emerald-400">$</span>
            <input
              disabled={!chat.folderPath || termRunning}
              value={termCmd}
              onChange={(e) => setTermCmd(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp' && termHistory.length > 0) {
                  e.preventDefault();
                  const nextIdx = Math.min(termHistory.length - 1, cmdRecallIdx + 1);
                  setCmdRecallIdx(nextIdx);
                  setTermCmd(termHistory[termHistory.length - 1 - nextIdx].cmd);
                } else if (e.key === 'ArrowDown' && cmdRecallIdx >= 0) {
                  e.preventDefault();
                  const nextIdx = cmdRecallIdx - 1;
                  setCmdRecallIdx(nextIdx);
                  setTermCmd(nextIdx >= 0 ? termHistory[termHistory.length - 1 - nextIdx].cmd : '');
                }
              }}
              placeholder={
                chat.folderPath
                  ? termRunning
                    ? 'Running command...'
                    : 'Enter shell command (e.g. git status, npm test)...'
                  : 'Link a project folder first...'
              }
              className="flex-1 bg-transparent text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none disabled:opacity-50"
            />
            {termRunning && <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-400" />}
          </form>
        </div>
      )}

      {/* TAB 2: GIT CHANGES & ARTIFACTS */}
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
                ? 'Linked folder is not a git repo yet. You can still edit all files in the Code tab.'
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

      {/* TAB 3: SECURE INVITE, VERIFIED PUBLIC TUNNEL & CHAT INFO */}
      {activeTab === 'info' && (
        <div className="flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          {/* Secure Share & Public Internet Tunnel */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                Invite Friends (Secure)
              </span>
              {isLeader && (
                <button
                  onClick={onRotateInvite}
                  title="Revoke old invite tokens and generate a fresh code"
                  className="flex items-center gap-1 text-[10.5px] text-zinc-500 hover:text-amber-300"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Invite
                </button>
              )}
            </div>

            <div className="space-y-3 rounded-xl bg-[#0D1017] p-3.5 ring-1 ring-white/[0.06]">
              {/* Primary Secure Copy Button */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500">
                    <Lock className="h-3 w-3 text-emerald-400" />
                    Current Host ({publicUrl ? 'Public Internet' : 'Local Wi-Fi'})
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-zinc-300">
                    <span>{revealUrl ? bestShareBase : maskUrl(bestShareBase)}</span>
                    <button
                      onClick={() => setRevealUrl((v) => !v)}
                      title={revealUrl ? 'Hide host URL' : 'Reveal host URL'}
                      className="rounded p-0.5 text-zinc-500 hover:text-zinc-200"
                    >
                      {revealUrl ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => copyText('host', bestShareBase)}
                  className="shrink-0 rounded-lg bg-white/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.14]"
                >
                  {copiedKey === 'host' ? 'Copied!' : 'Copy Host'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => copyText('secure', secureToken)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  {copiedKey === 'secure' ? <Check className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {copiedKey === 'secure' ? 'Copied Token!' : 'Copy Secure Token'}
                </button>
                <button
                  onClick={() => copyText('web', directWebLink)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.13]"
                >
                  {copiedKey === 'web' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'web' ? 'Copied Link!' : 'Copy Web Link'}
                </button>
              </div>

              <p className="text-[11px] leading-relaxed text-zinc-500">
                <strong>Secure Token</strong> hides your raw IP/URL visually — your friend just pastes it in Workspace → <strong>Join</strong>.
              </p>

              {/* Public Internet Share Tunnel */}
              <div className="space-y-2 border-t border-white/[0.06] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 font-medium text-zinc-200">
                      <Globe className={`h-3.5 w-3.5 ${publicUrl ? 'text-emerald-400' : 'text-zinc-500'}`} />
                      Share Over Internet (Non-LAN)
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-zinc-500">
                      {publicUrl
                        ? `Verified live via ${network?.tunnel?.provider || 'tunnel'}`
                        : 'Click Go Public so friends on any Wi-Fi can join'}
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
                          await onStartTunnel(tunnelProvider);
                        } finally {
                          setTunnelLoading(false);
                        }
                      }}
                      className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
                    >
                      {tunnelLoading && <Loader2 className="h-3 w-3 animate-spin" />}
                      {tunnelLoading ? 'Verifying...' : 'Go Public'}
                    </button>
                  )}
                </div>

                {!publicUrl && (
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>Tunnel engine:</span>
                    <select
                      value={tunnelProvider}
                      onChange={(e) => setTunnelProvider(e.target.value as typeof tunnelProvider)}
                      className="rounded-lg border border-white/[0.08] bg-[#050608] px-2 py-1 text-[11px] text-zinc-300 focus:outline-none"
                    >
                      <option value="auto">Auto (Built-in Localtunnel)</option>
                      <option value="cloudflared">Cloudflare Quick Tunnel</option>
                      <option value="localhost.run">localhost.run (SSH)</option>
                    </select>
                  </div>
                )}

                {network?.tunnel?.error && (
                  <div className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
                    {network.tunnel.error}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Folder & Permissions */}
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

          {/* AI Models in Chat */}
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
                Human-only chat. Add Gemini, ChatGPT, Claude, or Ollama anytime.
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
