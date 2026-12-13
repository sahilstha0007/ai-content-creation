#!/usr/bin/env bash
# Objective still check: brightness, contrast spread, and empty-frame detection.
# usage: scripts/framecheck.sh <dir-with-frames>
set -euo pipefail
DIR="${1:?dir}"
fail=0
for f in "$DIR"/frame-*.png; do
  [ -f "$f" ] || continue
  stats=$(ffmpeg -v error -y -i "$f" -vf "signalstats,metadata=print:file=-" -f null - 2>/dev/null)
  yavg=$(echo "$stats" | grep YAVG | cut -d= -f2)
  ylow=$(echo "$stats" | grep YLOW | cut -d= -f2)
  yhigh=$(echo "$stats" | grep YHIGH | cut -d= -f2)
  name=$(basename "$f")
  # empty/black: mean below 12. flat: spread under 25.
  if python3 -c "import sys;sys.exit(0 if float('$yavg')<12 else 1)"; then
    echo "FAIL $name  EMPTY  yavg=$yavg"; fail=1
  elif python3 -c "import sys;sys.exit(0 if float('$yhigh')-float('$ylow')<25 else 1)"; then
    echo "FAIL $name  FLAT   spread=$((yhigh-ylow))"; fail=1
  else
    echo "ok   $name  yavg=$yavg spread=$((yhigh-ylow))"
  fi
done
exit $fail
