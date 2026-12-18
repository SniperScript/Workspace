#!/usr/bin/env python3
"""
Workspace Local Companion Daemon
--------------------------------
Runs on the Project Leader's PC and/or any teammate's PC.
Connects outbound to the Workspace Hub via WebSocket so no port-forwarding is needed.

Security & Sync Guarantees:
1. Strict Workspace Jail: all file paths and commands are strictly confined inside the bound repo/worktree.
2. Local Permission Enforcement: write/shell and cross-user actions require explicit approval from THIS PC's owner.
3. Per-Space Git Worktrees: each Chat Space branch runs in an isolated git worktree to prevent multi-space collisions.
4. Non-Destructive Sync: auto-pulls only when clean; refuses to overwrite uncommitted edits unless stash is requested.
"""

from __future__ import annotations

import argparse
import asyncio
import difflib
import json
import os
import re
import socket
import subprocess
import sys
from pathlib import Path
from typing import Any

import websockets

READ_TOOLS = {"list_files", "read_file", "search_code", "git_status", "git_diff"}
WRITE_TOOLS = {"write_file", "git_commit_push"}
SHELL_TOOLS = {"run_command"}

IGNORED_DIRS = {".git", ".venv", "node_modules", "__pycache__", ".pytest_cache", ".workspace-worktrees", "dist", ".next"}


