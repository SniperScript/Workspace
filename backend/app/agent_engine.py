from __future__ import annotations

import asyncio
import json
import re
from typing import Any

import httpx

from . import database as db
from .hub import AgentRunJob, hub
from .models import AVAILABLE_MODELS

COMPACTION_THRESHOLD = 28
COMPACTION_KEEP_RECENT = 14

TOOL_SPECS: list[dict[str, Any]] = [
    {
        "name": "list_files",
        "description": "List files and folders inside the space's isolated git worktree.",
        "parameters": {
            "type": "object",
            "properties": {
                "path": {"type": "string", "description": "Relative directory path (default '.')"},
            },
        },
    },
    {
        "name": "read_file",
        "description": "Read a file from disk inside the workspace. Always read files before editing or making claims.",
        "parameters": {
            "type": "object",
            "properties": {
                "path": {"type": "string", "description": "Relative file path inside the workspace"},
                "start_line": {"type": "integer", "description": "Optional 1-indexed start line"},
                "end_line": {"type": "integer", "description": "Optional 1-indexed end line"},
            },
            "required": ["path"],
        },
    },
    {
        "name": "search_code",
        "description": "Search text across files in the workspace.",
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Substring or regex to search for"},
            },
            "required": ["query"],
        },
    },
    {
        "name": "write_file",
        "description": "Create or overwrite a file in the workspace. Requires local machine owner approval.",
        "parameters": {
            "type": "object",
            "properties": {
                "path": {"type": "string", "description": "Relative file path"},
                "content": {"type": "string", "description": "Complete updated file content"},
            },
            "required": ["path", "content"],
        },
    },
    {
        "name": "run_command",
        "description": "Run a shell command inside the space worktree (e.g. tests, linter, build). Requires approval.",
        "parameters": {
            "type": "object",
            "properties": {
                "command": {"type": "string", "description": "Shell command to execute"},
            },
            "required": ["command"],
        },
    },
    {
        "name": "git_status",
        "description": "Check current branch and modified files in the space worktree.",
        "parameters": {"type": "object", "properties": {}},
    },
    {
        "name": "git_diff",
        "description": "Get unified git diff of uncommitted changes in the space worktree.",
        "parameters": {"type": "object", "properties": {}},
    },
    {
        "name": "git_commit_push",
        "description": "Commit changes on the space branch and push to GitHub so teammates can sync. Requires approval.",
        "parameters": {
            "type": "object",
            "properties": {
                "message": {"type": "string", "description": "Clear commit message"},
            },
            "required": ["message"],
        },
    },
]


def parse_invocation(content: str, explicit_model_id: str | None, invoke_agent: bool) -> tuple[str | None, str | None]:
    """
    Detect model mention (@gemini, @gemini-pro, @ollama, @agent) and optional target machine (@on:username).
    Returns (model_id_or_None, target_username_or_None).
    """
    target_match = re.search(r"(?:@on:|on\s+@)([a-zA-Z0-9_-]+)", content, re.IGNORECASE)
    target_user = target_match.group(1) if target_match else None

    lower = content.lower()
    mention_map = {m.mention.lower(): m.id for m in AVAILABLE_MODELS}
    # Sort longest mention first so @gemini-pro matches before @gemini
    for mention in sorted(mention_map.keys(), key=len, reverse=True):
        if re.search(rf"(?:^|\s){re.escape(mention)}(?:\b|$)", lower):
            return mention_map[mention], target_user

    if invoke_agent and explicit_model_id:
        return explicit_model_id, target_user
    return None, target_user


def build_system_prompt(project: dict[str, Any], space: dict[str, Any], nodes_summary: str) -> str:
    return (
        "You are an AI coding agent collaborating inside **Workspace**, a multiplayer human+AI coding group chat.\n\n"
        "## Anti-Hallucination & Ground Truth Rules (STRICT)\n"
        "1. **Disk Is Ground Truth:** NEVER invent file paths, symbols, or code contents from old chat messages. "
        "Always call `list_files`, `read_file`, `search_code`, or `git_status` to inspect real files first.\n"
        "2. **Verify Before Claiming Done:** After modifying files, check `git_diff` or run tests/linters via `run_command` and report the real result.\n"
        "3. **Respect Multiplayer Boundaries:** Multiple humans are reading this space. Address teammates clearly, explain why you are asking for write/command approval, and keep replies concise.\n"
        "4. **Space Isolation:** You are working inside Space `#%s` on branch `%s`.\n\n"
        "## Connected Local Nodes\n%s\n\n"
        "## Shared Project Memory (Across All Spaces)\n%s\n\n"
        "## Compacted Space History\n%s\n"
    ) % (
        space["name"],
        space["branch_name"],
        nodes_summary,
        project.get("project_memory") or "(No project memory yet.)",
        space.get("compacted_summary") or "(No compacted summary yet.)",
    )


