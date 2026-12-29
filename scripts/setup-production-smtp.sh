#!/usr/bin/env bash
# ============================================================================
# KitchKraft — Configure production SMTP for enquiry email delivery
# ----------------------------------------------------------------------------
# Run on the VPS with the mailbox credentials (never committed, never logged):
#
#   # Titan mail (the domain's mail host — smtp.titan.email, port 465)
#   SMTP_USER="sales@kitchkraft.in" SMTP_PASS="<titan-mailbox-password>" \
#     sudo bash scripts/setup-production-smtp.sh
#
#   # or Gmail (requires a 16-character App Password, port 587 STARTTLS)
#   SMTP_PROVIDER=gmail SMTP_USER="kitchkraftindustries@gmail.com" \
#     SMTP_PASS="<16-char gmail app password>" sudo bash scripts/setup-production-smtp.sh
#
# What it does (non-destructive):
#   1. Backs up /var/www/kitchkraft/.env  (chmod 600 kept)
#   2. Updates ONLY the SMTP_* keys (other keys untouched)
#   3. Verifies the SMTP login and sends a REAL test email to
#      kitchkraftindustries@gmail.com
#   4. Reloads PM2 with the new env and prints the email-status probe
# ============================================================================
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/var/www/kitchkraft}"
ENV_FILE="$APP_DIR/.env"
RECIPIENT="${ENQUIRY_TEST_RECIPIENT:-kitchkraftindustries@gmail.com}"
PROVIDER="${SMTP_PROVIDER:-titan}"

: "${SMTP_USER:?SMTP_USER is required (the mailbox address, e.g. sales@kitchkraft.in)}"
: "${SMTP_PASS:?SMTP_PASS is required (the mailbox password / Gmail App Password)}"

if [ "$PROVIDER" = "gmail" ]; then
  # Gmail: App Password, STARTTLS on 587 (465 is blocked from this VPS)
  SMTP_HOST="smtp.gmail.com"; SMTP_PORT="587"; SMTP_SECURE="false"
else
  # Titan (kitchkraft.in's own mail host) — STARTTLS on 587 (verified reachable from the VPS)
  SMTP_HOST="smtp.titan.email"; SMTP_PORT="587"; SMTP_SECURE="false"
fi
SMTP_FROM="KitchKraft Industries <${SMTP_USER}>"

# Optional override: SMTP_HOST/SMTP_PORT/SMTP_SECURE env vars win if provided.

[ -n "${SMTP_HOST_OVERRIDE:-}" ] && SMTP_HOST="$SMTP_HOST_OVERRIDE"
[ -n "${SMTP_PORT_OVERRIDE:-}" ] && SMTP_PORT="$SMTP_PORT_OVERRIDE"
[ -n "${SMTP_SECURE_OVERRIDE:-}" ] && SMTP_SECURE="$SMTP_SECURE_OVERRIDE"

echo "== KitchKraft SMTP setup: provider=$PROVIDER host=$SMTP_HOST:$SMTP_PORT user=$SMTP_USER =="
[ -f "$ENV_FILE" ] || { echo "FATAL: $ENV_FILE not found"; exit 1; }

# 1) Backup .env preserving permissions
BACKUP="$ENV_FILE.bak-smtp-$(date -u +%Y%m%d%H%M%S)"
cp -p "$ENV_FILE" "$BACKUP"
echo "Backup: $BACKUP"

# 2) Update ONLY the SMTP_* keys in place (python keeps the rest byte-for-byte).
Kk_SMTP_HOST="$SMTP_HOST" Kk_SMTP_PORT="$SMTP_PORT" Kk_SMTP_SECURE="$SMTP_SECURE" \
Kk_SMTP_USER="$SMTP_USER" Kk_SMTP_PASS="$SMTP_PASS" Kk_SMTP_FROM="$SMTP_FROM" \
Kk_ENV_FILE="$ENV_FILE" python3 - <<'PY'
import os
env_file = os.environ['Kk_ENV_FILE']
updates = {
    'SMTP_HOST': os.environ['Kk_SMTP_HOST'],
    'SMTP_PORT': os.environ['Kk_SMTP_PORT'],
    'SMTP_SECURE': os.environ['Kk_SMTP_SECURE'],
    'SMTP_USER': os.environ['Kk_SMTP_USER'],
    'SMTP_PASS': os.environ['Kk_SMTP_PASS'],
    'SMTP_FROM': os.environ['Kk_SMTP_FROM'],
}
lines = open(env_file, 'r', encoding='utf-8').read().splitlines()
seen = set()
out = []
for line in lines:
    s = line.strip()
    matched = None
    for key in updates:
        if s.startswith(key + '=') or s.startswith('export ' + key + '='):
            matched = key
            break
    if matched:
        out.append(f'{matched}="{updates[matched].replace(chr(34), chr(92) + chr(34))}"')
        seen.add(matched)
    else:
        out.append(line)
for key, value in updates.items():
    if key not in seen:
        out.append(f'{key}="{value.replace(chr(34), chr(92) + chr(34))}"')
open(env_file, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
PY
chmod 600 "$ENV_FILE"
echo "SMTP keys written to $ENV_FILE (other keys untouched)."

# 3) Verify the login and send a REAL test email (uses the SAME env the server sees).
cd "$APP_DIR"
set -a; . "$ENV_FILE"; set +a
node scripts/verify-enquiry-smtp.mjs "$RECIPIENT"
echo "Test email sent to $RECIPIENT — check the inbox."

# 4) Reload PM2 so the running process receives the new env, then show status.
export PATH="$PATH:$HOME/.bun/bin"
pm2 reload kitchkraft --update-env >/dev/null 2>&1 || pm2 restart kitchkraft --update-env >/dev/null 2>&1
sleep 3
echo "== /api/inquiries/email-status =="
curl -s --max-time 10 "http://127.0.0.1:${PORT:-3000}/api/inquiries/email-status"; echo
echo "== done. Submit a test enquiry on https://kitchkraft.in -> Contact Us and check $RECIPIENT =="