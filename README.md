# Workspace — Multiplayer Agentic IDE & Office Coding Platform

A self-contained, pitch-dark desktop & web platform uniting **human-first team channels**, **on-demand frontier AI models & CLI coding agents**, and an **embedded VS Code-grade CodeMirror 6 IDE + Terminal** — connected across any network via built-in verified HTTPS/WSS tunneling and signed `ws1:` invite tokens.

- **Hackathon Presentation Deck:** [Workspace_Hackathon_Presentation.pptx](./Workspace_Hackathon_Presentation.pptx)

---

## Run on Linux, Windows, or Browser

### 1. Standalone Linux AppImage (Single Binary, Zero External Setup)
```bash
chmod +x desktop/dist-linux/Workspace-1.0.0.AppImage
./desktop/dist-linux/Workspace-1.0.0.AppImage --no-sandbox
```
*(Or download the latest `Workspace-1.0.0.AppImage` directly from [GitHub Releases](https://github.com/SniperScript/Workspace/releases).)*

### 2. Run From Source (Linux / Windows / macOS)
```bash
cd desktop
npm install
npx electron .
```

### 3. Install in Your Linux Desktop Menu
```bash
./scripts/install-linux-desktop-entry.sh
```

---

## Core Capabilities

- **Human-First Channels & Departments:** Organize rooms by department (`Engineering`, `Backend`, `Frontend`, `DevOps`, `QA & Security`, `Incident`, `General`). Rooms start purely human-to-human with zero AI clutter.
- **Every Frontier AI + Agentic CLI Tool (`+ Add AI`):**
  - **Google Gemini:** `Gemini 2.5 Pro` (`@gemini-pro`), `Gemini 2.5 Flash` (`@gemini`)
  - **OpenAI ChatGPT:** `GPT-4o` (`@chatgpt`), `GPT-4o Mini` (`@chatgpt-mini`)
  - **Anthropic Claude:** `Claude 3.7 Sonnet` (`@claude`), `Claude 3.5 Haiku` (`@claude-haiku`)
  - **DeepSeek:** `DeepSeek V3` (`@deepseek`), `DeepSeek R1 Reasoner` (`@deepseek-r1`)
  - **Agentic CLI Runtimes:** Direct local bridges for **Google Antigravity CLI** (`@antigravity` / `agy`) and **Claude Code CLI** (`@claude-code` / `claude`)
  - **Air-Gapped Local Models:** Auto-discovered **Ollama** models + custom OpenAI-compatible endpoints (LM Studio, vLLM, OpenRouter)
- **Strict `@Mention` & Zero Task Repetition:** Models respond *only* when `@mentioned` (with live `@` autocomplete), ingest full chat history when added mid-conversation, and track a **Completed-Task Ledger** so casual follow-ups never re-run completed edits.
- **Peaceful VS Code-Grade Embedded IDE:**
  - **CodeMirror 6** with syntax highlighting across 10+ languages (TS/JS/JSX, Python, Rust, C/C++, Java, HTML, CSS, JSON, SQL, Markdown)
  - Multi-file open tabs, `Ctrl+F` search/replace, `Ctrl+S` live save, code folding, auto-brackets
  - **Drag-to-Resize** split view + **100% Full-Screen IDE mode** (`Esc` or *Back to Chat* to exit)
  - **Editor Settings:** 3 dark color themes (*Obsidian*, *Tokyo*, *Emerald*), font size, tab size, word wrap, line numbers
  - **Integrated Codebase Terminal** + **Git Status / Diffs / Commit & Push**
- **ISP-Resilient Non-LAN Joining & Masked Secure Invites:**
  - Built-in pure-Node `localtunnel` (with health verification, Electron `wss://` header injection, and Cloudflare / SSH fallback) works across different Wi-Fi networks and ISPs.
  - Masked Host URL display + rotatable opaque **`ws1:` Secure Invite Tokens** so you never leak raw IPs on screen.
