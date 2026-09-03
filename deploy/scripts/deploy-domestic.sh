#!/usr/bin/env bash

set -Eeuo pipefail

DEPLOY_SHA="${1:?deploy SHA is required}"
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$PROJECT_DIR/deploy/targets/domestic-production.env"
export AI_LEARNING_ROUND_ENABLED="${AI_LEARNING_ROUND_ENABLED:-false}"

if [[ "$PROJECT_DIR" != /data/xiangyang-source ]]; then
  echo "国内服务器源码目录必须是 /data/xiangyang-source" >&2
  exit 1
fi

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
release_dir="$RELEASE_PATH/$DEPLOY_SHA"
backup_dir="$BACKUP_PATH/${timestamp}-pre-$DEPLOY_SHA"
backend_dir="$DEPLOY_PATH/backend"
frontend_dir="$DEPLOY_PATH/frontend"
public_frontend_dir="${PUBLIC_FRONTEND_DIR:-$frontend_dir}"
switched=0

backup_path() {
  local source="$1"
  local backup="$2"
  [[ -e "$source" ]] || return 0
  cp -a "$source" "$backup"
}

restore_path() {
  local backup="$1"
  local target="$2"
  [[ -e "$backup" ]] || return 0
  rm -rf "$target"
  cp -a "$backup" "$target"
}

rollback() {
  local exit_code=$?
  trap - ERR
  if (( switched == 1 )); then
    echo "发布失败，回滚应用文件: $backup_dir" >&2
    restore_path "$backup_dir/backend-dist" "$backend_dir/dist"
    restore_path "$backup_dir/backend-node_modules" "$backend_dir/node_modules"
    restore_path "$backup_dir/backend-prisma" "$backend_dir/prisma"
    restore_path "$backup_dir/frontend-dist" "$frontend_dir/dist"
    if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
      restore_path "$backup_dir/public-frontend-dist" "$public_frontend_dir/dist"
    fi
    restore_path "$backup_dir/backend-package.json" "$backend_dir/package.json"
    restore_path "$backup_dir/backend-package-lock.json" "$backend_dir/package-lock.json"
    pm2 restart "$BACKEND_PM2_NAME" --update-env || true
  fi
  exit "$exit_code"
}
trap rollback ERR

mkdir -p "$release_dir" "$backup_dir"
chmod 700 "$backup_dir"
git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" | tar -x -C "$release_dir"

mkdir -p "$backend_dir" "$frontend_dir"
mkdir -p "$public_frontend_dir"
if [[ ! -f "$backend_dir/.env" ]]; then
  env_backup="$({
    find "$BACKUP_PATH" -type f -name 'backend.env.before-*' -printf '%T@ %p\n' 2>/dev/null || true
  } | sort -nr | sed -n '1p' | cut -d' ' -f 2-)"
  if [[ -z "$env_backup" ]]; then
    echo "生产配置缺失，且没有可用恢复点: $backend_dir/.env" >&2
    exit 1
  fi
  install -m 600 "$env_backup" "$backend_dir/.env"
  echo "已从最近恢复点重建生产配置。"
fi
ln -sfn "$backend_dir/.env" "$release_dir/backend/.env"

(
  cd "$release_dir/backend"
  npm ci
  node "$PROJECT_DIR/deploy/scripts/ensure-document-version-cursor-secret.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-document-version-cursor-secret"
  node "$PROJECT_DIR/deploy/scripts/ensure-notification-cursor-secrets.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-notification-cursor-secrets"
  node "$PROJECT_DIR/deploy/scripts/ensure-learning-evidence-source-version-secret.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-learning-evidence-source-version-secret"
  node "$PROJECT_DIR/deploy/scripts/ensure-learning-asset-roots.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-learning-asset-roots" \
    "$DEPLOY_PATH/private-learning-assets" \
    "$backend_dir/uploads"
  node "$PROJECT_DIR/deploy/scripts/ensure-learning-round-release-flag.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-learning-round-release-flag" \
    "$AI_LEARNING_ROUND_ENABLED"
  node -e "require('dotenv').config(); const secret=process.env.DOCUMENT_VERSION_CURSOR_HMAC_SECRET; if (typeof secret !== 'string' || secret.length < 32) { console.error('DOCUMENT_VERSION_CURSOR_HMAC_SECRET 必须至少 32 字符'); process.exit(1) }"
  npx prisma generate
  npm run build
)
(
  cd "$release_dir/frontend"
  npm ci
  VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" npm run build
)

