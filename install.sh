#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
SRC_DIR="$ROOT_DIR/best-day"
SHARED_DIR="$HOME/.local/share/best-day-plugin"
TARGET="antigravity"

usage() {
  cat <<'EOF'
Usage: bash install.sh [--target antigravity|claude|codex|dsh|all]

Targets:
  antigravity   Install full plugin + side panel into ~/.gemini/config/plugins/best-day (default)
  claude        Install skill to ~/.claude/skills/bestday & register/print Claude MCP setup
  codex         Install skill to ~/.codex/skills/bestday & print Codex config.toml snippet
  dsh           Install skill to ~/.dsh/skills/bestday & print dsh cordis.patch.yml snippet
  all           Install for Antigravity plus any detected Claude/Codex/dsh directories
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target|-t)
      TARGET="${2:-}"
      shift 2
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      usage
      exit 1
      ;;
  esac
done

install_shared_core() {
  mkdir -p "$SHARED_DIR"
  rm -rf "$SHARED_DIR/best-day"
  cp -R "$SRC_DIR" "$SHARED_DIR/best-day"
  chmod +x "$SHARED_DIR/best-day/bin/server.mjs" "$SHARED_DIR/best-day/bin/pick.mjs"
}

install_antigravity() {
  local dest="$HOME/.gemini/config/plugins/best-day"
  mkdir -p "$HOME/.gemini/config/plugins"
  rm -rf "$dest"
  cp -R "$SRC_DIR" "$dest"
  chmod +x "$dest/bin/server.mjs" "$dest/bin/pick.mjs"
  echo "✓ [Antigravity] Installed plugin to: $dest"
}

install_claude() {
  install_shared_core
  local skill_dir="$HOME/.claude/skills/bestday"
  mkdir -p "$skill_dir"
  cp "$SRC_DIR/skills/bestday/SKILL.md" "$skill_dir/SKILL.md"
  echo "✓ [Claude] Installed skill to: $skill_dir/SKILL.md"

  local server_path="$SHARED_DIR/best-day/bin/server.mjs"
  if command -v claude >/dev/null 2>&1; then
    claude mcp add --scope user best-day -- node "$server_path" >/dev/null 2>&1 || true
    echo "✓ [Claude Code] Registered MCP server 'best-day'"
  else
    echo "  [Claude Code] Run: claude mcp add --scope user best-day -- node \"$server_path\""
  fi
  echo "  [Claude Desktop] Add server path \"$server_path\" to claude_desktop_config.json (see harnesses/claude-desktop/)"
}

install_codex() {
  install_shared_core
  local skill_dir="$HOME/.codex/skills/bestday"
  mkdir -p "$skill_dir"
  cp "$SRC_DIR/skills/bestday/SKILL.md" "$skill_dir/SKILL.md"
  local server_path="$SHARED_DIR/best-day/bin/server.mjs"
  echo "✓ [Codex] Installed skill to: $skill_dir/SKILL.md"
  cat <<EOF
  [Codex] Add to ~/.codex/config.toml:

  [mcp_servers.best-day]
  command = "node"
  args = ["$server_path"]
EOF
}

install_dsh() {
  install_shared_core
  local skill_dir="$HOME/.dsh/skills/bestday"
  mkdir -p "$skill_dir"
  cp "$SRC_DIR/skills/bestday/SKILL.md" "$skill_dir/SKILL.md"
  local server_path="$SHARED_DIR/best-day/bin/server.mjs"
  echo "✓ [dsh] Installed skill to: $skill_dir/SKILL.md"
  cat <<EOF
  [dsh] Add to \$DSH_HOME/profiles/<profile>/cordis.patch.yml:

  - insert:
      - id: mcp-best-day
        name: '@deepseek-ai/dsh-mcp-client'
        config:
          serverName: best-day
          transport: stdio
          command: node
          args:
            - '$server_path'
EOF
}

case "$TARGET" in
  antigravity) install_antigravity ;;
  claude)      install_claude ;;
  codex)       install_codex ;;
  dsh)         install_dsh ;;
  all)
    install_antigravity
    install_claude
    install_codex
    install_dsh
    ;;
  *)
    echo "Unsupported target: $TARGET"
    usage
    exit 1
    ;;
esac
