#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="${HOME}/.local/share/applications"
mkdir -p "$APP_DIR"

APPIMAGE="${ROOT_DIR}/desktop/dist-linux/Workspace-1.0.0.AppImage"
if [ -x "$APPIMAGE" ]; then
  EXEC_CMD="\"${APPIMAGE}\" --no-sandbox"
else
  EXEC_CMD="\"${ROOT_DIR}/scripts/launch-desktop.sh\""
fi

cat > "${APP_DIR}/workspace.desktop" <<EOF
[Desktop Entry]
Name=Workspace
Comment=Self-contained Human + AI Coding Chat
Exec=${EXEC_CMD}
Icon=${ROOT_DIR}/desktop/assets/icon.png
Terminal=false
Type=Application
Categories=Development;IDE;Chat;
StartupWMClass=Workspace
EOF

chmod +x "${APP_DIR}/workspace.desktop"
update-desktop-database "$APP_DIR" 2>/dev/null || true

echo "Installed Linux launcher: ${APP_DIR}/workspace.desktop"
echo "Command: ${EXEC_CMD}"
