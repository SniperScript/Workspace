from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import database as db
from .agent_engine import compact_space_history, parse_invocation, run_agent_job
from .hub import AgentRunJob, hub
from .models import (
    AVAILABLE_MODELS,
    ApprovalDecision,
    MessageCreate,
    ProjectCreate,
    ProjectLeaderUpdate,
    ProjectMemoryUpdate,
    SettingsUpdate,
    SpaceCreate,
    SyncRequest,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    hub.set_agent_runner(run_agent_job)
    yield


app = FastAPI(title="Workspace — Multiplayer AI Coding Hub", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "service": "workspace-hub"}


@app.get("/api/models")
def get_models() -> list[dict[str, Any]]:
    return [m.model_dump() for m in AVAILABLE_MODELS]


@app.get("/api/settings")
def read_settings() -> dict[str, Any]:
    return db.get_settings(mask_secrets=True)


@app.patch("/api/settings")
def patch_settings(payload: SettingsUpdate) -> dict[str, Any]:
    return db.update_settings(
        gemini_api_key=payload.gemini_api_key,
        ollama_base_url=payload.ollama_base_url,
        default_model=payload.default_model,
    )


@app.get("/api/projects")
def get_projects() -> list[dict[str, Any]]:
    projects = db.list_projects()
    for p in projects:
        p["online_users"] = hub.get_online_users(p["id"])
        p["nodes"] = [n.model_dump() for n in hub.list_project_nodes(p["id"])]
    return projects


@app.post("/api/projects")
def post_project(payload: ProjectCreate) -> dict[str, Any]:
    project = db.create_project(
        name=payload.name,
        description=payload.description,
        leader_username=payload.leader_username,
        repo_url=payload.repo_url,
        default_branch=payload.default_branch,
    )
    project["online_users"] = hub.get_online_users(project["id"])
    project["nodes"] = []
    return project


@app.patch("/api/projects/{project_id}/memory")
async def patch_project_memory(project_id: str, payload: ProjectMemoryUpdate) -> dict[str, Any]:
    updated = db.update_project_memory(project_id, payload.project_memory)
    if not updated:
        raise HTTPException(status_code=404, detail="Project not found")
    await hub.broadcast_project(
        project_id,
        {
            "type": "memory_updated",
            "project_id": project_id,
            "project_memory": updated["project_memory"],
            "updated_by": payload.updated_by,
        },
    )
    return updated


@app.patch("/api/projects/{project_id}/leader")
async def patch_project_leader(project_id: str, payload: ProjectLeaderUpdate) -> dict[str, Any]:
    updated = db.update_project_leader(project_id, payload.leader_username)
    if not updated:
        raise HTTPException(status_code=404, detail="Project not found")
    await hub.broadcast_project(
        project_id,
        {
            "type": "leader_updated",
            "project_id": project_id,
            "leader_username": updated["leader_username"],
            "nodes": [n.model_dump() for n in hub.list_project_nodes(project_id)],
        },
    )
    return updated


@app.get("/api/projects/{project_id}/nodes")
def get_project_nodes(project_id: str) -> list[dict[str, Any]]:
    return [n.model_dump() for n in hub.list_project_nodes(project_id)]


@app.post("/api/projects/{project_id}/spaces")
async def post_space(project_id: str, payload: SpaceCreate) -> dict[str, Any]:
    project = db.get_project(project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    members = payload.members or [project["leader_username"]]
    space = db.create_space(
        project_id=project_id,
        name=payload.name,
        members=members,
        branch_name=payload.branch_name,
    )
    await hub.broadcast_project(project_id, {"type": "space_created", "space": space})
    return space


@app.get("/api/spaces/{space_id}/messages")
def get_space_messages(space_id: str) -> dict[str, Any]:
    space = db.get_space(space_id)
    if not space:
        raise HTTPException(status_code=404, detail="Space not found")
    return {
        "space": space,
        "messages": db.list_messages(space_id),
        "approvals": db.list_approvals(space_id),
        "artifacts": db.list_artifacts(space_id),
        "agent_status": hub.space_status.get(space_id, {"space_id": space_id, "state": "idle", "detail": ""}),
    }


@app.post("/api/spaces/{space_id}/messages")
async def post_space_message(space_id: str, payload: MessageCreate) -> dict[str, Any]:
    space = db.get_space(space_id)
    if not space:
        raise HTTPException(status_code=404, detail="Space not found")

    msg = db.create_message(
        space_id=space_id,
        sender_type="human",
        sender_name=payload.sender_name,
        content=payload.content,
        reply_to_id=payload.reply_to_id,
    )
    await hub.broadcast_project(space["project_id"], {"type": "message_created", "message": msg})

    model_id, parsed_target = parse_invocation(payload.content, payload.model_id, payload.invoke_agent)
    target_user = payload.target_username or parsed_target
    queued = False
    if model_id:
        await hub.enqueue_agent_job(
            AgentRunJob(
                project_id=space["project_id"],
                space_id=space_id,
                trigger_message=msg,
                model_id=model_id,
                target_username=target_user,
            )
        )
        queued = True

    return {"message": msg, "agent_queued": queued, "model_id": model_id}


@app.post("/api/spaces/{space_id}/compact")
async def post_space_compact(space_id: str) -> dict[str, Any]:
    space = compact_space_history(space_id)
    if not space:
        raise HTTPException(status_code=404, detail="Space not found")
    await hub.broadcast_project(
        space["project_id"],
        {"type": "space_compacted", "space": space},
    )
    return space


@app.post("/api/spaces/{space_id}/sync")
async def post_space_sync(space_id: str, payload: SyncRequest) -> dict[str, Any]:
    space = db.get_space(space_id)
    if not space:
        raise HTTPException(status_code=404, detail="Space not found")
    count = await hub.request_node_sync(
        project_id=space["project_id"],
        space_id=space_id,
        branch_name=space["branch_name"],
        target_username=payload.target_username,
        stash_if_dirty=payload.stash_if_dirty,
    )
    return {"requested_nodes": count, "branch_name": space["branch_name"]}


@app.post("/api/approvals/{approval_id}/decide")
async def post_approval_decision(approval_id: str, payload: ApprovalDecision) -> dict[str, Any]:
    try:
        return await hub.resolve_approval(
            approval_id=approval_id,
            decision=payload.decision,
            decided_by=payload.decided_by,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.websocket("/ws/client/{project_id}/{username}")
async def ws_client(websocket: WebSocket, project_id: str, username: str) -> None:
    await hub.register_client(project_id, username, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            if data.get("type") == "typing":
                await hub.broadcast_project(
                    project_id,
                    {
                        "type": "typing",
                        "space_id": data.get("space_id"),
                        "username": username,
                        "is_typing": bool(data.get("is_typing", False)),
                    },
                )
    except WebSocketDisconnect:
        await hub.unregister_client(project_id, websocket)
    except Exception:
        await hub.unregister_client(project_id, websocket)


@app.websocket("/ws/daemon/{project_id}/{node_id}")
async def ws_daemon(websocket: WebSocket, project_id: str, node_id: str) -> None:
    await websocket.accept()
    try:
        hello = await websocket.receive_json()
        if hello.get("type") != "hello":
            await websocket.close(code=4001)
            return
        info = await hub.register_daemon(
            ws=websocket,
            node_id=node_id,
            project_id=project_id,
            username=str(hello.get("username", "dev")),
            repo_path=str(hello.get("repo_path", ".")),
            active_branch=str(hello.get("active_branch", "main")),
            policy=hello.get("policy"),
        )
        await websocket.send_json({"type": "welcome", "node": info.model_dump()})

        while True:
            data = await websocket.receive_json()
            await hub.handle_daemon_message(node_id, data)
    except WebSocketDisconnect:
        await hub.unregister_daemon(node_id)
    except Exception:
        await hub.unregister_daemon(node_id)


# Serve built frontend for standalone Linux Desktop App mode
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/", include_in_schema=False)
    def serve_spa_root() -> FileResponse:
        return FileResponse(str(FRONTEND_DIST / "index.html"))