def compact_space_history(space_id: str) -> dict[str, Any] | None:
    """Compact older messages into a structured, non-noisy summary to prevent context rot."""
    space = db.get_space(space_id)
    if not space:
        return None
    messages = db.list_messages(space_id, limit=200)
    if len(messages) <= 6:
        return space

    older = messages[:-COMPACTION_KEEP_RECENT] if len(messages) > COMPACTION_KEEP_RECENT else messages[:-4]
    decisions: list[str] = []
    files_mentioned: set[str] = set()
    recent_highlights: list[str] = []

    file_regex = re.compile(r"`([a-zA-Z0-9_./-]+\.[a-zA-Z0-9]+)`")
    for m in older:
        text = m["content"].strip()
        for f in file_regex.findall(text):
            files_mentioned.add(f)
        if any(k in text.lower() for k in ("decided", "architecture", "switch", "fix", "branch", "endpoint", "schema", "merge")):
            decisions.append(f"- **{m['sender_name']}**: {text[:160]}")
        elif m["sender_type"] == "agent":
            recent_highlights.append(f"- **{m['sender_name']}**: {text[:140]}")

    summary_lines = [
        f"### Compacted Space Summary (`#{space['name']}` — {len(older)} earlier messages)",
        "**Key Decisions / Changes:**",
        *(decisions[-6:] if decisions else ["- General planning and collaboration."]),
        "",
        "**Referenced Files:** " + (", ".join(f"`{f}`" for f in sorted(files_mentioned)[:12]) or "None yet"),
    ]
    if recent_highlights:
        summary_lines.extend(["", "**Earlier Agent Outputs:**", *recent_highlights[-4:]])

    return db.update_space_compaction(space_id, "\n".join(summary_lines))


