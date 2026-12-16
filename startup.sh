#!/bin/sh
set -eu
cd /workspace
# Old chat uploads are copied back into attachments and push the publish
# package over the host limit. Drop them before anything else measures the folder.
if [ -d /workspace/attachments ]; then
  find /workspace/attachments -type f -delete 2>/dev/null || true
  rm -rf /workspace/attachments 2>/dev/null || true
fi
node scripts/publish-policy.mjs || true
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
