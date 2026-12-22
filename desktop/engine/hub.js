const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { URL } = require('url');
const { WebSocketServer } = require('ws');
const { WorkspaceStore } = require('./store');
const executor = require('./executor');
const { discoverAvailableModels, runRealAi } = require('./ai');
const { TunnelManager } = require('./tunnel');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};

function getLanUrls(port) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, bypass-tunnel-reminder',
    'Access-Control-Allow-Private-Network': 'true',
  });
  res.end(payload);
}

class EmbeddedWorkspaceHub {
  constructor({ port = 4848, staticDir, dataDir } = {}) {
    this.port = port;
    this.staticDir = staticDir || path.resolve(__dirname, '..', 'web');
    this.store = new WorkspaceStore(dataDir);
    this.clients = new Set(); // { ws, userId, userName }
    this.pendingApprovals = new Map(); // approvalId -> { resolve }
    this.chatQueues = new Map(); // chatId -> Promise chain (FIFO lock)
    this.chatStatus = new Map(); // chatId -> { state, detail }
    this.tunnel = new TunnelManager();
    this.server = null;
    this.wss = null;
  }

  broadcast(payload) {
    const raw = JSON.stringify(payload);
    for (const client of this.clients) {
      if (client.ws.readyState === 1) {
        try {
          client.ws.send(raw);
        } catch {
          // ignore
        }
      }
    }
  }

  getOnlineUserIds() {
    const ids = new Set();
    for (const c of this.clients) {
      if (c.userId) ids.add(c.userId);
    }
    return Array.from(ids);
  }

  setChatStatus(chatId, state, detail = '') {
    const payload = { type: 'chat_status', chatId, state, detail };
    this.chatStatus.set(chatId, { state, detail });
    this.broadcast(payload);
  }

  enqueueChatTask(chatId, taskFn) {
    const prev = this.chatQueues.get(chatId) || Promise.resolve();
    const next = prev
      .then(() => taskFn())
      .catch((err) => {
        const errMsg = this.store.addMessage(chatId, {
          senderType: 'system',
          senderName: 'Workspace',
          content: `AI could not finish: ${err.message || err}`,
        });
        this.broadcast({ type: 'message_created', message: errMsg });
      })
      .finally(() => {
        if (this.chatQueues.get(chatId) === next) {
          this.chatQueues.delete(chatId);
          this.setChatStatus(chatId, 'idle', '');
        }
      });
    this.chatQueues.set(chatId, next);
    return next;
  }

