#!/bin/bash
set -euo pipefail
if [[ "$(uname -s)" != Darwin ]]; then
  echo "This bootstrap supports macOS only. Use bootstrap-zura-premiere-reels.ps1 on Windows." >&2
  exit 1
fi
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/macos-path.sh"
echo "[1/4] Checking macOS prerequisites and refreshing Intel/Apple Silicon paths..."
ensure_brew() {
  if ! command -v brew >/dev/null 2>&1; then
    echo "Homebrew is required to install missing tools. Approve its official installation from https://brew.sh in Terminal, then continue this same chat. Never paste a password or token." >&2
    exit 78
  fi
}
for command in git; do
  if ! command -v "$command" >/dev/null 2>&1 || ! "$command" --version >/dev/null 2>&1; then
    ensure_brew
    brew install "$command"
  fi
done
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1 || ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||(a===20&&b>=19)?0:1)'; then
  ensure_brew
  brew install node@24
  export PATH="$(brew --prefix node@24)/bin:$PATH"
fi
if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  ensure_brew
  brew install ffmpeg
fi
if ! command -v python3 >/dev/null 2>&1 || ! python3 -c 'import sys;sys.exit(sys.version_info < (3, 10))'; then
  ensure_brew
  brew install python@3.12
  export PATH="$(brew --prefix python@3.12)/libexec/bin:$(brew --prefix python@3.12)/bin:$PATH"
fi
export npm_config_fetch_retries=1 npm_config_fetch_timeout=60000
if ! command -v codex >/dev/null 2>&1; then
  npm install --global --prefix "$HOME/.local" @openai/codex@latest --no-audit --no-fund
fi
node "$SCRIPT_DIR/bootstrap-zura-premiere-reels.mjs"