async def run_agent_job(job: AgentRunJob) -> None:
    project = db.get_project(job.project_id)
    space = db.get_space(job.space_id)
    if not project or not space:
        return

    settings = db.get_settings(mask_secrets=False)
    nodes = hub.list_project_nodes(job.project_id)
    nodes_summary = (
        "\n".join(
            f"- @{n.username} ({n.role.upper()}) — repo: `{n.repo_path}`, branch: `{n.active_branch}`"
            for n in nodes
        )
        if nodes
        else "- No local companion daemon connected yet (chat-only mode until someone runs `workspace_daemon.py`)."
    )

    # Auto-compact if space grew long
    all_messages = db.list_messages(job.space_id, limit=60)
    if len(all_messages) >= COMPACTION_THRESHOLD:
        space = compact_space_history(job.space_id) or space

    recent_messages = all_messages[-COMPACTION_KEEP_RECENT:]
    system_prompt = build_system_prompt(project, space, nodes_summary)

    await hub.set_space_status(
        job.project_id,
        job.space_id,
        "thinking",
        f"{job.model_id} is analyzing context and workspace state...",
    )

    tool_events: list[dict[str, Any]] = []
    thoughts_log: list[str] = []
    did_write_files = False
    used_failover = False
    executed_on_user: str | None = None

    async def invoke_tool(tool_name: str, tool_args: dict[str, Any]) -> dict[str, Any]:
        nonlocal did_write_files, used_failover, executed_on_user
        await hub.set_space_status(
            job.project_id,
            job.space_id,
            "tool_call",
            f"{job.model_id} calling `{tool_name}`...",
        )
        res = await hub.execute_remote_tool(
            project_id=job.project_id,
            space_id=job.space_id,
            branch_name=space["branch_name"],
            triggered_by=job.trigger_message["sender_name"],
            model_id=job.model_id,
            tool_name=tool_name,
            tool_args=tool_args,
            requested_target_username=job.target_username,
        )
        if res.ok and tool_name == "write_file":
            did_write_files = True
        if res.failover_used:
            used_failover = True
        if res.executed_on_user:
            executed_on_user = res.executed_on_user

        event = {
            "tool": tool_name,
            "args": tool_args,
            "ok": res.ok,
            "node_user": res.executed_on_user,
            "failover": res.failover_used,
            "artifact_id": res.artifact_id,
            "preview": res.output[:240],
        }
        tool_events.append(event)
        thoughts_log.append(
            f"Tool `{tool_name}` on @{res.executed_on_user or 'none'} -> {'OK' if res.ok else 'ERROR'}"
        )
        return {
            "ok": res.ok,
            "output": res.output[:4000],
            "diff": (res.diff or "")[:3000],
            "executed_on_user": res.executed_on_user,
            "failover_used": res.failover_used,
        }

    # Route by provider
    model_meta = next((m for m in AVAILABLE_MODELS if m.id == job.model_id), AVAILABLE_MODELS[-1])

    if model_meta.provider == "gemini":
        api_key = settings.get("gemini_api_key", "")
        if not api_key:
            reply_text = (
                f"**`GEMINI_API_KEY` is not configured yet** for `{job.model_id}`.\n\n"
                "Open **Settings (⚙️)** in the top bar and paste your Google AI Studio key, "
                "or switch the model pill to **Workspace Agent (No Key)** or **Ollama** to test tools right away."
            )
            thoughts_log.append("Checked settings -> GEMINI_API_KEY missing; prompted user to add BYOK key.")
        else:
            reply_text = await _run_gemini_loop(
                api_key=api_key,
                model_id=job.model_id,
                system_prompt=system_prompt,
                recent_messages=recent_messages,
                invoke_tool=invoke_tool,
                thoughts_log=thoughts_log,
            )
    elif model_meta.provider == "ollama":
        reply_text = await _run_ollama_loop(
            base_url=settings.get("ollama_base_url", "http://localhost:11434"),
            model_name=job.model_id.split(":", 1)[-1],
            system_prompt=system_prompt,
            recent_messages=recent_messages,
            invoke_tool=invoke_tool,
            thoughts_log=thoughts_log,
        )
    else:
        reply_text = await _run_builtin_agent(
            prompt=job.trigger_message["content"],
            project=project,
            space=space,
            nodes=nodes,
            invoke_tool=invoke_tool,
            thoughts_log=thoughts_log,
        )

    # Leader-offline failover auto-push to GitHub & teammate sync notification
    if did_write_files and used_failover and executed_on_user:
        await hub.set_space_status(
            job.project_id,
            job.space_id,
            "syncing",
            f"Leader offline — auto-committing & pushing `{space['branch_name']}` from @{executed_on_user}...",
        )
        push_res = await invoke_tool(
            "git_commit_push",
            {"message": f"[{space['name']}] AI session update via {job.model_id}"},
        )
        if push_res.get("ok"):
            reply_text += (
                f"\n\n> **Leader Failover Sync:** Changes were committed & synced on branch `{space['branch_name']}` "
                f"from @{executed_on_user}'s PC. Teammates have been notified."
            )
            await hub.notify_teammates_sync(
                project_id=job.project_id,
                space_id=job.space_id,
                branch_name=space["branch_name"],
                pushed_by=executed_on_user,
                commit_message=f"[{space['name']}] AI session update",
            )
        else:
            reply_text += (
                f"\n\n> **Leader Failover Note:** Auto-push on `{space['branch_name']}` reported: "
                f"`{push_res.get('output', 'skipped')}`"
            )

    agent_msg = db.create_message(
        space_id=job.space_id,
        sender_type="agent",
        sender_name=model_meta.label,
        model_id=job.model_id,
        content=reply_text,
        thoughts="\n".join(thoughts_log),
        reply_to_id=job.trigger_message["id"],
        tool_events=tool_events,
    )
    await hub.broadcast_project(job.project_id, {"type": "message_created", "message": agent_msg})


async def _run_gemini_loop(
    api_key: str,
    model_id: str,
    system_prompt: str,
    recent_messages: list[dict[str, Any]],
    invoke_tool: Any,
    thoughts_log: list[str],
) -> str:
    """Real multi-turn tool-calling loop using the official google-genai SDK."""
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=api_key)

    func_decls = [
        types.FunctionDeclaration(
            name=spec["name"],
            description=spec["description"],
            parameters_json_schema=spec["parameters"],
        )
        for spec in TOOL_SPECS
    ]
    config = types.GenerateContentConfig(
        system_instruction=system_prompt,
        tools=[types.Tool(function_declarations=func_decls)],
        temperature=0.2,
    )

    contents: list[types.Content] = []
    for m in recent_messages:
        role = "model" if m["sender_type"] == "agent" else "user"
        prefix = f"[{m['sender_name']}]: " if role == "user" else ""
        contents.append(types.Content(role=role, parts=[types.Part.from_text(text=prefix + m["content"])]))

    for step in range(6):
        thoughts_log.append(f"Gemini turn {step + 1} ({model_id})")
        response = await asyncio.to_thread(
            client.models.generate_content,
            model=model_id,
            contents=contents,
            config=config,
        )
        if not response.candidates:
            return "Gemini returned an empty response."

        model_content = response.candidates[0].content
        if model_content:
            contents.append(model_content)

        function_calls = response.function_calls or []
        if not function_calls:
            return response.text or "Done."

        tool_parts: list[types.Part] = []
        for fc in function_calls:
            fn_name = fc.name or ""
            fn_args = dict(fc.args or {})
            result = await invoke_tool(fn_name, fn_args)
            tool_parts.append(
                types.Part.from_function_response(name=fn_name, response=result)
            )
        contents.append(types.Content(role="user", parts=tool_parts))

    return "Reached maximum tool turns for this message. Review the Auxiliary Pane artifacts and send a follow-up to continue."


