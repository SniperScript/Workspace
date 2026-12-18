/**
 * Real AI Execution Engine (Zero Mock/Dummy Models)
 * -------------------------------------------------
 * Supports:
 * 1. Google Gemini API (v1beta generateContent + real multi-turn Function Calling)
 * 2. Local Ollama (auto-discovered local models via /api/tags + /api/chat tool calling)
 * 3. Any OpenAI-compatible API (LM Studio, vLLM, OpenRouter, Groq, etc.)
 *
 * Crucially: when an AI is added to an existing human-to-human chat, it reads the
 * ENTIRE chat transcript from Message #1 and executes what the humans decided.
 */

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
  const models = [];

  // 1. Official Gemini models
  models.push(
    {
      id: 'gemini:gemini-2.5-flash',
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      label: 'Gemini 2.5 Flash',
      mention: '@gemini',
      ready: Boolean(settings.geminiApiKey),
      note: settings.geminiApiKey ? 'Ready (Gemini API)' : 'Needs Gemini API key in Settings',
    },
    {
      id: 'gemini:gemini-2.5-pro',
      provider: 'gemini',
      model: 'gemini-2.5-pro',
      label: 'Gemini 2.5 Pro',
      mention: '@gemini-pro',
      ready: Boolean(settings.geminiApiKey),
      note: settings.geminiApiKey ? 'Ready (Gemini API)' : 'Needs Gemini API key in Settings',
    },
  );

  // 2. Auto-discover real local Ollama models
  const ollamaUrl = (settings.ollamaUrl || 'http://127.0.0.1:11434').replace(/\/$/, '');
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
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
    // Ollama not running locally; skip cleanly without faking models
  }

  // 3. Optional OpenAI-compatible provider (LM Studio / vLLM / OpenRouter / etc.)
  if (settings.openaiBaseUrl && settings.openaiModel) {
    models.push({
      id: `openai:${settings.openaiModel}`,
      provider: 'openai',
      model: settings.openaiModel,
      label: settings.openaiModel,
      mention: '@ai',
      ready: true,
      note: `Connected (${settings.openaiBaseUrl})`,
    });
  }

  return models;
}

