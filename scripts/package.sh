#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).version)' "$ROOT_DIR/best-day/plugin.json")"
PKG_NAME="best-day-plugin-v${VERSION}"
DIST_DIR="$ROOT_DIR/dist"
STAGE_DIR="$DIST_DIR/$PKG_NAME"

rm -rf "$DIST_DIR"
mkdir -p "$STAGE_DIR"

# Sync top-level bilingual README & LICENSE into both package root and plugin bundle
cp "$ROOT_DIR/README.md" "$ROOT_DIR/best-day/README.md"
cp "$ROOT_DIR/README.md" "$STAGE_DIR/README.md"
cp "$ROOT_DIR/LICENSE" "$STAGE_DIR/LICENSE"
cp "$ROOT_DIR/install.sh" "$STAGE_DIR/install.sh"
cp "$ROOT_DIR/uninstall.sh" "$STAGE_DIR/uninstall.sh"
cp "$ROOT_DIR/.mcp.json" "$STAGE_DIR/.mcp.json"
cp -R "$ROOT_DIR/.claude-plugin" "$STAGE_DIR/.claude-plugin"
cp -R "$ROOT_DIR/harnesses" "$STAGE_DIR/harnesses"
cp -R "$ROOT_DIR/best-day" "$STAGE_DIR/best-day"

# Strip any macOS extended attributes / .DS_Store files for clean public distribution
find "$STAGE_DIR" -name ".DS_Store" -delete
xattr -cr "$STAGE_DIR" 2>/dev/null || true
chmod +x "$STAGE_DIR/install.sh" "$STAGE_DIR/uninstall.sh" "$STAGE_DIR/best-day/bin/server.mjs" "$STAGE_DIR/best-day/bin/pick.mjs"

(
  cd "$DIST_DIR"
  COPYFILE_DISABLE=1 zip -rq "${PKG_NAME}.zip" "$PKG_NAME"
  COPYFILE_DISABLE=1 tar -czf "${PKG_NAME}.tar.gz" "$PKG_NAME"
  shasum -a 256 "${PKG_NAME}.zip" "${PKG_NAME}.tar.gz" > SHA256SUMS.txt
)

rm -rf "$STAGE_DIR"
echo "Packaged release artifacts in: $DIST_DIR"
ls -lh "$DIST_DIR"
