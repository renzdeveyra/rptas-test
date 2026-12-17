#!/usr/bin/env bash
# Installs codebase-memory-mcp into ~/.local/bin.
# $HOME lives in the ephemeral container image, so this runs on every sandbox
# start rather than trusting a binary installed by an earlier conversation.
set -euo pipefail

INSTALL_DIR="${HOME}/.local/bin"
BINARY="${INSTALL_DIR}/codebase-memory-mcp"
LOG="${HOME}/.cache/codebase-memory-mcp-setup.log"
INSTALLER="https://raw.githubusercontent.com/DeusData/codebase-memory-mcp/main/install.sh"

if [ -x "${BINARY}" ]; then
    exit 0
fi

mkdir -p "${INSTALL_DIR}" "$(dirname "${LOG}")"

# The installer writes progress to stdout; keep it out of any MCP stdio stream.
curl -fsSL --max-time 60 "${INSTALLER}" -o "${INSTALL_DIR}/install.sh"
bash "${INSTALL_DIR}/install.sh" --skip-config --dir="${INSTALL_DIR}" >"${LOG}" 2>&1

if [ ! -x "${BINARY}" ]; then
    echo "codebase-memory-mcp install failed; see ${LOG}" >&2
    tail -20 "${LOG}" >&2 || true
    exit 1
fi

if ! grep -q '\.local/bin' "${HOME}/.bashrc" 2>/dev/null; then
    echo "export PATH=\"${INSTALL_DIR}:\$PATH\"" >> "${HOME}/.bashrc"
fi
