#!/usr/bin/env bash
# ============================================================================
# KitchKraft (kitchkraft.in) — safe server-side deploy for the Ubuntu VPS
# Runs ON THE VPS (from GitHub Actions over SSH or manually).
#
# Guarantees:
#   * NEVER runs `git clean` / `rm -rf` on the project -> .env, data/,
#     data/kitchkraft_db.json, data/backups, data/uploads are never touched.
#   * Takes a timestamped copy of the production DB before any change.
#   * Builds only into dist/ (git-ignored build output), then runs the
#     server with the existing PM2 process (`pm2 reload kitchkraft`).
#   * Health-checks the result and automatically rolls back the Git SHA +
#     rebuild if the new version does not come up.
#
# Usage (on VPS):  bash /var/www/kitchkraft/deploy/deploy.sh
# Env overrides:   APP_DIR (default /var/www/kitchkraft)
#                  PM2_APP (default kitchkraft)
#                  HEALTH_URL (default http://127.0.0.1:3000/api/health)
# ============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/kitchkraft}"
PM2_APP="${PM2_APP:-kitchkraft}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"

log() { printf '\n[deploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }

cd "$APP_DIR"

if [ ! -f "$APP_DIR/.env" ]; then
  echo "FATAL: $APP_DIR/.env not found. Refusing to deploy without production config." >&2
  exit 1
fi
if [ ! -d "$APP_DIR/.git" ]; then
  echo "FATAL: $APP_DIR is not a git checkout." >&2
  exit 1
fi

# Read only the non-secret settings we need from the server's .env (never printed).
env_value() { { grep -E "^[[:space:]]*(export[[:space:]]+)?$1=" "$APP_DIR/.env" || true; } | tail -1 | cut -d= -f2- | sed -E 's/^["'"'"']//; s/["'"'"']$//' || true; }
ENV_PORT="${PORT:-$(env_value PORT)}"
PORT="${ENV_PORT:-3000}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:${PORT}/api/health}"
ENV_DATA_DIR="$(env_value KITCHKRAFT_DATA_DIR)"
if [ -n "$ENV_DATA_DIR" ]; then
  case "$ENV_DATA_DIR" in /*) DATA_DIR="$ENV_DATA_DIR" ;; *) DATA_DIR="$APP_DIR/$ENV_DATA_DIR" ;; esac
else
  DATA_DIR="$APP_DIR/data"
fi
DB_FILE="${DATA_DIR}/kitchkraft_db.json"
PM2_BIN="$(command -v pm2 || echo /usr/bin/pm2)"
TARGET_REF="${DEPLOY_REF:-origin/main}"

# ---------------------------------------------------------------- 1. record current state
PREV_SHA="$(git rev-parse HEAD)"
log "current commit: $PREV_SHA   target: $TARGET_REF"

# ---------------------------------------------------------------- 2. DB backup (before anything)
if [ -f "$DB_FILE" ]; then
  mkdir -p "${DATA_DIR}/backups"
  cp -p "$DB_FILE" "${DATA_DIR}/backups/kitchkraft_db.pre-deploy-${STAMP}.json"
  log "DB backup: ${DATA_DIR}/backups/kitchkraft_db.pre-deploy-${STAMP}.json ($(du -h "$DB_FILE" | cut -f1))"
else
  log "WARNING: $DB_FILE not found (first-time deploy?). Continuing — it will not be created/overwritten by this script."
fi

# ---------------------------------------------------------------- 3. pull only tracked code
log "fetching $TARGET_REF ..."
git fetch --prune origin
# Tracked files only: git checkout/reset never removes untracked or ignored files
# (.env, data/, backups, uploads stay exactly as they are on the server).
git reset --hard "$TARGET_REF"
NEW_SHA="$(git rev-parse HEAD)"
log "code at: $NEW_SHA ($(git log -1 --pretty=%s | cut -c1-80))"

# ---------------------------------------------------------------- 4. dependencies + build

# ---------------------------------------------------------------- 4. dependencies + build
log "checking Bun ..."
BUN_BIN="$(command -v bun || true)"

if [ -z "$BUN_BIN" ] && [ -x "$HOME/.bun/bin/bun" ]; then
  BUN_BIN="$HOME/.bun/bin/bun"
fi

if [ -z "$BUN_BIN" ]; then
  echo "FATAL: Bun is not installed on this VPS. Install Bun 1.3.6 first." >&2
  exit 1
fi

log "Bun version: $("$BUN_BIN" --version)"
log "installing locked dependencies ..."
"$BUN_BIN" install --frozen-lockfile

log "building ..."
rm -rf "$APP_DIR/dist"
"$BUN_BIN" run build
# ---------------------------------------------------------------- 5. reload PM2 (existing config untouched)
log "reloading pm2 process '$PM2_APP' ..."
"$PM2_BIN" reload "$PM2_APP" --update-env

# ---------------------------------------------------------------- 6. health check (+ rollback)
healthy() {
  for _ in $(seq 1 30); do
    if curl -fsS --max-time 5 "$HEALTH_URL" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}

if healthy; then
  log "health OK: $HEALTH_URL"
  "$PM2_BIN" save >/dev/null 2>&1 || true
  log "DONE — deployed $NEW_SHA (previous $PREV_SHA)"
  exit 0
fi

echo "Health check FAILED after deploy. Rolling back to $PREV_SHA ..." >&2
git reset --hard "$PREV_SHA"
"$BUN_BIN" install --frozen-lockfile || true
"$BUN_BIN" run build || true
"$PM2_BIN" reload "$PM2_APP" --update-env || true
if healthy; then
  echo "Rolled back to $PREV_SHA — service healthy again." >&2
else
  echo "ROLLBACK ALSO UNHEALTHY — check: pm2 logs $PM2_APP --lines 100" >&2
fi
echo "DB backup kept at: ${DATA_DIR}/backups/kitchkraft_db.pre-deploy-${STAMP}.json" >&2
exit 1
