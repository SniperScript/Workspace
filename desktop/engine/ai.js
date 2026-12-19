/**
 * Real Multi-Model AI Execution Engine (Zero Mock/Dummy Models)
 * -------------------------------------------------------------
 * First-class real providers:
 * 1. Google Gemini (@gemini, @gemini-pro) — native v1beta Function Calling
 * 2. OpenAI ChatGPT (@chatgpt, @chatgpt-mini) — official OpenAI API tool calling
 * 3. Anthropic Claude (@claude, @claude-haiku) — official Messages API tool_use/tool_result
 * 4. Local Ollama (auto-discovered models via /api/tags)
 * 5. Custom OpenAI-compatible (LM Studio, vLLM, OpenRouter, Groq)
 *
 * Anti-Repeat & Context Discipline:
 * - Clearly separates earlier already-handled chat turns from the LATEST message.
 * - Lists already-completed tool actions so models NEVER repeat completed tasks when
 *   a user later says "hello" or asks a new question.
 * - Never prefixes model replies with "[Model Name]:".
 */

const { execFileSync, execSync } = require('child_process');

function hasCliBinary(bin) {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    execFileSync(cmd, [bin], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const TOOL_SPECS = [
  {
    name: 'list_files',
    description: 'List files inside the linked project folder.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative path inside the folder (default ".")' },
      },
    },
  },
  {
    name: 'read_file',
    description: 'Read a file from disk. Always read files before making claims or editing.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path' },
        start_line: { type: 'integer', description: 'Optional 1-indexed start line' },
        end_line: { type: 'integer', description: 'Optional 1-indexed end line' },
      },
      required: ['path'],
    },
  },
  {
    name: 'search_code',
    description: 'Search text across files in the linked project folder.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Text to search for' },
      },
      required: ['query'],
    },
  },
  {
    name: 'write_file',
    description: 'Create or update a file on disk. Requires explicit approval from the folder owner.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Relative file path' },
        content: { type: 'string', description: 'Full new file content' },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'run_command',
    description: 'Run a shell command inside the linked project folder. Requires explicit owner approval.',
    parameters: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'Shell command to execute' },
      },
      required: ['command'],
    },
  },
  {
    name: 'git_status',
    description: 'Check git branch and modified files in the linked project folder.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'git_diff',
    description: 'Inspect current git diff of uncommitted changes.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'git_commit_push',
    description: 'Commit and push changes on the chat branch. Requires explicit owner approval.',
    parameters: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'Commit message' },
      },
      required: ['message'],
    },
  },
];

