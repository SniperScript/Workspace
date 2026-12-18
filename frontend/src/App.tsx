import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquarePlus, Sparkles } from 'lucide-react';
import { api, openSocket } from './api';
import { ChatView } from './components/ChatView';
import { InfoDrawer } from './components/InfoDrawer';
import { AddAiModal, JoinChatModal, NewChatModal, SettingsModal } from './components/Modals';
import { Sidebar } from './components/Sidebar';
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

export const App: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem('workspace_profile');
      return saved ? (JSON.parse(saved) as UserProfile) : null;
    } catch {
      return null;
    }
  });

  // First-run setup form state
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

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [highlightedArtifactId, setHighlightedArtifactId] = useState<string | null>(null);
  const [modal, setModal] = useState<null | 'new-chat' | 'join' | 'add-ai' | 'settings'>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const activeChatIdRef = useRef<string>('');
  activeChatIdRef.current = activeChatId;

  const activeChat = chats.find((c) => c.id === activeChatId) || null;

  const showError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setErrorToast(msg);
    setTimeout(() => setErrorToast((cur) => (cur === msg ? null : cur)), 5000);
  };

  const refreshData = useCallback(async (u: UserProfile) => {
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
      if (chatList.length > 0) {
        setActiveChatId((prev) => (prev && chatList.some((c) => c.id === prev) ? prev : chatList[0].id));
      }
    } catch (err) {
      showError(err);
    }
  }, []);

  // Re-verify saved user profile on startup
  useEffect(() => {
    if (!user) return;
    api
      .saveProfile({ id: user.id, name: user.name })
      .then((verified) => {
        setUser(verified);
        localStorage.setItem('workspace_profile', JSON.stringify(verified));
        refreshData(verified);
      })
      .catch(showError);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load selected chat bundle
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
  }, [activeChatId]);

  // Real-time WebSocket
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
  }, [user]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    try {
      api.setBaseUrl(hostUrlInput);
      const created = await api.saveProfile({ name: nameInput.trim() });
      localStorage.setItem('workspace_profile', JSON.stringify(created));
      setUser(created);
      await refreshData(created);
    } catch (err) {
      showError(err);
    }
  };

  // Real first-run onboarding (no fake dummy accounts!)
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
              <p className="text-xs text-zinc-500">Human + AI Coding Chat</p>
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
                placeholder="e.g. http://192.168.1.25:4848 (blank = this PC)"
                className="mt-2 w-full rounded-xl border border-white/[0.08] bg-[#050608] px-3 py-2 font-mono text-xs text-zinc-200 focus:border-violet-500/50 focus:outline-none"
              />
            )}
          </div>

          {errorToast && (
            <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {errorToast}
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-violet-600 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
          >
            Continue
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#050608] text-zinc-100">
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
          onSelectChat={(id) => {
            setActiveChatId(id);
            setDrawerOpen(false);
          }}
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
              drawerOpen={drawerOpen}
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
              onToggleDrawer={() => setDrawerOpen((v) => !v)}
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
                setDrawerOpen(true);
              }}
            />

            {drawerOpen && (
              <InfoDrawer
                chat={activeChat}
                artifacts={artifacts}
                network={network}
                highlightedArtifactId={highlightedArtifactId}
                onClose={() => setDrawerOpen(false)}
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
                onSyncGit={(stashIfDirty = false) => api.syncChat(activeChat.id, stashIfDirty)}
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
              Start a human-to-human chat with your friends or create a coding chat. You can add AI models anytime later.
            </p>
            <button
              onClick={() => setModal('new-chat')}
              className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              + New Chat
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      {modal === 'new-chat' && (
        <NewChatModal
          onCreate={async ({ name, folderPath }) => {
            const created = await api.createChat({ name, creatorUserId: user.id, folderPath });
            setChats((prev) => [created, ...prev.filter((c) => c.id !== created.id)]);
            setActiveChatId(created.id);
          }}
          onClose={() => setModal(null)}
        />
      )}

      {modal === 'join' && (
        <JoinChatModal
          onJoin={async (inviteCode) => {
            const joined = await api.joinChat(inviteCode, user.id);
            setChats((prev) => [joined, ...prev.filter((c) => c.id !== joined.id)]);
            setActiveChatId(joined.id);
          }}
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
