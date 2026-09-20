#!/usr/bin/env bash

set -Eeuo pipefail

DEPLOY_SHA="${1:?deploy SHA is required}"
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$PROJECT_DIR/deploy/targets/ai-gateway-prototype.env"

if [[ "$PROJECT_DIR" != /opt/xiangyang-ai-gateway/source ]]; then
  echo "AI 网关源码目录必须是 /opt/xiangyang-ai-gateway/source" >&2
  exit 1
fi

release_dir="$RELEASE_PATH/$DEPLOY_SHA"
shared_env="$DEPLOY_PATH/shared/.env"
previous_release=""
switched=0

source "$PROJECT_DIR/deploy/scripts/ai-gateway-release-lib.sh"
trap rollback ERR

mkdir -p "$release_dir" "$DEPLOY_PATH/shared"
command -v docker >/dev/null || {
  echo "缺少 Docker，无法发布 AI 网关" >&2
  exit 1
}
docker compose version >/dev/null || {
  echo "缺少 Docker Compose，无法发布 AI 网关" >&2
  exit 1
}
git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" prototypes/ai-gateway-prototype \
  | tar -x --strip-components=2 -C "$release_dir"
git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" \
  deploy/templates/ai-gateway-docker-compose.yml \
  deploy/scripts/read-ai-gateway-env.mjs \
  deploy/scripts/verify-ai-gateway-model.sh \
  | tar -x -C "$release_dir"

if [[ ! -f "$shared_env" ]] && [[ -f "$DEPLOY_PATH/current/.env" ]]; then
  cp -L "$DEPLOY_PATH/current/.env" "$shared_env"
  chmod 600 "$shared_env"
fi
if [[ ! -f "$shared_env" ]]; then
  echo "缺少网关密钥文件: $shared_env" >&2
  exit 1
fi
[[ -f "$release_dir/runtime.env" ]] || {
  echo "发布版本缺少 runtime.env" >&2
  exit 1
}

if [[ -L "$DEPLOY_PATH/current" ]]; then
  previous_release="$(readlink -f "$DEPLOY_PATH/current")"
  prepare_legacy_rollback_manifest "$previous_release"
fi
ln -sfn "$release_dir" "$DEPLOY_PATH/current.next"
mv -Tf "$DEPLOY_PATH/current.next" "$DEPLOY_PATH/current"
switched=1

start_gateway "$DEPLOY_PATH/current"
verify_gateway "$DEPLOY_PATH/current"

trap - ERR
echo "✅ AI 网关发布成功: $DEPLOY_SHA"
