import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { api, normalizeHostUrl, openSocket } from './api';
import { ChatView } from './components/ChatView';
import { DashboardView } from './components/DashboardView';
import { AddAiModal, JoinChatModal, NewChatModal, SettingsModal } from './components/Modals';
import { Sidebar } from './components/Sidebar';
import { ActivityBar, CommandPalette, StatusBar, ThemeStudioModal } from './components/Workbench';
import { WorkspacePanel, type PanelTab } from './components/WorkspacePanel';
import { ThemeCtx } from './themeContext';
import { applyThemeToDocument, getThemeById, GUI_SCALES } from './themes';
import type {
  AiModel,
  Approval,
  Artifact,
  Chat,
  ChatStatus,
  Message,
  NetworkInfo,
  SettingsData,
  UserProfile,
} from './types';

function readUrlJoinParams(): { code: string; secret: string } {
  try {
    const params = new URLSearchParams(window.location.search);
    return {
      code: (params.get('join') || '').trim().toUpperCase(),
      secret: (params.get('s') || '').trim(),
    };
  } catch {
    return { code: '', secret: '' };
  }
}

export const App: React.FC = () => {
  // Workbench Theme & GUI Scale (default 112% for crisp, comfortable desktop readability)
  const [themeId, setThemeId] = useState<string>(
    () => localStorage.getItem('workspace_theme') || 'aurora-obsidian',
  );
  const [guiScale, setGuiScale] = useState<number>(() => {
    const saved = Number(localStorage.getItem('workspace_gui_scale'));
    return GUI_SCALES.some((s) => s.id === saved) ? saved : 112;
  });

  const activeTheme = useMemo(() => getThemeById(themeId), [themeId]);

  useEffect(() => {
    applyThemeToDocument(activeTheme, guiScale);
    localStorage.setItem('workspace_theme', activeTheme.id);
    localStorage.setItem('workspace_gui_scale', String(guiScale));
  }, [activeTheme, guiScale]);

  const cycleGuiScale = useCallback(() => {
    setGuiScale((cur) => {
      const idx = GUI_SCALES.findIndex((s) => s.id === cur);
      const next = GUI_SCALES[(idx + 1) % GUI_SCALES.length];
      return next.id;
    });
  }, []);

  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('workspace_profile');
      return saved ? (JSON.parse(saved) as UserProfile) : null;
    } catch {
      return null;
    }
  });

  const [remoteHostUrl, setRemoteHostUrl] = useState<string>(() => api.getBaseUrl());
  const [pendingUrlJoin, setPendingUrlJoin] = useState<{ code: string; secret: string }>(() =>
    readUrlJoinParams(),
  );

  // First-run setup form
  const [nameInput, setNameInput] = useState('');
  const [hostUrlInput, setHostUrlInput] = useState(() => api.getBaseUrl());
  const [showHostOption, setShowHostOption] = useState(false);

  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [status, setStatus] = useState<ChatStatus>({ state: 'idle', detail: '' });
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const [models, setModels] = useState<AiModel[]>([]);
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [network, setNetwork] = useState<NetworkInfo | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);

  // Resizable & Full-Screen Sliding Layout State
  const [viewMode, setViewMode] = useState<'dashboard' | 'chat'>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activePanelTab, setActivePanelTab] = useState<PanelTab>('code');
  const [panelFullScreen, setPanelFullScreen] = useState(false);
  const [panelWidthPct, setPanelWidthPct] = useState<number>(() => {
    const saved = Number(localStorage.getItem('workspace_panel_width'));
    return saved >= 30 && saved <= 80 ? saved : 52;
  });
  const [isDraggingResize, setIsDraggingResize] = useState(false);

  const [highlightedArtifactId, setHighlightedArtifactId] = useState<string | null>(null);
  const [draftAppend, setDraftAppend] = useState('');
  const [lastSavedFileEvent, setLastSavedFileEvent] = useState<{
    chatId: string;
    path: string;
    content: string;
    editedByName: string;
    ts: number;
  } | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [modal, setModal] = useState<null | 'new-chat' | 'join' | 'add-ai' | 'settings' | 'theme'>(
    null,
  );
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const activeChatIdRef = useRef<string>('');
  activeChatIdRef.current = activeChatId;

  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  const showError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setErrorToast(msg);
    setTimeout(() => setErrorToast((cur) => (cur === msg ? null : cur)), 5500);
  };

  // Drag-to-resize mouse listeners
  useEffect(() => {
    if (!isDraggingResize) return;
    const onMove = (e: MouseEvent) => {
      const pct = ((window.innerWidth - e.clientX) / window.innerWidth) * 100;
      const clamped = Math.min(82, Math.max(30, pct));
      setPanelWidthPct(clamped);
      localStorage.setItem('workspace_panel_width', String(Math.round(clamped)));
    };
    const onUp = () => setIsDraggingResize(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDraggingResize]);

  // VS Code / Antigravity keyboard shortcuts (Ctrl+K palette, Ctrl+B sidebar, Ctrl+E code editor, Esc)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e' && activeChatIdRef.current) {
        e.preventDefault();
        setActivePanelTab('code');
        setPanelOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false);
        else if (panelFullScreen) setPanelFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelFullScreen, paletteOpen]);

  const refreshData = useCallback(async (u: UserProfile, preferredChatId?: string) => {
    try {
      const [chatList, modelList, sett, net] = await Promise.all([
        api.listChats(u.id),
        api.getModels(),
        api.getSettings(),
        api.getNetwork(),
      ]);
      setChats(chatList);
      setModels(modelList);
      setSettings(sett);
      setNetwork(net);
      setOnlineUserIds(net.onlineUserIds);
      if (preferredChatId && chatList.some((c) => c.id === preferredChatId)) {
        setActiveChatId(preferredChatId);
      } else if (chatList.length > 0) {
        setActiveChatId((prev) =>
          prev && chatList.some((c) => c.id === prev) ? prev : chatList[0].id,
        );
      } else {
        setActiveChatId('');
      }
    } catch (err) {
      showError(err);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    api
      .saveProfile({ id: user.id, name: user.name })
      .then(async (verified) => {
        setUser(verified);
        localStorage.setItem('workspace_profile', JSON.stringify(verified));
        let joinedId: string | undefined;
        if (pendingUrlJoin.code) {
          try {
            const joined = await api.joinChat(pendingUrlJoin.code, verified.id, pendingUrlJoin.secret);
            joinedId = joined.id;
          } catch (err) {
            showError(err);
          } finally {
            setPendingUrlJoin({ code: '', secret: '' });
            window.history.replaceState({}, '', window.location.pathname);
          }
        }
        await refreshData(verified, joinedId);
      })
      .catch(showError);
  }, [remoteHostUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!activeChatId) return;
    let cancelled = false;
    api
      .getChatBundle(activeChatId)
      .then((bundle) => {
        if (cancelled) return;
        setMessages(bundle.messages);
        setApprovals(bundle.approvals);
        setArtifacts(bundle.artifacts);
        setStatus(bundle.status);
        setTypingNames([]);
      })
      .catch(showError);
    return () => {
      cancelled = true;
    };
  }, [activeChatId, remoteHostUrl]);

  useEffect(() => {
    if (!user) return;
    const ws = openSocket(user.id);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const curId = activeChatIdRef.current;

        if (data.type === 'presence') {
          setOnlineUserIds(data.onlineUserIds || []);
        } else if (data.type === 'tunnel_update') {
          setNetwork((prev) =>
            prev
              ? { ...prev, publicUrl: data.tunnel?.publicUrl || '', tunnel: data.tunnel }
              : prev,
          );
        } else if (data.type === 'chat_created' || data.type === 'chat_updated') {
          const updated: Chat = data.chat;
          if (!updated.members.includes(user.id)) return;
          setChats((prev) => {
            const exists = prev.some((c) => c.id === updated.id);
            return exists ? prev.map((c) => (c.id === updated.id ? updated : c)) : [updated, ...prev];
          });
        } else if (data.type === 'message_created' && data.message?.chatId === curId) {
          setMessages((prev) =>
            prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message],
          );
        } else if (data.type === 'approval_created' && data.approval?.chatId === curId) {
          setApprovals((prev) =>
            prev.some((a) => a.id === data.approval.id) ? prev : [data.approval, ...prev],
          );
        } else if (data.type === 'approval_updated' && data.approval?.chatId === curId) {
          setApprovals((prev) =>
            prev.map((a) => (a.id === data.approval.id ? data.approval : a)),
          );
        } else if (data.type === 'artifact_created' && data.artifact?.chatId === curId) {
          setArtifacts((prev) =>
            prev.some((a) => a.id === data.artifact.id) ? prev : [data.artifact, ...prev],
          );
        } else if (data.type === 'file_saved' && data.chatId === curId) {
          setLastSavedFileEvent({
            chatId: data.chatId,
            path: data.path,
            content: data.content,
            editedByName: data.editedByName || 'Teammate',
            ts: Date.now(),
          });
        } else if (data.type === 'chat_status' && data.chatId === curId) {
          setStatus({ state: data.state, detail: data.detail || '' });
        } else if (data.type === 'typing' && data.chatId === curId && data.userId !== user.id) {
          setTypingNames((prev) =>
            data.isTyping
              ? prev.includes(data.userName)
                ? prev
                : [...prev, data.userName]
              : prev.filter((n) => n !== data.userName),
          );
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [user, remoteHostUrl]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    try {
      const normalized = normalizeHostUrl(hostUrlInput);
      api.setBaseUrl(normalized);
      setRemoteHostUrl(normalized);
      const created = await api.saveProfile({ name: nameInput.trim() });
      localStorage.setItem('workspace_profile', JSON.stringify(created));
      setUser(created);

      let joinedId: string | undefined;
      if (pendingUrlJoin.code) {
        try {
          const joined = await api.joinChat(pendingUrlJoin.code, created.id, pendingUrlJoin.secret);
          joinedId = joined.id;
        } catch (err) {
          showError(err);
        } finally {
          setPendingUrlJoin({ code: '', secret: '' });
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
      await refreshData(created, joinedId);
    } catch (err) {
      showError(err);
    }
  };

  const handleSmartJoin = async ({
    hostUrl,
    inviteCode,
    joinSecret,
  }: {
    hostUrl: string;
    inviteCode: string;
    joinSecret: string;
  }) => {
    if (!user) return;
    const normalized = normalizeHostUrl(hostUrl);
    const targetBase = normalized || api.getBaseUrl();

    try {
      await api.checkHostHealth(targetBase);
    } catch {
      throw new Error(
        targetBase
          ? `Could not reach ${targetBase}. Ask your friend to click "Go Public" in Invite & Info and send you a fresh Secure Token.`
          : 'Could not reach local Workspace server.',
      );
    }

    const hostProfile = await api.saveProfileAt(targetBase, { name: user.name });
    const joinedChat = await api.joinChatAt(targetBase, inviteCode, hostProfile.id, joinSecret);

    api.setBaseUrl(targetBase);
    localStorage.setItem('workspace_profile', JSON.stringify(hostProfile));
    setUser(hostProfile);
    setRemoteHostUrl(targetBase);
    setViewMode('chat');
    await refreshData(hostProfile, joinedChat.id);
  };

  const handleDisconnectRemoteHost = async () => {
    if (!user) return;
    api.setBaseUrl('');
    setRemoteHostUrl('');
    try {
      const localProfile = await api.saveProfileAt('', { name: user.name });
      localStorage.setItem('workspace_profile', JSON.stringify(localProfile));
      setUser(localProfile);
      await refreshData(localProfile);
    } catch (err) {
      showError(err);
    }
  };

  const handleOpenPanelTab = (tab: PanelTab) => {
    setViewMode('chat');
    if (panelOpen && activePanelTab === tab) {
      setPanelOpen(false);
      setPanelFullScreen(false);
      return;
    }
    setActivePanelTab(tab);
    setPanelOpen(true);
    if (tab === 'code') setSidebarCollapsed(true);
  };

  const handleOpenAddAi = async () => {
    try {
      setModels(await api.getModels());
    } catch {
      // ignore
    }
    setModal('add-ai');
  };

  const themeCtxVal = useMemo(() => ({ theme: activeTheme, scale: guiScale }), [activeTheme, guiScale]);

  if (!user) {
    return (
      <ThemeCtx.Provider value={themeCtxVal}>
        <div className="ws-shell flex h-screen w-screen items-center justify-center p-4 text-[var(--ws-text)]">
          <form
            onSubmit={handleProfileSubmit}
            className="ws-elevated w-full max-w-md space-y-5 rounded-[30px] border p-8 shadow-2xl"
          >
            <div className="flex items-center gap-3.5">
              <div className="ws-accent-soft flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--ws-border-strong)]">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-[var(--ws-text)]">Workspace</h1>
                <p className="text-xs text-[var(--ws-text-muted)]">
                  {pendingUrlJoin.code ? `Joining chat (${pendingUrlJoin.code})` : 'Human + AI Coding Workbench'}
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ws-text-secondary)]">
                What&apos;s your name?
              </label>
              <input
                autoFocus
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Enter your name"
                className="ws-input w-full rounded-xl border px-3.5 py-2.5 text-sm focus:border-[var(--ws-accent-hover)] focus:outline-none"
              />
            </div>

            {!pendingUrlJoin.code && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowHostOption((v) => !v)}
                  className="text-xs text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                >
                  {showHostOption ? 'Hide friend host URL' : 'Joining a friend’s host PC? (optional)'}
                </button>
                {showHostOption && (
                  <input
                    value={hostUrlInput}
                    onChange={(e) => setHostUrlInput(e.target.value)}
                    placeholder="https://xxxx.loca.lt or http://192.168.x.x:4848"
                    className="ws-input mt-2 w-full rounded-xl border px-3 py-2 font-mono text-xs focus:border-[var(--ws-accent-hover)] focus:outline-none"
                  />
                )}
              </div>
            )}

            {errorToast && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-400">
                {errorToast}
              </div>
            )}

            <button
              type="submit"
              className="ws-accent-btn w-full rounded-xl py-3 text-sm font-semibold shadow-sm transition"
            >
              {pendingUrlJoin.code ? 'Join Chat' : 'Continue'}
            </button>
          </form>
        </div>
      </ThemeCtx.Provider>
    );
  }

  return (
    <ThemeCtx.Provider value={themeCtxVal}>
      <div
        className={`ws-shell flex h-screen w-screen flex-col overflow-hidden text-[var(--ws-text)] ${
          isDraggingResize ? 'select-none cursor-col-resize' : ''
        }`}
      >
        {errorToast && (
          <div className="border-b border-rose-500/30 bg-rose-500/15 px-4 py-1.5 text-center text-xs text-rose-400">
            {errorToast}
          </div>
        )}

        <div className="flex min-h-0 flex-1 gap-2.5 overflow-hidden p-2.5">
          <ActivityBar
            user={user}
            viewMode={viewMode}
            sidebarOpen={!sidebarCollapsed}
            panelOpen={panelOpen}
            activePanelTab={activePanelTab}
            hasActiveChat={Boolean(activeChat)}
            onOpenDashboard={() => {
              setViewMode('dashboard');
              setPanelFullScreen(false);
            }}
            onToggleSidebar={() => {
              if (viewMode === 'dashboard' && activeChat) {
                setViewMode('chat');
                setSidebarCollapsed(false);
              } else {
                setSidebarCollapsed((v) => !v);
              }
            }}
            onOpenPalette={() => setPaletteOpen(true)}
            onOpenPanelTab={handleOpenPanelTab}
            onOpenThemeStudio={() => setModal('theme')}
            onOpenSettings={() => setModal('settings')}
          />

          <Sidebar
            user={user}
            chats={chats}
            activeChatId={viewMode === 'chat' ? activeChatId : ''}
            onlineCount={Math.max(1, onlineUserIds.length)}
            collapsed={sidebarCollapsed}
            remoteHostUrl={remoteHostUrl}
            onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
            onDisconnectRemoteHost={handleDisconnectRemoteHost}
            onSelectChat={(id) => {
              setActiveChatId(id);
              setViewMode('chat');
            }}
            onNewChat={() => setModal('new-chat')}
            onJoinChat={() => setModal('join')}
          />

          {viewMode === 'chat' && activeChat ? (
            <>
              <ChatView
                user={user}
                chat={activeChat}
                messages={messages}
                approvals={approvals}
                status={status}
                typingNames={typingNames}
                panelOpen={panelOpen}
                activePanelTab={activePanelTab}
                externalDraftAppend={draftAppend}
                onConsumeExternalDraft={() => setDraftAppend('')}
                onSendMessage={async (payload) => {
                  try {
                    await api.sendMessage(activeChat.id, {
                      senderId: user.id,
                      content: payload.content,
                      replyToId: payload.replyToId,
                      invokeModelId: payload.invokeModelId,
                    });
                  } catch (err) {
                    showError(err);
                  }
                }}
                onOpenAddAi={handleOpenAddAi}
                onOpenPanelTab={handleOpenPanelTab}
                onDecideApproval={async (approvalId, decision) => {
                  try {
                    await api.decideApproval(activeChat.id, approvalId, decision, user.id);
                  } catch (err) {
                    showError(err);
                  }
                }}
                onTyping={(isTyping) => {
                  if (wsRef.current?.readyState === WebSocket.OPEN) {
                    wsRef.current.send(
                      JSON.stringify({ type: 'typing', chatId: activeChat.id, isTyping }),
                    );
                  }
                }}
                onOpenArtifact={(artId) => {
                  setHighlightedArtifactId(artId);
                  setActivePanelTab('changes');
                  setPanelOpen(true);
                }}
              />

              {/* Smooth Drag-to-Resize Handle */}
              {panelOpen && !panelFullScreen && (
                <div
                  onMouseDown={() => setIsDraggingResize(true)}
                  title="Drag to resize Chat / Code split"
                  className="-mx-1 w-2 shrink-0 cursor-col-resize rounded-full bg-transparent transition-colors hover:bg-[var(--ws-accent-soft)] active:bg-[var(--ws-accent)]"
                />
              )}

              {panelOpen && (
                <WorkspacePanel
                  user={user}
                  chat={activeChat}
                  artifacts={artifacts}
                  network={network}
                  activeTab={activePanelTab}
                  fullScreen={panelFullScreen}
                  widthPercent={panelWidthPct}
                  highlightedArtifactId={highlightedArtifactId}
                  lastSavedFileEvent={lastSavedFileEvent}
                  onChangeTab={(tab) => {
                    setActivePanelTab(tab);
                    if (tab === 'code') setSidebarCollapsed(true);
                  }}
                  onToggleFullScreen={() => setPanelFullScreen((v) => !v)}
                  onClose={() => {
                    setPanelOpen(false);
                    setPanelFullScreen(false);
                  }}
                  onPickFolder={async (manualPath) => {
                    try {
                      const folderPath =
                        manualPath !== undefined
                          ? manualPath
                          : (await window.workspaceDesktop?.pickFolder()) || '';
                      if (!folderPath) return;
                      const updated = await api.updateChat(activeChat.id, { folderPath });
                      setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                    } catch (err) {
                      showError(err);
                    }
                  }}
                  onToggleTeammateEdit={async (allow) => {
                    const updated = await api.updateChat(activeChat.id, { allowTeammateEdit: allow });
                    setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                  }}
                  onSaveNotes={async (notes) => {
                    const updated = await api.updateChat(activeChat.id, { notes });
                    setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                  }}
                  onOpenAddAi={handleOpenAddAi}
                  onRemoveAi={async (modelId) => {
                    const updated = await api.removeAiFromChat(activeChat.id, modelId);
                    setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                  }}
                  onStartTunnel={async (provider) => {
                    const st = await api.startTunnel(provider);
                    setNetwork((prev) =>
                      prev ? { ...prev, publicUrl: st.publicUrl, tunnel: st } : prev,
                    );
                    return st;
                  }}
                  onStopTunnel={async () => {
                    const st = await api.stopTunnel();
                    setNetwork((prev) =>
                      prev ? { ...prev, publicUrl: '', tunnel: st } : prev,
                    );
                    return st;
                  }}
                  onRotateInvite={async () => {
                    const updated = await api.rotateInvite(activeChat.id);
                    setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
                  }}
                  onMentionFileInChat={(filePath) => {
                    setDraftAppend(`\`${filePath}\``);
                    if (panelFullScreen) setPanelFullScreen(false);
                  }}
                  onOpenThemeStudio={() => setModal('theme')}
                />
              )}
            </>
          ) : (
            <DashboardView
              user={user}
              chats={chats}
              models={models}
              network={network}
              onlineCount={Math.max(1, onlineUserIds.length)}
              remoteHostUrl={remoteHostUrl}
              onOpenChat={(id) => {
                setActiveChatId(id);
                setViewMode('chat');
              }}
              onOpenChatCode={(id) => {
                setActiveChatId(id);
                setViewMode('chat');
                setActivePanelTab('code');
                setPanelOpen(true);
                setSidebarCollapsed(true);
              }}
              onNewChat={() => setModal('new-chat')}
              onJoinChat={() => setModal('join')}
              onOpenThemeStudio={() => setModal('theme')}
              onOpenSettings={() => setModal('settings')}
            />
          )}
        </div>

        {/* Bottom Workbench Status Bar */}
        <StatusBar
          theme={activeTheme}
          scale={guiScale}
          onlineCount={Math.max(1, onlineUserIds.length)}
          remoteHostUrl={remoteHostUrl}
          activeChat={activeChat}
          network={network}
          onOpenThemeStudio={() => setModal('theme')}
          onCycleScale={cycleGuiScale}
          onOpenPalette={() => setPaletteOpen(true)}
        />

        {/* Command Palette (Ctrl+K) */}
        {paletteOpen && (
          <CommandPalette
            chats={chats}
            activeChat={activeChat}
            onClose={() => setPaletteOpen(false)}
            onOpenDashboard={() => {
              setViewMode('dashboard');
              setPanelFullScreen(false);
            }}
            onSelectChat={(id) => {
              setActiveChatId(id);
              setViewMode('chat');
            }}
            onNewChat={() => setModal('new-chat')}
            onJoinChat={() => setModal('join')}
            onOpenPanelTab={handleOpenPanelTab}
            onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
            onToggleFullScreen={() => {
              setViewMode('chat');
              if (!panelOpen) {
                setActivePanelTab('code');
                setPanelOpen(true);
                setPanelFullScreen(true);
              } else {
                setPanelFullScreen((v) => !v);
              }
            }}
            onOpenThemeStudio={() => setModal('theme')}
            onOpenSettings={() => setModal('settings')}
            onOpenAddAi={handleOpenAddAi}
            onSetTheme={setThemeId}
            onSetScale={setGuiScale}
          />
        )}

        {/* Theme Studio Modal */}
        {modal === 'theme' && (
          <ThemeStudioModal
            themeId={activeTheme.id}
            scale={guiScale}
            onSetTheme={setThemeId}
            onSetScale={setGuiScale}
            onClose={() => setModal(null)}
          />
        )}

        {/* Other Modals */}
        {modal === 'new-chat' && (
          <NewChatModal
            onCreate={async ({ name, folderPath, department }) => {
              const created = await api.createChat({
                name,
                creatorUserId: user.id,
                folderPath,
                department,
              });
              setChats((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
              setActiveChatId(created.id);
              setViewMode('chat');
            }}
            onClose={() => setModal(null)}
          />
        )}

        {modal === 'join' && (
          <JoinChatModal
            currentHostUrl={remoteHostUrl}
            onJoin={handleSmartJoin}
            onClose={() => setModal(null)}
          />
        )}

        {modal === 'add-ai' && activeChat && (
          <AddAiModal
            chat={activeChat}
            models={models}
            onAddAi={async (modelId, readHistoryAndAct) => {
              const updated = await api.addAiToChat(activeChat.id, {
                modelId,
                addedByUserId: user.id,
                readHistoryAndAct,
              });
              setChats((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
            }}
            onOpenSettings={() => setModal('settings')}
            onClose={() => setModal(null)}
          />
        )}

        {modal === 'settings' && settings && (
          <SettingsModal
            settings={settings}
            onSave={async (payload) => {
              const updated = await api.updateSettings(payload);
              setSettings(updated);
              setModels(await api.getModels());
            }}
            onClose={() => setModal(null)}
          />
        )}
      </div>
    </ThemeCtx.Provider>
  );
};

export default App;
