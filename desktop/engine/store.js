const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

function defaultDataDir() {
  if (process.env.WORKSPACE_DATA_DIR) return process.env.WORKSPACE_DATA_DIR;
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(xdg, 'workspace-desktop');
}

function makeId(prefix) {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

function makeInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function slugify(str) {
  return (str || 'chat')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'chat';
}

class WorkspaceStore {
  constructor(dataDir = defaultDataDir()) {
    this.dataDir = dataDir;
    this.filePath = path.join(this.dataDir, 'workspace.json');
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.data = this._load();
  }

  _emptyState() {
    return {
      users: {},
      chats: {},
      messages: {},
      approvals: {},
      artifacts: {},
      settings: {
        geminiApiKey: process.env.GEMINI_API_KEY || '',
        chatgptApiKey: process.env.OPENAI_API_KEY || '',
        claudeApiKey: process.env.ANTHROPIC_API_KEY || '',
        deepseekApiKey: process.env.DEEPSEEK_API_KEY || '',
        ollamaUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
        openaiBaseUrl: process.env.OPENAI_BASE_URL || '',
        openaiApiKey: '',
        openaiModel: process.env.OPENAI_MODEL || '',
      },
    };
  }

  _load() {
    if (!fs.existsSync(this.filePath)) {
      const initial = this._emptyState();
      this._saveRaw(initial);
      return initial;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      const base = this._emptyState();
      return {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
      };
    } catch {
      return this._emptyState();
    }
  }

  _saveRaw(obj) {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  save() {
    this._saveRaw(this.data);
  }

  // --- Users (Real profiles, no fake seeds) ---

  upsertUser({ id, name }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Name is required.');
    if (id && this.data.users[id]) {
      this.data.users[id].name = cleanName;
      this.save();
      return this.data.users[id];
    }
    const existing = Object.values(this.data.users).find(
      (u) => u.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (existing) return existing;

    const user = {
      id: id || makeId('usr'),
      name: cleanName,
      createdAt: new Date().toISOString(),
    };
    this.data.users[user.id] = user;
    this.save();
    return user;
  }

  getUser(userId) {
    return this.data.users[userId] || null;
  }

  listUsers() {
    return Object.values(this.data.users);
  }

  // --- Chats (Human-to-Human first, optional AI added later) ---

  createChat({ name, creatorUserId, folderPath = '', repoUrl = '', department = 'Engineering' }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Chat name is required.');
    const chatId = makeId('chat');
    const chat = {
      id: chatId,
      name: cleanName,
      department: String(department || 'Engineering').trim(),
      inviteCode: makeInviteCode(),
      joinSecret: crypto.randomBytes(10).toString('hex'),
      leaderUserId: creatorUserId,
      members: [creatorUserId],
      aiModels: [], // Starts as pure Human-to-Human chat!
      folderPath: folderPath ? path.resolve(folderPath) : '',
      repoUrl: String(repoUrl || '').trim(),
      branchName: `chat/${slugify(cleanName)}`,
      allowTeammateEdit: true,
      notes: '',
      createdAt: new Date().toISOString(),
    };
    this.data.chats[chatId] = chat;
    this.data.messages[chatId] = [];
    this.data.approvals[chatId] = [];
    this.data.artifacts[chatId] = [];
    this.save();
    return this.hydrateChat(chatId);
  }

  joinChatByCode(inviteCode, userId, joinSecret = '') {
    const normalized = String(inviteCode || '').trim().toUpperCase();
    const chat = Object.values(this.data.chats).find(
      (c) => c.inviteCode.toUpperCase() === normalized,
    );
    if (!chat) return null;
    if (joinSecret && chat.joinSecret && joinSecret !== chat.joinSecret) {
      throw new Error('Invite token has expired or been revoked by the host.');
    }
    if (!chat.members.includes(userId)) {
      chat.members.push(userId);
      this.save();
    }
    return this.hydrateChat(chat.id);
  }

  rotateInvite(chatId) {
    const chat = this.data.chats[chatId];
    if (!chat) return null;
    chat.inviteCode = makeInviteCode();
    chat.joinSecret = crypto.randomBytes(10).toString('hex');
    this.save();
    return this.hydrateChat(chatId);
  }

  listChatsForUser(userId) {
    return Object.values(this.data.chats)
      .filter((c) => !userId || c.members.includes(userId))
      .sort((a, b) => {
        const msgsA = this.data.messages[a.id] || [];
        const msgsB = this.data.messages[b.id] || [];
        const lastA = msgsA.length ? msgsA[msgsA.length - 1].createdAt : a.createdAt;
        const lastB = msgsB.length ? msgsB[msgsB.length - 1].createdAt : b.createdAt;
        return lastB.localeCompare(lastA);
      })
      .map((c) => this.hydrateChat(c.id));
  }

  getChat(chatId) {
    return this.data.chats[chatId] || null;
  }

  hydrateChat(chatId) {
    const chat = this.data.chats[chatId];
    if (!chat) return null;
    const msgs = this.data.messages[chatId] || [];
    const lastMsg = msgs.length ? msgs[msgs.length - 1] : null;
    const memberProfiles = chat.members
      .map((uid) => this.data.users[uid])
      .filter(Boolean);
    const leader = this.data.users[chat.leaderUserId] || memberProfiles[0] || null;
    return {
      ...chat,
      memberProfiles,
      leaderName: leader ? leader.name : '',
      messageCount: msgs.length,
      lastMessagePreview: lastMsg
        ? `${lastMsg.senderName}: ${lastMsg.content.slice(0, 70)}`
        : 'No messages yet',
      lastActivityAt: lastMsg ? lastMsg.createdAt : chat.createdAt,
    };
  }

  updateChat(chatId, patch) {
    const chat = this.data.chats[chatId];
    if (!chat) return null;
    if (patch.folderPath !== undefined) {
      chat.folderPath = patch.folderPath ? path.resolve(patch.folderPath) : '';
    }
    if (patch.notes !== undefined) chat.notes = String(patch.notes);
    if (patch.name !== undefined && String(patch.name).trim()) {
      chat.name = String(patch.name).trim();
    }
    if (patch.allowTeammateEdit !== undefined) {
      chat.allowTeammateEdit = Boolean(patch.allowTeammateEdit);
    }
    if (patch.department !== undefined && String(patch.department).trim()) {
      chat.department = String(patch.department).trim();
    }
    if (patch.leaderUserId !== undefined) chat.leaderUserId = patch.leaderUserId;
    this.save();
    return this.hydrateChat(chatId);
  }

  addAiModelToChat(chatId, aiModel) {
    const chat = this.data.chats[chatId];
    if (!chat) return null;
    const exists = chat.aiModels.find((m) => m.id === aiModel.id);
    if (!exists) {
      chat.aiModels.push(aiModel);
      this.save();
    }
    return this.hydrateChat(chatId);
  }

  removeAiModelFromChat(chatId, modelId) {
    const chat = this.data.chats[chatId];
    if (!chat) return null;
    chat.aiModels = chat.aiModels.filter((m) => m.id !== modelId);
    this.save();
    return this.hydrateChat(chatId);
  }

  // --- Messages ---

  listMessages(chatId) {
    return this.data.messages[chatId] || [];
  }

  addMessage(chatId, msg) {
    if (!this.data.messages[chatId]) this.data.messages[chatId] = [];
    const entry = {
      id: makeId('msg'),
      chatId,
      senderType: msg.senderType || 'human',
      senderId: msg.senderId || null,
      senderName: msg.senderName,
      modelId: msg.modelId || null,
      content: msg.content,
      thoughts: msg.thoughts || '',
      toolEvents: msg.toolEvents || [],
      replyToId: msg.replyToId || null,
      reactions: msg.reactions || {},
      pinned: Boolean(msg.pinned),
      createdAt: new Date().toISOString(),
    };
    this.data.messages[chatId].push(entry);
    this.save();
    return entry;
  }

  toggleMessageReaction(chatId, messageId, emoji, userId) {
    const list = this.data.messages[chatId] || [];
    const msg = list.find((m) => m.id === messageId);
    if (!msg || !emoji || !userId) return null;
    if (!msg.reactions) msg.reactions = {};
    const cur = Array.isArray(msg.reactions[emoji]) ? msg.reactions[emoji] : [];
    if (cur.includes(userId)) {
      const next = cur.filter((id) => id !== userId);
      if (next.length === 0) delete msg.reactions[emoji];
      else msg.reactions[emoji] = next;
    } else {
      msg.reactions[emoji] = [...cur, userId];
    }
    this.save();
    return msg;
  }

  toggleMessagePin(chatId, messageId) {
    const list = this.data.messages[chatId] || [];
    const msg = list.find((m) => m.id === messageId);
    if (!msg) return null;
    msg.pinned = !msg.pinned;
    this.save();
    return msg;
  }

  // --- Approvals ---

  listApprovals(chatId) {
    return this.data.approvals[chatId] || [];
  }

  createApproval(chatId, appr) {
    if (!this.data.approvals[chatId]) this.data.approvals[chatId] = [];
    const entry = {
      id: makeId('appr'),
      chatId,
      targetUserId: appr.targetUserId,
      targetName: appr.targetName,
      triggeredByName: appr.triggeredByName,
      modelLabel: appr.modelLabel,
      toolName: appr.toolName,
      toolArgs: appr.toolArgs || {},
      previewDiff: appr.previewDiff || '',
      status: 'pending',
      createdAt: new Date().toISOString(),
      decidedAt: null,
    };
    this.data.approvals[chatId].unshift(entry);
    this.save();
    return entry;
  }

  decideApproval(chatId, approvalId, decision) {
    const list = this.data.approvals[chatId] || [];
    const entry = list.find((a) => a.id === approvalId);
    if (!entry || entry.status !== 'pending') return null;
    entry.status = decision;
    entry.decidedAt = new Date().toISOString();
    this.save();
    return entry;
  }

  // --- Artifacts ---

  listArtifacts(chatId) {
    return this.data.artifacts[chatId] || [];
  }

  addArtifact(chatId, art) {
    if (!this.data.artifacts[chatId]) this.data.artifacts[chatId] = [];
    const entry = {
      id: makeId('art'),
      chatId,
      kind: art.kind || 'file',
      title: art.title,
      content: art.content,
      createdBy: art.createdBy,
      createdAt: new Date().toISOString(),
    };
    this.data.artifacts[chatId].unshift(entry);
    if (this.data.artifacts[chatId].length > 50) {
      this.data.artifacts[chatId] = this.data.artifacts[chatId].slice(0, 50);
    }
    this.save();
    return entry;
  }

  // --- Settings ---

  getSettings(mask = true) {
    const s = this.data.settings;
    if (!mask) return { ...s };
    const maskKey = (k) => (k && k.length > 8 ? `${k.slice(0, 4)}...${k.slice(-4)}` : k ? '****' : '');
    return {
      geminiConfigured: Boolean(s.geminiApiKey),
      geminiApiKeyMasked: maskKey(s.geminiApiKey),
      chatgptConfigured: Boolean(s.chatgptApiKey),
      chatgptApiKeyMasked: maskKey(s.chatgptApiKey),
      claudeConfigured: Boolean(s.claudeApiKey),
      claudeApiKeyMasked: maskKey(s.claudeApiKey),
      deepseekConfigured: Boolean(s.deepseekApiKey),
      deepseekApiKeyMasked: maskKey(s.deepseekApiKey),
      ollamaUrl: s.ollamaUrl || 'http://127.0.0.1:11434',
      openaiConfigured: Boolean(s.openaiBaseUrl && s.openaiModel),
      openaiBaseUrl: s.openaiBaseUrl || '',
      openaiApiKeyMasked: maskKey(s.openaiApiKey),
      openaiModel: s.openaiModel || '',
    };
  }

  updateSettings(patch) {
    if (patch.geminiApiKey !== undefined) this.data.settings.geminiApiKey = String(patch.geminiApiKey).trim();
    if (patch.chatgptApiKey !== undefined) this.data.settings.chatgptApiKey = String(patch.chatgptApiKey).trim();
    if (patch.claudeApiKey !== undefined) this.data.settings.claudeApiKey = String(patch.claudeApiKey).trim();
    if (patch.deepseekApiKey !== undefined) this.data.settings.deepseekApiKey = String(patch.deepseekApiKey).trim();
    if (patch.ollamaUrl !== undefined) this.data.settings.ollamaUrl = String(patch.ollamaUrl).trim();
    if (patch.openaiBaseUrl !== undefined) this.data.settings.openaiBaseUrl = String(patch.openaiBaseUrl).trim();
    if (patch.openaiApiKey !== undefined) this.data.settings.openaiApiKey = String(patch.openaiApiKey).trim();
    if (patch.openaiModel !== undefined) this.data.settings.openaiModel = String(patch.openaiModel).trim();
    this.save();
    return this.getSettings(true);
  }
}

module.exports = { WorkspaceStore, makeId };
