import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquarePlus, Sparkles } from 'lucide-react';
import { api, normalizeHostUrl, openSocket } from './api';
import { ChatView } from './components/ChatView';
import { AddAiModal, JoinChatModal, NewChatModal, SettingsModal } from './components/Modals';
import { Sidebar } from './components/Sidebar';
import { WorkspacePanel, type PanelTab } from './components/WorkspacePanel';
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

  const [modal, setModal] = useState<null | 'new-chat' | 'join' | 'add-ai' | 'settings'>(null);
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

  // Handy VS Code-like keyboard shortcuts (Ctrl+B sidebar, Ctrl+E code editor, Esc exit fullscreen)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed((v) => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e' && activeChatIdRef.current) {
        e.preventDefault();
        setActivePanelTab('code');
        setPanelOpen((v) => !v);
      } else if (e.key === 'Escape' && panelFullScreen) {
        setPanelFullScreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelFullScreen]);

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
    if (panelOpen && activePanelTab === tab) {
      setPanelOpen(false);
      setPanelFullScreen(false);
      return;
    }
    setActivePanelTab(tab);
    setPanelOpen(true);
    if (tab === 'code') setSidebarCollapsed(true);
  };

  if (!user) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#050608] p-4 text-zinc-100">
        <form
          onSubmit={handleProfileSubmit}
          className="w-full max-w-sm space-y-5 rounded-3xl border border-white/[0.08] bg-[#0B0D12] p-7 shadow-2xl"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-600/20 ring-1 ring-violet-500/40">
              <Sparkles className="h-5 w-5 text-violet-300" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-white">Workspace</h1>
              <p className="text-xs text-zinc-500">
                {pendingUrlJoin.code ? `Joining chat (${pendingUrlJoin.code})` : 'Human + AI Coding Chat'}
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              What&apos;s your name?
            </label>
            <input
              autoFocus
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Enter your name"
              className="w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3.5 py-2.5 text-sm text-white focus:border-violet-500/50 focus:outline-none"
            />
          </div>

          {!pendingUrlJoin.code && (
            <div>
              <button
                type="button"
                onClick={() => setShowHostOption((v) => !v)}
                className="text-[11px] text-zinc-500 hover:text-zinc-300"
              >
                {showHostOption ? 'Hide friend host URL' : 'Joining a friend’s host PC? (optional)'}
              </button>
              {showHostOption && (
                <input
                  value={hostUrlInput}
                  onChange={(e) => setHostUrlInput(e.target.value)}
                  placeholder="https://xxxx.loca.lt or http://192.168.x.x:4848"
                  className="mt-2 w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 font-mono text-xs text-zinc-200 focus:border-violet-500/50 focus:outline-none"
                />
              )}
            </div>
          )}

          {errorToast && (
            <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {errorToast}
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
          >
            {pendingUrlJoin.code ? 'Join Chat' : 'Continue'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div
      className={`flex h-screen w-screen flex-col overflow-hidden bg-[#050608] text-zinc-100 ${
        isDraggingResize ? 'select-none cursor-col-resize' : ''
      }`}
    >
      {errorToast && (
        <div className="border-b border-rose-500/30 bg-rose-500/15 px-4 py-1.5 text-center text-xs text-rose-200">
          {errorToast}
        </div>
      )}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          user={user}
          chats={chats}
          activeChatId={activeChatId}
          onlineCount={Math.max(1, onlineUserIds.length)}
          collapsed={sidebarCollapsed}
          remoteHostUrl={remoteHostUrl}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          onDisconnectRemoteHost={handleDisconnectRemoteHost}
          onSelectChat={(id) => setActiveChatId(id)}
          onNewChat={() => setModal('new-chat')}
          onJoinChat={() => setModal('join')}
          onOpenSettings={() => setModal('settings')}
        />

        {activeChat ? (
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
              onOpenAddAi={async () => {
                try {
                  setModels(await api.getModels());
                } catch {
                  // ignore
                }
                setModal('add-ai');
              }}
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
                className="w-1.5 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-violet-500/40 active:bg-violet-500/60"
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
                onOpenAddAi={async () => {
                  setModels(await api.getModels());
                  setModal('add-ai');
                }}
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
              />
            )}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/[0.04] ring-1 ring-white/[0.07]">
              <MessageSquarePlus className="h-5 w-5 text-zinc-400" />
            </div>
            <h2 className="text-sm font-semibold text-zinc-200">No chat selected</h2>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">
              Start a human-to-human chat with your friends or join an existing chat with a Secure Token.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setModal('new-chat')}
                className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
              >
                + New Chat
              </button>
              <button
                onClick={() => setModal('join')}
                className="rounded-xl bg-white/[0.08] px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/[0.14]"
              >
                Join Friend&apos;s Chat
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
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
  );
};

export default App;