  async runAiInChat({ chatId, aiModel, triggeredByUser, catchUpMode = false }) {
    const chat = this.store.getChat(chatId);
    if (!chat) return;
    const settings = this.store.getSettings(false);
    const allMessages = this.store.listMessages(chatId);
    const toolEvents = [];

    const leader = this.store.getUser(chat.leaderUserId) || triggeredByUser;
    const targetOwner = leader || triggeredByUser;

    const invokeTool = async (toolName, toolArgs) => {
      this.setChatStatus(chatId, 'tool_call', `${aiModel.label} running ${toolName}...`);

      if (
        chat.folderPath &&
        executor.needsApproval(toolName, triggeredByUser?.id, targetOwner?.id)
      ) {
        const preview = executor.buildPreview(chat.folderPath, chat.branchName, toolName, toolArgs);
        const approval = this.store.createApproval(chatId, {
          targetUserId: targetOwner.id,
          targetName: targetOwner.name,
          triggeredByName: triggeredByUser ? triggeredByUser.name : targetOwner.name,
          modelLabel: aiModel.label,
          toolName,
          toolArgs,
          previewDiff: preview,
        });
        this.setChatStatus(
          chatId,
          'waiting_approval',
          `Waiting for ${targetOwner.name} to approve ${toolName}`,
        );
        this.broadcast({ type: 'approval_created', approval });

        const decision = await new Promise((resolve) => {
          const timer = setTimeout(() => {
            this.pendingApprovals.delete(approval.id);
            resolve('denied');
          }, 5 * 60 * 1000);
          this.pendingApprovals.set(approval.id, {
            resolve: (val) => {
              clearTimeout(timer);
              resolve(val);
            },
          });
        });

        if (decision !== 'approved') {
          const deniedRes = { ok: false, output: `Action "${toolName}" was denied by ${targetOwner.name}.` };
          toolEvents.push({ tool: toolName, ok: false, preview: deniedRes.output });
          return deniedRes;
        }
      }

      const res = executor.executeTool(chat.folderPath, chat.branchName, toolName, toolArgs);
      let artifactId = null;

      if (res.diff) {
        const art = this.store.addArtifact(chatId, {
          kind: 'diff',
          title: `${toolName}: ${toolArgs.path || chat.branchName}`,
          content: res.diff,
          createdBy: aiModel.label,
        });
        artifactId = art.id;
        this.broadcast({ type: 'artifact_created', artifact: art });
      } else if (String(res.output || '').length > 500 || toolName === 'run_command') {
        const art = this.store.addArtifact(chatId, {
          kind: toolName === 'run_command' ? 'terminal' : 'file',
          title: `${toolName}${toolArgs.path ? `: ${toolArgs.path}` : ''}`,
          content: String(res.output || ''),
          createdBy: aiModel.label,
        });
        artifactId = art.id;
        this.broadcast({ type: 'artifact_created', artifact: art });
      }

      toolEvents.push({
        tool: toolName,
        ok: res.ok,
        artifactId,
        preview: String(res.output || '').slice(0, 200),
      });
      return res;
    };

    const result = await runRealAi({
      aiModel,
      chat,
      allMessages,
      settings,
      catchUpMode,
      invokeTool,
      onStatus: (state, detail) => this.setChatStatus(chatId, state, detail),
    });

    const aiMsg = this.store.addMessage(chatId, {
      senderType: 'ai',
      senderId: aiModel.id,
      senderName: aiModel.label,
      modelId: aiModel.id,
      content: result.content,
      thoughts: result.thoughts || '',
      toolEvents,
    });
    this.broadcast({ type: 'message_created', message: aiMsg });
    this.broadcast({ type: 'chat_updated', chat: this.store.hydrateChat(chatId) });
  }

  _matchMentionedAi(chat, text, explicitModelId) {
    if (!chat.aiModels || chat.aiModels.length === 0) return null;
    if (explicitModelId) {
      const exact = chat.aiModels.find((m) => m.id === explicitModelId);
      if (exact) return exact;
    }
    const lower = String(text || '').toLowerCase();
    // Strict @mention matching: only respond when explicitly mentioned!
    const sorted = [...chat.aiModels].sort((a, b) => (b.mention || '').length - (a.mention || '').length);
    for (const m of sorted) {
      const mention = (m.mention || '').toLowerCase();
      if (mention && new RegExp(`(?:^|\\s)${mention.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\b|$)`).test(lower)) {
        return m;
      }
      // Also accept provider shorthand like @gpt or @openai for ChatGPT, @anthropic for Claude, @r1 for DeepSeek R1
      if (m.provider === 'chatgpt' && /(?:^|\s)@(?:gpt|openai)(?:\b|$)/.test(lower)) return m;
      if (m.provider === 'claude' && /(?:^|\s)@anthropic(?:\b|$)/.test(lower)) return m;
      if (m.model === 'deepseek-reasoner' && /(?:^|\s)@r1(?:\b|$)/.test(lower)) return m;
      if (m.model === 'agy' && /(?:^|\s)@agy(?:\b|$)/.test(lower)) return m;
    }
    return null;
  }

