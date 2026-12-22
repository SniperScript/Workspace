export interface UserProfile {
  id: string;
  name: string;
  createdAt: string;
}

export interface AiModel {
  id: string;
  provider: 'gemini' | 'chatgpt' | 'claude' | 'deepseek' | 'cli' | 'ollama' | 'openai';
  model: string;
  label: string;
  mention: string;
  ready: boolean;
  note?: string;
}

export interface Chat {
  id: string;
  name: string;
  department?: string;
  inviteCode: string;
  joinSecret?: string;
  leaderUserId: string;
  leaderName: string;
  members: string[];
  memberProfiles: UserProfile[];
  aiModels: AiModel[];
  folderPath: string;
  repoUrl: string;
  branchName: string;
  allowTeammateEdit?: boolean;
  notes: string;
  messageCount: number;
  lastMessagePreview: string;
  lastActivityAt: string;
  createdAt: string;
}

export interface ToolEvent {
  tool: string;
  ok: boolean;
  artifactId?: string | null;
  preview?: string;
}

export interface Message {
  id: string;
  chatId: string;
  senderType: 'human' | 'ai' | 'system';
  senderId?: string | null;
  senderName: string;
  modelId?: string | null;
  content: string;
  thoughts?: string;
  toolEvents?: ToolEvent[];
  replyToId?: string | null;
  reactions?: Record<string, string[]>;
  pinned?: boolean;
  createdAt: string;
}

export interface Approval {
  id: string;
  chatId: string;
  targetUserId: string;
  targetName: string;
  triggeredByName: string;
  modelLabel: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
  previewDiff: string;
  status: 'pending' | 'approved' | 'denied';
  createdAt: string;
  decidedAt?: string | null;
}

export interface Artifact {
  id: string;
  chatId: string;
  kind: 'diff' | 'terminal' | 'file';
  title: string;
  content: string;
  createdBy: string;
  createdAt: string;
}

export interface ChatStatus {
  state: 'idle' | 'thinking' | 'tool_call' | 'waiting_approval';
  detail: string;
}

export interface SettingsData {
  geminiConfigured: boolean;
  geminiApiKeyMasked: string;
  chatgptConfigured: boolean;
  chatgptApiKeyMasked: string;
  claudeConfigured: boolean;
  claudeApiKeyMasked: string;
  deepseekConfigured: boolean;
  deepseekApiKeyMasked: string;
  ollamaUrl: string;
  openaiConfigured: boolean;
  openaiBaseUrl: string;
  openaiApiKeyMasked: string;
  openaiModel: string;
}

export interface TunnelState {
  status: 'stopped' | 'starting' | 'running' | 'error';
  publicUrl: string;
  provider: string;
  verified?: boolean;
  error: string;
}

export interface NetworkInfo {
  port: number;
  localUrl: string;
  lanUrls: string[];
  publicUrl?: string;
  tunnel?: TunnelState;
  onlineUserIds: string[];
}

export interface FileTreeEntry {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size?: number;
  children?: FileTreeEntry[];
}

export interface GitOverview {
  ok: boolean;
  isGit: boolean;
  branch: string;
  status: string;
  diff: string;
}

export interface EditorSettings {
  fontSize: number;
  fontFamily?: 'jetbrains' | 'fira' | 'cascadia' | 'system';
  tabSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  highlightActiveLine?: boolean;
  autoSave?: 'off' | 'delay' | 'blur';
  theme?: string;
}

export interface DesktopBridge {
  isDesktop: boolean;
  platform: string;
  pickFolder: () => Promise<string | null>;
}

declare global {
  interface Window {
    workspaceDesktop?: DesktopBridge;
  }
}
