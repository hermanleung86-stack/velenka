#!/bin/sh
set -eu
cd /workspace
# Take homepage image zips out before anything deletes uploads.
node scripts/publish-policy.mjs || true
# Old chat uploads are copied back into the project and push the publish
# package over the host limit. A watcher removes them as soon as they return.
if ! kill -0 "$(cat /tmp/velenka-drop-uploads.pid 2>/dev/null)" 2>/dev/null; then
  rm -f /tmp/velenka-drop-uploads.pid
  setsid nohup node /workspace/scripts/drop-uploads.mjs >>/tmp/drop-uploads.log 2>&1 < /dev/null &
fi
node scripts/trim-publish.mjs --source || true
node scripts/preview.mjs stop || true
arm_daily() {
  i=0
  while [ "$i" -lt 40 ]; do
    if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
      curl -sf -o /dev/null --max-time 20 http://127.0.0.1:8080/api/daily-sheet-push || true
      return 0
    fi
    i=$((i + 1))
    sleep 1
  done
}
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  arm_daily &
  exit 0
fi
npm run dev >>/tmp/app-startup.log 2>&1 &
arm_daily &