async function discoverAvailableModels(settings) {
  const models = [
    // Google Gemini
    {
      id: 'gemini:gemini-2.5-flash',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      label: 'Gemini 2.5 Flash',
      mention: '@gemini',
      ready: Boolean(settings.geminiApiKey),
      note: settings.geminiApiKey ? 'Ready · Google Gemini' : 'Add Gemini API key in Settings',
    },
    {
      id: 'gemini:gemini-2.5-pro',
      provider: 'gemini',
      model: 'gemini-2.5-pro',
      label: 'Gemini 2.5 Pro',
      mention: '@gemini-pro',
      ready: Boolean(settings.geminiApiKey),
      note: settings.geminiApiKey ? 'Ready · Google Gemini Pro' : 'Add Gemini API key in Settings',
    },
    // OpenAI ChatGPT
    {
      id: 'chatgpt:gpt-4o',
      provider: 'chatgpt',
      model: 'gpt-4o',
      label: 'ChatGPT (GPT-4o)',
      mention: '@chatgpt',
      ready: Boolean(settings.chatgptApiKey),
      note: settings.chatgptApiKey ? 'Ready · OpenAI' : 'Add OpenAI API key in Settings',
    },
    {
      id: 'chatgpt:gpt-4o-mini',
      provider: 'chatgpt',
      model: 'gpt-4o-mini',
      label: 'ChatGPT Mini (4o-mini)',
      mention: '@chatgpt-mini',
      ready: Boolean(settings.chatgptApiKey),
      note: settings.chatgptApiKey ? 'Ready · OpenAI Fast' : 'Add OpenAI API key in Settings',
    },
    // Anthropic Claude
    {
      id: 'claude:claude-3-7-sonnet-latest',
      provider: 'claude',
      model: 'claude-3-7-sonnet-latest',
      label: 'Claude 3.7 Sonnet',
      mention: '@claude',
      ready: Boolean(settings.claudeApiKey),
      note: settings.claudeApiKey ? 'Ready · Anthropic' : 'Add Anthropic API key in Settings',
    },
    {
      id: 'claude:claude-3-5-haiku-latest',
      provider: 'claude',
      model: 'claude-3-5-haiku-latest',
      label: 'Claude 3.5 Haiku',
      mention: '@claude-haiku',
      ready: Boolean(settings.claudeApiKey),
      note: settings.claudeApiKey ? 'Ready · Anthropic Fast' : 'Add Anthropic API key in Settings',
    },
    // DeepSeek V3 & R1
    {
      id: 'deepseek:deepseek-chat',
      provider: 'deepseek',
      model: 'deepseek-chat',
      label: 'DeepSeek V3',
      mention: '@deepseek',
      ready: Boolean(settings.deepseekApiKey),
      note: settings.deepseekApiKey ? 'Ready · DeepSeek V3' : 'Add DeepSeek API key in Settings',
    },
    {
      id: 'deepseek:deepseek-reasoner',
      provider: 'deepseek',
      model: 'deepseek-reasoner',
      label: 'DeepSeek R1 (Reasoner)',
      mention: '@deepseek-r1',
      ready: Boolean(settings.deepseekApiKey),
      note: settings.deepseekApiKey ? 'Ready · DeepSeek R1 Reasoning' : 'Add DeepSeek API key in Settings',
    },
    // Agentic CLI Runtimes (Antigravity CLI & Claude Code CLI)
    {
      id: 'cli:antigravity',
      provider: 'cli',
      model: 'agy',
      label: 'Antigravity CLI (agy)',
      mention: '@antigravity',
      ready: hasCliBinary('agy'),
      note: hasCliBinary('agy')
        ? 'Ready · Local Antigravity CLI Agent'
        : 'Install `agy` CLI on host PC to enable direct CLI agent runs',
    },
    {
      id: 'cli:claude-code',
      provider: 'cli',
      model: 'claude',
      label: 'Claude Code CLI',
      mention: '@claude-code',
      ready: hasCliBinary('claude'),
      note: hasCliBinary('claude')
        ? 'Ready · Local Claude Code CLI Agent'
        : 'Install `claude` CLI on host PC to enable direct CLI agent runs',
    },
  ];

  // Auto-discover local Ollama models
  const ollamaUrl = (settings.ollamaUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1100);
    const resp = await fetch(`${ollamaUrl}/api/tags`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (resp.ok) {
      const json = await resp.json();
      for (const m of json.models || []) {
        const shortName = m.name.split(':')[0];
        models.push({
          id: `ollama:${m.name}`,
          provider: 'ollama',
          model: m.name,
          label: `Ollama · ${m.name}`,
          mention: `@${shortName}`,
          ready: true,
          note: 'Local on your PC (100% offline)',
        });
      }
    }
  } catch {
    // Ollama not running locally
  }

  // Custom OpenAI-compatible provider
  if (settings.openaiBaseUrl && settings.openaiModel) {
    models.push({
      id: `openai:${settings.openaiModel}`,
      provider: 'openai',
      model: settings.openaiModel,
      label: settings.openaiModel,
      mention: '@custom',
      ready: true,
      note: `Custom (${settings.openaiBaseUrl})`,
    });
  }

  return models;
}

function summarizeCompletedToolHistory(messages) {
  const completed = [];
  for (const m of messages) {
    if (m.senderType === 'ai' && Array.isArray(m.toolEvents)) {
      for (const ev of m.toolEvents) {
        if (ev.ok && ['write_file', 'run_command', 'git_commit_push'].includes(ev.tool)) {
          completed.push(`- ${m.senderName} already ran ${ev.tool}: ${ev.preview || 'done'}`);
        }
      }
    }
  }
  return completed.slice(-15);
}