function buildSystemInstruction(chat, catchUpMode) {
  const folderNote = chat.folderPath
    ? `Linked project folder on disk: \`${chat.folderPath}\` (branch \`${chat.branchName}\`). You have real tools to inspect files, edit files (with user approval), and run commands (with user approval).`
    : 'No project folder is linked to this chat yet. If the users ask you to edit or inspect local code, let them know they can click the Folder button in the header to link one.';

  const catchUpRule = catchUpMode
    ? '\n**YOU WERE JUST ADDED TO AN EXISTING HUMAN CONVERSATION.** Carefully read the ENTIRE chat history below from the very first message. Understand what the humans discussed, agreed upon, or need done, briefly summarize your understanding, and immediately carry out the work using your tools.'
    : '';

  return [
    `You are **${chat.activeModelLabel || 'AI'}**, an AI collaborator participating in a real-time group chat named "${chat.name}".`,
    catchUpRule,
    '',
    '## Ground Truth & Honesty Rules',
    '1. Never invent file paths, symbols, or command outputs. Always call `list_files`, `read_file`, or `search_code` before making claims about code.',
    '2. When modifying code, verify your changes with `git_diff` or tests (`run_command`) when appropriate.',
    '3. Keep responses concise, helpful, and natural for a group chat with multiple humans.',
    '',
    '## Workspace Context',
    folderNote,
    chat.notes ? `\n## Shared Chat Notes\n${chat.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function formatFullHistoryForPrompt(messages, catchUpMode) {
  const turns = messages.map((m) => ({
    role: m.senderType === 'ai' ? 'assistant' : 'user',
    text:
      m.senderType === 'ai'
        ? `[${m.senderName}]: ${m.content}`
        : `[${m.senderName}]: ${m.content}`,
  }));

  if (catchUpMode) {
    turns.push({
      role: 'user',
      text: '[System]: You have just been added to this chat. Please read the entire conversation above and carry out what the team discussed.',
    });
  }
  return turns;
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
    catchUpMode,
  );
  const history = formatFullHistoryForPrompt(allMessages, catchUpMode);

  if (aiModel.provider === 'gemini') {
    if (!settings.geminiApiKey) {
      throw new Error(
        `Gemini API key is not set. Open Settings (⚙️) and add your GEMINI_API_KEY to use ${aiModel.label}.`,
      );
    }
    return _runGemini({
      apiKey: settings.geminiApiKey,
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder: Boolean(chat.folderPath),
      invokeTool,
      thoughts,
      onStatus,
    });
  }

  if (aiModel.provider === 'ollama') {
    return _runOllama({
      baseUrl: settings.ollamaUrl || 'http://127.0.0.1:11434',
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder: Boolean(chat.folderPath),
      invokeTool,
      thoughts,
      onStatus,
    });
  }

  if (aiModel.provider === 'openai') {
    return _runOpenAICompat({
      baseUrl: settings.openaiBaseUrl,
      apiKey: settings.openaiApiKey,
      model: aiModel.model,
      systemPrompt,
      history,
      hasFolder: Boolean(chat.folderPath),
      invokeTool,
      thoughts,
      onStatus,
    });
  }

  throw new Error(`Unsupported AI provider: ${aiModel.provider}`);
}

async function _runGemini({
  apiKey,
  model,
  systemPrompt,
  history,
  hasFolder,
  invokeTool,
  thoughts,
  onStatus,
}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  // Convert full chat history into Gemini contents (merging consecutive same-role turns cleanly)
  const contents = [];
  for (const item of history) {
    const role = item.role === 'assistant' ? 'model' : 'user';
    if (contents.length > 0 && contents[contents.length - 1].role === role) {
      contents[contents.length - 1].parts[0].text += `\n${item.text}`;
    } else {
      contents.push({ role, parts: [{ text: item.text }] });
    }
  }
  if (contents.length === 0) {
    contents.push({ role: 'user', parts: [{ text: 'Hello!' }] });
  }

  const toolsPayload = hasFolder
    ? [{ functionDeclarations: TOOL_SPECS }]
    : undefined;

  for (let step = 0; step < 8; step += 1) {
    onStatus('thinking', `${model} reading ${history.length} messages (step ${step + 1})...`);
    thoughts.push(`Gemini ${model} turn ${step + 1} (${history.length} messages in context)`);

    const body = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.25 },
      ...(toolsPayload ? { tools: toolsPayload } : {}),
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Gemini API error (${resp.status}): ${errText.slice(0, 300)}`);
    }

    const data = await resp.json();
    const candidate = data.candidates?.[0];
    if (!candidate?.content?.parts) {
      return { content: 'Gemini returned an empty response.', thoughts: thoughts.join('\n') };
    }

    contents.push(candidate.content);

    const fnCalls = candidate.content.parts.filter((p) => p.functionCall);
    if (fnCalls.length === 0) {
      const text = candidate.content.parts
        .map((p) => p.text || '')
        .join('')
        .trim();
      return { content: text || 'Done.', thoughts: thoughts.join('\n') };
    }

    const fnResponseParts = [];
    for (const part of fnCalls) {
      const { name, args } = part.functionCall;
      thoughts.push(`Calling tool ${name}(${JSON.stringify(args || {})})`);
      const res = await invokeTool(name, args || {});
      fnResponseParts.push({
        functionResponse: {
          name,
          response: {
            ok: res.ok,
            output: String(res.output || '').slice(0, 8000),
          },
        },
      });
    }
    contents.push({ role: 'user', parts: fnResponseParts });
  }

  return {
    content: 'Completed maximum tool steps for this turn. Let me know if you want me to continue.',
    thoughts: thoughts.join('\n'),
  };
}

async function _runOllama({
  baseUrl,
  model,
  systemPrompt,
  history,
  hasFolder,
  invokeTool,
  thoughts,
  onStatus,
}) {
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
      thoughts.push(`Calling tool ${name}`);
      const res = await invokeTool(name, args);
      messages.push({
        role: 'tool',
        content: JSON.stringify({ ok: res.ok, output: String(res.output || '').slice(0, 6000) }),
      });
    }
  }
  return { content: 'Finished local model steps.', thoughts: thoughts.join('\n') };
}

async function _runOpenAICompat({
  baseUrl,
  apiKey,
  model,
  systemPrompt,
  history,
  hasFolder,
  invokeTool,
  thoughts,
  onStatus,
}) {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.text })),
  ];
  const tools = hasFolder ? TOOL_SPECS.map((fn) => ({ type: 'function', function: fn })) : undefined;

  for (let step = 0; step < 6; step += 1) {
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
      throw new Error(`Model API error (${resp.status}): ${errText.slice(0, 260)}`);
    }
    const data = await resp.json();
    const msg = data.choices?.[0]?.message || {};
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
      thoughts.push(`Calling tool ${name}`);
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

module.exports = {
  TOOL_SPECS,
  discoverAvailableModels,
  runRealAi,
};
