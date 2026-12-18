from __future__ import annotations

import json
import os
import re
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

DEFAULT_DB_PATH = Path(__file__).resolve().parents[1] / "workspace_data.db"


def get_db_path() -> Path:
    custom = os.environ.get("WORKSPACE_DB_PATH")
    return Path(custom) if custom else DEFAULT_DB_PATH


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", value.strip().lower()).strip("-")
    return slug or "space"


@contextmanager
def db_conn() -> Iterator[sqlite3.Connection]:
    path = get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with db_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                leader_username TEXT NOT NULL,
                repo_url TEXT NOT NULL DEFAULT '',
                default_branch TEXT NOT NULL DEFAULT 'main',
                project_memory TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS spaces (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                slug TEXT NOT NULL,
                branch_name TEXT NOT NULL,
                members_json TEXT NOT NULL DEFAULT '[]',
                compacted_summary TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
                sender_type TEXT NOT NULL,
                sender_name TEXT NOT NULL,
                model_id TEXT,
                content TEXT NOT NULL,
                thoughts TEXT NOT NULL DEFAULT '',
                reply_to_id TEXT,
                tool_events_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS approvals (
                id TEXT PRIMARY KEY,
                space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                target_node_id TEXT NOT NULL,
                target_username TEXT NOT NULL,
                triggered_by TEXT NOT NULL,
                model_id TEXT NOT NULL,
                tool_name TEXT NOT NULL,
                tool_args_json TEXT NOT NULL DEFAULT '{}',
                preview_diff TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                decided_at TEXT
            );

            CREATE TABLE IF NOT EXISTS artifacts (
                id TEXT PRIMARY KEY,
                space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
                project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
                kind TEXT NOT NULL,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                created_by TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )

        # Seed default settings
        defaults = {
            "gemini_api_key": os.environ.get("GEMINI_API_KEY", ""),
            "ollama_base_url": os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434"),
            "default_model": "gemini-2.5-flash" if os.environ.get("GEMINI_API_KEY") else "workspace-local-agent",
        }
        for key, value in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (key, value),
            )

        # Seed starter project if empty
        count = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
        if count == 0:
            _seed_demo_data(conn)


