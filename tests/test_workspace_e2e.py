from __future__ import annotations

import os
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from daemon.workspace_daemon import LocalWorkspaceExecutor


def test_workspace_jail_and_permissions(tmp_path: Path) -> None:
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / "hello.txt").write_text("hello world\n", encoding="utf-8")

    executor = LocalWorkspaceExecutor(
        repo_root=repo,
        owner_username="alex",
        policy={
            "auto_allow_read": True,
            "require_approval_write": True,
            "require_approval_shell": True,
            "always_ask_cross_user": True,
            "auto_sync_when_clean": True,
        },
        use_worktrees=False,
    )

    # Path traversal outside jail must be strictly blocked
    escape_res = executor.execute_tool("main", "read_file", {"path": "../../etc/passwd"})
    assert escape_res["ok"] is False
    assert "Workspace Jail" in escape_res["output"]

    # Normal read works and auto-allows
    assert executor.needs_approval("read_file", triggered_by="alex") is False
    read_res = executor.execute_tool("main", "read_file", {"path": "hello.txt"})
    assert read_res["ok"] is True
    assert "hello world" in read_res["output"]

    # Write & cross-user always require approval
    assert executor.needs_approval("write_file", triggered_by="alex") is True
    assert executor.needs_approval("write_file", triggered_by="sam") is True
    assert executor.needs_approval("run_command", triggered_by="sam") is True

    # Preview diff generates real unified diff
    preview = executor.build_approval_preview(
        "main", "write_file", {"path": "hello.txt", "content": "hello workspace!\n"}
    )
    assert "-hello world" in preview
    assert "+hello workspace!" in preview


def test_git_worktree_isolation_and_safe_sync(tmp_path: Path) -> None:
    repo = tmp_path / "gitrepo"
    repo.mkdir()
    subprocess.run(["git", "init", "-b", "main"], cwd=repo, check=True, capture_output=True)
    subprocess.run(["git", "config", "user.email", "test@workspace.dev"], cwd=repo, check=True)
    subprocess.run(["git", "config", "user.name", "Test"], cwd=repo, check=True)
    (repo / "app.py").write_text("print('v1')\n", encoding="utf-8")
    subprocess.run(["git", "add", "-A"], cwd=repo, check=True)
    subprocess.run(["git", "commit", "-m", "init"], cwd=repo, check=True, capture_output=True)

    executor = LocalWorkspaceExecutor(
        repo_root=repo,
        owner_username="alex",
        policy={"auto_allow_read": True, "require_approval_write": True},
        use_worktrees=True,
    )

    wt_a = executor.resolve_space_cwd("space/backend-api")
    wt_b = executor.resolve_space_cwd("space/frontend-ui")
    assert wt_a != wt_b
    assert wt_a != repo.resolve()
    assert executor.get_active_branch(wt_a) == "space/backend-api"
    assert executor.get_active_branch(wt_b) == "space/frontend-ui"

    # Dirty worktree must NOT be overwritten by auto-sync
    (wt_a / "dirty.txt").write_text("uncommitted work\n", encoding="utf-8")
    sync_res = executor.sync_branch("space/backend-api", stash_if_dirty=False)
    assert sync_res["ok"] is False
    assert sync_res["dirty"] is True


def test_api_projects_memory_compaction_and_approval_ownership(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    db_file = tmp_path / "test_workspace.db"
    monkeypatch.setenv("WORKSPACE_DB_PATH", str(db_file))

    from backend.app import database as db
    from backend.app.main import app

    db.init_db()

    with TestClient(app) as client:
        # Health & seeded project
        assert client.get("/api/health").status_code == 200
        projects = client.get("/api/projects").json()
        assert len(projects) >= 1
        pid = projects[0]["id"]
        sid = projects[0]["spaces"][0]["id"]

        # Create a new isolated Space
        sp_resp = client.post(
            f"/api/projects/{pid}/spaces",
            json={"name": "payments-v2", "members": ["alex", "sam"]},
        )
        assert sp_resp.status_code == 200
        new_space = sp_resp.json()
        assert new_space["branch_name"] == "space/payments-v2"

        # Update Shared Project Memory
        mem_resp = client.patch(
            f"/api/projects/{pid}/memory",
            json={"project_memory": "# Memory\n- Use FastAPI + WebSockets", "updated_by": "alex"},
        )
        assert mem_resp.status_code == 200
        assert "FastAPI" in mem_resp.json()["project_memory"]

        # Post human message (no agent)
        msg_resp = client.post(
            f"/api/spaces/{sid}/messages",
            json={"sender_name": "sam", "content": "Decided to switch endpoint to /v2", "invoke_agent": False},
        )
        assert msg_resp.status_code == 200
        assert msg_resp.json()["agent_queued"] is False

        # Compact space history
        for i in range(6):
            client.post(
                f"/api/spaces/{sid}/messages",
                json={"sender_name": "alex", "content": f"Working on `backend/app/main.py` step {i}", "invoke_agent": False},
            )
        comp_resp = client.post(f"/api/spaces/{sid}/compact")
        assert comp_resp.status_code == 200
        assert "Compacted Space Summary" in comp_resp.json()["compacted_summary"]

        # Strict ownership check on Approvals: @sam CANNOT approve an action on @alex's PC
        appr = db.create_approval(
            space_id=sid,
            project_id=pid,
            target_node_id="node-alex",
            target_username="alex",
            triggered_by="sam",
            model_id="workspace-local-agent",
            tool_name="write_file",
            tool_args={"path": "demo.txt", "content": "hi"},
            preview_diff="+hi",
        )
        forbidden = client.post(
            f"/api/approvals/{appr['id']}/decide",
            json={"decision": "approved", "decided_by": "sam"},
        )
        assert forbidden.status_code == 403

        allowed = client.post(
            f"/api/approvals/{appr['id']}/decide",
            json={"decision": "approved", "decided_by": "alex"},
        )
        assert allowed.status_code == 200
        assert allowed.json()["status"] == "approved"
