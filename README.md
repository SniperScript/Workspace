# Workspace — Standalone Linux Desktop App

A self-contained, pitch-dark Linux desktop application for **real human-to-human coding chats** where you can **add real AI models anytime later** — and the AI reads the **entire chat history** and executes directly on your linked project folder (with live diffs and owner approval).

Zero external servers. Zero Python setup. Zero fake demos.

---

## Run on Linux (Self-Contained)

### Option 1: Standalone Linux AppImage (Single File, Zero Dependencies)
```bash
chmod +x desktop/dist-linux/Workspace-1.0.0.AppImage
./desktop/dist-linux/Workspace-1.0.0.AppImage --no-sandbox
```
*(Or double-click `Workspace-1.0.0.AppImage` in your Linux file manager!)*

### Option 2: Launch From Source
```bash
./scripts/launch-desktop.sh
```

### Option 3: Install in Your Fedora / Linux App Menu
```bash
./scripts/install-linux-desktop-entry.sh
```

### Rebuild Linux Packages (`.AppImage` / `.rpm`)
```bash
(cd frontend && npm run build)
(cd desktop && npm run package:linux)
```

---

## How It Works
1. **Start Clean:** On first open, enter your name. Your data is saved locally in `~/.config/workspace-desktop/workspace.json`.
2. **Human-to-Human Chats First:** Create a chat and share the **LAN URL + 6-character Invite Code** (inside **Details**) so friends on your network can join from their own PCs or browsers.
3. **Add Real AI Anytime:** Click **Add AI** in any chat header and pick:
   - **Google Gemini** (`Gemini 2.5 Flash` / `Gemini 2.5 Pro` via your `GEMINI_API_KEY` in Settings)
   - **Local Ollama** (auto-discovers any models installed locally on your PC — 100% offline!)
   - **OpenAI-Compatible** (LM Studio, vLLM, OpenRouter, Groq, etc.)
4. **Full History Catch-Up:** Keep **"Read entire chat history & act now"** checked when adding an AI to an existing human conversation — it ingests every message from Message #1 and gets straight to work.
5. **Safe Local Execution:** Link a project folder in **Details** (native Linux folder picker in the desktop app). Reading files is jailed to that folder; editing files or running shell commands shows a live diff and requires the folder owner's explicit **Approve** click.
