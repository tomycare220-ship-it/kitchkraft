#!/usr/bin/env bash
# ============================================================================
# KitchKraft VPS — READ-ONLY deployment audit (no writes, no restarts).
# Run on the VPS:  bash deploy/vps-readonly-check.sh
# Prints only structure/names — never .env values, keys, or DB contents.
# ============================================================================
set -u
APP_DIR="/var/www/kitchkraft"
PM2_APP="kitchkraft"

echo "===== 1. HOST ====="
echo "user: $(id -un)  host: $(hostname)  kernel: $(uname -r)"

echo; echo "===== 2. NODE / NPM / PM2 / NGINX VERSIONS ====="
node -v 2>&1; npm -v 2>&1; pm2 -v 2>&1; nginx -v 2>&1; git --version 2>&1
echo "node path: $(which node 2>/dev/null)  npm path: $(which npm 2>/dev/null)  pm2 path: $(which pm2 2>/dev/null)"

echo; echo "===== 3. PM2 PROCESS '$PM2_APP' (read-only) ====="
pm2 describe "$PM2_APP" 2>&1 | grep -E 'status|exec cwd|script path|script args|exec mode|instances|restarts|node version|uptime' || echo "pm2 describe failed"
echo "pm2 list:"; pm2 list 2>&1 | grep -E "$PM2_APP|App name|online|errored|stopped" || true

echo; echo "===== 4. NGINX CONFIG (read-only) ====="
echo "-- enabled sites:"; ls -1 /etc/nginx/sites-enabled 2>/dev/null; ls -1 /etc/nginx/conf.d 2>/dev/null
echo "-- server_name / proxy_pass / listen / ssl lines:"
nginx -T 2>/dev/null | grep -E '^\s*(server_name|listen|proxy_pass|ssl_certificate|root)\s' | sed 's/^[ \t]*//' | head -40
echo "-- config syntax test:"; nginx -t 2>&1 | tail -2

echo; echo "===== 5. LOCAL PRODUCTION HEALTH (127.0.0.1:3000) ====="
echo -n "GET /api/health -> "; curl -s -o /dev/null -w '%{http_code}\n' --max-time 10 http://127.0.0.1:3000/api/health || true
curl -s --max-time 10 http://127.0.0.1:3000/api/health | head -c 200; echo
echo -n "GET /api/products -> "; curl -s -o /dev/null -w '%{http_code}\n' --max-time 10 http://127.0.0.1:3000/api/products || true
echo -n "GET /api/ai/health -> "; curl -s --max-time 10 http://127.0.0.1:3000/api/ai/health | head -c 400; echo
# Enquiry email transport: public health probe that never exposes credentials.
echo -n "GET /api/inquiries/email-status -> "; curl -s --max-time 10 http://127.0.0.1:3000/api/inquiries/email-status | head -c 300; echo

echo; echo "===== 5b. PM2 PROCESS ENVIRONMENT (names only, NO values) ====="
if command -v pm2 >/dev/null 2>&1; then
  echo -n "PM2 env includes GEMINI_API_KEY=yes/no: "; pm2 describe "$PM2_APP" 2>/dev/null | grep -qE 'GEMINI_API_KEY' && echo yes || echo no
  echo "(values are never printed — only whether the key is visible to the PM2 process)"
fi

echo; echo "===== 6. PROJECT CHECKOUT ====="
stat -c '%U:%G %a %n' "$APP_DIR" 2>&1
ls -la "$APP_DIR" 2>&1 | grep -E '\.env|\.git|deploy|ecosystem|dist|package|node_modules|^total' || ls -la "$APP_DIR" | head -25
echo "-- git:"; git -C "$APP_DIR" remote -v 2>&1; git -C "$APP_DIR" branch -vv 2>&1 | head -5
echo "-- git status (short):"; git -C "$APP_DIR" status --short 2>&1 | head -15
echo "-- last commit:"; git -C "$APP_DIR" log -1 --format='%h %ad %an %s' --date=iso 2>&1
echo "-- ignored runtime files present (tracked?):"; git -C "$APP_DIR" ls-files data/kitchkraft_db.json .env 2>/dev/null | sed 's/^/TRACKED: /'; echo "(empty above = not tracked = good)"
echo "-- dist:"; ls -ld "$APP_DIR/dist" 2>&1; ls -l "$APP_DIR/dist/server.js" "$APP_DIR/dist/index.html" 2>&1 | awk '{print $5, $6, $7, $8, $9}'
echo "-- node_modules present: $([ -d "$APP_DIR/node_modules" ] && echo yes || echo no); lockfiles: $(ls "$APP_DIR" | grep -E 'lock' | tr '\n' ' ')"