async def _run_ollama_loop(
    base_url: str,
    model_name: str,
    system_prompt: str,
    recent_messages: list[dict[str, Any]],
    invoke_tool: Any,
    thoughts_log: list[str],
) -> str:
    messages: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    for m in recent_messages:
        role = "assistant" if m["sender_type"] == "agent" else "user"
        prefix = f"[{m['sender_name']}]: " if role == "user" else ""
        messages.append({"role": role, "content": prefix + m["content"]})

    tools = [
        {"type": "function", "function": spec}
        for spec in TOOL_SPECS
    ]

    try:
        async with httpx.AsyncClient(timeout=90.0) as client:
            for step in range(4):
                thoughts_log.append(f"Ollama turn {step + 1} ({model_name})")
                resp = await client.post(
                    f"{base_url.rstrip('/')}/api/chat",
                    json={"model": model_name, "messages": messages, "tools": tools, "stream": False},
                )
                resp.raise_for_status()
                data = resp.json()
                msg = data.get("message", {})
                messages.append(msg)
                tool_calls = msg.get("tool_calls") or []
                if not tool_calls:
                    return msg.get("content") or "Done."
                for tc in tool_calls:
                    fn = tc.get("function", {})
                    name = fn.get("name", "")
                    args = fn.get("arguments", {})
                    if isinstance(args, str):
                        try:
                            args = json.loads(args)
                        except Exception:
                            args = {}
                    result = await invoke_tool(name, args)
                    messages.append({"role": "tool", "content": json.dumps(result)})
    except Exception as exc:
        return (
            f"Could not reach Ollama at `{base_url}` (`{exc}`).\n\n"
            "Make sure Ollama is running (`ollama serve` & `ollama pull qwen2.5-coder`), "
            "or switch to **Gemini** / **Workspace Agent (No Key)**."
        )
    return "Completed local Ollama steps."