function buildSystemInstruction(chat, allMessages, catchUpMode) {
  const folderNote = chat.folderPath
    ? `Linked project folder: \`${chat.folderPath}\` (branch \`${chat.branchName}\`). You have tools to read, search, edit (with approval), and run commands (with approval).`
    : 'No project folder is linked yet. If asked to read or edit local files, tell the team they can click the Code tab to link a folder.';

  const completedList = summarizeCompletedToolHistory(allMessages);
  const completedBlock = completedList.length
    ? `\n## Already Completed Tasks (DO NOT REPEAT)\n${completedList.join('\n')}`
    : '';

  const modeRule = catchUpMode
    ? '\n## Mode: Just Added to Existing Chat\nYou were just added to an ongoing human conversation. Read the entire conversation carefully. If there is a clear pending request or coding task the humans have NOT completed yet, briefly summarize and execute it. If the chat only has casual greetings (e.g. "Hello"), simply greet the team warmly without calling unnecessary tools.'
    : '\n## Mode: Responding to Latest @Mention Only\nRespond ONLY to the LATEST user message directed to you. Read earlier messages strictly for background context.\nCRITICAL: NEVER repeat, re-execute, or re-create files/commands from earlier turns that were already completed! If the latest message is simply "hello" or a casual check-in, reply conversationally WITHOUT calling file/write tools.';

  return [
    `You are **${chat.activeModelLabel || 'AI'}**, an AI collaborator in the group chat "${chat.name}".`,
    modeRule,
    '',
    '## Core Rules',
    '1. Do NOT prefix your reply with your own name (never write "[Gemini 2.5 Flash]:" or "[ChatGPT]:"). Just reply naturally.',
    '2. Never invent file paths or code contents — read real files via tools when asked about code.',
    '3. Keep replies crisp, accurate, and friendly for a multiplayer coding chat.',
    '',
    '## Workspace Context',
    folderNote,
    chat.notes ? `\n## Shared Notes\n${chat.notes}` : '',
    completedBlock,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildConversationTurns(messages, catchUpMode) {
  const filtered = messages.filter((m) => m.senderType !== 'system');
  const turns = filtered.map((m, idx) => {
    const isLatest = idx === filtered.length - 1;
    if (m.senderType === 'ai') {
      // Do NOT add "[Model]: " prefix to assistant messages so the model doesn't mimic it!
      return { role: 'assistant', text: m.content };
    }
    const tag = !catchUpMode && isLatest ? '[LATEST MESSAGE DIRECTED TO YOU] ' : '';
    return { role: 'user', text: `${tag}${m.senderName}: ${m.content}` };
  });

  if (catchUpMode) {
    turns.push({
      role: 'user',
      text: 'System: You were just added to this chat. Review the conversation above and help with any pending request (or greet the team if none).',
    });
  }
  return turns;
}

function cleanAiPrefix(text, label) {
  let out = String(text || '').trim();
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  out = out.replace(new RegExp(`^\\[${escaped}\\]:\\s*`, 'i'), '');
  out = out.replace(/^\[(?:Gemini|ChatGPT|Claude|Ollama)[^\]]*\]:\s*/i, '');
  return out.trim() || 'Done.';
}

async function runRealAi({
  aiModel,
  chat,
  allMessages,
  settings,
  catchUpMode,
  invokeTool,
  onStatus,
}) {
  const thoughts = [];
  const systemPrompt = buildSystemInstruction(
    { ...chat, activeModelLabel: aiModel.label },
    allMessages,
    catchUpMode,
  );
  const history = buildConversationTurns(allMessages, catchUpMode);
  const hasFolder = Boolean(chat.folderPath);

  let rawResult;
  if (aiModel.provider === 'gemini') {
    if (!settings.geminiApiKey) {
      throw new Error(`Gemini API key not set. Open Settings (⚙️) to add your GEMINI_API_KEY.`);
    }
    rawResult = await _runGemini({
      apiKey: settings.geminiApiKey,
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder,
      invokeTool,
      thoughts,
      onStatus,
    });
  } else if (aiModel.provider === 'chatgpt') {
    if (!settings.chatgptApiKey) {
      throw new Error(`OpenAI API key not set. Open Settings (⚙️) to add your OpenAI key for ChatGPT.`);
    }
    rawResult = await _runOpenAICompat({
      baseUrl: 'https://api.openai.com/v1',
      apiKey: settings.chatgptApiKey,
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder,
      invokeTool,
      thoughts,
      onStatus,
    });
  } else if (aiModel.provider === 'claude') {
    if (!settings.claudeApiKey) {
      throw new Error(`Anthropic API key not set. Open Settings (⚙️) to add your Claude key.`);
    }
    rawResult = await _runClaude({
      apiKey: settings.claudeApiKey,
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder,
      invokeTool,
      thoughts,
      onStatus,
    });
  } else if (aiModel.provider === 'deepseek') {
    if (!settings.deepseekApiKey) {
      throw new Error(`DeepSeek API key not set. Open Settings (⚙️) to add your DeepSeek key.`);
    }
    rawResult = await _runOpenAICompat({
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: settings.deepseekApiKey,
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder: hasFolder && aiModel.model !== 'deepseek-reasoner',
      invokeTool,
      thoughts,
      onStatus,
    });
  } else if (aiModel.provider === 'cli') {
    rawResult = await _runCliAgent({
      bin: aiModel.model,
      label: aiModel.label,
      allMessages,
      hasFolder,
      invokeTool,
      thoughts,
      onStatus,
    });
  } else if (aiModel.provider === 'ollama') {
    rawResult = await _runOllama({
      baseUrl: settings.ollamaUrl || 'http://127.0.0.1:11434',
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder,
      invokeTool,
      thoughts,
      onStatus,
    });
  } else if (aiModel.provider === 'openai') {
    rawResult = await _runOpenAICompat({
      baseUrl: settings.openaiBaseUrl,
      apiKey: settings.openaiApiKey,
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder,
      invokeTool,
      thoughts,
      onStatus,
    });
  } else {
    throw new Error(`Unsupported AI provider: ${aiModel.provider}`);
  }

  return {
    content: cleanAiPrefix(rawResult.content, aiModel.label),
    thoughts: rawResult.thoughts,
  };
}

async function _runGemini({ apiKey, model, systemPrompt, history, hasFolder, invokeTool, thoughts, onStatus }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [];
  for (const item of history) {
    const role = item.role === 'assistant' ? 'model' : 'user';
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += `\n${item.text}`;
    } else {
      contents.push({ role, parts: [{ text: item.text }] });
    }
  }
  if (contents.length === 0) contents.push({ role: 'user', parts: [{ text: 'Hello!' }] });

  const toolsPayload = hasFolder ? [{ functionDeclarations: TOOL_SPECS }] : undefined;

  for (let step = 0; step < 8; step += 1) {
    onStatus('thinking', `${model} thinking (step ${step + 1})...`);
    thoughts.push(`Gemini ${model} turn ${step + 1}`);

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.25 },
        ...(toolsPayload ? { tools: toolsPayload } : {}),
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Gemini API error (${resp.status}): ${errText.slice(0, 280)}`);
    }

    const data = await resp.json();
    const candidate = data.candidates?.[0];
    if (!candidate?.content?.parts) {
      return { content: 'Gemini returned an empty response.', thoughts: thoughts.join('\n') };
    }

    contents.push(candidate.content);
    const fnCalls = candidate.content.parts.filter((p) => p.functionCall);
    if (fnCalls.length === 0) {
      const text = candidate.content.parts.map((p) => p.text || '').join('').trim();
      return { content: text || 'Done.', thoughts: thoughts.join('\n') };
    }

    const fnResponseParts = [];
    for (const part of fnCalls) {
      const { name, args } = part.functionCall;
      thoughts.push(`Tool ${name}(${JSON.stringify(args || {})})`);
      const res = await invokeTool(name, args || {});
      fnResponseParts.push({
        functionResponse: {
          name,
          response: { ok: res.ok, output: String(res.output || '').slice(0, 8000) },
        },
      });
    }
    contents.push({ role: 'user', parts: fnResponseParts });
  }

  return { content: 'Finished max tool steps for this turn.', thoughts: thoughts.join('\n') };
}

async function _runClaude({ apiKey, model, systemPrompt, history, hasFolder, invokeTool, thoughts, onStatus }) {
  const endpoint = 'https://api.anthropic.com/v1/messages';

  // Anthropic requires alternating user/assistant messages starting with user
  const messages = [];
  for (const item of history) {
    const role = item.role === 'assistant' ? 'assistant' : 'user';
    if (messages.length === 0 && role === 'assistant') continue;
    if (messages.length > 0 && messages[messages.length - 1].role === role) {
      messages[messages.length - 1].content += `\n${item.text}`;
    } else {
      messages.push({ role, content: item.text });
    }
  }
  if (messages.length === 0) messages.push({ role: 'user', content: 'Hello!' });

  const tools = hasFolder
    ? TOOL_SPECS.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      }))
    : undefined;

  for (let step = 0; step < 8; step += 1) {
    onStatus('thinking', `Claude (${model}) thinking (step ${step + 1})...`);
    thoughts.push(`Claude ${model} turn ${step + 1}`);

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system: systemPrompt,
        messages,
        ...(tools ? { tools } : {}),
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Anthropic API error (${resp.status}): ${errText.slice(0, 280)}`);
    }

    const data = await resp.json();
    const blocks = data.content || [];
    messages.push({ role: 'assistant', content: blocks });

    const toolUses = blocks.filter((b) => b.type === 'tool_use');
    if (toolUses.length === 0) {
      const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      return { content: text || 'Done.', thoughts: thoughts.join('\n') };
    }

    const toolResults = [];
    for (const tu of toolUses) {
      thoughts.push(`Tool ${tu.name}(${JSON.stringify(tu.input || {})})`);
      const res = await invokeTool(tu.name, tu.input || {});
      toolResults.push({
        type: 'tool_result',
        tool_use_id: tu.id,
        content: JSON.stringify({ ok: res.ok, output: String(res.output || '').slice(0, 8000) }),
      });
    }
    messages.push({ role: 'user', content: toolResults });
  }

  return { content: 'Finished max tool steps for this turn.', thoughts: thoughts.join('\n') };
}

