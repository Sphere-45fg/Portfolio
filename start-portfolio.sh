#!/usr/bin/env bash
# ============================================================================
# Asiimwe Jordan Reign — Full-Stack Portfolio Launcher (Linux / macOS / WSL)
# ============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${PORTFOLIO_PORT:-8000}"
export PORTFOLIO_PORT="$PORT"

if command -v python3 >/dev/null 2>&1; then
  echo "Starting Hardened Python + SQLite Portfolio at http://127.0.0.1:${PORT}"
  exec python3 backend/server.py
elif command -v python >/dev/null 2>&1; then
  echo "Starting Hardened Python + SQLite Portfolio at http://127.0.0.1:${PORT}"
  exec python backend/server.py
else
  echo "Error: Python 3 is required to run backend/server.py" >&2
  exit 1
fi