backup_path "$backend_dir/dist" "$backup_dir/backend-dist"
backup_path "$backend_dir/node_modules" "$backup_dir/backend-node_modules"
backup_path "$backend_dir/prisma" "$backup_dir/backend-prisma"
backup_path "$backend_dir/package.json" "$backup_dir/backend-package.json"
backup_path "$backend_dir/package-lock.json" "$backup_dir/backend-package-lock.json"
backup_path "$frontend_dir/dist" "$backup_dir/frontend-dist"
if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
  backup_path "$public_frontend_dir/dist" "$backup_dir/public-frontend-dist"
fi

(
  cd "$release_dir/backend"
  if ! pg_isready --host=127.0.0.1 --port=5432 >/dev/null 2>&1; then
    recovery_request="$PROJECT_DIR/deploy/requests/2026-09-01-restore-postgres.flag"
    recovery_marker=/data/xiangyang-postgres-recovery-20260901.done
    if [[ ! -f "$recovery_request" ]]; then
      echo "PostgreSQL 不可用，且没有已授权的数据库恢复请求" >&2
      exit 1
    fi
    if [[ -f "$recovery_marker" ]]; then
      echo "PostgreSQL 不可用，数据库恢复请求已执行过，拒绝重复恢复" >&2
      exit 1
    fi
    DOTENV_CONFIG_PATH="$backend_dir/.env" node -r dotenv/config \
      "$PROJECT_DIR/deploy/scripts/recover-domestic-postgres.cjs" \
      "$BACKUP_PATH" \
      /data/xiangyang-pg \
      /data/xiangyang-postgres-secret \
      "$recovery_marker"
  fi
  if [[ -z "${PG_BACKUP_DOCKER_CONTAINER:-}" ]] \
    && docker container inspect xiangyang-postgres-recovery-20260901 >/dev/null 2>&1; then
    export PG_BACKUP_DOCKER_CONTAINER=xiangyang-postgres-recovery-20260901
  fi
  npx ts-node scripts/backup-postgres.ts \
    --output="$backup_dir/database.dump"
  npx prisma migrate deploy
)

backfill_request="$PROJECT_DIR/deploy/requests/grade8-math-legacy-backfill.json"
if [[ -f "$backfill_request" ]]; then
  backfill_ref="$(node -e "const value=require(process.argv[1]); if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(value.requestRef) || !['dry-run','apply'].includes(value.mode)) process.exit(1); process.stdout.write(value.requestRef + '-' + value.mode)" "$backfill_request")"
  backfill_marker="$BACKUP_PATH/${backfill_ref}.done"
  if [[ ! -f "$backfill_marker" ]]; then
    (
      cd "$release_dir/backend"
      DOTENV_CONFIG_PATH="$backend_dir/.env" DOCUMENT_VERSIONING_CUTOVER_ENABLED="$([[ "$backfill_ref" == *-apply ]] && echo true || echo false)" \
        node -r dotenv/config -r ts-node/register scripts/grade8-math-legacy-backfill.ts \
          --request-file="$backfill_request" --workspace="$backup_dir/grade8-math-legacy-backfill" --backup-ref="backup:${timestamp}-pre-${DEPLOY_SHA}"
    )
    install -m 600 /dev/null "$backfill_marker"
  fi
fi

grade8_course_marker="$BACKUP_PATH/grade8-math-course-kb56-20260903.done"
if [[ -f "$backfill_request" && ! -f "$grade8_course_marker" ]]; then
  (
    cd "$release_dir/backend"
    DOTENV_CONFIG_PATH="$backend_dir/.env" \
      node -r dotenv/config -r ts-node/register scripts/ensure-grade8-math-course.ts \
        --request-file="$backfill_request"
  )
  install -m 600 /dev/null "$grade8_course_marker"
