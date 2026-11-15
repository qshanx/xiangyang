#!/usr/bin/env bash

set -Eeuo pipefail

DEPLOY_SHA="${1:?deploy SHA is required}"
phase_started=$SECONDS
phase_mark() { printf '发布耗时 服务器/%s: %ss\n' "$1" "$((SECONDS - phase_started))"; phase_started=$SECONDS; }

PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$PROJECT_DIR/deploy/targets/domestic-production.env"
# shellcheck disable=SC1091
source "$PROJECT_DIR/deploy/scripts/release-retention.sh"
export AI_LEARNING_ROUND_ENABLED="${AI_LEARNING_ROUND_ENABLED:-false}"
export RELEASE_RETENTION_COUNT="${RELEASE_RETENTION_COUNT:-3}"
export BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
export RELEASE_MIN_FREE_GB="${RELEASE_MIN_FREE_GB:-20}"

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
legacy_release_armed=0
backend_env_mutated=0
coach_gateway_mutated=0
coach_gateway_previous_release=''
rag_maintenance_marker="$DEPLOY_PATH/.rag-cutover-maintenance"
# Set before the ERR trap because the fixed triangle ingress can be reached
# only later in the release. The compensation uses no database or app code.
grade7_math_triangle_candidate_compensation_armed=0
grade7_math_triangle_candidate_marker_may_exist=0
grade7_math_triangle_candidate_backup=''
grade7_math_triangle_candidate_receipt=''
grade7_math_triangle_candidate_marker=''
grade7_math_triangle_candidate_source_root=''
grade7_math_recaps_candidate_compensation_armed=0
grade7_math_recaps_candidate_marker_may_exist=0
grade7_math_recaps_candidate_backup=''
grade7_math_recaps_candidate_receipt=''
grade7_math_recaps_candidate_marker=''
grade7_math_recaps_candidate_source_root=''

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

# Preserve immutable hashed Vite chunks for clients that still reference a
# previous entry script; the new index and current assets overwrite conflicts.
stage_frontend_dist() {
  local current="$1"
  local next="$2"
  rm -rf "$next"
  if [[ -d "$current" ]]; then
    cp -a "$current" "$next"
  else
    mkdir -p "$next"
  fi
  cp -a "$release_dir/frontend/dist/." "$next/"
}

