#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_SRC="$ROOT_DIR/skills/skimcode"
SKILL_NAME="skimcode"

MODE="symlink"
TARGETS=()
CUSTOM_DIR=""
PACKAGE_EXT=0
UNINSTALL=0

usage() {
  cat <<'EOF'
SkimCode installer — install the skimcode skill into any agent harness, and optionally package the browser extension.

Usage:
  ./install.sh [options]

Options:
  --harness <name>   Target harness (repeatable):
                     agents, claude, codex, gemini, antigravity, opencode, cursor, all
                     (default: agents -> ~/.agents/skills)
  --dir <path>       Install directly into a custom skills directory (<path>/skimcode)
  --copy             Copy files instead of symlinking
  --package-ext      Also build dist/skimcode-chromium.zip and dist/skimcode-gecko.xpi
  --uninstall        Remove installed skill link/directory from selected targets
  -h, --help         Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --harness)
      [[ $# -ge 2 ]] || { echo "Missing value for --harness" >&2; exit 1; }
      TARGETS+=("$2")
      shift 2
      ;;
    --dir)
      [[ $# -ge 2 ]] || { echo "Missing value for --dir" >&2; exit 1; }
      CUSTOM_DIR="$2"
      shift 2
      ;;
    --copy)
      MODE="copy"
      shift
      ;;
    --package-ext)
      PACKAGE_EXT=1
      shift
      ;;
    --uninstall)
      UNINSTALL=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

resolve_dir() {
  case "$1" in
    agents)      echo "$HOME/.agents/skills" ;;
    claude)      echo "$HOME/.claude/skills" ;;
    codex)       echo "$HOME/.codex/skills" ;;
    gemini)      echo "$HOME/.gemini/skills" ;;
    antigravity) echo "$HOME/.gemini/antigravity-cli/skills" ;;
    opencode)    echo "$HOME/.config/opencode/skills" ;;
    cursor)      echo "$HOME/.cursor/skills" ;;
    *)
      echo "Unknown harness: $1" >&2
      exit 1
      ;;
  esac
}

DEST_DIRS=()
if [[ -n "$CUSTOM_DIR" ]]; then
  DEST_DIRS+=("$CUSTOM_DIR")
elif [[ ${#TARGETS[@]} -eq 0 ]]; then
  DEST_DIRS+=("$(resolve_dir agents)")
else
  for t in "${TARGETS[@]}"; do
    if [[ "$t" == "all" ]]; then
      for h in agents claude codex gemini antigravity opencode cursor; do
        DEST_DIRS+=("$(resolve_dir "$h")")
      done
    else
      DEST_DIRS+=("$(resolve_dir "$t")")
    fi
  done
fi

for base in "${DEST_DIRS[@]}"; do
  dest="$base/$SKILL_NAME"
  if [[ "$UNINSTALL" -eq 1 ]]; then
    if [[ -L "$dest" || -d "$dest" ]]; then
      rm -rf "$dest"
      echo "Removed $dest"
    fi
    continue
  fi

  mkdir -p "$base"
  rm -rf "$dest"
  if [[ "$MODE" == "copy" ]]; then
    cp -R "$SKILL_SRC" "$dest"
    echo "Copied skill to $dest"
  else
    ln -s "$SKILL_SRC" "$dest"
    echo "Linked $dest -> $SKILL_SRC"
  fi
done

if [[ "$PACKAGE_EXT" -eq 1 ]]; then
  node "$ROOT_DIR/scripts/package-extension.mjs"
  cat <<EOF

Extension ready to load locally:
  Chromium / Chrome: chrome://extensions -> Developer mode -> Load unpacked -> $ROOT_DIR/extension
  Firefox / Gecko:   about:debugging#/runtime/this-firefox -> Load Temporary Add-on -> $ROOT_DIR/extension/manifest.json
                     (Packaged archives are in $ROOT_DIR/dist/)
EOF
fi
