#!/bin/bash
set -euo pipefail
if [[ "$(uname -s)" != Darwin ]]; then
  echo "This entrypoint is for macOS. Use setup-zura-premiere-reels.ps1 on Windows." >&2
  exit 1
fi
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/macos-path.sh"
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Run the bundled macOS bootstrap once to install Node.js LTS and required tools." >&2
  exit 1
fi
node "$SCRIPT_DIR/setup-zura-premiere-reels.mjs"