verify_running_app() {
  health_started=$SECONDS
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

  printf '发布耗时 服务器/正式服务健康检查: %ss\n' "$((SECONDS - health_started))"
  # Health only proves that the API process is alive. Verify the public SPA and
  # its versioned entry asset as well, otherwise a partially switched frontend
  # would make the browser receive index.html for /assets/*.js.
  static_base_url="${FRONTEND_ACCEPTANCE_BASE_URL:-https://$HEALTH_HOST}"
  if [[ ! "$static_base_url" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
    echo "前端静态资源验收地址必须是不带路径的 HTTPS 基础地址" >&2
    false
  fi
  asset_path="$(sed -n 's#.*src="\(/assets/[^"]*\.js\)".*#\1#p' "$release_dir/frontend/dist/index.html" | head -n 1)"
  if [[ -z "$asset_path" ]]; then
    echo "前端构建产物缺少入口脚本" >&2
    false
  fi
  if ! curl --fail --silent --show-error --retry 3 "$static_base_url/" | grep -F "$asset_path" >/dev/null; then
    echo "前端静态资源验收失败：首页未引用当前入口脚本" >&2
    false
  fi
  if ! curl --fail --silent --show-error --retry 3 "$static_base_url$asset_path" >/dev/null; then
    echo "前端静态资源验收失败：入口脚本不可访问" >&2
    false
  fi
}

# The artifact branch exits before any maintenance/configuration path is armed.
release_application_only() (
  # EXIT runs after the function scope unwinds; the subshell owns this flag.
  changed=0
  trap - ERR
  restore_application_swap() {
    local rc=$?
    trap - EXIT
    if (( rc != 0 && changed == 1 )); then
      restore_path "$backup_dir/backend-dist" "$backend_dir/dist" || echo '后端应用回滚需人工处理。' >&2
      restore_path "$backup_dir/frontend-dist" "$frontend_dir/dist" || echo '前端应用回滚需人工处理。' >&2
      if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
        restore_path "$backup_dir/public-frontend-dist" "$public_frontend_dir/dist" || echo '公开前端应用回滚需人工处理。' >&2
      fi
      pm2 restart "$BACKEND_PM2_NAME" || echo '回滚后重启需人工处理。' >&2
    fi
    exit "$rc"
  }
  trap restore_application_swap EXIT
  if [[ -e "$rag_maintenance_marker" || ! -f "$backend_dir/.env" ||
        ! -d "$backend_dir/node_modules/@prisma/client" || ! -d "$backend_dir/dist" ||
        ! -d "$frontend_dir/dist" || ! -d "$public_frontend_dir/dist" ||
        -L "$backend_dir/dist" || -L "$frontend_dir/dist" || -L "$public_frontend_dir/dist" ]] ||
      ! pg_isready --host=127.0.0.1 --port=5432 >/dev/null 2>&1; then
    echo "仅替换应用要求现有运行环境和 PostgreSQL 已就绪；未开始切换应用。" >&2
    return 1
  fi
  if [[ -e "$backup_dir/backend-dist" || -e "$backup_dir/frontend-dist" || -e "$backup_dir/public-frontend-dist" ]]; then
    echo "本次应用备份路径已存在；未开始切换应用。" >&2
    return 1
  fi
  echo "仅替换应用：跳过本次数据库迁移、种子和配套入库。"
  echo "跳过切换前重复启动，直接替换产物后做正式健康检查。"
  backup_path "$backend_dir/dist" "$backup_dir/backend-dist"
  backup_path "$frontend_dir/dist" "$backup_dir/frontend-dist"
  rm -rf "$backend_dir/dist.next"
  cp -a "$release_dir/backend/dist" "$backend_dir/dist.next"
  stage_frontend_dist "$frontend_dir/dist" "$frontend_dir/dist.next"
  if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
    backup_path "$public_frontend_dir/dist" "$backup_dir/public-frontend-dist"
    stage_frontend_dist "$public_frontend_dir/dist" "$public_frontend_dir/dist.next"
  fi

  changed=1
  rm -rf "$backend_dir/dist" "$frontend_dir/dist"
  mv "$backend_dir/dist.next" "$backend_dir/dist"
  mv "$frontend_dir/dist.next" "$frontend_dir/dist"
  if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
    rm -rf "$public_frontend_dir/dist"
    mv "$public_frontend_dir/dist.next" "$public_frontend_dir/dist"
  fi
  pm2 restart "$BACKEND_PM2_NAME"
  verify_running_app
)

rollback_grade7_math_triangle_candidate() {
  if (( grade7_math_triangle_candidate_compensation_armed != 1 )); then
    return 0
  fi
  if [[ -z "$grade7_math_triangle_candidate_backup" || -z "$grade7_math_triangle_candidate_receipt" || -z "$grade7_math_triangle_candidate_source_root" ]]; then
    echo "七上数学 1-1 私有候选回滚缺少本次来源、回执或备份，需人工处理。" >&2
    return 0
  fi
  # The importer can fail before either write becomes durable. Do not pass an
  # absent or symlinked artifact to CJS; once both regular files exist, its
  # hash-bound recovery owns every candidate state it may compensate.
  if [[ ! -f "$grade7_math_triangle_candidate_backup" || -L "$grade7_math_triangle_candidate_backup" || ! -f "$grade7_math_triangle_candidate_receipt" || -L "$grade7_math_triangle_candidate_receipt" ]]; then
    return 0
  fi
  local report="$backup_dir/grade7-upper-math-1-1-triangle-review-candidate.rollback.json"
  if node "$release_dir/deploy/scripts/grade7-math-triangle-review-rollback.cjs" \
    --source-root "$grade7_math_triangle_candidate_source_root" \
    --backup "$grade7_math_triangle_candidate_backup" \
    --receipt "$grade7_math_triangle_candidate_receipt" \
    > "$report"; then
    if (( grade7_math_triangle_candidate_marker_may_exist == 1 )); then
      if ! rm -f -- "$grade7_math_triangle_candidate_marker"; then
        echo "七上数学 1-1 私有候选已回滚，但本次 marker 删除失败：$grade7_math_triangle_candidate_marker" >&2
      fi
    fi
  else
    echo "七上数学 1-1 私有候选回滚冲突，保留 marker 并需人工处理：$report" >&2
  fi
}

rollback_grade7_math_recaps_candidate() {
  if (( grade7_math_recaps_candidate_compensation_armed != 1 )); then
    return 0
  fi
  if [[ -z "$grade7_math_recaps_candidate_backup" || -z "$grade7_math_recaps_candidate_receipt" || -z "$grade7_math_recaps_candidate_marker" || -z "$grade7_math_recaps_candidate_source_root" ]]; then
    echo "七上数学回顾与思考私有候选回滚缺少本次回执或备份，需人工处理。" >&2
    return 0
  fi
  # The importer can exit from post-commit resource teardown. Do not invoke
  # recovery for an import that has not durably created both artifacts; once
  # they are ordinary files, the CJS validator owns their receipt-bound state.
  if [[ ! -f "$grade7_math_recaps_candidate_backup" || -L "$grade7_math_recaps_candidate_backup" || ! -f "$grade7_math_recaps_candidate_receipt" || -L "$grade7_math_recaps_candidate_receipt" ]]; then
    return 0
  fi
  local report="$backup_dir/grade7-upper-math-recaps-review-candidate.rollback.json"
  if node "$release_dir/deploy/scripts/grade7-math-recaps-review-rollback.cjs" \
    --source-root "$grade7_math_recaps_candidate_source_root" \
    --backup "$grade7_math_recaps_candidate_backup" \
    --receipt "$grade7_math_recaps_candidate_receipt" \
    > "$report"; then
    if (( grade7_math_recaps_candidate_marker_may_exist == 1 )); then
      if ! rm -f -- "$grade7_math_recaps_candidate_marker"; then
        echo "七上数学回顾与思考候选已回滚，但本次 marker 删除失败：$grade7_math_recaps_candidate_marker" >&2
      fi
    fi
  else
    echo "七上数学回顾与思考候选回滚冲突，保留 marker 并需人工处理：$report" >&2
  fi
}

rollback() {
  local exit_code=$?
  trap - ERR EXIT
  (( exit_code != 0 )) || return 0
  (( ${legacy_release_armed:-1} == 1 )) || exit "$exit_code"
  rollback_grade7_math_recaps_candidate
  rollback_grade7_math_triangle_candidate
  if [[ -f "$rag_maintenance_marker" ]]; then
    echo "RAG 切换维护中：禁止回退旧应用，保持停服并向前修复。恢复点: $backup_dir" >&2
    pm2 stop "$BACKEND_PM2_NAME" || true
    exit "$exit_code"
  fi
  OCR_RELEASE_ENTRY=domestic node "$release_dir/deploy/scripts/deploy-ocr.cjs" rollback "$release_dir" "$backup_dir" || echo "OCR rollback requires operator attention" >&2
  if (( backend_env_mutated == 1 )); then
    restore_path "$backup_dir/backend.env" "$backend_dir/.env"
  fi
  if (( coach_gateway_mutated == 1 )); then
    restore_path "$backup_dir/domestic-gateway.env" "$domestic_gateway_env"
    if [[ -n "$coach_gateway_previous_release" ]]; then
      (
        source "$PROJECT_DIR/deploy/targets/domestic-ai-gateway.env"
        source "$PROJECT_DIR/deploy/scripts/ai-gateway-release-lib.sh"
        shared_env="$domestic_gateway_env"
        ln -sfn "$coach_gateway_previous_release" "$DEPLOY_PATH/current.next" &&
        mv -Tf "$DEPLOY_PATH/current.next" "$DEPLOY_PATH/current" &&
        start_gateway "$coach_gateway_previous_release" &&
        verify_gateway "$coach_gateway_previous_release"
      ) || echo '国内教练网关回滚需管理员处理。' >&2
    fi
  fi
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
trap rollback ERR EXIT

verify_legacy_ingress() {
  node "$PROJECT_DIR/deploy/scripts/verify-grade7-math-review-ingress.cjs"
}
if [[ -z "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
  verify_legacy_ingress
  release_retention_prepare_storage "$RELEASE_PATH" "$BACKUP_PATH" "$DEPLOY_PATH"
else
  release_retention_assert_free_space "$DEPLOY_PATH"
fi
mkdir -p "$release_dir" "$backup_dir"
chmod 700 "$backup_dir"
git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" | tar -x -C "$release_dir"
artifact_mode=standard
app_swap_only=0
if [[ -n "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
  # Repeated releases keep the SHA directory required by OCR/Pi. Clear only
  # generated output in this owned source archive, never the running app.
  rm -rf "$release_dir/backend/dist" "$release_dir/frontend/dist"
  artifact_mode="$(VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \
    node "$PROJECT_DIR/scripts/release-artifact.mjs" extract "$XIANGYANG_RELEASE_ARTIFACT_FILE" "$DEPLOY_SHA" domestic "$release_dir" --print-mode)"
  case "$artifact_mode" in standard|app-only) ;; *) echo "未知构建包发布模式" >&2; exit 1;; esac
  echo "使用已验签的本地构建产物：domestic ${DEPLOY_SHA}；服务器跳过编译"
fi
phase_mark "归档及产物校验"
if [[ -n "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
  same_tree() { [[ -e "$1" && -e "$2" ]] && diff -qr "$1" "$2" >/dev/null; }
  if same_tree "$release_dir/backend/package.json" "$backend_dir/package.json" &&
     same_tree "$release_dir/backend/package-lock.json" "$backend_dir/package-lock.json" &&
     same_tree "$release_dir/backend/prisma/schema.prisma" "$backend_dir/prisma/schema.prisma" &&
     same_tree "$release_dir/backend/prisma/migrations" "$backend_dir/prisma/migrations"; then
    app_swap_only=1
  fi
fi
if [[ "$artifact_mode" == app-only && "$app_swap_only" -ne 1 ]]; then
  echo "仅替换应用要求已部署的依赖锁和 Prisma 与候选一致；拒绝回退到常规发布。" >&2
  exit 1
fi
if (( app_swap_only == 1 )); then
  release_application_only
  echo "✅ 国内业务服务仅替换应用成功: $DEPLOY_SHA"
  echo "应用回滚文件与发布记录: $backup_dir"
  exit 0
fi
# A standard artifact that requires the normal release must pass all legacy checks.
if [[ -n "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
  verify_legacy_ingress
  release_retention_prepare_storage "$RELEASE_PATH" "$BACKUP_PATH" "$DEPLOY_PATH"
fi
legacy_release_armed=1
bash "$PROJECT_DIR/deploy/scripts/ensure-pdf-runtime.sh"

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

# The domestic business service sees only the Gateway's local address and its
# access secret. DashScope credentials stay in the Gateway-owned restricted
# file, so neither PM2 nor the business release needs provider credentials.
domestic_gateway_env=/data/xiangyang-ai-gateway/shared/.env
domestic_gateway_env=/data/xiangyang-ai-gateway/shared/.env
backup_path "$backend_dir/.env" "$backup_dir/backend.env"
backup_path "$domestic_gateway_env" "$backup_dir/domestic-gateway.env"
coach_gateway_previous_release="$(readlink -f /data/xiangyang-ai-gateway/current || true)"
backend_env_mutated=1
coach_gateway_mutated=1
node "$PROJECT_DIR/deploy/scripts/ensure-domestic-ai-gateway-env.cjs" "$domestic_gateway_env"
node "$PROJECT_DIR/deploy/scripts/configure-domestic-coach-agent.cjs" "$domestic_gateway_env" "$backend_dir"
backend_env_mutated=1
# The optional voice configuration reads a JSON payload only when one is supplied.
# A non-interactive release SSH session otherwise keeps stdin open forever.
node "$PROJECT_DIR/deploy/scripts/configure-domestic-voice.cjs" "$domestic_gateway_env" "$backend_dir/.env" </dev/null
bash "$PROJECT_DIR/deploy/scripts/deploy-target.sh" domestic-ai-gateway "$DEPLOY_SHA"
backend_env_mutated=1
node "$PROJECT_DIR/deploy/scripts/sync-domestic-ai-gateway-backend-env.cjs" \
  "$domestic_gateway_env" "$backend_dir/.env"

ln -sfn "$backend_dir/.env" "$release_dir/backend/.env"

# New OCR capability is proven before the backend reads its endpoint on restart.
# The previous OCR stays live; rollback restores its URL and removes only our candidate.
OCR_RELEASE_ENTRY=domestic node "$release_dir/deploy/scripts/deploy-ocr.cjs" start "$release_dir" "$backup_dir"
phase_mark "网关和 OCR 准备"

(
  cd "$release_dir/backend"
  deps_cache="$PROJECT_DIR/.runtime/release-deps-cache"
  if node "$PROJECT_DIR/deploy/scripts/release-deps-cache.cjs" restore "$deps_cache"; then
    echo "复用服务器锁定依赖缓存"
  else
    echo "服务器依赖缓存未命中，执行 npm ci"
    npm ci --prefer-offline --no-audit --no-fund
    if ! node "$PROJECT_DIR/deploy/scripts/release-deps-cache.cjs" save "$deps_cache"; then
      echo "服务器依赖缓存写入失败；本次使用已安装依赖继续。" >&2
    fi
  fi
  node "$PROJECT_DIR/deploy/scripts/ensure-document-version-cursor-secret.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-document-version-cursor-secret"
  node "$PROJECT_DIR/deploy/scripts/ensure-notification-cursor-secrets.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-notification-cursor-secrets"
  node "$PROJECT_DIR/deploy/scripts/ensure-learning-evidence-source-version-secret.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-learning-evidence-source-version-secret"
  node "$PROJECT_DIR/deploy/scripts/ensure-learner-course-browse-cursor-secret.cjs" \
    "$backend_dir/.env" \
    "$backup_dir/backend.env.before-learner-course-browse-cursor-secret"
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
  if [[ -z "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
    (cd "$release_dir" && node "$PROJECT_DIR/scripts/local-ci-build.mjs" backend "$PROJECT_DIR/.runtime/release-build-cache")
  fi
)
if [[ -z "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
  (
    cd "$release_dir"
    VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \
      node "$PROJECT_DIR/scripts/local-ci-build.mjs" frontend "$PROJECT_DIR/.runtime/release-build-cache" --install
  )
fi
phase_mark "依赖安装及客户端生成"

# Same-filesystem renames preserve independent old app trees without copying them.
# Across filesystems retain the original copy-based rollback path.
defer_app_backups=1
stat_device() { stat -c '%d' "$1" 2>/dev/null || stat -f '%d' "$1"; }
backup_device=$(stat_device "$backup_dir")
for app_tree in "$backend_dir/dist" "$backend_dir/node_modules" "$backend_dir/prisma" "$frontend_dir/dist" "$public_frontend_dir/dist"; do
  if [[ -e "$app_tree" ]] && { [[ -L "$app_tree" ]] || [[ "$(stat_device "$app_tree")" != "$backup_device" ]]; }; then
    defer_app_backups=0
    break
  fi
done
if (( defer_app_backups == 0 )); then
  backup_path "$backend_dir/dist" "$backup_dir/backend-dist"
  backup_path "$backend_dir/node_modules" "$backup_dir/backend-node_modules"
  backup_path "$backend_dir/prisma" "$backup_dir/backend-prisma"
  backup_path "$frontend_dir/dist" "$backup_dir/frontend-dist"
  if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
    backup_path "$public_frontend_dir/dist" "$backup_dir/public-frontend-dist"
  fi
fi
backup_path "$backend_dir/package.json" "$backup_dir/backend-package.json"
backup_path "$backend_dir/package-lock.json" "$backup_dir/backend-package-lock.json"
phase_mark "应用文件备份"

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
  # Database backups are managed on a separate schedule, not on each release.
  # Special one-off operations below still refuse to run without their required backup.
  phase_mark "数据库准备（定时备份独立管理）"
  node -r dotenv/config "$PROJECT_DIR/deploy/scripts/recover-vocabulary-version-migration.cjs"
  node "$PROJECT_DIR/deploy/scripts/apply-rag-cutover.cjs" \
    "$release_dir/backend" "$backup_dir/database.dump" \
    "$rag_maintenance_marker" "$BACKEND_PM2_NAME"
  npx prisma migrate deploy
  cleanup_marker=/data/xiangyang-release-test-accounts-20260920.done
  if [[ ! -f "$cleanup_marker" ]]; then
    node -r dotenv/config scripts/cleanup-release-test-accounts.cjs \
      "$backup_dir/database.dump" "$backup_dir/release-test-account-cleanup.json"
    install -m 600 /dev/null "$cleanup_marker"
  fi
  VOCABULARY_AUDIO_TARGET_ROOT="$backend_dir/uploads/vocabulary/catalog-v1" npm run seed:vocabulary:catalog
  vocabulary_content_request="$PROJECT_DIR/deploy/requests/vocabulary-grade7-study-content-v1.json"
  vocabulary_content_receipt="$DEPLOY_PATH/.vocabulary-grade7-study-content-v1.applied.json"
  if [[ -f "$vocabulary_content_request" && ! -f "$vocabulary_content_receipt" ]]; then
    node - "$vocabulary_content_request" <<'NODE'
const request = require(process.argv[2]);
if (request.schemaVersion !== 1 || request.requestRef !== 'vocabulary-grade7-study-content-v1' || request.grade !== '七年级' || request.edition !== '鲁教版（五四学制）' || request.volume !== '上册' || request.expectedPublishedWords !== 344 || request.generationBatch !== 'grade7-lujiao-top-v1') throw new Error('Invalid vocabulary study-content release request');
NODE
    npx ts-node --project prisma/tsconfig.json prisma/publish-vocabulary-study-content.ts \
      > "$backup_dir/vocabulary-grade7-study-content-preview.json"
    npx ts-node --project prisma/tsconfig.json prisma/publish-vocabulary-study-content.ts --apply \
      > "$backup_dir/vocabulary-grade7-study-content-applied.json"
    node - "$backup_dir/vocabulary-grade7-study-content-applied.json" <<'NODE'
const receipt = require(process.argv[2]);
if (receipt.batch !== 'grade7-lujiao-top-v1' || receipt.total !== 344 || receipt.publishedCount + receipt.alreadyPublished !== 344) throw new Error('Vocabulary study-content publication receipt mismatch');
NODE
    install -m 600 "$backup_dir/vocabulary-grade7-study-content-applied.json" "$vocabulary_content_receipt"
    echo "✅ 七年级上册 344 词四选一与逐层提示已发布；预览和批次回执保存在发布备份目录。"
  fi
  # #650: explicitly requested admin-only demo; never reseed real learner state.
  vocabulary_demo_request="$PROJECT_DIR/deploy/requests/vocabulary-admin-demo-v1.json"
  vocabulary_demo_receipt="$DEPLOY_PATH/.vocabulary-admin-demo-v1.applied.json"
  if [[ -f "$vocabulary_demo_request" && ! -f "$vocabulary_demo_receipt" ]]; then
    node - "$vocabulary_demo_request" <<'NODE'
const request = require(process.argv[2]);
if (request.schemaVersion !== 1 || request.requestRef !== 'vocabulary-admin-demo-v1' || request.ownerUsername !== 'admin' || request.grade !== '七年级' || request.edition !== '鲁教版（五四学制）' || request.volume !== '上册' || request.expectedPublishedWords !== 344 || request.source !== 'demo') throw new Error('Invalid vocabulary demonstration release request');
NODE
    npx ts-node --project prisma/tsconfig.json prisma/seed-vocabulary-admin-demo.ts --dry-run > "$backup_dir/vocabulary-admin-demo-preview.json"
    npx ts-node --project prisma/tsconfig.json prisma/seed-vocabulary-admin-demo.ts --apply > "$backup_dir/vocabulary-admin-demo-applied.json"
    install -m 600 "$backup_dir/vocabulary-admin-demo-applied.json" "$vocabulary_demo_receipt"
    echo "admin 专属词汇演示已写入；预览和批次回执保存在发布备份目录。"
  fi
)

# 八年级上册数学是线上格式参照：发布流程不得再自动对其执行历史 RAG 建课写入。
# 学生端课程卡由显式教材建课入口生成，参照教材保持只读。

# 八上英语只发布到管理员的候选复核空间。原书、版本化目录、课时 binding 和
# 正文候选必须同批到齐；候选知识库和课程均保持非学生可见，不能由本钩子代写人工通过。
grade8_upper_english_candidate_root=/home/xiangyang-deploy/.xiangyang-textbook-ingress/20261002-grade8-upper-english-candidate
grade8_upper_english_candidate_marker=/data/xiangyang-grade8-upper-english-candidate-review-v1.done
if [[ -f "$grade8_upper_english_candidate_root/source.pdf" \
  && -f "$grade8_upper_english_candidate_root/manifest.pending.json" \
  && ! -f "$grade8_upper_english_candidate_marker" ]]; then
  grade8_upper_english_candidate_report="$backup_dir/grade8-upper-english-candidate-review.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/import-grade8-upper-english-review-candidate.ts --apply \
      --source "$grade8_upper_english_candidate_root/source.pdf" \
      --manifest "$grade8_upper_english_candidate_root/manifest.pending.json" \
      > "$grade8_upper_english_candidate_report"
  )
  install -m 600 /dev/null "$grade8_upper_english_candidate_marker"
  echo "✅ 八年级上册英语候选复核入库完成，报告: $grade8_upper_english_candidate_report"
fi

# One fixed, private 1-1 sample only. The release never receives arbitrary
# source paths: the importer verifies this exact three-file package, rebinds
# production identities itself, and only writes a pending teacher candidate.
# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_BEGIN
grade7_math_triangle_candidate_root=/home/xiangyang-deploy/.xiangyang-textbook-ingress/20261006-grade7-upper-math-1-1-triangle-review-candidate-v1
grade7_math_triangle_candidate_marker=/data/xiangyang-grade7-upper-math-1-1-triangle-review-candidate-v1.applied.json
grade7_math_triangle_validate_receipt() {
  node - "$1" <<'NODE'
const fs = require('node:fs');
const receiptPath = process.argv[2];
const stat = fs.lstatSync(receiptPath);
if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > 64 * 1024) throw new Error('Grade 7 triangle receipt file is invalid');
const value = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
const expected = {
  packageRef: 'grade7-upper-math-1-1-triangle-review-candidate-v1',
  pdfSha256: '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea',
  manifestSha256: 'f6292a9131afe9c84ea77a278048607157c9768a6c67e8ca2066a7084494b29f',
};
const pdfRef = `sha256/${expected.pdfSha256.slice(0, 2)}/${expected.pdfSha256}`;
const manifestRef = `sha256/${expected.manifestSha256.slice(0, 2)}/${expected.manifestSha256}`;
const hash = /^[a-f0-9]{64}$/;
if (!value || value.action !== 'grade7_math_triangle_review_candidate_import' || value.packageRef !== expected.packageRef
  || value.applied !== true || value.databaseWrites !== 0 || !['applied', 'already_applied'].includes(value.candidateWrite)
  || !Number.isSafeInteger(value.target?.courseId) || value.target.courseId < 1 || !Number.isSafeInteger(value.target?.lessonId) || value.target.lessonId < 1
  || !Number.isSafeInteger(value.target?.knowledgeBaseId) || value.target.knowledgeBaseId < 1
  || typeof value.target?.contentDocumentVersionRef !== 'string' || !value.target.contentDocumentVersionRef
  || typeof value.target?.bindingDocumentVersionRef !== 'string' || !value.target.bindingDocumentVersionRef
  || typeof value.target?.bindingSectionVersionRef !== 'string' || !value.target.bindingSectionVersionRef
  || value.structure?.sectionCode !== '1-1' || value.structure?.title !== '认识三角形'
  || value.structure?.themes !== 5 || value.structure?.knowledgePoints !== 18 || value.structure?.questions !== 34
  || value.structure?.status !== 'pending_human_review'
  || value.source?.pdf?.sha256 !== expected.pdfSha256 || value.source?.pdf?.storageObjectRef !== pdfRef
  || value.source?.manifest?.sha256 !== expected.manifestSha256 || value.source?.manifest?.storageObjectRef !== manifestRef
  || !hash.test(value.backup?.appliedEnvelopeHash || '')
  || (value.backup?.previousEnvelopeHash !== null && !hash.test(value.backup?.previousEnvelopeHash || ''))) {
  throw new Error('Grade 7 triangle import receipt mismatch');
}
NODE
}
grade7_math_triangle_validate_existing_private_candidate() {
  node - "$1" "$2" <<'NODE'
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const [sourceRoot, receiptPath] = process.argv.slice(2);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const inside = (root, value) => {
  const relative = path.relative(root, value);
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
};
const directory = (value, code) => {
  const requested = path.resolve(value);
  const stat = fs.lstatSync(requested);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(code);
  const actual = fs.realpathSync(requested);
  const actualStat = fs.lstatSync(actual);
  if (!actualStat.isDirectory() || actualStat.isSymbolicLink()) throw new Error(code);
  return actual;
};
const file = (root, relative, code) => {
  const requested = path.resolve(root, relative);
  if (!inside(root, requested)) throw new Error(code);
  const stat = fs.lstatSync(requested);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1) throw new Error(code);
  if (!inside(root, fs.realpathSync(requested))) throw new Error(code);
  fs.accessSync(requested, fs.constants.R_OK);
  return requested;
};
const root = directory(sourceRoot, 'Grade 7 triangle private source root is invalid');
const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
const courseId = receipt.target?.courseId;
const lessonId = receipt.target?.lessonId;
if (!Number.isSafeInteger(courseId) || courseId < 1 || !Number.isSafeInteger(lessonId) || lessonId < 1) throw new Error('Grade 7 triangle receipt target is invalid');
const candidate = file(root, `teacher-structure-candidates/${courseId}/${lessonId}.json`, 'Grade 7 triangle private candidate is missing');
const raw = fs.readFileSync(candidate);
const envelope = JSON.parse(raw.toString('utf8'));
if (envelope?.schemaVersion !== 1 || envelope.courseId !== courseId || envelope.lessonId !== lessonId
  || envelope.payload?.status !== 'pending_human_review'
  || envelope.payloadHash !== hash(JSON.stringify(envelope.payload))
  || hash(raw) !== receipt.backup?.appliedEnvelopeHash) throw new Error('Grade 7 triangle private candidate does not match receipt');
for (const [ref, expectedHash, expectedSize] of [
  [receipt.source?.pdf?.storageObjectRef, receipt.source?.pdf?.sha256, receipt.source?.pdf?.sizeBytes],
  [receipt.source?.manifest?.storageObjectRef, receipt.source?.manifest?.sha256, receipt.source?.manifest?.sizeBytes],
]) {
  if (typeof ref !== 'string' || !/^sha256\/[a-f0-9]{2}\/[a-f0-9]{64}$/.test(ref)) throw new Error('Grade 7 triangle immutable source reference is invalid');
  if (typeof expectedHash !== 'string' || !/^[a-f0-9]{64}$/.test(expectedHash) || !Number.isSafeInteger(expectedSize) || expectedSize < 1) throw new Error('Grade 7 triangle immutable source receipt is invalid');
  const immutable = file(root, ref, 'Grade 7 triangle immutable source is missing');
  const raw = fs.readFileSync(immutable);
  if (raw.length !== expectedSize || hash(raw) !== expectedHash) throw new Error('Grade 7 triangle immutable source hash mismatch');
}
NODE
}
grade7_math_triangle_candidate_source_root="$(
  cd "$release_dir/backend"
  node - "$backend_dir/.env" <<'NODE'
const dotenv = require('dotenv');
const fs = require('node:fs');
const path = require('node:path');
const envPath = process.argv[2];
const envStat = fs.lstatSync(envPath);
if (!envStat.isFile() || envStat.isSymbolicLink()) throw new Error('Grade 7 triangle backend environment is invalid');
const loaded = dotenv.config({ path: envPath });
const configured = loaded.parsed?.DOCUMENT_VERSION_SOURCE_ROOT;
if (typeof configured !== 'string' || !configured || /[\r\n\0]/.test(configured) || !path.isAbsolute(configured)) throw new Error('Grade 7 triangle source root is not configured');
const requested = path.resolve(configured);
const stat = fs.lstatSync(requested);
if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Grade 7 triangle source root is invalid');
const actual = fs.realpathSync(requested);
const actualStat = fs.lstatSync(actual);
if (!actualStat.isDirectory() || actualStat.isSymbolicLink() || /[\r\n\0]/.test(actual)) throw new Error('Grade 7 triangle source root is invalid');
process.stdout.write(actual);
NODE
)"
if [[ -e "$grade7_math_triangle_candidate_marker" || -L "$grade7_math_triangle_candidate_marker" ]]; then
  grade7_math_triangle_validate_receipt "$grade7_math_triangle_candidate_marker"
  grade7_math_triangle_validate_existing_private_candidate "$grade7_math_triangle_candidate_source_root" "$grade7_math_triangle_candidate_marker"
elif [[ -d "$grade7_math_triangle_candidate_root" ]]; then
  node - "$grade7_math_triangle_candidate_root" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2];
const names = ['candidate.json', 'manifest.json', 'source.pdf'];
const rootStat = fs.lstatSync(root);
if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('Grade 7 triangle ingress root is invalid');
const actual = fs.readdirSync(root).sort();
if (actual.length !== names.length || actual.some((name, index) => name !== names[index])) throw new Error('Grade 7 triangle ingress must contain exactly candidate.json, manifest.json, source.pdf');
for (const name of names) {
  const stat = fs.lstatSync(path.join(root, name));
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Grade 7 triangle ingress file is invalid: ${name}`);
}
NODE
  grade7_math_triangle_candidate_backup="$backup_dir/grade7-upper-math-1-1-triangle-review-candidate.backup.json"
  grade7_math_triangle_candidate_receipt="$backup_dir/grade7-upper-math-1-1-triangle-review-candidate.receipt.json"
  grade7_math_triangle_candidate_report="$backup_dir/grade7-upper-math-1-1-triangle-review-candidate.run.json"
  # Arm before invoking the importer: a receipt-bound recovery may already
  # exist if its process dies after exposing the private sidecar.
  grade7_math_triangle_candidate_compensation_armed=1
  (
    cd "$release_dir/backend"
    DOCUMENT_VERSION_SOURCE_ROOT="$grade7_math_triangle_candidate_source_root" npx ts-node scripts/import-grade7-math-triangle-review-candidate.ts --apply \
      --backup "$grade7_math_triangle_candidate_backup" \
      --receipt "$grade7_math_triangle_candidate_receipt" \
      > "$grade7_math_triangle_candidate_report"
  )
  grade7_math_triangle_validate_receipt "$grade7_math_triangle_candidate_receipt"
  grade7_math_triangle_validate_receipt "$grade7_math_triangle_candidate_report"
  node - "$grade7_math_triangle_candidate_receipt" "$grade7_math_triangle_candidate_report" <<'NODE'
const fs = require('node:fs');
const [receiptPath, reportPath] = process.argv.slice(2);
const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
if (receipt.candidateWrite !== report.candidateWrite || receipt.target?.courseId !== report.target?.courseId || receipt.target?.lessonId !== report.target?.lessonId
  || receipt.target?.contentDocumentVersionRef !== report.target?.contentDocumentVersionRef
  || receipt.target?.bindingDocumentVersionRef !== report.target?.bindingDocumentVersionRef
  || receipt.target?.bindingSectionVersionRef !== report.target?.bindingSectionVersionRef) {
  throw new Error('Grade 7 triangle receipt/report disagreement');
}
NODE
  # install can copy the marker before a later mode-setting failure. Arm its
  # removal first so ERR compensation covers that partially completed copy.
  grade7_math_triangle_candidate_marker_may_exist=1
  install -m 600 "$grade7_math_triangle_candidate_receipt" "$grade7_math_triangle_candidate_marker"
  echo "✅ 七年级上册数学 1-1《认识三角形》已写入私有教师复核候选；备份、回执和运行报告: $backup_dir"
else
  echo "七上数学 1-1 私有候选既没有可校验回执，也没有固定完整 ingress：$grade7_math_triangle_candidate_root" >&2
  # Let the ERR trap retain the normal release rollback path.
  false
fi
# GRADE7_MATH_TRIANGLE_REVIEW_INGRESS_END

# A fixed, all-or-hidden batch for four teacher-only recap candidates. The
# importer accepts only recaps.json/source.pdf/manifest.json from this exact
# ingress and creates the private commit marker only after every sidecar and
# receipt exist. The deploy marker is a copy of that receipt, never a blank
# success sentinel.
# GRADE7_MATH_RECAPS_REVIEW_INGRESS_BEGIN
grade7_math_recaps_candidate_root=/home/xiangyang-deploy/.xiangyang-textbook-ingress/20261006-grade7-upper-math-recaps-review-candidate-v1
grade7_math_recaps_candidate_marker=/data/xiangyang-grade7-upper-math-recaps-review-candidate-v1.applied.json
grade7_math_recaps_candidate_source_root="$(
  cd "$release_dir/backend"
  node - "$backend_dir/.env" <<'NODE'
const dotenv = require('dotenv');
const fs = require('node:fs');
const path = require('node:path');
const envPath = process.argv[2];
const envStat = fs.lstatSync(envPath);
if (!envStat.isFile() || envStat.isSymbolicLink()) throw new Error('Grade 7 recaps backend environment is invalid');
const loaded = dotenv.config({ path: envPath });
const configured = loaded.parsed?.DOCUMENT_VERSION_SOURCE_ROOT;
if (typeof configured !== 'string' || !configured || /[\r\n\0]/.test(configured) || !path.isAbsolute(configured)) throw new Error('Grade 7 recaps source root is not configured');
const requested = path.resolve(configured);
const stat = fs.lstatSync(requested);
if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Grade 7 recaps source root is invalid');
const actual = fs.realpathSync(requested);
const actualStat = fs.lstatSync(actual);
if (!actualStat.isDirectory() || actualStat.isSymbolicLink() || /[\r\n\0]/.test(actual)) throw new Error('Grade 7 recaps source root is invalid');
process.stdout.write(actual);
NODE
)"
if [[ -e "$grade7_math_recaps_candidate_marker" || -L "$grade7_math_recaps_candidate_marker" ]]; then
  node "$release_dir/deploy/scripts/grade7-math-recaps-review-rollback.cjs" --validate \
    --source-root "$grade7_math_recaps_candidate_source_root" \
    --receipt "$grade7_math_recaps_candidate_marker"
elif [[ -d "$grade7_math_recaps_candidate_root" ]]; then
  node - "$grade7_math_recaps_candidate_root" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2];
const names = ['manifest.json', 'recaps.json', 'source.pdf'];
const rootStat = fs.lstatSync(root);
if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('Grade 7 recaps ingress root is invalid');
const actual = fs.readdirSync(root).sort();
if (actual.length !== names.length || actual.some((name, index) => name !== names[index])) throw new Error('Grade 7 recaps ingress must contain exactly manifest.json, recaps.json, source.pdf');
for (const name of names) {
  const file = path.join(root, name);
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Grade 7 recaps ingress file is invalid: ${name}`);
}
NODE
  grade7_math_recaps_candidate_backup="$backup_dir/grade7-upper-math-recaps-review-candidate.backup.json"
  grade7_math_recaps_candidate_receipt="$backup_dir/grade7-upper-math-recaps-review-candidate.receipt.json"
  grade7_math_recaps_candidate_report="$backup_dir/grade7-upper-math-recaps-review-candidate.run.json"
  # The importer can persist the candidate and then fail while releasing locks
  # or disconnecting. The rollback guard only acts after its regular,
  # receipt-bound backup and receipt exist, so this is also safe before writes.
  grade7_math_recaps_candidate_compensation_armed=1
  (
    cd "$release_dir/backend"
    DOCUMENT_VERSION_SOURCE_ROOT="$grade7_math_recaps_candidate_source_root" npx ts-node scripts/import-grade7-math-recaps-review-candidate.ts --apply \
      --backup "$grade7_math_recaps_candidate_backup" \
      --receipt "$grade7_math_recaps_candidate_receipt" \
      > "$grade7_math_recaps_candidate_report"
  )
  node "$release_dir/deploy/scripts/grade7-math-recaps-review-rollback.cjs" --validate \
    --source-root "$grade7_math_recaps_candidate_source_root" \
    --receipt "$grade7_math_recaps_candidate_receipt"
  node - "$grade7_math_recaps_candidate_receipt" "$grade7_math_recaps_candidate_report" <<'NODE'
const fs = require('node:fs');
const [receiptPath, reportPath] = process.argv.slice(2);
const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf8'));
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
if (JSON.stringify(receipt) !== JSON.stringify(report)) throw new Error('Grade 7 recaps receipt/report disagreement');
NODE
  # install can copy the marker before a later mode-setting failure. Arm its
  # removal first so ERR compensation covers that partially completed copy.
  grade7_math_recaps_candidate_marker_may_exist=1
  install -m 600 "$grade7_math_recaps_candidate_receipt" "$grade7_math_recaps_candidate_marker"
  echo "✅ 七年级上册数学四段《回顾与思考》已写入私有教师复核候选；备份、回执和运行报告: $backup_dir"
else
  echo "七上数学回顾与思考私有候选既没有可校验回执，也没有固定完整 ingress：$grade7_math_recaps_candidate_root" >&2
  # Let the ERR trap retain the normal release rollback path.
  false
fi
# GRADE7_MATH_RECAPS_REVIEW_INGRESS_END

# Seven-grade textbook sources are explicitly staged by the release operator.
# Keep volumes separate and only mark this batch done after parsing and vector
# integrity checks complete for every source. This does not scan arbitrary
# server folders or re-import duplicate “(1)” files.
grade7_ingress_root=/home/xiangyang-deploy/.xiangyang-textbook-ingress/20260918-seven-grade-md
grade7_ingress_marker=/data/xiangyang-grade7-textbook-ingest-20260918.done
grade7_course_marker=/data/xiangyang-grade7-textbook-courses-20260918.done
# v2 also moves same-title Markdown copies imported by the later full-corpus
# batch. Without it, the current student KB can quietly regain a second source
# after the initial PDF isolation has completed.
grade7_scope_marker=/data/xiangyang-grade7-textbook-source-isolation-v2-20260918.done
if [[ -d "$grade7_ingress_root" && ! -f "$grade7_ingress_marker" ]]; then
  grade7_ingress_report="$backup_dir/grade7-textbook-ingest-report.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/import-staged-grade7-textbooks.ts \
      --source-root "$grade7_ingress_root" \
      --storage-root "$backend_dir/uploads/textbook_ingress/20260918-grade7" \
      --report "$grade7_ingress_report"
  )
  install -m 600 /dev/null "$grade7_ingress_marker"
  echo "✅ 七年级教材入库完成，验收报告: $grade7_ingress_report"
fi

# Knowledge bases do not automatically become student-facing course cards.
# Publish only the ten explicitly staged books. When the source lacks a
# verified DocumentOutline, the publisher creates a clearly labelled textbook
# knowledge-base entry rather than inventing a chapter hierarchy. This keeps
# the student course usable while directory recovery continues separately.
if [[ -f "$grade7_ingress_marker" && ! -f "$grade7_course_marker" ]]; then
  grade7_course_report="$backup_dir/grade7-textbook-course-report.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/publish-staged-grade7-textbook-courses.ts \
      --report "$grade7_course_report"
  )
  install -m 600 /dev/null "$grade7_course_marker"
  echo "✅ 七年级教材课程卡发布完成，验收报告: $grade7_course_report"
fi

# The initial batch shared existing textbook knowledge bases with historical
# PDFs. Keep the staged source on the published KB and isolate only the older
# siblings before student acceptance, preventing same-title cross-book RAG.
if [[ -f "$grade7_ingress_marker" && ! -f "$grade7_scope_marker" ]]; then
  grade7_scope_report="$backup_dir/grade7-textbook-source-isolation-report.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/isolate-staged-grade7-textbook-sources.ts \
      --report "$grade7_scope_report"
  )
  install -m 600 /dev/null "$grade7_scope_marker"
  echo "✅ 七年级教材与历史同名资料已隔离，报告: $grade7_scope_report"
fi

# The first release of 七年级上册数学 previously exposed only an unstructured
# “教材导学” placeholder.  Replace that one legacy tree with the accepted
# chapter catalogue only after the normal database backup/migration phase.
# This does not create PDF bindings or import any other textbook.
grade7_upper_math_course_marker=/data/xiangyang-grade7-upper-math-course-v1.done
if [[ ! -f "$grade7_upper_math_course_marker" ]]; then
  grade7_upper_math_course_report="$backup_dir/grade7-upper-math-course-v1.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/bootstrap-grade7-upper-math-course.ts --apply \
      > "$grade7_upper_math_course_report"
  )
  node - "$grade7_upper_math_course_report" <<'NODE'
const fs = require('fs');
const receipt = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (receipt.action !== 'grade7_upper_math_course_bootstrap' || receipt.units !== 8 || receipt.lessons !== 24 || receipt.knowledgePoints !== 24) {
  throw new Error('七年级上册数学课程目录发布回执不匹配');
}
NODE
  install -m 600 /dev/null "$grade7_upper_math_course_marker"
  echo "✅ 七年级上册数学章节与知识点发布完成，验收报告: $grade7_upper_math_course_report"
fi

# The first catalogue-only release accidentally created its points on a
# different course from the ready, section-bound textbook course.  Reconcile
# the existing 35 bound lessons once, using only the immutable page text of
# their current ready version.  It never re-OCRs or manufactures an AI summary.
grade7_upper_math_review_marker=/data/xiangyang-grade7-upper-math-review-v1.done
if [[ ! -f "$grade7_upper_math_review_marker" ]]; then
  grade7_upper_math_review_report="$backup_dir/grade7-upper-math-review-v1.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/reconcile-grade7-upper-math-textbook-review.ts --apply \
      > "$grade7_upper_math_review_report"
  )
  node - "$grade7_upper_math_review_report" <<'NODE'
const fs = require('fs');
const receipt = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (receipt.action !== 'grade7_upper_math_review_reconciliation' || receipt.lessons !== 35 || receipt.knowledgePoints !== 35 || receipt.sourceCharacters < 90000) {
  throw new Error('七年级上册数学教材复核正文回执不匹配');
}
NODE
  install -m 600 /dev/null "$grade7_upper_math_review_marker"
  echo "✅ 七年级上册数学复核正文已按 35 个教材小节写入，验收报告: $grade7_upper_math_review_report"
fi

# 七年级上册英语已有 37 个受控小节绑定，但历史“教材导学”只留下一个
# 占位知识点。仅从该绑定所指向的 ready 版本页正文按小节页范围补齐，
# 不会重新 OCR、重切 RAG 或修改其他教材。
grade7_upper_english_review_marker=/data/xiangyang-grade7-upper-english-review-v1.done
if [[ ! -f "$grade7_upper_english_review_marker" ]]; then
  grade7_upper_english_review_report="$backup_dir/grade7-upper-english-review-v1.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/reconcile-grade7-upper-english-textbook-review.ts --apply \
      > "$grade7_upper_english_review_report"
  )
  node - "$grade7_upper_english_review_report" <<'NODE'
const fs = require('fs');
const receipt = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (receipt.action !== 'grade7_upper_english_review_reconciliation' || receipt.lessons !== 37 || receipt.knowledgePoints < 37 || receipt.sourceCharacters < 150000) {
  throw new Error('七年级上册英语教材复核正文回执不匹配');
}
NODE
  install -m 600 /dev/null "$grade7_upper_english_review_marker"
  echo "✅ 七年级上册英语复核正文已按 37 个教材小节写入，验收报告: $grade7_upper_english_review_report"
fi

# Markdown sources are copied by the release operator into a separately
# checksum-verified ingress folder.  This importer is deliberately marker
# gated: it is resumable by file hash, preserves source copies under uploads,
# and refuses to call the batch complete when parsing/vector checks fail.
markdown_corpus_ingress_root=/home/xiangyang-deploy/.xiangyang-textbook-ingress/20260918-all-md-v3-clean
markdown_corpus_marker=/data/xiangyang-all-md-rag-ingest-20260918.done
# v2 republishes existing cards with the explicit high-school 必修 / 选择性必修
# volume names. The source-RAG marker stays unchanged, so no textbook is
# re-imported or re-vectorized.
markdown_corpus_course_marker=/data/xiangyang-all-md-course-publish-20260918-v2.done
if [[ -d "$markdown_corpus_ingress_root/source" && ! -f "$markdown_corpus_marker" ]]; then
  markdown_corpus_report="$backend_dir/uploads/textbook_ingress/20260918-all-md-v3/import-report.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/import-staged-textbook-markdown-corpus.ts \
      --source-root "$markdown_corpus_ingress_root/source" \
      --storage-root "$backend_dir/uploads/textbook_ingress/20260918-all-md-v3" \
      --manifest "$markdown_corpus_ingress_root/source-sha256-relative.txt" \
      --report "$markdown_corpus_report"
  )
  install -m 600 /dev/null "$markdown_corpus_marker"
  echo "✅ Markdown 教材 RAG 入库完成，验收报告: $markdown_corpus_report"
fi

# The all-Markdown pipeline has already made the textbooks searchable.  Publish
# student-facing cards only for mapped textbook sources.  If an accepted
# DocumentOutline is unavailable, the card exposes a single 教材导学 RAG entry;
# it never fabricates a chapter hierarchy.
if [[ -f "$markdown_corpus_marker" && ! -f "$markdown_corpus_course_marker" ]]; then
  markdown_corpus_course_report="$backend_dir/uploads/textbook_ingress/20260918-all-md-v3/course-report.json"
  (
    cd "$release_dir/backend"
    npx ts-node scripts/publish-staged-markdown-textbook-courses.ts \
      --source-root "$markdown_corpus_ingress_root/source" \
      --storage-root "$backend_dir/uploads/textbook_ingress/20260918-all-md-v3" \
      --report "$markdown_corpus_course_report"
  )
  install -m 600 /dev/null "$markdown_corpus_course_marker"
  echo "✅ Markdown 教材学生课程卡发布完成，验收报告: $markdown_corpus_course_report"
fi

(
  cd "$release_dir/backend"
  npm prune --omit=dev --no-audit --no-fund
)

phase_mark "数据库处理和配套服务"

smoke_started=$SECONDS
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

printf '发布耗时 服务器/切换前启动验收: %ss\n' "$((SECONDS - smoke_started))"
staging_started=$SECONDS
rm -rf "$backend_dir/dist.next" "$backend_dir/node_modules.next" "$backend_dir/prisma.next"
cp -a "$release_dir/backend/dist" "$backend_dir/dist.next"
# The smoke process has exited; the staged release dependencies are no longer
# used by the release checkout. Rename on the same filesystem, copy otherwise.
if [[ "$(stat -c %d "$release_dir/backend")" == "$(stat -c %d "$backend_dir")" ]]; then
  mv "$release_dir/backend/node_modules" "$backend_dir/node_modules.next"
else
  cp -a "$release_dir/backend/node_modules" "$backend_dir/node_modules.next"
fi
cp -a "$release_dir/backend/prisma" "$backend_dir/prisma.next"
stage_frontend_dist "$frontend_dir/dist" "$frontend_dir/dist.next"
if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
  stage_frontend_dist "$public_frontend_dir/dist" "$public_frontend_dir/dist.next"
fi

printf '发布耗时 服务器/切换文件准备: %ss\n' "$((SECONDS - staging_started))"
swap_started=$SECONDS
switched=1
if (( defer_app_backups == 1 )); then
  move_previous_app() { [[ ! -e "$1" ]] || mv -- "$1" "$2"; }
  move_previous_app "$backend_dir/dist" "$backup_dir/backend-dist"
  move_previous_app "$backend_dir/node_modules" "$backup_dir/backend-node_modules"
  move_previous_app "$backend_dir/prisma" "$backup_dir/backend-prisma"
  move_previous_app "$frontend_dir/dist" "$backup_dir/frontend-dist"
  if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
    move_previous_app "$public_frontend_dir/dist" "$backup_dir/public-frontend-dist"
  fi
else
  rm -rf "$backend_dir/dist" "$backend_dir/node_modules" "$backend_dir/prisma" "$frontend_dir/dist"
fi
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
printf '发布耗时 服务器/应用切换与重启: %ss\n' "$((SECONDS - swap_started))"
phase_mark "启动验收和应用切换"
verify_running_app

# Production release checks are read-only; do not register acceptance users.

# A staged, hash-pinned V18 package is an explicit content update. The business
# version service owns the write; no general database/SSH permission is added.
(
  cd "$backend_dir"
  node dist/knowledge-admin/grade7-math-v18-release-import.cli.js \
    "$backup_dir/database.dump" "$(dirname "$(dirname "$grade7_math_triangle_candidate_root")")" \
    > "$backup_dir/grade7-math-v18-import.json"
  # Emit only the final machine receipt, never the private source content.
  tail -n 1 "$backup_dir/grade7-math-v18-import.json"
)

rm -f "$rag_maintenance_marker"
trap - ERR EXIT
# Retire the former Pi containers only after the new application is healthy.
# Keep its volumes and files intact so historical data is not deleted.
pi_runtime=/data/xiangyang-pi-report
if [[ -s "$pi_runtime/image-id" && -f "$pi_runtime/compose.yml" ]]; then
  if ! PI_REPORT_PROJECT=xiangyang-pi-production PI_REPORT_VOLUME_PREFIX=xiangyang_pi_production \
    PI_REPORT_DEPLOYMENT=pi-report-production PI_REPORT_IMAGE="$(cat "$pi_runtime/image-id")" \
    docker compose -f "$pi_runtime/compose.yml" stop service launcher; then
    echo "应用已发布，但旧 Pi 容器停止失败，需要人工处理。" >&2
  fi
fi
if ! release_retention_prune "$RELEASE_PATH" "$BACKUP_PATH"; then
  echo "发布已成功，但历史发布目录清理失败；请在下次发布前检查磁盘。" >&2
fi
echo "✅ 国内业务服务发布成功: $DEPLOY_SHA"
phase_mark "最终验收"
echo "应用回滚文件与发布记录: $backup_dir"
