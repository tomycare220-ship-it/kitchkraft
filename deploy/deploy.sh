#!/usr/bin/env bash
# KitchKraft safe VPS deployment with full recovery backup

set -Eeuo pipefail

APP_DIR="${APP_DIR:-/var/www/kitchkraft}"
PM2_APP="${PM2_APP:-kitchkraft}"
TARGET_REF="${DEPLOY_REF:-origin/main}"
STAMP="$(date -u +%Y%m%d-%H%M%S)-$$"
RECOVERY_DIR="/var/backups/kitchkraft/deploy-${STAMP}"

log() {
  printf '\n[deploy %s] %s\n' "$(date -u +%H:%M:%S)" "$*"
}

die() {
  echo "FATAL: $*" >&2
  exit 1
}

[[ "$APP_DIR" == "/var/www/kitchkraft" ]] || die "Unexpected APP_DIR"
cd "$APP_DIR"

[[ -f "$APP_DIR/.env" ]] || die ".env missing"
[[ -d "$APP_DIR/.git" ]] || die "Not a Git checkout"
[[ -d "$APP_DIR/node_modules" ]] || die "node_modules missing"
[[ -d "$APP_DIR/dist" ]] || die "dist missing"

TRACKED_DATA="$(git ls-files .env data/kitchkraft_db.json)"
[[ -z "$TRACKED_DATA" ]] || die ".env or production database is tracked by Git"

env_value() {
  {
    grep -E "^[[:space:]]*(export[[:space:]]+)?$1=" "$APP_DIR/.env" || true
  } |
    tail -1 |
    cut -d= -f2- |
    sed -E 's/^["'"'"']//; s/["'"'"']$//' || true
}

ENV_DATA_DIR="$(env_value KITCHKRAFT_DATA_DIR)"

