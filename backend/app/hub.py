from __future__ import annotations

import asyncio
import uuid
from dataclasses import dataclass, field
from typing import Any, Callable, Coroutine

from fastapi import WebSocket

from . import database as db
from .models import NodeInfo, NodePolicy, ToolExecutionResult


@dataclass
class DaemonConnection:
    info: NodeInfo
    ws: WebSocket


@dataclass
class PendingToolCall:
    call_id: str
    future: asyncio.Future[dict[str, Any]]
    node_id: str
    space_id: str
    project_id: str
    triggered_by: str
    model_id: str
    tool_name: str
    tool_args: dict[str, Any]
    approval_id: str | None = None


@dataclass
class AgentRunJob:
    project_id: str
    space_id: str
    trigger_message: dict[str, Any]
    model_id: str
    target_username: str | None


class WorkspaceHub:
    """Central realtime coordinator for browser clients, local daemons, approvals, and per-Space FIFO queues."""

    def __init__(self) -> None:
        # project_id -> set of (ws, username)
        self.client_sockets: dict[str, list[tuple[WebSocket, str]]] = {}
        # node_id -> DaemonConnection
        self.daemons: dict[str, DaemonConnection] = {}
        # call_id -> PendingToolCall
        self.pending_calls: dict[str, PendingToolCall] = {}
        # approval_id -> call_id
        self.approval_to_call: dict[str, str] = {}
        # space_id -> asyncio.Queue[AgentRunJob]
        self.space_queues: dict[str, asyncio.Queue[AgentRunJob]] = {}
        # space_id -> worker Task
        self.space_workers: dict[str, asyncio.Task[None]] = {}
        # space_id -> current live status dict
        self.space_status: dict[str, dict[str, Any]] = {}
        # callback injected by main/agent_engine
        self._agent_runner: Callable[[AgentRunJob], Coroutine[Any, Any, None]] | None = None

    def set_agent_runner(self, runner: Callable[[AgentRunJob], Coroutine[Any, Any, None]]) -> None:
        self._agent_runner = runner

    # --- Client WebSockets ---

    async def register_client(self, project_id: str, username: str, ws: WebSocket) -> None:
        await ws.accept()
        self.client_sockets.setdefault(project_id, []).append((ws, username))
        await self.broadcast_project(
            project_id,
            {
                "type": "presence_update",
                "online_users": self.get_online_users(project_id),
                "nodes": [n.model_dump() for n in self.list_project_nodes(project_id)],
            },
        )

    async def unregister_client(self, project_id: str, ws: WebSocket) -> None:
        conns = self.client_sockets.get(project_id, [])
        self.client_sockets[project_id] = [(w, u) for (w, u) in conns if w is not ws]
        await self.broadcast_project(
            project_id,
            {
                "type": "presence_update",
                "online_users": self.get_online_users(project_id),
                "nodes": [n.model_dump() for n in self.list_project_nodes(project_id)],
            },
        )

    def get_online_users(self, project_id: str) -> list[str]:
        users = {u for (_, u) in self.client_sockets.get(project_id, [])}
        for d in self.daemons.values():
            if d.info.project_id == project_id:
                users.add(d.info.username)
        return sorted(users)

    async def broadcast_project(self, project_id: str, payload: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws, _ in list(self.client_sockets.get(project_id, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        if dead:
            self.client_sockets[project_id] = [
                (w, u) for (w, u) in self.client_sockets.get(project_id, []) if w not in dead
            ]

    # --- Daemon WebSockets ---

    async def register_daemon(
        self,
        ws: WebSocket,
        node_id: str,
        project_id: str,
        username: str,
        repo_path: str,
        active_branch: str,
        policy: dict[str, Any] | None = None,
    ) -> NodeInfo:
        project = db.get_project(project_id)
        role = "leader" if (project and project["leader_username"].lower() == username.lower()) else "member"
        info = NodeInfo(
            node_id=node_id,
            project_id=project_id,
            username=username,
            role=role,
            repo_path=repo_path,
            active_branch=active_branch,
            online=True,
            policy=NodePolicy(**(policy or {})),
            connected_at=db.utc_now(),
        )
        self.daemons[node_id] = DaemonConnection(info=info, ws=ws)
        await self.broadcast_project(
            project_id,
            {
                "type": "nodes_update",
                "nodes": [n.model_dump() for n in self.list_project_nodes(project_id)],
                "online_users": self.get_online_users(project_id),
            },
        )
        return info

    async def unregister_daemon(self, node_id: str) -> None:
        conn = self.daemons.pop(node_id, None)
        if not conn:
            return
        # Fail any pending tool calls waiting on this disconnected node
        for call_id, pending in list(self.pending_calls.items()):
            if pending.node_id == node_id and not pending.future.done():
                pending.future.set_result({"ok": False, "output": f"Node `{conn.info.username}` disconnected."})
                self.pending_calls.pop(call_id, None)
        await self.broadcast_project(
            conn.info.project_id,
            {
                "type": "nodes_update",
                "nodes": [n.model_dump() for n in self.list_project_nodes(conn.info.project_id)],
                "online_users": self.get_online_users(conn.info.project_id),
            },
        )

    def list_project_nodes(self, project_id: str) -> list[NodeInfo]:
        project = db.get_project(project_id)
        leader = project["leader_username"].lower() if project else ""
        nodes: list[NodeInfo] = []
        for conn in self.daemons.values():
            if conn.info.project_id == project_id:
                conn.info.role = "leader" if conn.info.username.lower() == leader else "member"
                nodes.append(conn.info)
        # Put leader first
        nodes.sort(key=lambda n: (0 if n.role == "leader" else 1, n.username))
        return nodes

    def select_execution_node(
        self,
        project_id: str,
        triggering_username: str,
        requested_target_username: str | None = None,
    ) -> tuple[DaemonConnection | None, bool, str]:
        """
        Leader-first node selection with graceful failover:
        1. Explicit target_username if requested and online.
        2. Project Leader's daemon if online.
        3. Triggering user's daemon (Leader offline failover -> auto-push enabled).
        4. Any other connected project daemon (Leader offline failover + cross-user approval required).
        """
        project = db.get_project(project_id)
        leader_name = project["leader_username"].lower() if project else ""
        project_conns = [c for c in self.daemons.values() if c.info.project_id == project_id]
        if not project_conns:
            return None, False, "No local companion daemon connected for this project."

        if requested_target_username:
            for c in project_conns:
                if c.info.username.lower() == requested_target_username.lower():
                    is_failover = c.info.username.lower() != leader_name
                    return c, is_failover, f"Explicitly targeted @{c.info.username}'s machine."
            return None, False, f"Requested machine for @{requested_target_username} is offline."

        # Prefer Leader when online
        for c in project_conns:
            if c.info.username.lower() == leader_name:
                return c, False, f"Routed to Project Leader @{c.info.username}."

        # Leader is offline -> fail over to triggering member's node
        for c in project_conns:
            if c.info.username.lower() == triggering_username.lower():
                return (
                    c,
                    True,
                    f"Leader @{leader_name} is offline — failed over to @{c.info.username}'s PC (auto-push enabled).",
                )

        # Otherwise fall back to first available member node (will require their approval)
        fallback = project_conns[0]
        return (
            fallback,
            True,
            f"Leader @{leader_name} is offline — failed over to @{fallback.info.username}'s PC (approval required).",
        )

    # --- Remote Tool Execution & Local Approval Bridge ---

    async def execute_remote_tool(
        self,
        project_id: str,
        space_id: str,
        branch_name: str,
        triggered_by: str,
        model_id: str,
        tool_name: str,
        tool_args: dict[str, Any],
        requested_target_username: str | None = None,
        timeout_seconds: float = 180.0,
    ) -> ToolExecutionResult:
        conn, failover_used, route_note = self.select_execution_node(
            project_id=project_id,
            triggering_username=triggered_by,
            requested_target_username=requested_target_username,
        )
        if not conn:
            return ToolExecutionResult(ok=False, output=route_note)

        call_id = f"call-{uuid.uuid4().hex[:10]}"
        loop = asyncio.get_running_loop()
        future: asyncio.Future[dict[str, Any]] = loop.create_future()

        pending = PendingToolCall(
            call_id=call_id,
            future=future,
            node_id=conn.info.node_id,
            space_id=space_id,
            project_id=project_id,
            triggered_by=triggered_by,
            model_id=model_id,
            tool_name=tool_name,
            tool_args=tool_args,
        )
        self.pending_calls[call_id] = pending

        try:
            await conn.ws.send_json(
                {
                    "type": "tool_request",
                    "call_id": call_id,
                    "space_id": space_id,
                    "branch_name": branch_name,
                    "triggered_by": triggered_by,
                    "model_id": model_id,
                    "tool_name": tool_name,
                    "tool_args": tool_args,
                }
            )
            raw_res = await asyncio.wait_for(future, timeout=timeout_seconds)
        except asyncio.TimeoutError:
            self.pending_calls.pop(call_id, None)
            return ToolExecutionResult(
                ok=False,
                output=f"Timed out waiting for `{tool_name}` on @{conn.info.username}'s PC.",
                executed_on_node=conn.info.node_id,
                executed_on_user=conn.info.username,
                failover_used=failover_used,
            )
        except Exception as exc:
            self.pending_calls.pop(call_id, None)
            return ToolExecutionResult(
                ok=False,
                output=f"Failed to contact @{conn.info.username}'s daemon: {exc}",
                executed_on_node=conn.info.node_id,
                executed_on_user=conn.info.username,
                failover_used=failover_used,
            )
        finally:
            self.pending_calls.pop(call_id, None)

        output = str(raw_res.get("output", ""))
        diff = raw_res.get("diff") or None
        artifact_id: str | None = None

        # Artifact offloading: store diffs or large outputs in Auxiliary Pane instead of bloating chat
        if diff:
            art = db.create_artifact(
                space_id=space_id,
                project_id=project_id,
                kind="diff",
                title=f"{tool_name}: {tool_args.get('path', branch_name)}",
                content=diff,
                created_by=f"{model_id} on @{conn.info.username}",
            )
            artifact_id = art["id"]
            await self.broadcast_project(project_id, {"type": "artifact_created", "artifact": art})
        elif len(output) > 600 or tool_name in {"run_command", "git_diff", "git_commit_push"}:
            art = db.create_artifact(
                space_id=space_id,
                project_id=project_id,
                kind="terminal" if tool_name == "run_command" else "file",
                title=f"{tool_name} ({conn.info.username})",
                content=output,
                created_by=f"{model_id} on @{conn.info.username}",
            )
            artifact_id = art["id"]
            await self.broadcast_project(project_id, {"type": "artifact_created", "artifact": art})

        # Update active branch if daemon reported one
        if raw_res.get("active_branch"):
            conn.info.active_branch = str(raw_res["active_branch"])

        return ToolExecutionResult(
            ok=bool(raw_res.get("ok", False)),
            output=output,
            diff=diff,
            artifact_id=artifact_id,
            executed_on_node=conn.info.node_id,
            executed_on_user=conn.info.username,
            failover_used=failover_used,
            meta={"route_note": route_note, **(raw_res.get("meta") or {})},
        )

    async def handle_daemon_message(self, node_id: str, data: dict[str, Any]) -> None:
        msg_type = data.get("type")
        conn = self.daemons.get(node_id)
        if not conn:
            return

        if msg_type == "approval_required":
            call_id = data.get("call_id", "")
            pending = self.pending_calls.get(call_id)
            if not pending:
                return
            approval = db.create_approval(
                space_id=pending.space_id,
                project_id=pending.project_id,
                target_node_id=node_id,
                target_username=conn.info.username,
                triggered_by=pending.triggered_by,
                model_id=pending.model_id,
                tool_name=pending.tool_name,
                tool_args=pending.tool_args,
                preview_diff=str(data.get("preview_diff", "")),
            )
            pending.approval_id = approval["id"]
            self.approval_to_call[approval["id"]] = call_id
            await self.set_space_status(
                pending.project_id,
                pending.space_id,
                "waiting_approval",
                f"Waiting for @{conn.info.username} to approve `{pending.tool_name}`",
            )
            await self.broadcast_project(
                pending.project_id,
                {"type": "approval_created", "approval": approval},
            )

        elif msg_type == "tool_result":
            call_id = data.get("call_id", "")
            pending = self.pending_calls.get(call_id)
            if pending and not pending.future.done():
                pending.future.set_result(data)

        elif msg_type == "policy_updated":
            conn.info.policy = NodePolicy(**(data.get("policy") or {}))
            await self.broadcast_project(
                conn.info.project_id,
                {
                    "type": "nodes_update",
                    "nodes": [n.model_dump() for n in self.list_project_nodes(conn.info.project_id)],
                    "online_users": self.get_online_users(conn.info.project_id),
                },
            )

        elif msg_type == "sync_result":
            await self.broadcast_project(
                conn.info.project_id,
                {
                    "type": "sync_status",
                    "username": conn.info.username,
                    "node_id": node_id,
                    "space_id": data.get("space_id"),
                    "branch_name": data.get("branch_name"),
                    "ok": data.get("ok", False),
                    "dirty": data.get("dirty", False),
                    "message": data.get("message", ""),
                },
            )

    async def resolve_approval(self, approval_id: str, decision: str, decided_by: str) -> dict[str, Any]:
        approval = db.get_approval(approval_id)
        if not approval:
            raise ValueError("Approval request not found.")
        if approval["status"] != "pending":
            raise ValueError(f"Approval already {approval['status']}.")
        # Strict ownership check: ONLY the target machine owner can approve actions on their PC!
        if approval["target_username"].lower() != decided_by.lower():
            raise PermissionError(
                f"Only @{approval['target_username']} can approve or deny actions on their own machine."
            )

        updated = db.decide_approval(approval_id, decision)
        if not updated:
            raise ValueError("Approval could not be updated.")

        await self.broadcast_project(
            updated["project_id"],
            {"type": "approval_updated", "approval": updated},
        )

        call_id = self.approval_to_call.pop(approval_id, None)
        conn = self.daemons.get(updated["target_node_id"])
        if call_id and conn:
            await conn.ws.send_json(
                {
                    "type": "approval_decision",
                    "call_id": call_id,
                    "approval_id": approval_id,
                    "decision": decision,
                    "decided_by": decided_by,
                }
            )
        elif call_id and call_id in self.pending_calls:
            pending = self.pending_calls[call_id]
            if not pending.future.done():
                pending.future.set_result({"ok": False, "output": "Target daemon went offline before decision arrived."})
        return updated

    async def notify_teammates_sync(
        self,
        project_id: str,
        space_id: str,
        branch_name: str,
        pushed_by: str,
        commit_message: str,
    ) -> None:
        """Broadcast sync availability to UI and trigger safe auto-sync on other connected daemons."""
        await self.broadcast_project(
            project_id,
            {
                "type": "sync_available",
                "space_id": space_id,
                "branch_name": branch_name,
                "pushed_by": pushed_by,
                "commit_message": commit_message,
            },
        )
        for conn in list(self.daemons.values()):
            if conn.info.project_id == project_id and conn.info.username.lower() != pushed_by.lower():
                try:
                    await conn.ws.send_json(
                        {
                            "type": "sync_branch",
                            "space_id": space_id,
                            "branch_name": branch_name,
                            "stash_if_dirty": False,
                            "auto": True,
                        }
                    )
                except Exception:
                    pass

    async def request_node_sync(
        self,
        project_id: str,
        space_id: str,
        branch_name: str,
        target_username: str | None = None,
        stash_if_dirty: bool = False,
    ) -> int:
        sent = 0
        for conn in list(self.daemons.values()):
            if conn.info.project_id != project_id:
                continue
            if target_username and conn.info.username.lower() != target_username.lower():
                continue
            try:
                await conn.ws.send_json(
                    {
                        "type": "sync_branch",
                        "space_id": space_id,
                        "branch_name": branch_name,
                        "stash_if_dirty": stash_if_dirty,
                        "auto": False,
                    }
                )
                sent += 1
            except Exception:
                pass
        return sent

    # --- Per-Space FIFO Agent Run Queue ---

    async def set_space_status(self, project_id: str, space_id: str, state: str, detail: str = "") -> None:
        status = {"space_id": space_id, "state": state, "detail": detail, "queue_size": self.get_queue_size(space_id)}
        self.space_status[space_id] = status
        await self.broadcast_project(project_id, {"type": "agent_status", **status})

    def get_queue_size(self, space_id: str) -> int:
        q = self.space_queues.get(space_id)
        return q.qsize() if q else 0

    async def enqueue_agent_job(self, job: AgentRunJob) -> int:
        if job.space_id not in self.space_queues:
            self.space_queues[job.space_id] = asyncio.Queue()
        queue = self.space_queues[job.space_id]
        await queue.put(job)
        if job.space_id not in self.space_workers or self.space_workers[job.space_id].done():
            self.space_workers[job.space_id] = asyncio.create_task(self._space_worker(job.space_id))
        position = queue.qsize()
        if position > 1:
            await self.set_space_status(
                job.project_id,
                job.space_id,
                "queued",
                f"Queued ({position} pending in this space — FIFO lock prevents file conflicts)",
            )
        return position

    async def _space_worker(self, space_id: str) -> None:
        queue = self.space_queues[space_id]
        while not queue.empty():
            job = await queue.get()
            try:
                if self._agent_runner:
                    await self._agent_runner(job)
            except Exception as exc:
                err_msg = db.create_message(
                    space_id=job.space_id,
                    sender_type="system",
                    sender_name="Workspace",
                    content=f"Agent execution failed: `{exc}`",
                )
                await self.broadcast_project(job.project_id, {"type": "message_created", "message": err_msg})
            finally:
                queue.task_done()
                if queue.empty():
                    await self.set_space_status(job.project_id, job.space_id, "idle", "")


hub = WorkspaceHub()