async function _runOllama({ baseUrl, model, systemPrompt, history, hasFolder, invokeTool, thoughts, onStatus }) {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/api/chat`;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.text })),
  ];
  const tools = hasFolder ? TOOL_SPECS.map((fn) => ({ type: 'function', function: fn })) : undefined;

  for (let step = 0; step < 6; step += 1) {
    onStatus('thinking', `Ollama (${model}) thinking (step ${step + 1})...`);
    thoughts.push(`Ollama ${model} turn ${step + 1}`);

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: false, ...(tools ? { tools } : {}) }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Ollama error (${resp.status}): ${errText.slice(0, 260)}`);
    }
    const data = await resp.json();
    const msg = data.message || {};
    messages.push(msg);

    const calls = msg.tool_calls || [];
    if (calls.length === 0) {
      return { content: (msg.content || '').trim() || 'Done.', thoughts: thoughts.join('\n') };
    }
    for (const tc of calls) {
      const name = tc.function?.name;
      let args = tc.function?.arguments || {};
      if (typeof args === 'string') {
        try {
          args = JSON.parse(args);
        } catch {
          args = {};
        }
      }
      thoughts.push(`Tool ${name}`);
      const res = await invokeTool(name, args);
      messages.push({
        role: 'tool',
        content: JSON.stringify({ ok: res.ok, output: String(res.output || '').slice(0, 6000) }),
      });
    }
  }
  return { content: 'Finished local model steps.', thoughts: thoughts.join('\n') };
}

