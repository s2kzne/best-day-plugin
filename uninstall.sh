#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-antigravity}"
if [[ "$TARGET" == "--target" || "$TARGET" == "-t" ]]; then
  TARGET="${2:-antigravity}"
fi

remove_antigravity() {
  local dest="$HOME/.gemini/config/plugins/best-day"
  if [ -d "$dest" ]; then
    rm -rf "$dest"
    echo "✓ [Antigravity] Removed: $dest"
  fi
}

remove_claude() {
  rm -rf "$HOME/.claude/skills/bestday"
  if command -v claude >/dev/null 2>&1; then
    claude mcp remove best-day >/dev/null 2>&1 || true
  fi
  echo "✓ [Claude] Removed skill & MCP entry (if registered)"
}

remove_codex() {
  rm -rf "$HOME/.codex/skills/bestday"
  echo "✓ [Codex] Removed skill (remove [mcp_servers.best-day] from ~/.codex/config.toml if added)"
}

remove_dsh() {
  rm -rf "$HOME/.dsh/skills/bestday"
  echo "✓ [dsh] Removed skill (remove mcp-best-day from cordis.patch.yml if added)"
}

case "$TARGET" in
  antigravity) remove_antigravity ;;
  claude)      remove_claude ;;
  codex)       remove_codex ;;
  dsh)         remove_dsh ;;
  all)
    remove_antigravity
    remove_claude
    remove_codex
    remove_dsh
    rm -rf "$HOME/.local/share/best-day-plugin"
    echo "✓ Removed shared core: $HOME/.local/share/best-day-plugin"
    ;;
  *)
    echo "Usage: bash uninstall.sh [--target antigravity|claude|codex|dsh|all]"
    exit 1
    ;;
esac
