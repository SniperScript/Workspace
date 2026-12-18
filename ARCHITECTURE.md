# Workspace — Architecture & Plothole Solutions

**Workspace** is a multiplayer coding group chat uniting human teammates and AI coding agents (inspired by WhatsApp's real-time spaces, Gemini's model experience, and Antigravity's agentic auxiliary pane).

## Core Plotholes Solved

### 1. Leader Offline Failover & Multi-Space File Collisions
- **GitHub is canonical storage**, while the **Leader** is the governance gatekeeper (merges to `main`, default primary runner when online).
- Every **Chat Space** maps to an isolated Git branch (`space/<slug>`) and an isolated `git worktree` directory on executing runner nodes, so multiple Chat Spaces never overwrite each other's files.
- When the Leader's local daemon is **online**, agent operations default to the Leader's node (with Leader approval rules).
- When the Leader is **offline**, execution fails over cleanly to the prompting member's connected daemon, which **auto-commits & pushes** the Space branch to GitHub (`origin space/<slug>`) after each completed session.
- Connected teammates receive real-time `sync_available` notifications and safe auto-sync (auto-pulls only when the working tree is clean; otherwise prompts for a safe Stash & Pull).

### 2. Model Auth & Multi-Model Routing
- Supports **Gemini models** via official `google-genai` (BYOK `GEMINI_API_KEY` from Google AI Studio or Vertex AI — note: the Antigravity Python SDK does not deduct consumer OAuth subscription quota, so BYOK / API key or local models is the sanctioned path).
- Supports **Local Models via Ollama** (`ollama:<model>`) for zero-cost offline execution.
- Includes a built-in **Sandbox/Demo Agent** mode so teams can test multi-human chat, tool calls, diffs, approvals, and daemon execution immediately before plugging in API keys.

### 3. Anti-Hallucination & Long-Context Memory Engine
1. **Disk Is Ground Truth:** System instructions and tool contracts force agents to inspect files (`list_files`, `read_file`, `search_code`, `git_diff`) before editing or making claims about code.
2. **2-Tier Memory:**
   - **Project Memory** (shared across *all* Chat Spaces in a project, human-editable in the Auxiliary Pane) prevents Space A and Space B from contradicting each other.
   - **Space Compaction** summarizes older chat noise into compact structured decisions while keeping recent turns fresh.
3. **Artifact Offloading:** Large command outputs, diffs, and logs are saved as collapsible **Artifacts** in the right Auxiliary Pane instead of bloating the LLM context window.
4. **Verification Gate:** Agents run verification commands and report real exit codes before claiming a task is complete.

### 4. Concurrent Prompt Safety
- Every Chat Space has a **per-Space FIFO Run Queue** so simultaneous `@agent` prompts from multiple teammates never race on files or git state.

### 5. Local-First Permission Boundaries
- Every machine runs its own **Local Companion Daemon** (`daemon/workspace_daemon.py`) connected via outbound WebSocket.
- **Workspace Jail:** Canonical path resolution blocks every read/write/command outside the bound repo/worktree.
- **3-Tier Local Policy:**
  - Read tools (`list_files`, `read_file`, `search_code`, `git_status`, `git_diff`): auto-allowed locally (or configurable to ask).
  - Write & Shell tools (`write_file`, `run_command`, `git_commit_push`): require explicit `[Approve]` / `[Deny]` from the machine owner.
  - **Cross-User Trigger Rule:** If Teammate A triggers an agent targeting Teammate B's (or the Leader's) machine, the target machine owner **always** gets an approval card with an exact diff/command preview before execution.