echo; echo "===== 7. .env EXISTENCE (names only, NO values) ====="
if [ -f "$APP_DIR/.env" ]; then
  echo ".env EXISTS — $(stat -c '%a %U:%G' "$APP_DIR/.env") — $(wc -l < "$APP_DIR/.env") lines"
  echo -n "keys defined: "; grep -oE '^[[:space:]]*(export[[:space:]]+)?[A-Z][A-Z0-9_]*=' "$APP_DIR/.env" 2>/dev/null | sed -E 's/[[:space:]]*=//; s/^export//' | sort | tr '\n' ' '; echo
  echo -n "key names include (yes/no): NODE_ENV="; grep -qE '^[[:space:]]*NODE_ENV=' "$APP_DIR/.env" && echo yes || echo no
  echo -n "PORT="; grep -qE '^[[:space:]]*PORT=' "$APP_DIR/.env" && echo yes || echo no
  echo -n "JWT_SECRET="; grep -qE '^[[:space:]]*JWT_SECRET=' "$APP_DIR/.env" && echo yes || echo no
  echo -n "PAYMENT_SECRET_ENCRYPTION_KEY="; grep -qE '^[[:space:]]*PAYMENT_SECRET_ENCRYPTION_KEY=' "$APP_DIR/.env" && echo yes || echo no
  echo -n "SUPER_ADMIN_PASSWORD="; grep -qE '^[[:space:]]*SUPER_ADMIN_PASSWORD=' "$APP_DIR/.env" && echo yes || echo no
  echo -n "KITCHKRAFT_DATA_DIR="; grep -qE '^[[:space:]]*KITCHKRAFT_DATA_DIR=' "$APP_DIR/.env" && echo yes || echo no
  echo -n "GEMINI_API_KEY="; grep -qE '^[[:space:]]*(export[[:space:]]+)?GEMINI_API_KEY=.+' "$APP_DIR/.env" && echo yes || echo no
  echo -n "GEMINI_MODEL="; grep -qE '^[[:space:]]*(export[[:space:]]+)?GEMINI_MODEL=' "$APP_DIR/.env" && echo yes || echo no
  echo -n "SMTP_HOST="; grep -qE '^[[:space:]]*(export[[:space:]]+)?SMTP_HOST=.+' "$APP_DIR/.env" && echo yes || echo no
  echo -n "SMTP_USER="; grep -qE '^[[:space:]]*(export[[:space:]]+)?SMTP_USER=.+' "$APP_DIR/.env" && echo yes || echo no
  echo -n "SMTP_PASS="; grep -qE '^[[:space:]]*(export[[:space:]]+)?SMTP_PASS=.+' "$APP_DIR/.env" && echo yes || echo no
  echo -n "SMTP_FROM="; grep -qE '^[[:space:]]*(export[[:space:]]+)?SMTP_FROM=.+' "$APP_DIR/.env" && echo yes || echo no
else
  echo ".env MISSING in $APP_DIR"
fi

echo; echo "===== 8. PRODUCTION DATABASE (existence + size only) ====="
DB="$APP_DIR/data/kitchkraft_db.json"
if [ -f "$DB" ]; then stat -c 'EXISTS %n size=%s bytes owner=%U:%G perms=%a mtime=%y' "$DB"; else echo "MISSING: $DB"; fi
echo "data dir:"; ls -la "$APP_DIR/data" 2>&1 | head -20

echo; echo "===== 9. UPLOADS / BACKUPS DIRECTORIES ====="
for d in "$APP_DIR/data/uploads" "$APP_DIR/data/backups" "$APP_DIR/data/uploads/cinematic-videos" "$APP_DIR/data/uploads/profile-photos" "$APP_DIR/data/uploads/payment-qr"; do
  if [ -d "$d" ]; then echo "DIR OK  $d  ($(find "$d" -maxdepth 1 -type f 2>/dev/null | wc -l) files, $(du -sh "$d" 2>/dev/null | cut -f1))"; else echo "MISSING $d"; fi
done
echo "backups newest 3: $(ls -t "$APP_DIR/data/backups" 2>/dev/null | head -3 | tr '\n' ' ')"

echo; echo "===== 10. DEDICATED DEPLOY USER / SSH KEYS (names only) ====="
echo "-- local users (uid >= 1000):"; getent passwd | awk -F: '$3>=1000 && $3<65000 {print $1" uid="$3" home="$6" shell="$7}'
echo "-- /root/.ssh:"; ls -la /root/.ssh 2>&1 | awk '{print $1, $3, $4, $9}'
echo "-- authorized_keys entries (count + key type/comment only):"
if [ -f /root/.ssh/authorized_keys ]; then
  wc -l < /root/.ssh/authorized_keys | sed 's/^/entries: /'
  awk '{print NR": "$1" ... "$NF}' /root/.ssh/authorized_keys
else echo "no /root/.ssh/authorized_keys"; fi
echo "-- deploy-like users' ssh dirs:"; for h in /home/*; do [ -d "$h/.ssh" ] && echo "$h/.ssh: $(ls -1 "$h/.ssh" 2>/dev/null | tr '\n' ' ')"; done
echo "-- sudo group members:"; getent group sudo 2>/dev/null | cut -d: -f4
echo "-- sshd password auth setting:"; grep -Ei '^\s*(PasswordAuthentication|PubkeyAuthentication|PermitRootLogin|Port)\b' /etc/ssh/sshd_config 2>/dev/null | sed 's/^[ \t]*//' || echo "(defaults; no explicit lines)"

echo; echo "===== 11. DISK / MEMORY ====="
df -h / | tail -1; free -m | sed -n '2p'

echo; echo "===== DONE (read-only — nothing changed) ====="