fi

(
  cd "$release_dir/backend"
  npm prune --omit=dev
)

smoke_port="${RELEASE_SMOKE_PORT:-3002}"
smoke_log="$release_dir/backend-startup-smoke.log"
if ss -ltn "sport = :$smoke_port" | grep -q LISTEN; then
  echo "发布启动验收端口已被占用: $smoke_port" >&2
  exit 1
fi
(
  cd "$release_dir/backend"
  APP_PORT="$smoke_port" PORT="$smoke_port" node dist/main.js >"$smoke_log" 2>&1 &
  smoke_pid=$!
  trap 'kill "$smoke_pid" 2>/dev/null || true; wait "$smoke_pid" 2>/dev/null || true' EXIT
  for attempt in {1..15}; do
    if curl --fail --silent --show-error "http://127.0.0.1:$smoke_port/api/health" >/dev/null; then
      exit 0
    fi
    sleep 1
  done
  cat "$smoke_log" >&2
  echo "新版本后端未能通过切换前启动验收" >&2
  exit 1
)

rm -rf "$backend_dir/dist.next" "$backend_dir/node_modules.next" "$backend_dir/prisma.next" "$frontend_dir/dist.next" "$public_frontend_dir/dist.next"
cp -a "$release_dir/backend/dist" "$backend_dir/dist.next"
cp -a "$release_dir/backend/node_modules" "$backend_dir/node_modules.next"
cp -a "$release_dir/backend/prisma" "$backend_dir/prisma.next"
cp -a "$release_dir/frontend/dist" "$frontend_dir/dist.next"
if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
  cp -a "$release_dir/frontend/dist" "$public_frontend_dir/dist.next"
fi

switched=1
rm -rf "$backend_dir/dist" "$backend_dir/node_modules" "$backend_dir/prisma" "$frontend_dir/dist"
mv "$backend_dir/dist.next" "$backend_dir/dist"
mv "$backend_dir/node_modules.next" "$backend_dir/node_modules"
mv "$backend_dir/prisma.next" "$backend_dir/prisma"
mv "$frontend_dir/dist.next" "$frontend_dir/dist"
if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
  rm -rf "$public_frontend_dir/dist"
  mv "$public_frontend_dir/dist.next" "$public_frontend_dir/dist"
fi
cp -a "$release_dir/backend/package.json" "$backend_dir/package.json"
cp -a "$release_dir/backend/package-lock.json" "$backend_dir/package-lock.json"

AI_LEARNING_ROUND_ENABLED="$AI_LEARNING_ROUND_ENABLED" pm2 restart "$BACKEND_PM2_NAME" --update-env
node "$PROJECT_DIR/deploy/scripts/assert-pm2-learning-round-flag.cjs" \
  "$BACKEND_PM2_NAME" \
  "$AI_LEARNING_ROUND_ENABLED"
pm2 save
health_ok=0
for attempt in {1..15}; do
  if curl --fail --silent --show-error \
    --header "Host: $HEALTH_HOST" \
    "$HEALTH_URL" >/dev/null; then
    health_ok=1
    break
  fi
  sleep 2
done
if [[ "$health_ok" -ne 1 ]]; then
  echo "健康检查未在 30 秒内通过" >&2
  false
fi

# The browser sends V1 messages through SSE first and then falls back to a
# normal POST. Health alone cannot catch a failure in that persisted chat path.
# Keep this after the public health check but before success is announced so a
# failed acceptance run uses the existing application-file rollback trap.
acceptance_base_url="${RELEASE_ACCEPTANCE_BASE_URL:-https://$HEALTH_HOST}"
(
  cd "$release_dir/backend"
  node scripts/run-ai-coach-release-smoke.js \
    --base-url "$acceptance_base_url" \
    --report "$backup_dir/ai-coach-release-smoke-report.json"
)

trap - ERR
echo "✅ 国内业务服务发布成功: $DEPLOY_SHA"
echo "备份与数据库恢复点: $backup_dir"