async def _run_builtin_agent(
    prompt: str,
    project: dict[str, Any],
    space: dict[str, Any],
    nodes: list[Any],
    invoke_tool: Any,
    thoughts_log: list[str],
) -> str:
    """
    Zero-key interactive coding agent that exercises the REAL daemon tool pipeline:
    list files, read files, search code, git status/diff, write files (with live diff + approval!), and run commands.
    """
    cleaned = re.sub(r"@(?:agent|gemini-pro|gemini|ollama)\b", "", prompt, flags=re.IGNORECASE).strip()
    cleaned = re.sub(r"(?:@on:|on\s+@)[a-zA-Z0-9_-]+", "", cleaned, flags=re.IGNORECASE).strip()
    lower = cleaned.lower()

    thoughts_log.append(f"Parsing request in space #{space['name']} (branch `{space['branch_name']}`)")
    thoughts_log.append(f"Connected nodes: {len(nodes)}; Shared project memory loaded ({len(project.get('project_memory', ''))} chars)")

    if not nodes:
        return (
            "I'm ready to inspect and edit code, but **no Local Companion Daemon is connected** to this project yet!\n\n"
            "Run this on the Leader's (or any teammate's) PC:\n"
            "```bash\n"
            f".venv/bin/python daemon/workspace_daemon.py --project {project['id']} --user {project['leader_username']} --dir .\n"
            "```\n"
            "Once connected, try asking me:\n"
            "- `@agent list files`\n"
            "- `@agent read README.md`\n"
            "- `@agent git status`\n"
            "- `@agent create file hello.txt with content: Hello from Workspace!`\n"
            "- `@agent run echo hello workspace`"
        )

    # 1. Create / write file intent
    write_match = re.search(
        r"(?:create|write|edit|update)\s+(?:file\s+)?[`'\"]?([a-zA-Z0-9_./-]+)[`'\"]?\s+(?:with(?:\s+content)?|to)\s*:?\s*(.+)",
        cleaned,
        re.IGNORECASE | re.DOTALL,
    )
    if write_match:
        rel_path = write_match.group(1).strip()
        file_content = write_match.group(2).strip().strip("`") + "\n"
        thoughts_log.append(f"Requesting approval to write `{rel_path}` on connected daemon.")
        res = await invoke_tool("write_file", {"path": rel_path, "content": file_content})
        if res["ok"]:
            diff_res = await invoke_tool("git_diff", {})
            return (
                f"Updated **`{rel_path}`** on @{res['executed_on_user']}'s machine (`{space['branch_name']}`).\n\n"
                f"Diff saved to the **Files Changed** tab in the Auxiliary Pane."
                + (f"\n```diff\n{res['diff'][:1200]}\n```" if res.get("diff") else "")
                + (f"\n\nGit status verified." if diff_res.get("ok") else "")
            )
        return f"Write to `{rel_path}` was not completed: {res['output']}"

    # 2. Run command intent
    run_match = re.search(r"^(?:run|exec|execute|test)\s+(.+)$", cleaned, re.IGNORECASE)
    if run_match:
        cmd = run_match.group(1).strip().strip("`")
        thoughts_log.append(f"Requesting approval to run command `{cmd}`.")
        res = await invoke_tool("run_command", {"command": cmd})
        if res["ok"]:
            return (
                f"Executed `{cmd}` on @{res['executed_on_user']}'s machine:\n"
                f"```text\n{res['output'][:1500]}\n```"
            )
        return f"Command `{cmd}` did not succeed: {res['output']}"

    # 3. Git commit/push intent
    if any(k in lower for k in ("push", "commit", "sync to github")):
        res = await invoke_tool("git_commit_push", {"message": f"[{space['name']}] Session checkpoint"})
        return f"Git sync result on @{res['executed_on_user']}:\n```text\n{res['output']}\n```"

    # 4. Git status / diff
    if "git diff" in lower or "show diff" in lower:
        res = await invoke_tool("git_diff", {})
        body = res["output"].strip() or "Working tree has no uncommitted diffs."
        return f"Current `git diff` on @{res['executed_on_user']} (`{space['branch_name']}`):\n```diff\n{body[:1800]}\n```"

    if "git status" in lower or "branch" in lower:
        res = await invoke_tool("git_status", {})
        return f"Git status on @{res['executed_on_user']}:\n```text\n{res['output']}\n```"

    # 5. Read file intent
    read_match = re.search(r"(?:read|open|show|inspect|cat)\s+(?:file\s+)?[`'\"]?([a-zA-Z0-9_./-]+)[`'\"]?", cleaned, re.IGNORECASE)
    if read_match and "." in read_match.group(1):
        rel_path = read_match.group(1).strip()
        res = await invoke_tool("read_file", {"path": rel_path})
        if res["ok"]:
            return f"Contents of **`{rel_path}`** (read live from @{res['executed_on_user']}'s disk):\n```\n{res['output'][:1800]}\n```"
        return f"Could not read `{rel_path}`: {res['output']}"

    # 6. Search code intent
    search_match = re.search(r"(?:search|grep|find)\s+(?:for\s+)?[`'\"]?([^`'\"]+)[`'\"]?", cleaned, re.IGNORECASE)
    if search_match:
        q = search_match.group(1).strip()
        res = await invoke_tool("search_code", {"query": q})
        return f"Search results for **`{q}`** on @{res['executed_on_user']}:\n```text\n{res['output'][:1800]}\n```"

    # Default: Ground-truth workspace scan (list files + git status)
    thoughts_log.append("No explicit command matched -> inspecting real files on disk first (Disk Is Truth).")
    files_res = await invoke_tool("list_files", {"path": "."})
    status_res = await invoke_tool("git_status", {})
    return (
        f"Inspected live workspace on **@{files_res['executed_on_user']}'s PC** (Space `#{space['name']}`, branch `{space['branch_name']}`):\n\n"
        f"**Files:**\n```text\n{files_res['output'][:1200]}\n```\n"
        f"**Git Status:**\n```text\n{status_res['output'][:600]}\n```\n"
        "You can ask me to `read <file>`, `search <term>`, `create file <path> with content: ...`, `run <command>`, "
        "or switch to **Gemini 2.5 Flash / Pro** in Settings for full autonomous multi-file coding!"
    )