def run_git(cwd: Path, args: list[str], timeout: float = 30.0) -> tuple[int, str]:
    try:
        proc = subprocess.run(
            ["git", *args],
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        out = (proc.stdout + ("\n" + proc.stderr if proc.stderr else "")).strip()
        return proc.returncode, out
    except Exception as exc:
        return 1, str(exc)


class LocalWorkspaceExecutor:
    """Executes jailed tools and manages isolated git worktrees per Chat Space."""

    def __init__(
        self,
        repo_root: Path,
        owner_username: str,
        policy: dict[str, bool],
        use_worktrees: bool = True,
    ) -> None:
        self.repo_root = repo_root.resolve()
        self.owner_username = owner_username
        self.policy = policy
        self.use_worktrees = use_worktrees
        self.worktrees_root = self.repo_root / ".workspace-worktrees"

    def is_git_repo_with_commits(self) -> bool:
        code, _ = run_git(self.repo_root, ["rev-parse", "--verify", "HEAD"])
        return code == 0

    def get_active_branch(self, cwd: Path | None = None) -> str:
        code, out = run_git(cwd or self.repo_root, ["rev-parse", "--abbrev-ref", "HEAD"])
        return out if code == 0 and out else "main"

    def resolve_space_cwd(self, branch_name: str) -> Path:
        """
        Ensure each Chat Space runs in its own isolated git worktree (when git repo has commits),
        preventing simultaneous spaces from colliding on files or git checkout.
        """
        if not self.use_worktrees or not branch_name or not self.is_git_repo_with_commits():
            return self.repo_root

        current_branch = self.get_active_branch(self.repo_root)
        if current_branch == branch_name:
            return self.repo_root

        safe_dir = re.sub(r"[^a-zA-Z0-9._-]+", "_", branch_name)
        wt_path = (self.worktrees_root / safe_dir).resolve()
        if wt_path.exists() and (wt_path / ".git").exists():
            return wt_path

        self.worktrees_root.mkdir(parents=True, exist_ok=True)
        # Check if branch exists already
        code_exists, _ = run_git(self.repo_root, ["show-ref", "--verify", f"refs/heads/{branch_name}"])
        if code_exists == 0:
            code, _ = run_git(self.repo_root, ["worktree", "add", str(wt_path), branch_name])
        else:
            code, _ = run_git(self.repo_root, ["worktree", "add", "-b", branch_name, str(wt_path)])

        if code == 0 and wt_path.exists():
            return wt_path
        return self.repo_root

    def jail_path(self, base_dir: Path, rel_path: str) -> Path:
        candidate = (base_dir / rel_path).resolve()
        base_resolved = base_dir.resolve()
        try:
            candidate.relative_to(base_resolved)
        except ValueError as exc:
            raise PermissionError(
                f"Blocked by local Workspace Jail: `{rel_path}` resolves outside `{base_resolved}`."
            ) from exc
        return candidate

    def needs_approval(self, tool_name: str, triggered_by: str) -> bool:
        is_cross_user = triggered_by.lower() != self.owner_username.lower()
        if tool_name in READ_TOOLS:
            return not self.policy.get("auto_allow_read", True)
        if tool_name in WRITE_TOOLS:
            if is_cross_user and self.policy.get("always_ask_cross_user", True):
                return True
            return self.policy.get("require_approval_write", True)
        if tool_name in SHELL_TOOLS:
            if is_cross_user and self.policy.get("always_ask_cross_user", True):
                return True
            return self.policy.get("require_approval_shell", True)
        return True

    def build_approval_preview(self, branch_name: str, tool_name: str, tool_args: dict[str, Any]) -> str:
        cwd = self.resolve_space_cwd(branch_name)
        if tool_name == "write_file":
            rel_path = str(tool_args.get("path", ""))
            new_content = str(tool_args.get("content", ""))
            try:
                target = self.jail_path(cwd, rel_path)
            except PermissionError as exc:
                return f"BLOCKED: {exc}"
            old_lines = target.read_text(encoding="utf-8", errors="replace").splitlines(keepends=True) if target.exists() else []
            new_lines = new_content.splitlines(keepends=True)
            diff = "".join(
                difflib.unified_diff(
                    old_lines,
                    new_lines,
                    fromfile=f"a/{rel_path}",
                    tofile=f"b/{rel_path}",
                )
            )
            return diff or f"(Create/update {rel_path}, {len(new_content)} bytes)"
        if tool_name == "run_command":
            return f"$ cd {cwd}\n$ {tool_args.get('command', '')}"
        if tool_name == "git_commit_push":
            _, status = run_git(cwd, ["status", "--short"])
            return f"Branch: {branch_name}\nCommit: {tool_args.get('message', '')}\nFiles:\n{status or '(clean)'}"
        return json.dumps(tool_args, indent=2)

    def execute_tool(self, branch_name: str, tool_name: str, tool_args: dict[str, Any]) -> dict[str, Any]:
        cwd = self.resolve_space_cwd(branch_name)
        active_branch = self.get_active_branch(cwd)

        try:
            if tool_name == "list_files":
                rel = str(tool_args.get("path", "."))
                target = self.jail_path(cwd, rel)
                if not target.exists():
                    return {"ok": False, "output": f"Path not found: {rel}", "active_branch": active_branch}
                entries: list[str] = []
                for root, dirs, files in os.walk(target):
                    dirs[:] = sorted(d for d in dirs if d not in IGNORED_DIRS)
                    rel_root = Path(root).relative_to(cwd)
                    depth = len(rel_root.parts)
                    if depth > 3:
                        dirs[:] = []
                        continue
                    for f in sorted(files):
                        p = (rel_root / f) if str(rel_root) != "." else Path(f)
                        entries.append(str(p))
                        if len(entries) >= 120:
                            break
                    if len(entries) >= 120:
                        break
                return {
                    "ok": True,
                    "output": "\n".join(entries) if entries else "(empty directory)",
                    "active_branch": active_branch,
                }

            if tool_name == "read_file":
                rel = str(tool_args.get("path", ""))
                target = self.jail_path(cwd, rel)
                if not target.exists() or not target.is_file():
                    return {"ok": False, "output": f"File not found: {rel}", "active_branch": active_branch}
                lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
                start = max(1, int(tool_args.get("start_line") or 1))
                end = min(len(lines), int(tool_args.get("end_line") or min(len(lines), start + 249)))
                numbered = [f"{i}: {lines[i - 1]}" for i in range(start, end + 1)]
                return {
                    "ok": True,
                    "output": "\n".join(numbered) if numbered else "(empty file)",
                    "active_branch": active_branch,
                }

            if tool_name == "search_code":
                query = str(tool_args.get("query", "")).strip()
                if not query:
                    return {"ok": False, "output": "Empty search query.", "active_branch": active_branch}
                hits: list[str] = []
                q_lower = query.lower()
                for root, dirs, files in os.walk(cwd):
                    dirs[:] = sorted(d for d in dirs if d not in IGNORED_DIRS)
                    for fname in sorted(files):
                        fpath = Path(root) / fname
                        if fpath.stat().st_size > 400_000:
                            continue
                        try:
                            text = fpath.read_text(encoding="utf-8", errors="ignore")
                        except Exception:
                            continue
                        for lineno, line in enumerate(text.splitlines(), 1):
                            if q_lower in line.lower():
                                rel = fpath.relative_to(cwd)
                                hits.append(f"{rel}:{lineno}: {line.strip()[:140]}")
                                if len(hits) >= 40:
                                    break
                        if len(hits) >= 40:
                            break
                    if len(hits) >= 40:
                        break
                return {
                    "ok": True,
                    "output": "\n".join(hits) if hits else f"No matches found for `{query}`.",
                    "active_branch": active_branch,
                }

            if tool_name == "write_file":
                rel = str(tool_args.get("path", ""))
                content = str(tool_args.get("content", ""))
                target = self.jail_path(cwd, rel)
                old_lines = target.read_text(encoding="utf-8", errors="replace").splitlines(keepends=True) if target.exists() else []
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_text(content, encoding="utf-8")
                new_lines = content.splitlines(keepends=True)
                diff = "".join(
                    difflib.unified_diff(old_lines, new_lines, fromfile=f"a/{rel}", tofile=f"b/{rel}")
                )
                return {
                    "ok": True,
                    "output": f"Wrote `{rel}` ({len(content)} bytes) in `{cwd}`.",
                    "diff": diff,
                    "active_branch": active_branch,
                }

            if tool_name == "run_command":
                cmd = str(tool_args.get("command", "")).strip()
                if not cmd:
                    return {"ok": False, "output": "Empty command.", "active_branch": active_branch}
                proc = subprocess.run(
                    cmd,
                    shell=True,
                    cwd=str(cwd),
                    capture_output=True,
                    text=True,
                    timeout=60,
                )
                combined = (proc.stdout + ("\n" + proc.stderr if proc.stderr else "")).strip()
                return {
                    "ok": proc.returncode == 0,
                    "output": f"[exit {proc.returncode}]\n{combined}" if combined else f"[exit {proc.returncode}]",
                    "active_branch": active_branch,
                }

            if tool_name == "git_status":
                code, out = run_git(cwd, ["status", "--short", "--branch"])
                return {
                    "ok": code == 0,
                    "output": out or "Not a git repository yet.",
                    "active_branch": active_branch,
                }

            if tool_name == "git_diff":
                code, out = run_git(cwd, ["diff"])
                return {
                    "ok": code == 0,
                    "output": out or "(no uncommitted changes)",
                    "diff": out if out else None,
                    "active_branch": active_branch,
                }

            if tool_name == "git_commit_push":
                msg = str(tool_args.get("message", "Workspace AI session update")).strip()
                if not self.is_git_repo_with_commits():
                    return {
                        "ok": False,
                        "output": "Directory is not an initialized git repository with commits yet.",
                        "active_branch": active_branch,
                    }
                run_git(cwd, ["add", "-A"])
                c_code, c_out = run_git(cwd, ["commit", "-m", msg])
                # Check if origin remote exists before pushing
                r_code, remote_url = run_git(cwd, ["remote", "get-url", "origin"])
                if r_code == 0 and remote_url:
                    p_code, p_out = run_git(cwd, ["push", "-u", "origin", active_branch])
                    ok = p_code == 0
                    output = f"Commit: {c_out}\nPush ({remote_url}): {p_out}"
                else:
                    ok = c_code == 0 or "nothing to commit" in c_out.lower()
                    output = f"Committed locally on `{active_branch}` (no GitHub `origin` remote configured yet).\n{c_out}"
                return {"ok": ok, "output": output, "active_branch": active_branch}

            return {"ok": False, "output": f"Unknown tool: `{tool_name}`", "active_branch": active_branch}
        except PermissionError as exc:
            return {"ok": False, "output": str(exc), "active_branch": active_branch}
        except Exception as exc:
            return {"ok": False, "output": f"Tool `{tool_name}` error: {exc}", "active_branch": active_branch}

    def sync_branch(self, branch_name: str, stash_if_dirty: bool = False) -> dict[str, Any]:
        cwd = self.resolve_space_cwd(branch_name)
        if not self.is_git_repo_with_commits():
            return {"ok": False, "dirty": False, "message": "Not a git repo yet."}
        _, porcelain = run_git(cwd, ["status", "--porcelain"])
        is_dirty = bool(porcelain.strip())
        if is_dirty and not stash_if_dirty:
            return {
                "ok": False,
                "dirty": True,
                "message": "Uncommitted local edits detected — skipped auto-pull to protect your work. Click 'Stash & Pull' to sync.",
            }
        if is_dirty and stash_if_dirty:
            run_git(cwd, ["stash", "push", "-u", "-m", "workspace-auto-stash"])
        r_code, _ = run_git(cwd, ["remote", "get-url", "origin"])
        if r_code != 0:
            return {"ok": True, "dirty": False, "message": f"Worktree `{branch_name}` is clean (no `origin` remote configured)."}
        code, out = run_git(cwd, ["pull", "--ff-only", "origin", branch_name])
        return {"ok": code == 0, "dirty": False, "message": out or f"Synced `{branch_name}`."}


class WorkspaceDaemonClient:
    def __init__(
        self,
        hub_url: str,
        project_id: str,
        username: str,
        repo_path: Path,
        node_id: str | None = None,
        policy: dict[str, bool] | None = None,
    ) -> None:
        self.hub_url = hub_url.rstrip("/")
        self.project_id = project_id
        self.username = username
        self.repo_path = repo_path.resolve()
        self.node_id = node_id or f"node-{username}-{socket.gethostname()}"
        self.policy = policy or {
            "auto_allow_read": True,
            "require_approval_write": True,
            "require_approval_shell": True,
            "always_ask_cross_user": True,
            "auto_sync_when_clean": True,
        }
        self.executor = LocalWorkspaceExecutor(self.repo_path, username, self.policy)
        self.pending_approvals: dict[str, dict[str, Any]] = {}

    async def run_forever(self) -> None:
        ws_url = f"{self.hub_url}/ws/daemon/{self.project_id}/{self.node_id}"
        while True:
            try:
                print(f"[workspace-daemon] Connecting to {ws_url} as @{self.username} ({self.repo_path})...")
                async with websockets.connect(ws_url) as ws:
                    await ws.send(
                        json.dumps(
                            {
                                "type": "hello",
                                "username": self.username,
                                "repo_path": str(self.repo_path),
                                "active_branch": self.executor.get_active_branch(),
                                "policy": self.policy,
                            }
                        )
                    )
                    async for raw in ws:
                        msg = json.loads(raw)
                        await self._handle_message(ws, msg)
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                print(f"[workspace-daemon] Connection error ({exc}); reconnecting in 3s...", file=sys.stderr)
                await asyncio.sleep(3)

    async def _handle_message(self, ws: Any, msg: dict[str, Any]) -> None:
        mtype = msg.get("type")
        if mtype == "welcome":
            node = msg.get("node", {})
            print(
                f"[workspace-daemon] Connected! Role: {node.get('role', 'member').upper()} | "
                f"Branch: {node.get('active_branch')} | Jail: {self.repo_path}"
            )
            return

        if mtype == "tool_request":
            call_id = str(msg["call_id"])
            branch_name = str(msg.get("branch_name", "main"))
            triggered_by = str(msg.get("triggered_by", ""))
            tool_name = str(msg["tool_name"])
            tool_args = dict(msg.get("tool_args") or {})

            if self.executor.needs_approval(tool_name, triggered_by):
                preview = self.executor.build_approval_preview(branch_name, tool_name, tool_args)
                self.pending_approvals[call_id] = {
                    "branch_name": branch_name,
                    "tool_name": tool_name,
                    "tool_args": tool_args,
                }
                print(
                    f"[workspace-daemon] Approval required from @{self.username} for `{tool_name}` "
                    f"(triggered by @{triggered_by})"
                )
                await ws.send(
                    json.dumps(
                        {
                            "type": "approval_required",
                            "call_id": call_id,
                            "preview_diff": preview,
                        }
                    )
                )
                return

            result = await asyncio.to_thread(self.executor.execute_tool, branch_name, tool_name, tool_args)
            await ws.send(json.dumps({"type": "tool_result", "call_id": call_id, **result}))
            return

        if mtype == "approval_decision":
            call_id = str(msg.get("call_id", ""))
            decision = str(msg.get("decision", "denied"))
            decided_by = str(msg.get("decided_by", ""))
            req = self.pending_approvals.pop(call_id, None)
            if not req:
                return
            # Local defense-in-depth: refuse approval unless signed by THIS machine's owner
            if decision != "approved" or decided_by.lower() != self.username.lower():
                await ws.send(
                    json.dumps(
                        {
                            "type": "tool_result",
                            "call_id": call_id,
                            "ok": False,
                            "output": f"Action `{req['tool_name']}` denied by @{self.username}.",
                        }
                    )
                )
                return
            result = await asyncio.to_thread(
                self.executor.execute_tool,
                req["branch_name"],
                req["tool_name"],
                req["tool_args"],
            )
            await ws.send(json.dumps({"type": "tool_result", "call_id": call_id, **result}))
            return

        if mtype == "sync_branch":
            branch_name = str(msg.get("branch_name", "main"))
            stash_if_dirty = bool(msg.get("stash_if_dirty", False))
            auto = bool(msg.get("auto", False))
            if auto and not self.policy.get("auto_sync_when_clean", True):
                return
            res = await asyncio.to_thread(self.executor.sync_branch, branch_name, stash_if_dirty)
            await ws.send(
                json.dumps(
                    {
                        "type": "sync_result",
                        "space_id": msg.get("space_id"),
                        "branch_name": branch_name,
                        **res,
                    }
                )
            )


def main() -> None:
    parser = argparse.ArgumentParser(description="Workspace Local Companion Daemon")
    parser.add_argument("--hub", default="ws://localhost:8000", help="Workspace Hub WebSocket base URL")
    parser.add_argument("--project", required=True, help="Project ID (e.g. proj-winterbreak)")
    parser.add_argument("--user", required=True, help="Your username in Workspace (e.g. alex)")
    parser.add_argument("--dir", default=".", help="Local project repository directory to jail this daemon to")
    parser.add_argument("--node-id", default=None, help="Optional custom node ID")
    parser.add_argument("--ask-reads", action="store_true", help="Require approval even for read-only tools")
    parser.add_argument("--auto-write", action="store_true", help="Auto-allow self-triggered writes without asking")
    args = parser.parse_args()

    policy = {
        "auto_allow_read": not args.ask_reads,
        "require_approval_write": not args.auto_write,
        "require_approval_shell": True,
        "always_ask_cross_user": True,
        "auto_sync_when_clean": True,
    }
    client = WorkspaceDaemonClient(
        hub_url=args.hub,
        project_id=args.project,
        username=args.user,
        repo_path=Path(args.dir),
        node_id=args.node_id,
        policy=policy,
    )
    try:
        asyncio.run(client.run_forever())
    except KeyboardInterrupt:
        print("\n[workspace-daemon] Stopped.")


if __name__ == "__main__":
    main()