def _seed_demo_data(conn: sqlite3.Connection) -> None:
    now = utc_now()
    project_id = "proj-winterbreak"
    conn.execute(
        """
        INSERT INTO projects (id, name, description, leader_username, repo_url, default_branch, project_memory, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            project_id,
            "WinterBreak Workspace",
            "Multiplayer AI coding room with Leader failover, per-space git worktrees, and local permission guardrails.",
            "alex",
            "https://github.com/team/winterbreak-workspace.git",
            "main",
            (
                "# Shared Project Memory\n"
                "- **Architecture:** FastAPI + WebSockets hub, Local Python Companion Daemon, Vite + React UI.\n"
                "- **Branching Rule:** Every Chat Space works in an isolated `space/<slug>` git branch/worktree.\n"
                "- **Leader Failover:** If Leader (`alex`) is offline, active sessions auto-commit & push to GitHub so all teammates can safely sync.\n"
                "- **Ground Truth Rule:** Agents must read files from disk before proposing code changes.\n"
            ),
            now,
        ),
    )

    spaces = [
        ("space-general", "general", "general", "space/general", ["alex", "sam", "maya"]),
        ("space-backend", "backend-api", "backend-api", "space/backend-api", ["alex", "sam"]),
        ("space-frontend", "frontend-ui", "frontend-ui", "space/frontend-ui", ["alex", "maya"]),
    ]
    for sid, name, slug, branch, members in spaces:
        conn.execute(
            """
            INSERT INTO spaces (id, project_id, name, slug, branch_name, members_json, compacted_summary, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (sid, project_id, name, slug, branch, json.dumps(members), "", now),
        )

    welcome_msgs = [
        (
            "msg-welcome-1",
            "space-general",
            "system",
            "Workspace",
            None,
            (
                "Welcome to **Workspace**! Pick a model pill below or mention `@gemini`, `@gemini-pro`, `@ollama`, or `@agent` "
                "to collaborate with AI right in this group chat.\n\n"
                "Connect a local machine daemon (`python daemon/workspace_daemon.py --project proj-winterbreak --user alex --role leader --dir .`) "
                "to let agents read files, propose diffs, and run approved commands on your PC."
            ),
            "",
            None,
            "[]",
            now,
        ),
        (
            "msg-welcome-2",
            "space-backend",
            "human",
            "sam",
            None,
            "Hey team, this space is isolated on branch `space/backend-api`. Let's inspect our repo files before making API edits!",
            "",
            None,
            "[]",
            now,
        ),
    ]
    for msg in welcome_msgs:
        conn.execute(
            """
            INSERT INTO messages (id, space_id, sender_type, sender_name, model_id, content, thoughts, reply_to_id, tool_events_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            msg,
        )


def _row_to_project(row: sqlite3.Row) -> dict[str, Any]:
    return dict(row)


def _row_to_space(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["members"] = json.loads(d.pop("members_json", "[]"))
    return d


def _row_to_message(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["tool_events"] = json.loads(d.pop("tool_events_json", "[]"))
    return d


def _row_to_approval(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["tool_args"] = json.loads(d.pop("tool_args_json", "{}"))
    return d


def list_projects() -> list[dict[str, Any]]:
    with db_conn() as conn:
        rows = conn.execute("SELECT * FROM projects ORDER BY created_at ASC").fetchall()
        projects = []
        for r in rows:
            p = _row_to_project(r)
            s_rows = conn.execute(
                "SELECT * FROM spaces WHERE project_id = ? ORDER BY created_at ASC",
                (p["id"],),
            ).fetchall()
            p["spaces"] = [_row_to_space(sr) for sr in s_rows]
            projects.append(p)
        return projects


def get_project(project_id: str) -> dict[str, Any] | None:
    with db_conn() as conn:
        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not row:
            return None
        p = _row_to_project(row)
        s_rows = conn.execute(
            "SELECT * FROM spaces WHERE project_id = ? ORDER BY created_at ASC",
            (project_id,),
        ).fetchall()
        p["spaces"] = [_row_to_space(sr) for sr in s_rows]
        return p


def create_project(
    name: str,
    description: str,
    leader_username: str,
    repo_url: str = "",
    default_branch: str = "main",
) -> dict[str, Any]:
    pid = f"proj-{uuid.uuid4().hex[:8]}"
    now = utc_now()
    memory = f"# {name} — Shared Project Memory\n- **Leader:** `{leader_username}`\n- **Default Branch:** `{default_branch}`\n"
    with db_conn() as conn:
        conn.execute(
            """
            INSERT INTO projects (id, name, description, leader_username, repo_url, default_branch, project_memory, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (pid, name, description, leader_username, repo_url, default_branch, memory, now),
        )
        sid = f"space-{uuid.uuid4().hex[:8]}"
        conn.execute(
            """
            INSERT INTO spaces (id, project_id, name, slug, branch_name, members_json, compacted_summary, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (sid, pid, "general", "general", "space/general", json.dumps([leader_username]), "", now),
        )
    project = get_project(pid)
    assert project is not None
    return project


def update_project_memory(project_id: str, project_memory: str) -> dict[str, Any] | None:
    with db_conn() as conn:
        cur = conn.execute(
            "UPDATE projects SET project_memory = ? WHERE id = ?",
            (project_memory, project_id),
        )
        if cur.rowcount == 0:
            return None
    return get_project(project_id)


def update_project_leader(project_id: str, leader_username: str) -> dict[str, Any] | None:
    with db_conn() as conn:
        cur = conn.execute(
            "UPDATE projects SET leader_username = ? WHERE id = ?",
            (leader_username, project_id),
        )
        if cur.rowcount == 0:
            return None
    return get_project(project_id)


def get_space(space_id: str) -> dict[str, Any] | None:
    with db_conn() as conn:
        row = conn.execute("SELECT * FROM spaces WHERE id = ?", (space_id,)).fetchone()
        return _row_to_space(row) if row else None


def create_space(
    project_id: str,
    name: str,
    members: list[str],
    branch_name: str | None = None,
) -> dict[str, Any]:
    sid = f"space-{uuid.uuid4().hex[:8]}"
    slug = slugify(name)
    branch = branch_name.strip() if branch_name else f"space/{slug}"
    now = utc_now()
    with db_conn() as conn:
        conn.execute(
            """
            INSERT INTO spaces (id, project_id, name, slug, branch_name, members_json, compacted_summary, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (sid, project_id, name, slug, branch, json.dumps(members), "", now),
        )
    space = get_space(sid)
    assert space is not None
    return space


def update_space_compaction(space_id: str, summary: str) -> dict[str, Any] | None:
    with db_conn() as conn:
        cur = conn.execute(
            "UPDATE spaces SET compacted_summary = ? WHERE id = ?",
            (summary, space_id),
        )
        if cur.rowcount == 0:
            return None
    return get_space(space_id)


def list_messages(space_id: str, limit: int = 100) -> list[dict[str, Any]]:
    with db_conn() as conn:
        rows = conn.execute(
            """
            SELECT * FROM (
                SELECT * FROM messages WHERE space_id = ? ORDER BY created_at DESC LIMIT ?
            ) ORDER BY created_at ASC
            """,
            (space_id, limit),
        ).fetchall()
        return [_row_to_message(r) for r in rows]


def create_message(
    space_id: str,
    sender_type: str,
    sender_name: str,
    content: str,
    model_id: str | None = None,
    thoughts: str = "",
    reply_to_id: str | None = None,
    tool_events: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    mid = f"msg-{uuid.uuid4().hex[:10]}"
    now = utc_now()
    with db_conn() as conn:
        conn.execute(
            """
            INSERT INTO messages (id, space_id, sender_type, sender_name, model_id, content, thoughts, reply_to_id, tool_events_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                mid,
                space_id,
                sender_type,
                sender_name,
                model_id,
                content,
                thoughts,
                reply_to_id,
                json.dumps(tool_events or []),
                now,
            ),
        )
        row = conn.execute("SELECT * FROM messages WHERE id = ?", (mid,)).fetchone()
        return _row_to_message(row)


def create_approval(
    space_id: str,
    project_id: str,
    target_node_id: str,
    target_username: str,
    triggered_by: str,
    model_id: str,
    tool_name: str,
    tool_args: dict[str, Any],
    preview_diff: str = "",
) -> dict[str, Any]:
    aid = f"appr-{uuid.uuid4().hex[:10]}"
    now = utc_now()
    with db_conn() as conn:
        conn.execute(
            """
            INSERT INTO approvals (id, space_id, project_id, target_node_id, target_username, triggered_by, model_id, tool_name, tool_args_json, preview_diff, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (
                aid,
                space_id,
                project_id,
                target_node_id,
                target_username,
                triggered_by,
                model_id,
                tool_name,
                json.dumps(tool_args),
                preview_diff,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM approvals WHERE id = ?", (aid,)).fetchone()
        return _row_to_approval(row)


def get_approval(approval_id: str) -> dict[str, Any] | None:
    with db_conn() as conn:
        row = conn.execute("SELECT * FROM approvals WHERE id = ?", (approval_id,)).fetchone()
        return _row_to_approval(row) if row else None


def list_approvals(space_id: str) -> list[dict[str, Any]]:
    with db_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM approvals WHERE space_id = ? ORDER BY created_at DESC LIMIT 50",
            (space_id,),
        ).fetchall()
        return [_row_to_approval(r) for r in rows]


def decide_approval(approval_id: str, decision: str) -> dict[str, Any] | None:
    now = utc_now()
    with db_conn() as conn:
        cur = conn.execute(
            "UPDATE approvals SET status = ?, decided_at = ? WHERE id = ? AND status = 'pending'",
            (decision, now, approval_id),
        )
        if cur.rowcount == 0:
            return None
        row = conn.execute("SELECT * FROM approvals WHERE id = ?", (approval_id,)).fetchone()
        return _row_to_approval(row)


def create_artifact(
    space_id: str,
    project_id: str,
    kind: str,
    title: str,
    content: str,
    created_by: str,
) -> dict[str, Any]:
    art_id = f"art-{uuid.uuid4().hex[:10]}"
    now = utc_now()
    with db_conn() as conn:
        conn.execute(
            """
            INSERT INTO artifacts (id, space_id, project_id, kind, title, content, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (art_id, space_id, project_id, kind, title, content, created_by, now),
        )
        row = conn.execute("SELECT * FROM artifacts WHERE id = ?", (art_id,)).fetchone()
        return dict(row)


def list_artifacts(space_id: str) -> list[dict[str, Any]]:
    with db_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM artifacts WHERE space_id = ? ORDER BY created_at DESC LIMIT 50",
            (space_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_settings(mask_secrets: bool = True) -> dict[str, Any]:
    with db_conn() as conn:
        rows = conn.execute("SELECT key, value FROM settings").fetchall()
        data = {r["key"]: r["value"] for r in rows}
    raw_key = data.get("gemini_api_key", "") or os.environ.get("GEMINI_API_KEY", "")
    if mask_secrets:
        masked = f"{raw_key[:4]}...{raw_key[-4:]}" if len(raw_key) > 8 else ("****" if raw_key else "")
        return {
            "gemini_api_key_configured": bool(raw_key),
            "gemini_api_key_masked": masked,
            "ollama_base_url": data.get("ollama_base_url", "http://localhost:11434"),
            "default_model": data.get("default_model", "workspace-local-agent"),
        }
    return {
        "gemini_api_key": raw_key,
        "ollama_base_url": data.get("ollama_base_url", "http://localhost:11434"),
        "default_model": data.get("default_model", "workspace-local-agent"),
    }


def update_settings(
    gemini_api_key: str | None = None,
    ollama_base_url: str | None = None,
    default_model: str | None = None,
) -> dict[str, Any]:
    updates = {}
    if gemini_api_key is not None:
        updates["gemini_api_key"] = gemini_api_key.strip()
    if ollama_base_url is not None:
        updates["ollama_base_url"] = ollama_base_url.strip()
    if default_model is not None:
        updates["default_model"] = default_model.strip()
    with db_conn() as conn:
        for k, v in updates.items():
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (k, v),
            )
    return get_settings(mask_secrets=True)
