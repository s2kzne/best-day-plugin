#!/usr/bin/env bash
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")/best-day" && pwd)"
DEST_DIR="$HOME/.gemini/config/plugins/best-day"

mkdir -p "$HOME/.gemini/config/plugins"
rm -rf "$DEST_DIR"
cp -R "$SRC_DIR" "$DEST_DIR"
chmod +x "$DEST_DIR/bin/server.mjs"

echo "Installed Best Day plugin to: $DEST_DIR"
