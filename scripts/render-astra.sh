#!/usr/bin/env bash
# Local render for the Astra kit (uses the Playwright Chromium + libs in /tmp).
# usage: scripts/render-astra.sh [--preview | --still N | full]
set -euo pipefail
KIT="$(cd "$(dirname "$0")/../kits/astra-edits" && pwd)"
export CHROME_PATH="${CHROME_PATH:-$HOME/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome}"
export CHROME_ARGS="--no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader --enable-webgl --ignore-gpu-blocklist"
[ -d /tmp/chromelibs ] && export LD_LIBRARY_PATH=/tmp/chromelibs/usr/lib/x86_64-linux-gnu
cd "$KIT"
case "${1:-full}" in
  --preview) node render.mjs --preview ;;
  --still)   node render.mjs --still "${2:?frame number}" ;;
  full)      node render.mjs ;;
  *)         node render.mjs "$@" ;;
esac
