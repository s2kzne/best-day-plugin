#!/usr/bin/env bash
set -euo pipefail

DEST_DIR="$HOME/.gemini/config/plugins/best-day"

if [ -d "$DEST_DIR" ]; then
  rm -rf "$DEST_DIR"
  echo "Uninstalled Best Day plugin from: $DEST_DIR"
else
  echo "Best Day plugin is not installed at: $DEST_DIR"
fi
