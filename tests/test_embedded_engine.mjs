import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { EmbeddedWorkspaceHub } = require('../desktop/engine/hub.js');
const executor = require('../desktop/engine/executor.js');

test('workspace jail blocks traversal and reads real files safely', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-jail-'));
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'real content\n', 'utf8');

  const blocked = executor.executeTool(dir, '', 'read_file', { path: '../../etc/passwd' });
  assert.equal(blocked.ok, false);
  assert.match(blocked.output, /Workspace Jail/);

  const ok = executor.executeTool(dir, '', 'read_file', { path: 'notes.txt' });
  assert.equal(ok.ok, true);
  assert.match(ok.output, /real content/);
});

test('human-to-human chat -> add AI later -> AI receives full history & enforces owner approval', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-data-'));
  const projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ws-proj-'));
  fs.writeFileSync(path.join(projectDir, 'index.js'), 'console.log("v1");\n', 'utf8');

  // Local OpenAI-compatible HTTP endpoint to verify exact prompt history & tool loop over real HTTP
  let capturedMessages = null;
  let callCount = 0;
  const llmServer = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = JSON.parse(raw);
      callCount += 1;
      capturedMessages = body.messages;
      if (callCount === 1) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [
              {
                message: {
                  role: 'assistant',
                  tool_calls: [
                    {
                      id: 'tc_1',
                      type: 'function',
                      function: {
                        name: 'write_file',
                        arguments: JSON.stringify({ path: 'plan.txt', content: 'Build login page\n' }),
                      },
                    },
                  ],
                },
              },
            ],
          }),
        );
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            choices: [{ message: { role: 'assistant', content: 'Created plan.txt based on your full chat.' } }],
          }),
        );
      }
    });
  });

  await new Promise((r) => llmServer.listen(0, '127.0.0.1', r));
  const llmPort = llmServer.address().port;

  const hub = new EmbeddedWorkspaceHub({ port: 0, dataDir });
  const port = await hub.start();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Starts completely clean — zero fake seeded users/chats
    const initialChats = await (await fetch(`${base}/api/chats`)).json();
    assert.equal(initialChats.length, 0);

    // 2. Two real humans create profiles
    const rhea = await (
      await fetch(`${base}/api/auth/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Rhea' }),
      })
    ).json();
    const dev = await (
      await fetch(`${base}/api/auth/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Dev' }),
      })
    ).json();

    // 3. Rhea starts a human-only chat linked to projectDir; Dev joins via invite code
    const chat = await (
      await fetch(`${base}/api/chats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Launch Plan', creatorUserId: rhea.id, folderPath: projectDir }),
      })
    ).json();
    assert.equal(chat.aiModels.length, 0);

    const joined = await (
      await fetch(`${base}/api/chats/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: chat.inviteCode, userId: dev.id }),
      })
    ).json();
    assert.equal(joined.members.length, 2);

    // 4. Humans discuss freely (no AI triggered)
    const m1 = await (
      await fetch(`${base}/api/chats/${chat.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: rhea.id, content: 'Let us build the login page first.' }),
      })
    ).json();
    assert.equal(m1.aiTriggered, false);

    await fetch(`${base}/api/chats/${chat.id}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId: dev.id, content: 'Agreed — write that into plan.txt!' }),
    });

    // 5. Configure real OpenAI-compatible provider & add AI later with readHistoryAndAct=true
    await fetch(`${base}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        openaiBaseUrl: `http://127.0.0.1:${llmPort}`,
        openaiModel: 'local-coder',
      }),
    });

    await fetch(`${base}/api/chats/${chat.id}/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        modelId: 'openai:local-coder',
        addedByUserId: dev.id,
        readHistoryAndAct: true,
      }),
    });

    // Wait for pending write_file approval to be created
    let approval = null;
    for (let i = 0; i < 40; i += 1) {
      const bundle = await (await fetch(`${base}/api/chats/${chat.id}`)).json();
      approval = bundle.approvals.find((a) => a.status === 'pending');
      if (approval) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(approval, 'Expected pending write_file approval');

    // Verify AI received the ENTIRE human conversation from Message #1!
    const historyBlob = JSON.stringify(capturedMessages);
    assert.match(historyBlob, /Let us build the login page first/);
    assert.match(historyBlob, /Agreed — write that into plan\.txt/);

    // Non-owner (Dev) MUST get 403 trying to approve on Rhea's folder
    const forbidden = await fetch(`${base}/api/chats/${chat.id}/approvals/${approval.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', decidedByUserId: dev.id }),
    });
    assert.equal(forbidden.status, 403);

    // Owner (Rhea) approves -> file is written on disk & AI replies
    const approved = await fetch(`${base}/api/chats/${chat.id}/approvals/${approval.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', decidedByUserId: rhea.id }),
    });
    assert.equal(approved.status, 200);

    for (let i = 0; i < 40; i += 1) {
      if (fs.existsSync(path.join(projectDir, 'plan.txt'))) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.equal(fs.readFileSync(path.join(projectDir, 'plan.txt'), 'utf8'), 'Build login page\n');

    // 6. Test live File Explorer & Collaborative Code Editor APIs
    const treeRes = await (await fetch(`${base}/api/chats/${chat.id}/files`)).json();
    assert.equal(treeRes.ok, true);
    assert.ok(treeRes.entries.some((e) => e.path === 'index.js'));

    const readRes = await (await fetch(`${base}/api/chats/${chat.id}/file?path=index.js`)).json();
    assert.equal(readRes.ok, true);
    assert.match(readRes.content, /console\.log\("v1"\)/);

    // Direct teammate edit when allowTeammateEdit is true
    const directSave = await (
      await fetch(`${base}/api/chats/${chat.id}/file`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: 'index.js',
          content: 'console.log("v2 from Dev");\n',
          editedByUserId: dev.id,
        }),
      })
    ).json();
    assert.equal(directSave.ok, true);
    assert.equal(directSave.pendingApproval, false);
    assert.equal(fs.readFileSync(path.join(projectDir, 'index.js'), 'utf8'), 'console.log("v2 from Dev");\n');

    // Disable direct teammate edit -> teammate edit must create approval card instead of writing immediately
    await fetch(`${base}/api/chats/${chat.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowTeammateEdit: false }),
    });
    const gatedResp = await fetch(`${base}/api/chats/${chat.id}/file`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: 'index.js',
        content: 'console.log("v3 gated");\n',
        editedByUserId: dev.id,
      }),
    });
    assert.equal(gatedResp.status, 202);
    const gatedJson = await gatedResp.json();
    assert.equal(gatedJson.pendingApproval, true);
    // File not modified until Leader approves
    assert.equal(fs.readFileSync(path.join(projectDir, 'index.js'), 'utf8'), 'console.log("v2 from Dev");\n');
    await fetch(`${base}/api/chats/${chat.id}/approvals/${gatedJson.approval.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision: 'approved', decidedByUserId: rhea.id }),
    });
    assert.equal(fs.readFileSync(path.join(projectDir, 'index.js'), 'utf8'), 'console.log("v3 gated");\n');

    // 7. Verify multi-provider catalog (Gemini, ChatGPT, Claude, DeepSeek, CLI Agents)
    const models = await (await fetch(`${base}/api/models`)).json();
    const providers = new Set(models.map((m) => m.provider));
    assert.ok(providers.has('gemini'));
    assert.ok(providers.has('chatgpt'));
    assert.ok(providers.has('claude'));
    assert.ok(providers.has('deepseek'));
    assert.ok(providers.has('cli'));

    // 8. Verify strict @mention-only & No-Repeat Completed-Task Ledger on follow-up "hello"
    const casual = await (
      await fetch(`${base}/api/chats/${chat.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: rhea.id, content: 'hello team!' }),
      })
    ).json();
    assert.equal(casual.aiTriggered, false, 'Unmentioned message must NOT trigger AI');

    const prevCallCount = callCount;
    const mentionFollowUp = await (
      await fetch(`${base}/api/chats/${chat.id}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId: rhea.id, content: '@custom hello again!' }),
      })
    ).json();
    assert.equal(mentionFollowUp.aiTriggered, true);
    for (let i = 0; i < 30; i += 1) {
      if (callCount > prevCallCount) break;
      await new Promise((r) => setTimeout(r, 40));
    }
    const followUpPrompt = JSON.stringify(capturedMessages);
    assert.match(followUpPrompt, /Already Completed Tasks \(DO NOT REPEAT\)/);
    assert.match(followUpPrompt, /write_file/);
    assert.match(followUpPrompt, /\[LATEST MESSAGE DIRECTED TO YOU\] Rhea: @custom hello again!/);

    // 9. Verify Integrated Terminal (Leader direct vs Guest approval-gated) & Invite Rotation
    const leaderTerm = await (
      await fetch(`${base}/api/chats/${chat.id}/terminal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'echo workspace_terminal_ok', userId: rhea.id }),
      })
    ).json();
    assert.equal(leaderTerm.ok, true);
    assert.equal(leaderTerm.pendingApproval, false);
    assert.match(leaderTerm.output, /workspace_terminal_ok/);

    const guestTermResp = await fetch(`${base}/api/chats/${chat.id}/terminal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: 'echo guest_cmd', userId: dev.id }),
    });
    assert.equal(guestTermResp.status, 202);

    const oldSecret = chat.joinSecret;
    const rotated = await (
      await fetch(`${base}/api/chats/${chat.id}/rotate-invite`, { method: 'POST' })
    ).json();
    assert.notEqual(rotated.inviteCode, chat.inviteCode);
    const revokedAttempt = await fetch(`${base}/api/chats/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inviteCode: rotated.inviteCode,
        userId: dev.id,
        joinSecret: oldSecret,
      }),
    });
    assert.equal(revokedAttempt.status, 400, 'Old joinSecret must be rejected after rotation');

    // 10. Verify multiplayer message reactions & pinned messages
    const reacted = await (
      await fetch(`${base}/api/chats/${chat.id}/messages/${m1.message.id}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji: '🔥', userId: dev.id }),
      })
    ).json();
    assert.deepEqual(reacted.reactions['🔥'], [dev.id]);

    const pinned = await (
      await fetch(`${base}/api/chats/${chat.id}/messages/${m1.message.id}/pin`, {
        method: 'POST',
      })
    ).json();
    assert.equal(pinned.pinned, true);
  } finally {
    await hub.stop();
    llmServer.close();
  }
});
