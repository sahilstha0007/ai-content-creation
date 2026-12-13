#!/usr/bin/env bash
# Render sample frames locally for a scene variant.
# usage: scripts/stills.sh <project-dir> [frames csv]
set -euo pipefail
DIR="${1:?project dir}"
FRAMES="${2:-72,340,700,1050,1300,1700,2050}"
export CHROME_PATH="${CHROME_PATH:-$HOME/.cache/ms-playwright/chromium-1259/chrome-linux64/chrome}"
export CHROME_ARGS="--no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader"
[ -d /tmp/chromelibs ] && export LD_LIBRARY_PATH=/tmp/chromelibs/usr/lib/x86_64-linux-gnu
cd "$DIR" && node render.mjs --still "$FRAMES"