  async _handleApi(req, res, urlObj) {
    const pathname = urlObj.pathname;
    const method = req.method;

    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, bypass-tunnel-reminder',
        'Access-Control-Allow-Private-Network': 'true',
      });
      res.end();
      return;
    }

    try {
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true, service: 'workspace-embedded-hub', port: this.port });
      }

      if (method === 'GET' && pathname === '/api/network') {
        const tunnel = this.tunnel.getState();
        return sendJson(res, 200, {
          port: this.port,
          localUrl: `http://127.0.0.1:${this.port}`,
          lanUrls: getLanUrls(this.port),
          publicUrl: tunnel.publicUrl || '',
          tunnel,
          onlineUserIds: this.getOnlineUserIds(),
        });
      }

      if (method === 'POST' && pathname === '/api/tunnel/start') {
        const body = await readJsonBody(req);
        const state = await this.tunnel.start(
          this.port,
          (updated) => {
            this.broadcast({ type: 'tunnel_update', tunnel: updated });
          },
          body.provider || 'auto',
        );
        this.broadcast({ type: 'tunnel_update', tunnel: state });
        return sendJson(res, 200, state);
      }

      if (method === 'POST' && pathname === '/api/tunnel/stop') {
        const state = this.tunnel.stop();
        this.broadcast({ type: 'tunnel_update', tunnel: state });
        return sendJson(res, 200, state);
      }

      if (method === 'GET' && pathname === '/api/settings') {
        return sendJson(res, 200, this.store.getSettings(true));
      }

      if (method === 'PATCH' && pathname === '/api/settings') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, this.store.updateSettings(body));
      }

      if (method === 'GET' && pathname === '/api/models') {
        const models = await discoverAvailableModels(this.store.getSettings(false));
        return sendJson(res, 200, models);
      }

      if (method === 'POST' && pathname === '/api/auth/profile') {
        const body = await readJsonBody(req);
        const user = this.store.upsertUser(body);
        return sendJson(res, 200, user);
      }

      if (method === 'GET' && pathname === '/api/chats') {
        const userId = urlObj.searchParams.get('userId') || '';
        return sendJson(res, 200, this.store.listChatsForUser(userId));
      }

      if (method === 'POST' && pathname === '/api/chats') {
        const body = await readJsonBody(req);
        const chat = this.store.createChat(body);
        this.broadcast({ type: 'chat_created', chat });
        return sendJson(res, 200, chat);
      }

      if (method === 'POST' && pathname === '/api/chats/join') {
        const body = await readJsonBody(req);
        const chat = this.store.joinChatByCode(body.inviteCode, body.userId, body.joinSecret || '');
        if (!chat) return sendJson(res, 404, { detail: 'No chat found with that invite code.' });
        const user = this.store.getUser(body.userId);
        const sysMsg = this.store.addMessage(chat.id, {
          senderType: 'system',
          senderName: 'Workspace',
          content: `${user ? user.name : 'A teammate'} joined the chat.`,
        });
        this.broadcast({ type: 'chat_updated', chat });
        this.broadcast({ type: 'message_created', message: sysMsg });
        return sendJson(res, 200, chat);
      }

      // /api/chats/:chatId/...
      const chatMatch = pathname.match(/^\/api\/chats\/([^/]+)(?:\/(.*))?$/);
      if (chatMatch) {
        const chatId = decodeURIComponent(chatMatch[1]);
        const sub = chatMatch[2] || '';
        const chat = this.store.getChat(chatId);
        if (!chat) return sendJson(res, 404, { detail: 'Chat not found' });

        if (method === 'GET' && sub === '') {
          return sendJson(res, 200, {
            chat: this.store.hydrateChat(chatId),
            messages: this.store.listMessages(chatId),
            approvals: this.store.listApprovals(chatId),
            artifacts: this.store.listArtifacts(chatId),
            status: this.chatStatus.get(chatId) || { state: 'idle', detail: '' },
          });
        }

        if (method === 'PATCH' && sub === '') {
          const body = await readJsonBody(req);
          const updated = this.store.updateChat(chatId, body);
          this.broadcast({ type: 'chat_updated', chat: updated });
          return sendJson(res, 200, updated);
        }

        if (method === 'POST' && sub === 'messages') {
          const body = await readJsonBody(req);
          const sender = this.store.getUser(body.senderId);
          if (!sender) return sendJson(res, 400, { detail: 'Unknown user profile.' });
          const msg = this.store.addMessage(chatId, {
            senderType: 'human',
            senderId: sender.id,
            senderName: sender.name,
            content: String(body.content || '').trim(),
            replyToId: body.replyToId || null,
          });
          this.broadcast({ type: 'message_created', message: msg });
          this.broadcast({ type: 'chat_updated', chat: this.store.hydrateChat(chatId) });

          // Only trigger AI if an AI model has been added to this chat AND explicitly mentioned/selected
          const targetAi = this._matchMentionedAi(
            chat,
            msg.content,
            body.invokeModelId || null,
          );
          if (targetAi) {
            this.enqueueChatTask(chatId, () =>
              this.runAiInChat({
                chatId,
                aiModel: targetAi,
                triggeredByUser: sender,
                catchUpMode: false,
              }),
            );
          }
          return sendJson(res, 200, { message: msg, aiTriggered: Boolean(targetAi) });
        }

        if (method === 'POST' && sub.startsWith('messages/') && sub.endsWith('/react')) {
          const messageId = decodeURIComponent(sub.slice('messages/'.length, -'/react'.length));
          const body = await readJsonBody(req);
          const updated = this.store.toggleMessageReaction(chatId, messageId, String(body.emoji || ''), String(body.userId || ''));
          if (!updated) return sendJson(res, 404, { detail: 'Message not found.' });
          this.broadcast({ type: 'message_updated', message: updated });
          return sendJson(res, 200, updated);
        }

        if (method === 'POST' && sub.startsWith('messages/') && sub.endsWith('/pin')) {
          const messageId = decodeURIComponent(sub.slice('messages/'.length, -'/pin'.length));
          const updated = this.store.toggleMessagePin(chatId, messageId);
          if (!updated) return sendJson(res, 404, { detail: 'Message not found.' });
          this.broadcast({ type: 'message_updated', message: updated });
          return sendJson(res, 200, updated);
        }

        // Add AI model into an existing human-to-human chat (with optional full-history catch-up!)
        if (method === 'POST' && sub === 'ai') {
          const body = await readJsonBody(req);
          const models = await discoverAvailableModels(this.store.getSettings(false));
          const picked = models.find((m) => m.id === body.modelId);
          if (!picked) return sendJson(res, 404, { detail: 'AI model not found.' });
          if (!picked.ready) {
            return sendJson(res, 400, { detail: picked.note || 'Configure API key in Settings first.' });
          }
          const updated = this.store.addAiModelToChat(chatId, picked);
          const addedBy = this.store.getUser(body.addedByUserId);
          const sysMsg = this.store.addMessage(chatId, {
            senderType: 'system',
            senderName: 'Workspace',
            content: `${addedBy ? addedBy.name : 'Someone'} added **${picked.label}** (${picked.mention}) to the chat.${
              body.readHistoryAndAct ? ' Reading full chat history now...' : ''
            }`,
          });
          this.broadcast({ type: 'chat_updated', chat: updated });
          this.broadcast({ type: 'message_created', message: sysMsg });

          if (body.readHistoryAndAct) {
            this.enqueueChatTask(chatId, () =>
              this.runAiInChat({
                chatId,
                aiModel: picked,
                triggeredByUser: addedBy,
                catchUpMode: true,
              }),
            );
          }
          return sendJson(res, 200, updated);
        }

        if (method === 'DELETE' && sub.startsWith('ai/')) {
          const modelId = decodeURIComponent(sub.slice(3));
          const updated = this.store.removeAiModelFromChat(chatId, modelId);
          this.broadcast({ type: 'chat_updated', chat: updated });
          return sendJson(res, 200, updated);
        }

        if (method === 'POST' && sub === 'rotate-invite') {
          const updated = this.store.rotateInvite(chatId);
          this.broadcast({ type: 'chat_updated', chat: updated });
          return sendJson(res, 200, updated);
        }

        if (method === 'POST' && sub === 'sync') {
          const body = await readJsonBody(req);
          const resSync = executor.safeSyncBranch(
            chat.folderPath,
            chat.branchName,
            Boolean(body.stashIfDirty),
          );
          return sendJson(res, 200, resSync);
        }

        // --- Live Code Explorer & Editor APIs ---

        if (method === 'GET' && sub === 'files') {
          return sendJson(res, 200, executor.listFileTree(chat.folderPath, chat.branchName));
        }

        if (method === 'GET' && sub === 'file') {
          const relPath = urlObj.searchParams.get('path') || '';
          const resFile = executor.readFileRaw(chat.folderPath, chat.branchName, relPath);
          return sendJson(res, resFile.ok ? 200 : 400, resFile);
        }

        if (method === 'PUT' && sub === 'file') {
          const body = await readJsonBody(req);
          const relPath = String(body.path || '').trim();
          const content = String(body.content ?? '');
          const editor = this.store.getUser(body.editedByUserId);
          if (!relPath) return sendJson(res, 400, { detail: 'File path is required.' });
          if (!chat.folderPath) return sendJson(res, 400, { detail: 'No folder linked to this chat.' });

          const isLeader = !chat.leaderUserId || body.editedByUserId === chat.leaderUserId;
          const canDirectEdit = isLeader || chat.allowTeammateEdit !== false;

          if (!canDirectEdit) {
            const leader = this.store.getUser(chat.leaderUserId);
            const preview = executor.buildPreview(chat.folderPath, chat.branchName, 'write_file', {
              path: relPath,
              content,
            });
            const approval = this.store.createApproval(chatId, {
              targetUserId: chat.leaderUserId,
              targetName: leader ? leader.name : 'Leader',
              triggeredByName: editor ? editor.name : 'Teammate',
              modelLabel: `${editor ? editor.name : 'Teammate'} (Code Editor)`,
              toolName: 'write_file',
              toolArgs: { path: relPath, content },
              previewDiff: preview,
            });
            this.broadcast({ type: 'approval_created', approval });
            return sendJson(res, 202, {
              ok: true,
              pendingApproval: true,
              approval,
              message: `Edit sent to ${leader ? leader.name : 'Leader'} for approval.`,
            });
          }

          const writeRes = executor.executeTool(chat.folderPath, chat.branchName, 'write_file', {
            path: relPath,
            content,
          });
          if (!writeRes.ok) return sendJson(res, 400, { detail: writeRes.output });

          if (writeRes.diff) {
            const art = this.store.addArtifact(chatId, {
              kind: 'diff',
              title: `edit: ${relPath}`,
              content: writeRes.diff,
              createdBy: editor ? editor.name : 'Editor',
            });
            this.broadcast({ type: 'artifact_created', artifact: art });
          }
          this.broadcast({
            type: 'file_saved',
            chatId,
            path: relPath,
            content,
            editedByUserId: body.editedByUserId || '',
            editedByName: editor ? editor.name : 'Someone',
          });
          return sendJson(res, 200, {
            ok: true,
            pendingApproval: false,
            path: relPath,
            diff: writeRes.diff || '',
          });
        }

        if (method === 'GET' && sub === 'git') {
          return sendJson(res, 200, executor.getGitOverview(chat.folderPath, chat.branchName));
        }

        if (method === 'POST' && sub === 'git/commit') {
          const body = await readJsonBody(req);
          const msg = String(body.message || 'Workspace code update').trim();
          const resGit = executor.executeTool(chat.folderPath, chat.branchName, 'git_commit_push', {
            message: msg,
          });
          return sendJson(res, resGit.ok ? 200 : 400, resGit);
        }

        if (method === 'POST' && sub === 'terminal') {
          const body = await readJsonBody(req);
          const command = String(body.command || '').trim();
          const runner = this.store.getUser(body.userId);
          if (!command) return sendJson(res, 400, { detail: 'Command is required.' });
          if (!chat.folderPath) return sendJson(res, 400, { detail: 'Link a project folder first.' });

          const isLeader = !chat.leaderUserId || body.userId === chat.leaderUserId;
          if (!isLeader) {
            const leader = this.store.getUser(chat.leaderUserId);
            const preview = executor.buildPreview(chat.folderPath, chat.branchName, 'run_command', { command });
            const approval = this.store.createApproval(chatId, {
              targetUserId: chat.leaderUserId,
              targetName: leader ? leader.name : 'Leader',
              triggeredByName: runner ? runner.name : 'Teammate',
              modelLabel: `${runner ? runner.name : 'Teammate'} (Terminal)`,
              toolName: 'run_command',
              toolArgs: { command },
              previewDiff: preview,
            });
            this.broadcast({ type: 'approval_created', approval });
            return sendJson(res, 202, {
              ok: true,
              pendingApproval: true,
              output: `Sent "${command}" to ${leader ? leader.name : 'Leader'} for approval.`,
            });
          }

          const resCmd = executor.executeTool(chat.folderPath, chat.branchName, 'run_command', { command });
          const art = this.store.addArtifact(chatId, {
            kind: 'terminal',
            title: `$ ${command.slice(0, 50)}`,
            content: resCmd.output,
            createdBy: runner ? runner.name : 'Terminal',
          });
          this.broadcast({ type: 'artifact_created', artifact: art });
          return sendJson(res, 200, {
            ok: resCmd.ok,
            pendingApproval: false,
            output: resCmd.output,
            activeBranch: resCmd.activeBranch,
          });
        }

        if (method === 'POST' && sub.startsWith('approvals/')) {
          const approvalId = decodeURIComponent(sub.slice('approvals/'.length));
          const body = await readJsonBody(req);
          const existing = this.store.listApprovals(chatId).find((a) => a.id === approvalId);
          if (!existing) return sendJson(res, 404, { detail: 'Approval not found.' });
          if (existing.targetUserId !== body.decidedByUserId) {
            return sendJson(res, 403, {
              detail: `Only ${existing.targetName} can approve or deny actions on their folder.`,
            });
          }
          const updated = this.store.decideApproval(chatId, approvalId, body.decision);
          if (!updated) return sendJson(res, 400, { detail: 'Approval already decided.' });
          this.broadcast({ type: 'approval_updated', approval: updated });
          const waiter = this.pendingApprovals.get(approvalId);
          if (waiter) {
            this.pendingApprovals.delete(approvalId);
            waiter.resolve(body.decision);
          } else if (body.decision === 'approved' && existing.toolName === 'write_file') {
            // Standalone teammate code-editor approval (not inside an AI waiter)
            const writeRes = executor.executeTool(chat.folderPath, chat.branchName, 'write_file', existing.toolArgs);
            if (writeRes.ok) {
              this.broadcast({
                type: 'file_saved',
                chatId,
                path: existing.toolArgs.path,
                content: existing.toolArgs.content,
                editedByName: existing.triggeredByName,
              });
            }
          }
          return sendJson(res, 200, updated);
        }
      }

      return sendJson(res, 404, { detail: 'Not found' });
    } catch (err) {
      return sendJson(res, 400, { detail: String(err.message || err) });
    }
  }

  _serveStatic(req, res, urlObj) {
    const cleanPath = urlObj.pathname === '/' ? '/index.html' : urlObj.pathname;
    const candidate = path.resolve(this.staticDir, `.${cleanPath}`);
    const filePath =
      candidate.startsWith(path.resolve(this.staticDir)) &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
        ? candidate
        : path.join(this.staticDir, 'index.html');

    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end('Frontend bundle not found. Run npm run build in frontend/.');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  }

  start() {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        const urlObj = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
        if (urlObj.pathname.startsWith('/api/')) {
          this._handleApi(req, res, urlObj);
        } else {
          this._serveStatic(req, res, urlObj);
        }
      });

      this.wss = new WebSocketServer({ server: this.server, path: '/ws' });
      this.wss.on('connection', (ws, req) => {
        const urlObj = new URL(req.url || '/ws', `http://127.0.0.1:${this.port}`);
        const userId = urlObj.searchParams.get('userId') || '';
        const user = this.store.getUser(userId);
        const client = { ws, userId, userName: user ? user.name : 'Guest' };
        this.clients.add(client);
        this.broadcast({ type: 'presence', onlineUserIds: this.getOnlineUserIds() });

        ws.on('message', (raw) => {
          try {
            const msg = JSON.parse(String(raw));
            if (msg.type === 'typing' && msg.chatId) {
              this.broadcast({
                type: 'typing',
                chatId: msg.chatId,
                userId: client.userId,
                userName: client.userName,
                isTyping: Boolean(msg.isTyping),
              });
            }
          } catch {
            // ignore
          }
        });

        ws.on('close', () => {
          this.clients.delete(client);
          this.broadcast({ type: 'presence', onlineUserIds: this.getOnlineUserIds() });
        });
      });

      this.server.on('error', reject);
      this.server.listen(this.port, '0.0.0.0', () => {
        const addr = this.server.address();
        this.port = typeof addr === 'object' && addr ? addr.port : this.port;
        resolve(this.port);
      });
    });
  }

  stop() {
    this.tunnel.stop();
    return new Promise((resolve) => {
      if (this.wss) this.wss.close();
      if (this.server) {
        this.server.close(() => resolve());
      } else {
        resolve();
      }
    });
  }
}

module.exports = { EmbeddedWorkspaceHub };
