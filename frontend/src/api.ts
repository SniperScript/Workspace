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

function getBaseUrl(): string {
  return localStorage.getItem('workspace_server_url') || '';
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getBaseUrl().replace(/\/$/, '');
  const res = await fetch(`${base}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getBaseUrl,
  setBaseUrl: (url: string) => {
    const clean = url.trim().replace(/\/$/, '');
    if (clean) localStorage.setItem('workspace_server_url', clean);
    else localStorage.removeItem('workspace_server_url');
  },
  health: () => req<{ ok: boolean; port: number }>('/api/health'),
  getNetwork: () => req<NetworkInfo>('/api/network'),
  getSettings: () => req<SettingsData>('/api/settings'),
  updateSettings: (payload: {
    geminiApiKey?: string;
    ollamaUrl?: string;
    openaiBaseUrl?: string;
    openaiApiKey?: string;
    openaiModel?: string;
  }) => req<SettingsData>('/api/settings', { method: 'PATCH', body: JSON.stringify(payload) }),
  getModels: () => req<AiModel[]>('/api/models'),
  saveProfile: (payload: { id?: string; name: string }) =>
    req<UserProfile>('/api/auth/profile', { method: 'POST', body: JSON.stringify(payload) }),
  listChats: (userId: string) =>
    req<Chat[]>(`/api/chats?userId=${encodeURIComponent(userId)}`),
  createChat: (payload: { name: string; creatorUserId: string; folderPath?: string }) =>
    req<Chat>('/api/chats', { method: 'POST', body: JSON.stringify(payload) }),
  joinChat: (inviteCode: string, userId: string) =>
    req<Chat>('/api/chats/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode, userId }),
    }),
  getChatBundle: (chatId: string) =>
    req<{
      chat: Chat;
      messages: Message[];
      approvals: Approval[];
      artifacts: Artifact[];
      status: ChatStatus;
    }>(`/api/chats/${encodeURIComponent(chatId)}`),
  updateChat: (chatId: string, patch: { folderPath?: string; notes?: string; name?: string }) =>
    req<Chat>(`/api/chats/${encodeURIComponent(chatId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  sendMessage: (
    chatId: string,
    payload: {
      senderId: string;
      content: string;
      replyToId?: string | null;
      invokeModelId?: string | null;
    },
  ) =>
    req<{ message: Message; aiTriggered: boolean }>(
      `/api/chats/${encodeURIComponent(chatId)}/messages`,
      { method: 'POST', body: JSON.stringify(payload) },
    ),
  addAiToChat: (
    chatId: string,
    payload: { modelId: string; addedByUserId: string; readHistoryAndAct: boolean },
  ) =>
    req<Chat>(`/api/chats/${encodeURIComponent(chatId)}/ai`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  removeAiFromChat: (chatId: string, modelId: string) =>
    req<Chat>(`/api/chats/${encodeURIComponent(chatId)}/ai/${encodeURIComponent(modelId)}`, {
      method: 'DELETE',
    }),
  syncChat: (chatId: string, stashIfDirty = false) =>
    req<{ ok: boolean; dirty: boolean; message: string }>(
      `/api/chats/${encodeURIComponent(chatId)}/sync`,
      { method: 'POST', body: JSON.stringify({ stashIfDirty }) },
    ),
  decideApproval: (
    chatId: string,
    approvalId: string,
    decision: 'approved' | 'denied',
    decidedByUserId: string,
  ) =>
    req<Approval>(
      `/api/chats/${encodeURIComponent(chatId)}/approvals/${encodeURIComponent(approvalId)}`,
      { method: 'POST', body: JSON.stringify({ decision, decidedByUserId }) },
    ),
};

export function openSocket(userId: string): WebSocket {
  const custom = getBaseUrl();
  if (custom) {
    const wsBase = custom.replace(/^http/i, 'ws');
    return new WebSocket(`${wsBase}/ws?userId=${encodeURIComponent(userId)}`);
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return new WebSocket(`${proto}//${window.location.host}/ws?userId=${encodeURIComponent(userId)}`);
}
