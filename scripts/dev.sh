#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "Starting Workspace Hub (FastAPI on :8000)..."
.venv/bin/uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload &
BACKEND_PID=$!

echo "Starting Workspace Frontend (Vite on :5173)..."
(cd frontend && npm run dev) &
FRONTEND_PID=$!

trap 'kill $BACKEND_PID $FRONTEND_PID 2>/dev/null || true' EXIT INT TERM

echo ""
echo "Workspace is running!"
echo "  UI:      http://localhost:5173"
echo "  API:     http://localhost:8000/api/health"
echo ""
echo "To attach this PC as the Leader daemon in another terminal:"
echo "  .venv/bin/python daemon/workspace_daemon.py --project proj-winterbreak --user alex --dir ."
echo ""
wait
