import type {
  AiModel,
  Approval,
  Artifact,
  Chat,
  ChatStatus,
  FileTreeEntry,
  GitOverview,
  Message,
  NetworkInfo,
  SettingsData,
  TunnelState,
  UserProfile,
} from './types';

function getBaseUrl(): string {
  return localStorage.getItem('workspace_server_url') || '';
}

async function reqWithBase<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  const cleanBase = base.trim().replace(/\/$/, '');
  const res = await fetch(`${cleanBase}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || body.error || detail;
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

function req<T>(path: string, init?: RequestInit): Promise<T> {
  return reqWithBase<T>(getBaseUrl(), path, init);
}

export function normalizeHostUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Default to http:// for LAN IP / hostname:port
  return `http://${trimmed}`;
}

export function parseInviteInput(raw: string): { hostUrl: string; inviteCode: string } {
  const text = raw.trim();
  // Match URL with optional ?join=CODE or #join=CODE
  const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
  let hostUrl = '';
  let inviteCode = '';

  if (urlMatch) {
    try {
      const u = new URL(urlMatch[0]);
      hostUrl = `${u.protocol}//${u.host}`;
      const qJoin = u.searchParams.get('join');
      if (qJoin) inviteCode = qJoin.trim().toUpperCase();
    } catch {
      // ignore
    }
  }

  if (!inviteCode) {
    const codeLabel = text.match(/(?:code|join)\s*[:=]\s*([A-Z0-9]{4,10})/i);
    if (codeLabel) {
      inviteCode = codeLabel[1].toUpperCase();
    } else if (!urlMatch && /^[A-Z0-9]{4,10}$/i.test(text)) {
      inviteCode = text.toUpperCase();
    }
  }
  return { hostUrl, inviteCode };
}

export const api = {
  getBaseUrl,
  setBaseUrl: (url: string) => {
    const clean = normalizeHostUrl(url);
    if (clean) localStorage.setItem('workspace_server_url', clean);
    else localStorage.removeItem('workspace_server_url');
  },
  checkHostHealth: async (hostUrl: string) => {
    const base = normalizeHostUrl(hostUrl);
    return reqWithBase<{ ok: boolean; port: number }>(base, '/api/health');
  },
  saveProfileAt: (hostUrl: string, payload: { id?: string; name: string }) =>
    reqWithBase<UserProfile>(normalizeHostUrl(hostUrl), '/api/auth/profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  joinChatAt: (hostUrl: string, inviteCode: string, userId: string) =>
    reqWithBase<Chat>(normalizeHostUrl(hostUrl), '/api/chats/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode, userId }),
    }),
  health: () => req<{ ok: boolean; port: number }>('/api/health'),
  getNetwork: () => req<NetworkInfo>('/api/network'),
  startTunnel: () => req<TunnelState>('/api/tunnel/start', { method: 'POST' }),
  stopTunnel: () => req<TunnelState>('/api/tunnel/stop', { method: 'POST' }),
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
  updateChat: (
    chatId: string,
    patch: { folderPath?: string; notes?: string; name?: string; allowTeammateEdit?: boolean },
  ) =>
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
  listFiles: (chatId: string) =>
    req<{ ok: boolean; root: string; branch: string; entries: FileTreeEntry[]; error?: string }>(
      `/api/chats/${encodeURIComponent(chatId)}/files`,
    ),
  readFile: (chatId: string, relPath: string) =>
    req<{ ok: boolean; path: string; content: string; size: number; error?: string }>(
      `/api/chats/${encodeURIComponent(chatId)}/file?path=${encodeURIComponent(relPath)}`,
    ),
  saveFile: (chatId: string, payload: { path: string; content: string; editedByUserId: string }) =>
    req<{ ok: boolean; pendingApproval: boolean; path?: string; diff?: string; message?: string }>(
      `/api/chats/${encodeURIComponent(chatId)}/file`,
      { method: 'PUT', body: JSON.stringify(payload) },
    ),
  getGitOverview: (chatId: string) =>
    req<GitOverview>(`/api/chats/${encodeURIComponent(chatId)}/git`),
  commitPush: (chatId: string, message: string) =>
    req<{ ok: boolean; output: string }>(`/api/chats/${encodeURIComponent(chatId)}/git/commit`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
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
    const wsBase = custom.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
    return new WebSocket(`${wsBase}/ws?userId=${encodeURIComponent(userId)}`);
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return new WebSocket(`${proto}//${window.location.host}/ws?userId=${encodeURIComponent(userId)}`);
}
