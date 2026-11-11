#!/usr/bin/env bash

set -Eeuo pipefail

DEPLOY_SHA="${1:?deploy SHA is required}"
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$PROJECT_DIR/deploy/targets/domestic-production.env"
# shellcheck disable=SC1091
source "$PROJECT_DIR/deploy/scripts/release-retention.sh"
export RELEASE_RETENTION_COUNT="${RELEASE_RETENTION_COUNT:-3}"
export BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
export RELEASE_MIN_FREE_GB="${RELEASE_MIN_FREE_GB:-20}"

if [[ "$PROJECT_DIR" != /data/xiangyang-source ]]; then
  echo "国内服务器源码目录必须是 /data/xiangyang-source" >&2
  exit 1
fi

timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
release_dir="$RELEASE_PATH/$DEPLOY_SHA/frontend-$timestamp"
backup_dir="$BACKUP_PATH/${timestamp}-frontend-pre-$DEPLOY_SHA"
frontend_dir="$DEPLOY_PATH/frontend"
public_frontend_dir="${PUBLIC_FRONTEND_DIR:-$frontend_dir}"
switched=0
completed=0
had_frontend_dist=0
had_public_frontend_dist=0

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

# Vite's entry script can remain in a student's HTTP cache during a release.
# Keep its immutable hashed chunks while replacing index.html and the new build.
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

rollback() {
  local exit_code=$?
  trap - EXIT
  if (( exit_code != 0 && switched == 1 && completed == 0 )); then
    echo "前端发布失败，恢复静态文件: $backup_dir" >&2
    if (( had_frontend_dist == 1 )); then
      restore_path "$backup_dir/frontend-dist" "$frontend_dir/dist"
    else
      rm -rf "$frontend_dir/dist"
    fi
    if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
      if (( had_public_frontend_dist == 1 )); then
        restore_path "$backup_dir/public-frontend-dist" "$public_frontend_dir/dist"
      else
        rm -rf "$public_frontend_dir/dist"
      fi
    fi
  fi
  exit "$exit_code"
}
trap rollback EXIT
trap 'exit 1' HUP INT QUIT TERM

phase_started=$SECONDS
phase_mark() { printf '发布耗时 服务器/前端%s: %ss\n' "$1" "$((SECONDS - phase_started))"; phase_started=$SECONDS; }

release_retention_prepare_storage "$RELEASE_PATH" "$BACKUP_PATH" "$DEPLOY_PATH"
mkdir -p "$release_dir" "$backup_dir" "$frontend_dir" "$public_frontend_dir"
chmod 700 "$backup_dir"
phase_mark "空间准备"
if [[ -n "${XIANGYANG_RELEASE_ARTIFACT_FILE:-}" ]]; then
  mkdir "$release_dir/frontend"
  VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \
    node "$PROJECT_DIR/scripts/release-artifact.mjs" extract "$XIANGYANG_RELEASE_ARTIFACT_FILE" "$DEPLOY_SHA" domestic-frontend "$release_dir"
else
  # Frontend imports portable contracts and the shared diagram renderer by repository path.
  # Include these from the same commit without unrelated backend services.
  archive_file="$release_dir/.frontend-source.tar"
  git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" frontend backend/src/learning-core/learning-report/public/v1/learning-report.interface.ts backend/src/learning-core/public/v1/coach-agent-ui.ts backend/src/learning-core/coach-agent/diagram backend/src/student/photo-study/photo-agent-contract.ts backend/src/student/photo-study/photo-choice-options.ts > "$archive_file"
  tar -xf "$archive_file" -C "$release_dir"
  rm -f "$archive_file"
  (
    cd "$release_dir"
    VITE_AI_LEARNING_ROUND_SURFACE="${VITE_AI_LEARNING_ROUND_SURFACE:-false}" \
      node "$PROJECT_DIR/scripts/local-ci-build.mjs" frontend "$PROJECT_DIR/.runtime/release-build-cache" --install
  )
fi
test -f "$release_dir/frontend/dist/index.html"
phase_mark "验签解包或构建"

if [[ -e "$frontend_dir/dist" ]]; then
  had_frontend_dist=1
fi
backup_path "$frontend_dir/dist" "$backup_dir/frontend-dist"
if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
  if [[ -e "$public_frontend_dir/dist" ]]; then
    had_public_frontend_dist=1
  fi
  backup_path "$public_frontend_dir/dist" "$backup_dir/public-frontend-dist"
fi

phase_mark "备份"
stage_frontend_dist "$frontend_dir/dist" "$frontend_dir/dist.next"
if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
  stage_frontend_dist "$public_frontend_dir/dist" "$public_frontend_dir/dist.next"
fi

switched=1
rm -rf "$frontend_dir/dist"
mv "$frontend_dir/dist.next" "$frontend_dir/dist"
if [[ "$public_frontend_dir" != "$frontend_dir" ]]; then
  rm -rf "$public_frontend_dir/dist"
  mv "$public_frontend_dir/dist.next" "$public_frontend_dir/dist"
fi

phase_mark "暂存与切换"
static_base_url="${FRONTEND_ACCEPTANCE_BASE_URL:-https://$HEALTH_HOST}"
if [[ ! "$static_base_url" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
  echo "前端验收地址必须是不带路径的 HTTPS 基础地址" >&2
  exit 1
fi
asset_path="$(sed -n 's#.*src="\(/assets/[^"]*\.js\)".*#\1#p' "$release_dir/frontend/dist/index.html" | head -n 1)"
if [[ -z "$asset_path" ]]; then
  echo "前端构建产物缺少入口脚本" >&2
  exit 1
fi
curl --fail --silent --show-error --retry 3 "$static_base_url/" | grep -F "$asset_path" >/dev/null
curl --fail --silent --show-error --retry 3 "$static_base_url$asset_path" >/dev/null

phase_mark "线上静态验收"
completed=1
trap - EXIT
if ! release_retention_prune "$RELEASE_PATH" "$BACKUP_PATH"; then
  echo "发布已成功，但历史发布目录清理失败；请在下次发布前检查磁盘。" >&2
fi
phase_mark "历史清理"
echo "✅ 国内前端静态资源发布成功: $DEPLOY_SHA"
echo "前端静态文件恢复点: $backup_dir"
