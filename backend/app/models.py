from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


class ModelOption(BaseModel):
    id: str
    label: str
    provider: Literal["gemini", "ollama", "builtin"]
    mention: str
    description: str


AVAILABLE_MODELS: list[ModelOption] = [
    ModelOption(
        id="gemini-2.5-pro",
        label="Gemini 2.5 Pro",
        provider="gemini",
        mention="@gemini-pro",
        description="High-reasoning Gemini coding model (BYOK GEMINI_API_KEY)",
    ),
    ModelOption(
        id="gemini-2.5-flash",
        label="Gemini 2.5 Flash",
        provider="gemini",
        mention="@gemini",
        description="Fast Gemini coding model with tool calling (BYOK GEMINI_API_KEY)",
    ),
    ModelOption(
        id="ollama:qwen2.5-coder",
        label="Ollama Qwen2.5 Coder",
        provider="ollama",
        mention="@ollama",
        description="Local zero-cost coding model via Ollama",
    ),
    ModelOption(
        id="workspace-local-agent",
        label="Workspace Agent (No Key)",
        provider="builtin",
        mention="@agent",
        description="Built-in tool-calling agent for instant local testing without API keys",
    ),
]


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = ""
    leader_username: str = Field(min_length=1, max_length=50)
    repo_url: str = ""
    default_branch: str = "main"


class ProjectMemoryUpdate(BaseModel):
    project_memory: str
    updated_by: str


class ProjectLeaderUpdate(BaseModel):
    leader_username: str


class SpaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    members: list[str] = Field(default_factory=list)
    branch_name: str | None = None


class MessageCreate(BaseModel):
    sender_name: str = Field(min_length=1, max_length=50)
    content: str = Field(min_length=1)
    model_id: str | None = None
    target_username: str | None = None
    reply_to_id: str | None = None
    invoke_agent: bool = False


class ApprovalDecision(BaseModel):
    decision: Literal["approved", "denied"]
    decided_by: str


class SettingsUpdate(BaseModel):
    gemini_api_key: str | None = None
    ollama_base_url: str | None = None
    default_model: str | None = None


class NodePolicy(BaseModel):
    auto_allow_read: bool = True
    require_approval_write: bool = True
    require_approval_shell: bool = True
    always_ask_cross_user: bool = True
    auto_sync_when_clean: bool = True


class NodeInfo(BaseModel):
    node_id: str
    project_id: str
    username: str
    role: Literal["leader", "member"]
    repo_path: str
    active_branch: str = "main"
    online: bool = True
    policy: NodePolicy = Field(default_factory=NodePolicy)
    connected_at: str


class SyncRequest(BaseModel):
    requested_by: str
    target_username: str | None = None
    stash_if_dirty: bool = False


class ToolExecutionResult(BaseModel):
    ok: bool
    output: str
    diff: str | None = None
    artifact_id: str | None = None
    executed_on_node: str | None = None
    executed_on_user: str | None = None
    failover_used: bool = False
    meta: dict[str, Any] = Field(default_factory=dict)
