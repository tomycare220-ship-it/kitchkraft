#!/usr/bin/env bash
# KitchKraft safe VPS deployment
set -Eeuo pipefail

APP_DIR="${APP_DIR:-/var/www/kitchkraft}"
PM2_APP="${PM2_APP:-kitchkraft}"
TARGET_REF="${DEPLOY_REF:-origin/main}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"

log() { printf '\n[deploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"; }
die() { echo "FATAL: $*" >&2; exit 1; }

cd "$APP_DIR"

[[ -f "$APP_DIR/.env" ]] || die ".env missing"
[[ -d "$APP_DIR/.git" ]] || die "Not a Git checkout"

BUN_BIN="$(command -v bun || true)"
if [[ -z "$BUN_BIN" && -x "$HOME/.bun/bin/bun" ]]; then
  BUN_BIN="$HOME/.bun/bin/bun"
fi
[[ -n "$BUN_BIN" ]] || die "Bun is not installed"

BUN_VERSION="$("$BUN_BIN" --version)"
[[ "$BUN_VERSION" == "1.3.6" ]] || die "Expected Bun 1.3.6, found $BUN_VERSION"

PM2_BIN="$(command -v pm2 || true)"
[[ -n "$PM2_BIN" ]] || die "PM2 is not installed"

env_value() {
  { grep -E "^[[:space:]]*(export[[:space:]]+)?$1=" "$APP_DIR/.env" || true; } |
    tail -1 | cut -d= -f2- | sed -E 's/^["'"'"']//; s/["'"'"']$//' || true
}

PORT="${PORT:-$(env_value PORT)}"
PORT="${PORT:-3000}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:${PORT}/api/health}"

ENV_DATA_DIR="$(env_value KITCHKRAFT_DATA_DIR)"
if [[ -n "$ENV_DATA_DIR" ]]; then
  case "$ENV_DATA_DIR" in
    /*) DATA_DIR="$ENV_DATA_DIR" ;;
    *) DATA_DIR="$APP_DIR/$ENV_DATA_DIR" ;;
  esac
else
  DATA_DIR="$APP_DIR/data"
fi

DB_FILE="${DATA_DIR}/kitchkraft_db.json"
PREV_SHA="$(git rev-parse HEAD)"

health_check() {
  for i in $(seq 1 12); do
    if curl -fsS --max-time 5 "$HEALTH_URL" >/dev/null; then
      return 0
    fi
    sleep 5
  done
  return 1
}

rollback() {
  log "DEPLOY FAILED — starting rollback to $PREV_SHA"

  if ! git reset --hard "$PREV_SHA"; then
    log "CRITICAL: Git rollback failed. Manual VPS recovery required."
    return 1
  fi

  if ! "$BUN_BIN" install --frozen-lockfile; then
    log "CRITICAL: Dependency restore failed."
    return 1
  fi

  rm -rf "$APP_DIR/dist"

  if ! "$BUN_BIN" run build; then
    log "CRITICAL: Previous version build failed."
    return 1
  fi

  if ! "$PM2_BIN" reload "$PM2_APP" --update-env; then
    log "CRITICAL: PM2 rollback reload failed."
    return 1
  fi

  if ! health_check; then
    log "CRITICAL: Previous version health check failed."
    return 1
  fi

  log "Rollback successful. Production is back on $PREV_SHA"
}

deploy_failed() {
  log "Deployment step failed."
  if ! rollback; then
    log "URGENT: Automatic rollback was not successful. Inspect VPS immediately."
  fi
  exit 1
}

log "Current commit: $PREV_SHA"
log "Bun version: $BUN_VERSION"

# Backup production database before changing code.
if [[ -f "$DB_FILE" ]]; then
  mkdir -p "${DATA_DIR}/backups"
  cp -p "$DB_FILE" "${DATA_DIR}/backups/kitchkraft_db.pre-deploy-${STAMP}.json"
  log "Database backup created."
else
  log "WARNING: Production DB not found at $DB_FILE"
fi

log "Fetching latest code..."
git fetch --prune origin || deploy_failed

git rev-parse --verify "$TARGET_REF" >/dev/null 2>&1 || die "Target ref not found: $TARGET_REF"

log "Updating tracked code..."
git reset --hard "$TARGET_REF" || deploy_failed

NEW_SHA="$(git rev-parse HEAD)"
log "Deploying commit: $NEW_SHA"

log "Installing dependencies..."
"$BUN_BIN" install --frozen-lockfile || deploy_failed

log "Building production app..."
rm -rf "$APP_DIR/dist"
"$BUN_BIN" run build || deploy_failed

log "Reloading PM2..."
"$PM2_BIN" reload "$PM2_APP" --update-env || deploy_failed

log "Checking application health..."
health_check || deploy_failed

log "SUCCESS: Deployment completed."
log "Production commit: $NEW_SHA"
log "Health check: $HEALTH_URL"