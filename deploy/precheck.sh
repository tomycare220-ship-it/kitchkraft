#!/usr/bin/env bash
# KitchKraft VPS — read-only pre-deploy checks (no writes, no restarts).
# Run on the VPS via:  APP_DIR=/var/www/kitchkraft bash deploy/precheck.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/kitchkraft}"
PM2_APP="${PM2_APP:-kitchkraft}"

echo "== pre-check: $APP_DIR =="
test -d "$APP_DIR/.git" || { echo "FATAL: $APP_DIR is not a git checkout"; exit 1; }
test -f "$APP_DIR/.env" || { echo "FATAL: $APP_DIR/.env missing"; exit 1; }

if [ -f "$APP_DIR/data/kitchkraft_db.json" ]; then
  echo "DB: present ($(du -h "$APP_DIR/data/kitchkraft_db.json" | cut -f1))"
else
  echo "WARNING: production DB not found yet at $APP_DIR/data/kitchkraft_db.json"
fi
if [ -d "$APP_DIR/data/uploads" ]; then echo "uploads: present"; else echo "WARNING: data/uploads missing"; fi
if [ -d "$APP_DIR/data/backups" ]; then echo "backups: present"; else echo "WARNING: data/backups missing"; fi

echo "node $(node -v 2>/dev/null || echo '?') | npm $(npm -v 2>/dev/null || echo '?') | pm2 $(pm2 -v 2>/dev/null || echo 'n/a')"
pm2 describe "$PM2_APP" 2>/dev/null | grep -E 'status|exec cwd|script path|script args|exec mode' || true

cd "$APP_DIR"
echo "current: $(git rev-parse --short HEAD) $(git log -1 --pretty=%s | cut -c1-70)"
echo "remote:  $(git remote get-url origin 2>/dev/null || echo none)"
echo "tracked runtime files (must be empty): $(git ls-files data/kitchkraft_db.json .env 2>/dev/null | tr '\n' ' ')"