if [[ -n "$ENV_DATA_DIR" ]]; then
  case "$ENV_DATA_DIR" in
    /*) DATA_DIR="$ENV_DATA_DIR" ;;
    *) DATA_DIR="$APP_DIR/$ENV_DATA_DIR" ;;
  esac
else
  DATA_DIR="$APP_DIR/data"
fi

[[ -n "$DATA_DIR" && "$DATA_DIR" != "/" ]] || die "Unsafe DATA_DIR"

DB_FILE="${DATA_DIR}/kitchkraft_db.json"
UPLOADS_DIR="${DATA_DIR}/uploads"

[[ -d "$UPLOADS_DIR" ]] || die "Production uploads directory missing"

BUN_BIN="$(command -v bun || true)"
if [[ -z "$BUN_BIN" && -x "$HOME/.bun/bin/bun" ]]; then
  BUN_BIN="$HOME/.bun/bin/bun"
fi
[[ -n "$BUN_BIN" ]] || die "Bun is not installed"

BUN_VERSION="$("$BUN_BIN" --version)"
[[ "$BUN_VERSION" == "1.3.6" ]] || die "Expected Bun 1.3.6, found $BUN_VERSION"

PM2_BIN="$(command -v pm2 || true)"
[[ -n "$PM2_BIN" ]] || die "PM2 is not installed"

PORT="${PORT:-$(env_value PORT)}"
PORT="${PORT:-3000}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:${PORT}/api/health}"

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
  log "DEPLOY FAILED - restoring previous release"

  git reset --hard "$PREV_SHA" || {
    log "CRITICAL: Git rollback failed."
    return 1
  }

  mkdir -p "$UPLOADS_DIR"
  cp -a "$RECOVERY_DIR/uploads/." "$UPLOADS_DIR/" || {
    log "CRITICAL: Upload restoration failed."
    return 1
  }

  rm -rf -- "$APP_DIR/node_modules" "$APP_DIR/dist"

  cp -a "$RECOVERY_DIR/node_modules" "$APP_DIR/node_modules" || return

  cp -a "$RECOVERY_DIR/dist" "$APP_DIR/dist" || return 1

  "$PM2_BIN" restart "$PM2_APP" --update-env || return 1

  health_check || {
    log "CRITICAL: Previous version health check failed."
    return 1
  }

  log "Rollback successful. Production restored to $PREV_SHA"
}

deploy_failed() {
  log "Deployment step failed."
  if ! rollback; then
    log "URGENT: Automatic rollback failed. Manual VPS recovery required."
  fi
  exit 1
}

log "Current commit: $PREV_SHA"
log "Bun version: $BUN_VERSION"

AVAILABLE_KB="$(df -Pk "$APP_DIR" | awk 'NR==2 {print $4}')"
[[ "$AVAILABLE_KB" -gt 2097152 ]] || die "Less than 2 GB free disk space"

log "Creating recovery backup..."
mkdir -p "$RECOVERY_DIR"

cp -a "$UPLOADS_DIR" "$RECOVERY_DIR/uploads"
[[ -d "$RECOVERY_DIR/uploads" ]] || die "Uploads backup verification failed"

cp -a "$APP_DIR/node_modules" "$RECOVERY_DIR/node_modules"
cp -a "$APP_DIR/dist" "$RECOVERY_DIR/dist"

[[ -d "$RECOVERY_DIR/node_modules" ]] || die "node_modules backup verification failed"
[[ -d "$RECOVERY_DIR/dist" ]] || die "dist backup verification failed"

if [[ -f "$DB_FILE" ]]; then
  mkdir -p "${DATA_DIR}/backups"
  cp -p "$DB_FILE" "${DATA_DIR}/backups/kitchkraft_db.pre-deploy-${STAMP}.json"
  log "Production database backup created."
else
  log "WARNING: Production DB not found at $DB_FILE"
fi

log "Recovery backup completed: $RECOVERY_DIR"

log "Fetching latest code..."
git fetch --prune origin || die "Git fetch failed; production was not changed"
git rev-parse --verify "$TARGET_REF" >/dev/null 2>&1 || die "Target ref not found: $TARGET_REF"

log "Updating tracked code..."
git reset --hard "$TARGET_REF" || deploy_failed

NEW_SHA="$(git rev-parse HEAD)"
log "Deploying commit: $NEW_SHA"

mkdir -p "$UPLOADS_DIR"
cp -a "$RECOVERY_DIR/uploads/." "$UPLOADS_DIR/" || deploy_failed
log "Installing dependencies..."

"$BUN_BIN" install --frozen-lockfile || deploy_failed

log "Building production app..."
rm -rf -- "$APP_DIR/dist"
"$BUN_BIN" run build || deploy_failed

log "Reloading PM2..."
# Export every key from .env (using the same parser as above) so the reloaded process
# always receives the production secrets (SMTP_*, GEMINI_API_KEY, Razorpay keys...).
# `pm2 reload` alone only refreshes env if the process originally started with it.
while IFS= read -r env_line || [ -n "$env_line" ]; do
  env_key="${env_line%%=*}"
  case "$env_key" in
    ''|\#*) continue ;;
  esac
  env_key="${env_key#export }"; env_key="$(printf '%s' "$env_key" | tr -d '[:space:]')"
  case "$env_key" in
    ''|[0-9]*|*[!A-Za-z0-9_]*) continue ;;
  esac
  env_val="$(env_value "$env_key" || true)"
  export "$env_key=$env_val"
done < "$APP_DIR/.env"
if ! "$PM2_BIN" reload "$PM2_APP" --update-env; then
  log "pm2 reload failed — falling back to restart with .env loaded"
  "$PM2_BIN" restart "$PM2_APP" --update-env || deploy_failed
fi

log "Checking application health..."
health_check || deploy_failed

log "SUCCESS: Deployment completed."
log "Production commit: $NEW_SHA"
log "Health check: $HEALTH_URL"
log "Recovery backup retained: $RECOVERY_DIR"
