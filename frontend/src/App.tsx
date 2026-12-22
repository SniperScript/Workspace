import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, normalizeHostUrl, openSocket } from './api';
import { ChatView } from './components/ChatView';
import { DashboardView } from './components/DashboardView';
import { AddAiModal, JoinChatModal, NewChatModal } from './components/Modals';
import { SettingsWorkbench, type SettingsTabId } from './components/SettingsWorkbench';
import { Sidebar } from './components/Sidebar';
import { ActivityBar, CommandPalette, StatusBar, TitleCommandBar } from './components/Workbench';
import { WorkspacePanel, type PanelTab } from './components/WorkspacePanel';
import {
  DEFAULT_KEYBINDS,
  DEFAULT_PREFERENCES,
  loadKeybinds,
  loadPreferences,
  matchesKeybind,
  playSubtleCompletionTone,
  saveKeybinds,
  savePreferences,
  type AppPreferences,
  type KeybindActionId,
  type KeybindMap,
} from './preferences';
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
  const [prefs, setPrefs] = useState<AppPreferences>(() => loadPreferences());
  const [keybinds, setKeybinds] = useState<KeybindMap>(() => loadKeybinds());

  const activeTheme = useMemo(() => getThemeById(prefs.themeId), [prefs.themeId]);

  useEffect(() => {
    applyThemeToDocument(activeTheme, {
      scalePct: prefs.guiScale,
      customAccent: prefs.customAccent,
      cornerRadius: prefs.cornerRadius,
      uiFont: prefs.uiFont,
      density: prefs.density,
    });
    savePreferences(prefs);
  }, [activeTheme, prefs]);

  const updatePrefs = useCallback((patch: Partial<AppPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateKeybind = useCallback((id: KeybindActionId, combo: string) => {
    setKeybinds((prev) => {
      const next = { ...prev, [id]: combo };
      saveKeybinds(next);
      return next;
    });
  }, []);

  const resetKeybinds = useCallback(() => {
    setKeybinds(DEFAULT_KEYBINDS);
    saveKeybinds(DEFAULT_KEYBINDS);
  }, []);

  const cycleGuiScale = useCallback(() => {
    setPrefs((cur) => {
      const idx = GUI_SCALES.findIndex((s) => s.id === cur.guiScale);
      const next = GUI_SCALES[(idx + 1) % GUI_SCALES.length];
      return { ...cur, guiScale: next.id };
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

  // Workbench Layout State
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
  const resizeRafRef = useRef<number | null>(null);

  const [highlightedArtifactId, setHighlightedArtifactId] = useState<string | null>(null);
  const [draftAppend, setDraftAppend] = useState('');
  const [composerFocusTick, setComposerFocusTick] = useState(0);
  const [lastSavedFileEvent, setLastSavedFileEvent] = useState<{
    chatId: string;
    path: string;
    content: string;
    editedByName: string;
    ts: number;
  } | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId | null>(null);
  const [modal, setModal] = useState<null | 'new-chat' | 'join' | 'add-ai'>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const activeChatIdRef = useRef<string>('');
  activeChatIdRef.current = activeChatId;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  const showError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setErrorToast(msg);
    setTimeout(() => setErrorToast((cur) => (cur === msg ? null : cur)), 5500);
  };

  const handleOpenPanelTab = useCallback(
    (tab: PanelTab) => {
      setViewMode('chat');
      if (panelOpen && activePanelTab === tab) {
        setPanelOpen(false);
        setPanelFullScreen(false);
        return;
      }
      setActivePanelTab(tab);
      setPanelOpen(true);
      if (tab === 'code') setSidebarCollapsed(true);
    },
    [panelOpen, activePanelTab],
  );

  // Smooth 60fps requestAnimationFrame drag-to-resize
  useEffect(() => {
    if (!isDraggingResize) return;
    let latestX = 0;
    const onMove = (e: MouseEvent) => {
      latestX = e.clientX;
      if (resizeRafRef.current !== null) return;
      resizeRafRef.current = window.requestAnimationFrame(() => {
        resizeRafRef.current = null;
        const pct = ((window.innerWidth - latestX) / window.innerWidth) * 100;
        const clamped = Math.min(82, Math.max(30, pct));
        setPanelWidthPct(clamped);
        localStorage.setItem('workspace_panel_width', String(Math.round(clamped)));
      });
    };
    const onUp = () => {
      if (resizeRafRef.current !== null) {
        window.cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
      setIsDraggingResize(false);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (resizeRafRef.current !== null) {
        window.cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
    };
  }, [isDraggingResize]);

  // Global Customizable Keyboard Shortcuts Dispatcher
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (paletteOpen) setPaletteOpen(false);
        else if (settingsTab) setSettingsTab(null);
        else if (modal) setModal(null);
        else if (panelFullScreen) setPanelFullScreen(false);
        return;
      }

      if (matchesKeybind(e, keybinds.commandPalette)) {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (matchesKeybind(e, keybinds.openSettings)) {
        e.preventDefault();
        setSettingsTab('appearance');
      } else if (matchesKeybind(e, keybinds.openKeybinds)) {
        e.preventDefault();
        setSettingsTab('keybinds');
      } else if (matchesKeybind(e, keybinds.openThemes)) {
        e.preventDefault();
        setSettingsTab('themes');
      } else if (matchesKeybind(e, keybinds.goDashboard)) {
        e.preventDefault();
        setViewMode('dashboard');
        setPanelFullScreen(false);
      } else if (matchesKeybind(e, keybinds.toggleSidebar)) {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      } else if (matchesKeybind(e, keybinds.toggleCode) && activeChatIdRef.current) {
        e.preventDefault();
        handleOpenPanelTab('code');
      } else if (matchesKeybind(e, keybinds.toggleTerminal) && activeChatIdRef.current) {
        e.preventDefault();
        handleOpenPanelTab('terminal');
      } else if (matchesKeybind(e, keybinds.toggleChanges) && activeChatIdRef.current) {
        e.preventDefault();
        handleOpenPanelTab('changes');
      } else if (matchesKeybind(e, keybinds.toggleInvite) && activeChatIdRef.current) {
        e.preventDefault();
        handleOpenPanelTab('info');
      } else if (matchesKeybind(e, keybinds.toggleFullscreenCode) && activeChatIdRef.current) {
        e.preventDefault();
        setViewMode('chat');
        if (!panelOpen) {
          setActivePanelTab('code');
          setPanelOpen(true);
          setPanelFullScreen(true);
        } else {
          setPanelFullScreen((v) => !v);
        }
      } else if (matchesKeybind(e, keybinds.newChannel)) {
        e.preventDefault();
        setModal('new-chat');
      } else if (matchesKeybind(e, keybinds.joinChannel)) {
        e.preventDefault();
        setModal('join');
      } else if (matchesKeybind(e, keybinds.focusComposer) && activeChatIdRef.current) {
        e.preventDefault();
        setViewMode('chat');
        setComposerFocusTick((t) => t + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keybinds, paletteOpen, settingsTab, modal, panelFullScreen, panelOpen, handleOpenPanelTab]);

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
            setViewMode('chat');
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
          if (data.message.senderType === 'ai' && prefsRef.current.soundOnAiComplete) {
            playSubtleCompletionTone();
          }
        } else if (data.type === 'message_updated' && data.message?.chatId === curId) {
          setMessages((prev) =>
            prev.map((m) => (m.id === data.message.id ? data.message : m)),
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
          setViewMode('chat');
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
          ? `Could not reach ${targetBase}. Ask your friend to click "Go Public" in Multiplayer & Tunnel and send you a fresh Secure Token.`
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

  const handleOpenAddAi = async () => {
    try {
      setModels(await api.getModels());
    } catch {
      // ignore
    }
    setModal('add-ai');
  };

  const themeCtxVal = useMemo(
    () => ({ theme: activeTheme, scale: prefs.guiScale, prefs, keybinds }),
    [activeTheme, prefs, keybinds],
  );

  if (!user) {
    return (
      <ThemeCtx.Provider value={themeCtxVal}>
        <div className="ws-shell flex h-screen w-screen items-center justify-center p-4 text-[var(--ws-text)]">
          <form
            onSubmit={handleProfileSubmit}
            className="ws-elevated w-full max-w-sm space-y-4 rounded-[6px] border p-6 shadow-2xl"
          >
            <div>
              <h1 className="text-base font-semibold text-[var(--ws-text)]">Workspace</h1>
              <p className="mt-0.5 text-xs text-[var(--ws-text-muted)]">
                {pendingUrlJoin.code
                  ? `Joining room (${pendingUrlJoin.code})`
                  : 'Enter your name to begin'}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--ws-text-secondary)]">
                Display Name
              </label>
              <input
                autoFocus
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Your name"
                className="ws-input w-full border px-3 py-2 text-sm focus:border-[var(--ws-accent)] focus:outline-none"
              />
            </div>

            {!pendingUrlJoin.code && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowHostOption((v) => !v)}
                  className="text-[11.5px] text-[var(--ws-text-muted)] hover:text-[var(--ws-text)]"
                >
                  {showHostOption ? 'Hide remote host URL' : 'Joining a friend’s host?'}
                </button>
                {showHostOption && (
                  <input
                    value={hostUrlInput}
                    onChange={(e) => setHostUrlInput(e.target.value)}
                    placeholder="https://xxxx.loca.lt or http://192.168.x.x:4848"
                    className="ws-input mt-2 w-full border px-3 py-1.5 font-mono text-xs focus:border-[var(--ws-accent)] focus:outline-none"
                  />
                )}
              </div>
            )}

            {errorToast && (
              <div className="rounded bg-rose-500/15 px-3 py-2 text-xs text-rose-400">
                {errorToast}
              </div>
            )}

            <button type="submit" className="ws-accent-btn w-full py-2 text-xs font-semibold">
              {pendingUrlJoin.code ? 'Join Room' : 'Continue'}
            </button>
          </form>
        </div>
      </ThemeCtx.Provider>
    );
  }

  const railNode = (
    <ActivityBar
      user={user}
      viewMode={viewMode}
      sidebarOpen={!sidebarCollapsed}
      panelOpen={panelOpen}
      activePanelTab={activePanelTab}
      hasActiveChat={Boolean(activeChat)}
      keybinds={keybinds}
      borderSide={prefs.sidebarPosition === 'left' ? 'right' : 'left'}
      onOpenDashboard={() => {
        setViewMode('dashboard');
        setPanelFullScreen(false);
      }}
      onOpenRoomsView={() => setSidebarCollapsed((v) => !v)}
      onOpenPalette={() => setPaletteOpen(true)}
      onOpenPanelTab={handleOpenPanelTab}
      onOpenSettingsTab={(t) => setSettingsTab(t)}
    />
  );

  // Kept visible in both Welcome and Chat modes just like VS Code's Explorer!
  const sidebarNode = (
    <Sidebar
      user={user}
      chats={chats}
      activeChatId={viewMode === 'chat' ? activeChatId : ''}
      activeChat={activeChat}
      network={network}
      onlineCount={Math.max(1, onlineUserIds.length)}
      collapsed={sidebarCollapsed}
      borderSide={prefs.sidebarPosition === 'left' ? 'right' : 'left'}
      remoteHostUrl={remoteHostUrl}
      onDisconnectRemoteHost={handleDisconnectRemoteHost}
      onSelectChat={(id) => {
        setActiveChatId(id);
        setViewMode('chat');
      }}
      onNewChat={() => setModal('new-chat')}
      onJoinChat={() => setModal('join')}
    />
  );

  return (
    <ThemeCtx.Provider value={themeCtxVal}>
      <div
        className={`ws-shell flex h-screen w-screen flex-col overflow-hidden text-[var(--ws-text)] ${
          isDraggingResize ? 'select-none cursor-col-resize' : ''
        }`}
      >
        {/* Authentic VS Code Top Title & Centered Command Center Bar */}
        <TitleCommandBar
          activeChat={activeChat}
          viewMode={viewMode}
          sidebarOpen={!sidebarCollapsed}
          panelOpen={panelOpen}
          activePanelTab={activePanelTab}
          keybinds={keybinds}
          onGoBack={() => {
            setViewMode('dashboard');
            setPanelFullScreen(false);
          }}
          onGoForward={() => {
            if (activeChat) setViewMode('chat');
          }}
          onOpenPalette={() => setPaletteOpen(true)}
          onNewChat={() => setModal('new-chat')}
          onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
          onOpenPanelTab={handleOpenPanelTab}
          onOpenSettingsTab={(t) => setSettingsTab(t)}
        />

        {errorToast && (
          <div className="border-b border-rose-500/30 bg-rose-500/15 px-4 py-1 text-center text-xs text-rose-400">
            {errorToast}
          </div>
        )}

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {prefs.sidebarPosition === 'left' && railNode}
          {prefs.sidebarPosition === 'left' && sidebarNode}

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
                composerFocusTick={composerFocusTick}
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
                onToggleReaction={async (messageId, emoji) => {
                  try {
                    const updated = await api.toggleReaction(activeChat.id, messageId, emoji, user.id);
                    setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
                  } catch (err) {
                    showError(err);
                  }
                }}
                onTogglePin={async (messageId) => {
                  try {
                    const updated = await api.togglePinMessage(activeChat.id, messageId);
                    setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
                  } catch (err) {
                    showError(err);
                  }
                }}
                onOpenAddAi={handleOpenAddAi}
                onOpenPanelTab={handleOpenPanelTab}
                onOpenDashboard={() => setViewMode('dashboard')}
                onOpenThemes={() => setSettingsTab('themes')}
                onOpenKeybinds={() => setSettingsTab('keybinds')}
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

              {panelOpen && !panelFullScreen && (
                <div
                  onMouseDown={() => setIsDraggingResize(true)}
                  title="Drag to resize split"
                  className="w-[3px] shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-[var(--ws-accent)] active:bg-[var(--ws-accent)]"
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
                  onOpenThemeStudio={() => setSettingsTab('themes')}
                  onOpenEditorSettings={() => setSettingsTab('editor')}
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
              onOpenChatTerminal={(id) => {
                setActiveChatId(id);
                setViewMode('chat');
                setActivePanelTab('terminal');
                setPanelOpen(true);
              }}
              onNewChat={() => setModal('new-chat')}
              onJoinChat={() => setModal('join')}
              onOpenPalette={() => setPaletteOpen(true)}
              onOpenSettingsTab={(t) => setSettingsTab(t)}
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
            />
          )}

          {prefs.sidebarPosition === 'right' && sidebarNode}
          {prefs.sidebarPosition === 'right' && railNode}
        </div>

        {/* Bottom VS Code Status Bar (22px) */}
        {prefs.showStatusBar && (
          <StatusBar
            theme={activeTheme}
            scale={prefs.guiScale}
            keybinds={keybinds}
            onlineCount={Math.max(1, onlineUserIds.length)}
            remoteHostUrl={remoteHostUrl}
            activeChat={activeChat}
            network={network}
            onOpenSettingsTab={(t) => setSettingsTab(t)}
            onCycleScale={cycleGuiScale}
            onOpenPalette={() => setPaletteOpen(true)}
          />
        )}

        {/* Command Palette */}
        {paletteOpen && (
          <CommandPalette
            chats={chats}
            activeChat={activeChat}
            keybinds={keybinds}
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
            onOpenSettingsTab={(t) => setSettingsTab(t)}
            onOpenAddAi={handleOpenAddAi}
            onSetTheme={(id) => updatePrefs({ themeId: id })}
            onSetScale={(sc) => updatePrefs({ guiScale: sc })}
          />
        )}

        {/* Preferences & Keybindings Workbench */}
        {settingsTab && (
          <SettingsWorkbench
            initialTab={settingsTab}
            user={user}
            prefs={prefs}
            keybinds={keybinds}
            providerSettings={settings}
            onUpdatePrefs={updatePrefs}
            onResetPrefs={() => setPrefs(DEFAULT_PREFERENCES)}
            onUpdateKeybind={updateKeybind}
            onResetKeybinds={resetKeybinds}
            onSaveProviders={async (payload) => {
              const updated = await api.updateSettings(payload);
              setSettings(updated);
              setModels(await api.getModels());
            }}
            onUpdateUserName={async (newName) => {
              const updated = await api.saveProfile({ id: user.id, name: newName });
              setUser(updated);
              localStorage.setItem('workspace_profile', JSON.stringify(updated));
              await refreshData(updated, activeChatId);
            }}
            onClose={() => setSettingsTab(null)}
          />
        )}

        {/* Room Modals */}
        {modal === 'new-chat' && (
          <NewChatModal
            onCreate={async ({ name, folderPath, department }) => {
              const created = await api.createChat({
                name,
                creatorUserId: user.id,
                folderPath,
                department: department || prefs.defaultDepartment,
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
            onOpenSettings={() => {
              setModal(null);
              setSettingsTab('providers');
            }}
            onClose={() => setModal(null)}
          />
        )}
      </div>
    </ThemeCtx.Provider>
  );
};

export default App;
