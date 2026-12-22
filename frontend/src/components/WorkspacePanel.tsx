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
  Palette,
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
import { useWorkspaceTheme } from '../themeContext';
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
  onOpenThemeStudio: () => void;
  onOpenEditorSettings?: () => void;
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
          className="flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-xs text-[var(--ws-text-secondary)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
        >
          {isOpen ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--ws-text-muted)]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--ws-text-muted)]" />
          )}
          <Folder className="h-3.5 w-3.5 shrink-0 text-amber-500" />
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
      className={`flex w-full items-center gap-1.5 rounded-lg py-1.5 pr-2 text-left text-xs transition ${
        active
          ? 'bg-[var(--ws-accent-soft)] font-semibold text-[var(--ws-text)]'
          : 'text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
      }`}
    >
      <FileCode2
        className={`h-3.5 w-3.5 shrink-0 ${
          active ? 'text-[var(--ws-accent-text)]' : 'text-[var(--ws-text-muted)]'
        }`}
      />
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
  onOpenThemeStudio,
  onOpenEditorSettings,
}) => {
  const { prefs } = useWorkspaceTheme();
  const isDesktop = Boolean(window.workspaceDesktop?.isDesktop);
  const isLeader = chat.leaderUserId === user.id;

  // Editor settings derived from global Preferences (with quick local overrides synced)
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(() => ({
    fontSize: prefs.editorFontSize,
    fontFamily: prefs.editorFontFamily,
    tabSize: prefs.editorTabSize,
    wordWrap: prefs.editorWordWrap,
    lineNumbers: prefs.editorLineNumbers,
    highlightActiveLine: prefs.editorHighlightActiveLine,
    autoSave: prefs.editorAutoSave,
  }));
  const [showEditorSettings, setShowEditorSettings] = useState(false);

  useEffect(() => {
    setEditorSettings({
      fontSize: prefs.editorFontSize,
      fontFamily: prefs.editorFontFamily,
      tabSize: prefs.editorTabSize,
      wordWrap: prefs.editorWordWrap,
      lineNumbers: prefs.editorLineNumbers,
      highlightActiveLine: prefs.editorHighlightActiveLine,
      autoSave: prefs.editorAutoSave,
    });
  }, [
    prefs.editorFontSize,
    prefs.editorFontFamily,
    prefs.editorTabSize,
    prefs.editorWordWrap,
    prefs.editorLineNumbers,
    prefs.editorHighlightActiveLine,
    prefs.editorAutoSave,
  ]);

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
  const [revealUrl, setRevealUrl] = useState(!prefs.maskHostUrlByDefault);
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

  // Optional Auto-Save after 1.5s typing pause
  useEffect(() => {
    if (prefs.editorAutoSave !== 'delay' || !isDirty || savingFile) return;
    const t = setTimeout(() => {
      handleSaveFile();
    }, 1500);
    return () => clearTimeout(t);
  }, [prefs.editorAutoSave, isDirty, savingFile, handleSaveFile]);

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
          ? 'ws-panel fixed inset-0 z-40 flex h-screen w-screen flex-col'
          : 'ws-panel flex h-full min-w-[380px] shrink-0 flex-col overflow-hidden border-l'
      }
    >
      {/* Top Bar */}
      <div className="ws-header flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
        <div className="ws-card flex items-center gap-1 rounded-xl border p-1">
          <button
            onClick={() => onChangeTab('code')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'code'
                ? 'ws-accent-soft text-[var(--ws-text)]'
                : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            Code
          </button>
          <button
            onClick={() => onChangeTab('terminal')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'terminal'
                ? 'ws-accent-soft text-[var(--ws-text)]'
                : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            Terminal
          </button>
          <button
            onClick={() => onChangeTab('changes')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'changes'
                ? 'ws-accent-soft text-[var(--ws-text)]'
                : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
            }`}
          >
            <FileDiff className="h-3.5 w-3.5" />
            Changes{artifacts.length > 0 ? ` (${artifacts.length})` : ''}
          </button>
          <button
            onClick={() => onChangeTab('info')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === 'info'
                ? 'ws-accent-soft text-[var(--ws-text)]'
                : 'text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]'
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
              className="ws-accent-soft flex items-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] px-3 py-1.5 text-xs font-semibold hover:brightness-110"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Back to Chat
            </button>
          )}
          <button
            onClick={onToggleFullScreen}
            title={fullScreen ? 'Exit full screen (Esc)' : 'Full screen editor'}
            className="flex items-center gap-1 rounded-lg p-1.5 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
          >
            {fullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          {!fullScreen && (
            <button
              onClick={onClose}
              title="Close panel"
              className="rounded-lg p-1.5 text-[var(--ws-text-muted)] transition hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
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
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10">
                <FolderOpen className="h-7 w-7 text-emerald-500" />
              </div>
              <h3 className="text-base font-semibold text-[var(--ws-text)]">
                Link a Project Folder to Code
              </h3>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--ws-text-muted)]">
                Browse files, edit code with syntax highlighting, and collaborate live with teammates &amp; AI.
              </p>
              {isDesktop ? (
                <button
                  onClick={() => onPickFolder()}
                  className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-black hover:bg-emerald-400"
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
                    className="ws-input flex-1 rounded-xl border px-3 py-2 font-mono text-xs focus:outline-none"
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
                <div className="ws-sidebar flex w-56 shrink-0 flex-col border-r">
                  <div className="flex items-center justify-between gap-1 border-b border-[var(--ws-border)] px-3 py-2">
                    <span
                      className="truncate font-mono text-[11px] font-semibold text-[var(--ws-text-secondary)]"
                      title={chat.folderPath}
                    >
                      {chat.folderPath.split(/[\\/]/).filter(Boolean).pop() || 'Explorer'}
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={() => setCreatingFile((v) => !v)}
                        title="New File"
                        className="rounded p-1 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={loadTree}
                        title="Refresh files"
                        className="rounded p-1 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${treeLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                  </div>

                  <div className="border-b border-[var(--ws-border)] p-2">
                    <div className="ws-input flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5">
                      <Search className="h-3.5 w-3.5 text-[var(--ws-text-muted)]" />
                      <input
                        value={treeFilter}
                        onChange={(e) => setTreeFilter(e.target.value)}
                        placeholder="Search files..."
                        className="w-full bg-transparent text-xs text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none"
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
                      className="border-b border-[var(--ws-border)] bg-[var(--ws-accent-soft)] p-2"
                    >
                      <input
                        autoFocus
                        value={newFilePath}
                        onChange={(e) => setNewFilePath(e.target.value)}
                        placeholder="src/file.ts"
                        className="ws-input w-full rounded-md border px-2 py-1 font-mono text-xs focus:outline-none"
                      />
                      <div className="mt-1.5 flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setCreatingFile(false)}
                          className="rounded px-2 py-0.5 text-[11px] text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="ws-accent-btn rounded px-2.5 py-0.5 text-[11px] font-semibold"
                        >
                          Create
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="code-scroll flex-1 overflow-y-auto p-1.5">
                    {filteredTree.length === 0 ? (
                      <div className="px-2 py-6 text-center text-xs text-[var(--ws-text-muted)]">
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
              <div className="ws-canvas relative flex min-w-0 flex-1 flex-col">
                {/* Multi-File Tabs + Editor Controls */}
                <div className="ws-header flex items-center justify-between gap-2 border-b px-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1.5">
                    <button
                      onClick={() => setShowTree((v) => !v)}
                      title={showTree ? 'Hide explorer' : 'Show explorer'}
                      className="shrink-0 rounded-lg p-1.5 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
                    >
                      <Folder className="h-4 w-4" />
                    </button>

                    {openTabs.length === 0 ? (
                      <span className="px-2 text-xs text-[var(--ws-text-muted)]">
                        Pick a file from the explorer
                      </span>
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
                            className={`group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                              isActive
                                ? 'border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] font-semibold text-[var(--ws-text)]'
                                : 'border-transparent text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
                            }`}
                          >
                            <FileCode2
                              className={`h-3.5 w-3.5 ${
                                isActive ? 'text-[var(--ws-accent-text)]' : 'text-[var(--ws-text-muted)]'
                              }`}
                            />
                            <span className="max-w-[150px] truncate font-mono text-xs">{name}</span>
                            {tabDirty && <span className="h-2 w-2 rounded-full bg-amber-400" />}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                closeFileTab(tab.path);
                              }}
                              className="rounded p-0.5 text-[var(--ws-text-muted)] opacity-60 hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)] group-hover:opacity-100"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Right Editor Controls */}
                  <div className="flex shrink-0 items-center gap-1.5 py-1">
                    {saveNotice && (
                      <span className="text-xs font-medium text-emerald-500">{saveNotice}</span>
                    )}
                    {activeFileTab && (
                      <>
                        <button
                          onClick={() => onMentionFileInChat(activeFileTab.path)}
                          title="Mention file in chat"
                          className="flex items-center gap-1 rounded-lg border border-[var(--ws-border)] bg-[var(--ws-bg-card)] px-2 py-1 text-xs text-[var(--ws-text-secondary)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
                        >
                          <MessageSquareShare className="h-3.5 w-3.5 text-[var(--ws-accent-text)]" />
                        </button>
                        <button
                          disabled={!isDirty || savingFile}
                          onClick={handleSaveFile}
                          title="Save (Ctrl+S)"
                          className="flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-black transition hover:bg-emerald-400 disabled:opacity-35"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {savingFile ? '...' : 'Save'}
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => setShowEditorSettings((v) => !v)}
                      title="Editor Settings (Font, Wrap, Tab Size, Theme Studio)"
                      className={`rounded-lg p-1.5 transition ${
                        showEditorSettings
                          ? 'ws-accent-soft'
                          : 'text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]'
                      }`}
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Editor Settings Popover */}
                {showEditorSettings && (
                  <div className="ws-elevated absolute right-3 top-12 z-30 w-68 space-y-3 rounded-2xl border p-4 text-xs shadow-2xl">
                    <div className="flex items-center justify-between font-semibold text-[var(--ws-text)]">
                      <span>Editor Settings</span>
                      <button
                        onClick={() => setShowEditorSettings(false)}
                        className="text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        setShowEditorSettings(false);
                        if (onOpenEditorSettings) onOpenEditorSettings();
                        else onOpenThemeStudio();
                      }}
                      className="ws-accent-soft flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--ws-border-strong)] py-2 text-xs font-semibold transition hover:brightness-110"
                    >
                      <Palette className="h-3.5 w-3.5" />
                      All Editor Preferences &amp; Themes →
                    </button>

                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ws-text-secondary)]">
                        Font Size ({editorSettings.fontSize}px)
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            updateEditorSettings({ fontSize: Math.max(11, editorSettings.fontSize - 1) })
                          }
                          className="rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-2.5 py-0.5 text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                        >
                          -
                        </button>
                        <button
                          onClick={() =>
                            updateEditorSettings({ fontSize: Math.min(22, editorSettings.fontSize + 1) })
                          }
                          className="rounded-lg border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-2.5 py-0.5 text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ws-text-secondary)]">Tab Size</span>
                      <div className="flex gap-1">
                        {[2, 4].map((sz) => (
                          <button
                            key={sz}
                            onClick={() => updateEditorSettings({ tabSize: sz })}
                            className={`rounded-lg px-2.5 py-0.5 text-xs font-medium ${
                              editorSettings.tabSize === sz
                                ? 'ws-accent-btn'
                                : 'border border-[var(--ws-border)] bg-[var(--ws-bg-card)] text-[var(--ws-text-muted)]'
                            }`}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center justify-between text-[var(--ws-text-secondary)]">
                      <span>Word Wrap</span>
                      <input
                        type="checkbox"
                        checked={editorSettings.wordWrap}
                        onChange={(e) => updateEditorSettings({ wordWrap: e.target.checked })}
                        className="accent-violet-500"
                      />
                    </label>

                    <label className="flex cursor-pointer items-center justify-between text-[var(--ws-text-secondary)]">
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
                  <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-500">
                    <span>
                      <strong>{remoteUpdateNotice.by}</strong> saved updates to this file.
                    </span>
                    <button
                      onClick={() => {
                        setOpenTabs((prev) =>
                          prev.map((t) =>
                            t.path === remoteUpdateNotice.path
                              ? {
                                  ...t,
                                  savedContent: remoteUpdateNotice.content,
                                  content: remoteUpdateNotice.content,
                                }
                              : t,
                          ),
                        );
                        setRemoteUpdateNotice(null);
                      }}
                      className="rounded bg-amber-400 px-2 py-0.5 text-[11px] font-semibold text-black"
                    >
                      Reload
                    </button>
                  </div>
                )}

                {activeFileTab?.error && (
                  <div className="border-b border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-400">
                    {activeFileTab.error}
                  </div>
                )}

                {activeFileTab?.loading ? (
                  <div className="flex flex-1 items-center justify-center text-xs text-[var(--ws-text-muted)]">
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
                  <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-[var(--ws-text-muted)]">
                    <Code2 className="mb-3 h-10 w-10 opacity-40" />
                    <p className="text-sm font-semibold text-[var(--ws-text)]">
                      VS Code-Grade Embedded Editor
                    </p>
                    <p className="mt-1.5 max-w-xs leading-relaxed">
                      Open multiple files in tabs, edit with themed syntax highlighting, press{' '}
                      <code className="rounded bg-[var(--ws-accent-soft)] px-1.5 py-0.5 text-[var(--ws-accent-text)]">
                        Ctrl+F
                      </code>{' '}
                      to find,{' '}
                      <code className="rounded bg-[var(--ws-accent-soft)] px-1.5 py-0.5 text-[var(--ws-accent-text)]">
                        Ctrl+S
                      </code>{' '}
                      to save, or click <strong>Full Screen</strong> above.
                    </p>
                  </div>
                )}

                {/* Editor Footer Strip */}
                <div className="ws-header flex items-center justify-between border-t px-3 py-1 font-mono text-[11px] text-[var(--ws-text-muted)]">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1 text-emerald-500">
                      <GitBranch className="h-3 w-3" />
                      {chat.branchName}
                    </span>
                    {activeFileTab && <span className="truncate">{activeFileTab.path}</span>}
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
        <div className="ws-canvas flex min-h-0 flex-1 flex-col font-mono text-xs">
          <div className="ws-header flex items-center justify-between border-b px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--ws-text-secondary)]">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
              <span className="truncate">
                {chat.folderPath || 'No folder linked — link a folder in Code tab'}
              </span>
            </div>
            {termHistory.length > 0 && (
              <button
                onClick={() => setTermHistory([])}
                className="rounded-lg px-2 py-0.5 text-[11px] text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-[var(--ws-text)]"
              >
                Clear
              </button>
            )}
          </div>

          <div className="code-scroll flex-1 space-y-3 overflow-y-auto p-4">
            {termHistory.length === 0 ? (
              <div className="text-xs leading-relaxed text-[var(--ws-text-muted)]">
                Integrated Workspace Terminal ({chat.branchName}).
                <br />
                Run builds, tests, git commands, or linters directly inside your linked codebase.
              </div>
            ) : (
              termHistory.map((item) => (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center gap-2 text-emerald-500">
                    <span>$</span>
                    <span className="text-[var(--ws-text)]">{item.cmd}</span>
                  </div>
                  <pre
                    className={`whitespace-pre-wrap break-words pl-3 text-xs leading-5 ${
                      item.pending
                        ? 'text-amber-500'
                        : item.ok
                          ? 'text-[var(--ws-text-secondary)]'
                          : 'text-rose-500'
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
            className="ws-header flex items-center gap-2 border-t px-3.5 py-3"
          >
            <span className="text-emerald-500">$</span>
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
              className="flex-1 bg-transparent text-xs text-[var(--ws-text)] placeholder:text-[var(--ws-text-muted)] focus:outline-none disabled:opacity-50"
            />
            {termRunning && <Loader2 className="h-4 w-4 animate-spin text-[var(--ws-accent-text)]" />}
          </form>
        </div>
      )}

      {/* TAB 2: GIT CHANGES & ARTIFACTS */}
      {activeTab === 'changes' && (
        <div className="code-scroll flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ws-text)]">
              <GitBranch className="h-4 w-4 text-emerald-500" />
              {gitInfo?.isGit ? `Branch: ${gitInfo.branch}` : 'Git Status'}
            </div>
            <button
              onClick={loadGit}
              className="flex items-center gap-1 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-bg-card)] px-3 py-1.5 text-xs text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {gitInfo?.isGit ? (
            <>
              <div className="ws-card rounded-2xl border p-3.5">
                <div className="mb-1.5 text-xs font-semibold text-[var(--ws-text-muted)]">
                  Modified Files
                </div>
                <pre className="font-mono text-xs text-[var(--ws-text)]">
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
                  className="ws-input flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-black hover:bg-emerald-400"
                >
                  Commit &amp; Push
                </button>
              </form>

              {gitActionMsg && (
                <pre className="ws-card rounded-xl border p-3 font-mono text-xs text-[var(--ws-text-secondary)]">
                  {gitActionMsg}
                </pre>
              )}

              {gitInfo.diff && (
                <div className="ws-card overflow-hidden rounded-2xl border">
                  <div className="border-b border-[var(--ws-border)] px-3.5 py-2 text-xs font-semibold text-[var(--ws-text-muted)]">
                    Uncommitted Diff
                  </div>
                  <pre className="code-scroll max-h-64 overflow-auto p-3 font-mono text-xs leading-5">
                    {gitInfo.diff.split('\n').map((line, i) => (
                      <div
                        key={i}
                        className={
                          line.startsWith('+') && !line.startsWith('+++')
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : line.startsWith('-') && !line.startsWith('---')
                              ? 'bg-rose-500/15 text-rose-500'
                              : line.startsWith('@@')
                                ? 'text-[var(--ws-accent-text)]'
                                : 'text-[var(--ws-text-secondary)]'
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
            <div className="ws-card rounded-2xl border p-3.5 text-[var(--ws-text-muted)]">
              {chat.folderPath
                ? 'Linked folder is not a git repo yet. You can still edit all files in the Code tab.'
                : 'Link a folder in the Code tab to inspect git diffs.'}
            </div>
          )}

          {artifacts.length > 0 && (
            <section className="space-y-2 pt-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                Recent Edit Diffs &amp; Tool Logs
              </div>
              <div className="space-y-1.5">
                {artifacts.slice(0, 10).map((art) => (
                  <button
                    key={art.id}
                    onClick={() => setSelectedArtId(art.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      art.id === activeArt?.id
                        ? 'border-[var(--ws-border-strong)] bg-[var(--ws-accent-soft)] font-semibold text-[var(--ws-text)]'
                        : 'border-[var(--ws-border)] bg-[var(--ws-bg-card)] text-[var(--ws-text-secondary)] hover:text-[var(--ws-text)]'
                    }`}
                  >
                    <span className="truncate">{art.title}</span>
                    <span className="ml-2 shrink-0 text-[11px] text-[var(--ws-text-muted)]">
                      {art.createdBy}
                    </span>
                  </button>
                ))}
              </div>
              {activeArt && (
                <pre className="code-scroll ws-card max-h-56 overflow-auto rounded-2xl border p-3 font-mono text-xs leading-5 text-[var(--ws-text)]">
                  {activeArt.content}
                </pre>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: SECURE INVITE, VERIFIED PUBLIC TUNNEL & CHAT INFO */}
      {activeTab === 'info' && (
        <div className="code-scroll flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          {/* Secure Share & Public Internet Tunnel */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                Invite Friends (Secure)
              </span>
              {isLeader && (
                <button
                  onClick={onRotateInvite}
                  title="Revoke old invite tokens and generate a fresh code"
                  className="flex items-center gap-1 text-[11px] text-[var(--ws-text-muted)] hover:text-amber-500"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Invite
                </button>
              )}
            </div>

            <div className="ws-card space-y-3 rounded-2xl border p-4">
              {/* Primary Secure Copy Button */}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                    <Lock className="h-3 w-3 text-emerald-500" />
                    Current Host ({publicUrl ? 'Public Internet' : 'Local Wi-Fi'})
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-[var(--ws-text)]">
                    <span className="truncate">{revealUrl ? bestShareBase : maskUrl(bestShareBase)}</span>
                    <button
                      onClick={() => setRevealUrl((v) => !v)}
                      title={revealUrl ? 'Hide host URL' : 'Reveal host URL'}
                      className="rounded p-0.5 text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                    >
                      {revealUrl ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => copyText('host', bestShareBase)}
                  className="shrink-0 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                >
                  {copiedKey === 'host' ? 'Copied!' : 'Copy Host'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => copyText('secure', secureToken)}
                  className="ws-accent-btn flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold shadow-sm"
                >
                  {copiedKey === 'secure' ? <Check className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  {copiedKey === 'secure' ? 'Copied Token!' : 'Copy Secure Token'}
                </button>
                <button
                  onClick={() => copyText('web', directWebLink)}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] py-2.5 text-xs font-semibold text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                >
                  {copiedKey === 'web' ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'web' ? 'Copied Link!' : 'Copy Web Link'}
                </button>
              </div>

              <p className="text-[11.5px] leading-relaxed text-[var(--ws-text-muted)]">
                <strong className="text-[var(--ws-text)]">Secure Token</strong> hides your raw IP/URL visually — your friend just pastes it in Workspace → <strong className="text-[var(--ws-text)]">Join</strong>.
              </p>

              {/* Public Internet Share Tunnel */}
              <div className="space-y-2.5 border-t border-[var(--ws-border)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--ws-text)]">
                      <Globe className={`h-4 w-4 ${publicUrl ? 'text-emerald-500' : 'text-[var(--ws-text-muted)]'}`} />
                      Share Over Internet (Non-LAN)
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--ws-text-muted)]">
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
                      className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-500 hover:bg-rose-500/25"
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
                      className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-black hover:bg-emerald-400 disabled:opacity-50"
                    >
                      {tunnelLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      {tunnelLoading ? 'Verifying...' : 'Go Public'}
                    </button>
                  )}
                </div>

                {!publicUrl && (
                  <div className="flex items-center justify-between text-xs text-[var(--ws-text-muted)]">
                    <span>Tunnel engine:</span>
                    <select
                      value={tunnelProvider}
                      onChange={(e) => setTunnelProvider(e.target.value as typeof tunnelProvider)}
                      className="ws-input rounded-lg border px-2.5 py-1 text-xs focus:outline-none"
                    >
                      <option value="auto">Auto (Built-in Localtunnel)</option>
                      <option value="cloudflared">Cloudflare Quick Tunnel</option>
                      <option value="localhost.run">localhost.run (SSH)</option>
                    </select>
                  </div>
                )}

                {network?.tunnel?.error && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
                    {network.tunnel.error}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Folder & Permissions */}
          <section className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
              Folder &amp; Edit Permissions
            </div>
            <div className="ws-card space-y-2.5 rounded-2xl border p-3.5">
              <div className="truncate font-mono text-xs text-emerald-500" title={chat.folderPath}>
                {chat.folderPath || 'No folder linked'}
              </div>
              {isDesktop ? (
                <button
                  onClick={() => onPickFolder()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--ws-border-strong)] bg-[var(--ws-bg-elevated)] py-2 text-xs font-semibold text-[var(--ws-text)] hover:bg-[var(--ws-bg-hover)]"
                >
                  <FolderOpen className="h-4 w-4 text-emerald-500" />
                  {chat.folderPath ? 'Change Folder...' : 'Choose Folder...'}
                </button>
              ) : (
                <div className="flex gap-1.5">
                  <input
                    value={manualFolder}
                    onChange={(e) => setManualFolder(e.target.value)}
                    placeholder="/path/to/project"
                    className="ws-input min-w-0 flex-1 rounded-xl border px-3 py-2 font-mono text-xs focus:outline-none"
                  />
                  <button
                    onClick={() => onPickFolder(manualFolder)}
                    className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-semibold text-black"
                  >
                    Link
                  </button>
                </div>
              )}

              {isLeader && (
                <label className="flex cursor-pointer items-center justify-between border-t border-[var(--ws-border)] pt-2.5 text-xs text-[var(--ws-text-secondary)]">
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
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                AI in This Chat
              </span>
              <button
                onClick={onOpenAddAi}
                className="text-xs font-semibold text-[var(--ws-accent-text)] hover:underline"
              >
                + Add AI
              </button>
            </div>
            {chat.aiModels.length === 0 ? (
              <div className="ws-card rounded-2xl border p-3.5 text-xs text-[var(--ws-text-muted)]">
                Human-only chat. Add Gemini, ChatGPT, Claude, DeepSeek, or Ollama anytime.
              </div>
            ) : (
              <div className="space-y-2">
                {chat.aiModels.map((m) => (
                  <div
                    key={m.id}
                    className="ws-card flex items-center justify-between rounded-2xl border px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sparkles className="h-4 w-4 text-[var(--ws-accent-text)]" />
                      <div>
                        <div className="font-semibold text-[var(--ws-text)]">{m.label}</div>
                        <div className="font-mono text-[11px] text-[var(--ws-text-muted)]">{m.mention}</div>
                      </div>
                    </div>
                    <button
                      onClick={() => onRemoveAi(m.id)}
                      className="rounded-lg p-1.5 text-[var(--ws-text-muted)] hover:bg-[var(--ws-bg-hover)] hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Shared Notes */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ws-text-muted)]">
                Shared Notes
              </span>
              <button
                onClick={async () => {
                  await onSaveNotes(notes);
                  setSavedNotes(true);
                  setTimeout(() => setSavedNotes(false), 1600);
                }}
                className="flex items-center gap-1 text-xs font-semibold text-[var(--ws-accent-text)] hover:underline"
              >
                <Save className="h-3.5 w-3.5" />
                {savedNotes ? 'Saved' : 'Save'}
              </button>
            </div>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Pin decisions so teammates & AI stay aligned..."
              className="ws-input w-full rounded-2xl border p-3 text-xs placeholder:text-[var(--ws-text-muted)] focus:border-[var(--ws-accent-hover)] focus:outline-none"
            />
          </section>
        </div>
      )}
    </aside>
  );
};