async function _runOpenAICompat({ baseUrl, apiKey, model, systemPrompt, history, hasFolder, invokeTool, thoughts, onStatus }) {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.text })),
  ];
  const tools = hasFolder ? TOOL_SPECS.map((fn) => ({ type: 'function', function: fn })) : undefined;

  for (let step = 0; step < 8; step += 1) {
    onStatus('thinking', `${model} thinking (step ${step + 1})...`);
    thoughts.push(`${model} turn ${step + 1}`);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({ model, messages, ...(tools ? { tools } : {}) }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`API error (${resp.status}): ${errText.slice(0, 260)}`);
    }
    const data = await resp.json();
    const msg = data.choices?.[0]?.message || {};
    if (msg.reasoning_content) {
      thoughts.push(`[Reasoning] ${String(msg.reasoning_content).slice(0, 1200)}`);
    }
    messages.push(msg);

    const calls = msg.tool_calls || [];
    if (calls.length === 0) {
      return { content: (msg.content || '').trim() || 'Done.', thoughts: thoughts.join('\n') };
    }
    for (const tc of calls) {
      const name = tc.function?.name;
      let args = {};
      try {
        args = JSON.parse(tc.function?.arguments || '{}');
      } catch {
        args = {};
      }
      thoughts.push(`Tool ${name}`);
      const res = await invokeTool(name, args);
      messages.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: JSON.stringify({ ok: res.ok, output: String(res.output || '').slice(0, 6000) }),
      });
    }
  }
  return { content: 'Finished steps.', thoughts: thoughts.join('\n') };
}

async function _runCliAgent({ bin, label, allMessages, hasFolder, invokeTool, thoughts, onStatus }) {
  if (!hasFolder) {
    return {
      content: `Link a project folder in the **Code** tab first so **${label}** can run directly inside your codebase.`,
      thoughts: 'Skipped CLI invocation: no folder linked.',
    };
  }
  const latest = [...allMessages].reverse().find((m) => m.senderType === 'human');
  const directive = latest ? latest.content.replace(/@[a-zA-Z0-9_-]+/g, '').trim() : 'Inspect project status';
  const safePrompt = directive.replace(/"/g, '\\"');
  const cmd = bin === 'claude' ? `claude -p "${safePrompt}"` : `${bin} "${safePrompt}"`;

  onStatus('tool_call', `${label} executing in codebase...`);
  thoughts.push(`Delegating to local CLI binary: ${cmd}`);
  const res = await invokeTool('run_command', { command: cmd });
  return {
    content: res.ok
      ? `\`\`\`text\n${String(res.output || '').slice(0, 6000)}\n\`\`\``
      : `CLI run stopped or returned non-zero:\n\`\`\`text\n${String(res.output || '').slice(0, 3000)}\n\`\`\``,
    thoughts: thoughts.join('\n'),
  };
}

module.exports = {
  TOOL_SPECS,
  discoverAvailableModels,
  runRealAi,
};
