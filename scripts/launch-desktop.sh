#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f "desktop/web/index.html" ]; then
  echo "Building Workspace UI..."
  (cd frontend && npm run build)
fi

cd desktop
exec npx electron . --no-sandbox "$@"
