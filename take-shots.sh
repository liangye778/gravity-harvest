#!/bin/bash
# Take Gravity Harvest's four screenshots (see take-shots.mjs for why CDP, not
# --screenshot --virtual-time-budget: the latter never paints the canvas here).
# Serves game/ on :8901, then screenshots each ?shot= scene at 1280x720 as JPEG.
set -e
REPO=~/workspace/makefun/arcade-game-01
cd "$REPO"
rm -rf /tmp/gravity-shots-profile
node serve.ts --port 8901 > /tmp/gravity-serve.log 2>&1 &
SERVE_PID=$!
trap 'kill $SERVE_PID 2>/dev/null || true' EXIT
sleep 1
node take-shots.mjs
ls -la screenshots/
python3 -c "
import os
for f in sorted(os.listdir('screenshots')):
    print(f, os.path.getsize('screenshots/'+f), 'bytes')
"
