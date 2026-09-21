#!/usr/bin/env bash

set -Eeuo pipefail

TARGET="${1:?target is required}"
DEPLOY_SHA="${2:?deploy SHA is required}"
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"

case "$TARGET" in
  ai-gateway)
    # shellcheck disable=SC1091
    source "$PROJECT_DIR/deploy/targets/ai-gateway-prototype.env"
    expected_source=/opt/xiangyang-ai-gateway/source
    RUNTIME_MANIFEST=runtime.env
    ;;
  domestic-ai-gateway)
    # shellcheck disable=SC1091
    source "$PROJECT_DIR/deploy/targets/domestic-ai-gateway.env"
    expected_source=/data/xiangyang-source
    ;;
  *)
    echo "不支持的 AI 网关发布目标: $TARGET" >&2
    exit 2
    ;;
esac

if [[ "$PROJECT_DIR" != "$expected_source" ]]; then
  echo "AI 网关源码目录必须是 $expected_source" >&2
  exit 1
fi
if [[ ! "$RUNTIME_MANIFEST" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo 'AI 网关运行清单名称非法' >&2
  exit 2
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
  deploy/scripts/speech-probe-failure.mjs \
  | tar -x -C "$release_dir"

runtime_manifest_path="$release_dir/$RUNTIME_MANIFEST"
[[ -f "$runtime_manifest_path" ]] || {
  echo "发布版本缺少运行清单: $RUNTIME_MANIFEST" >&2
  exit 1
}
if [[ "$RUNTIME_MANIFEST" != runtime.env ]]; then
  install -m 600 "$runtime_manifest_path" "$release_dir/runtime.env"
fi

if [[ ! -f "$shared_env" ]] && [[ -f "$DEPLOY_PATH/current/.env" ]]; then
  cp -L "$DEPLOY_PATH/current/.env" "$shared_env"
  chmod 600 "$shared_env"
fi
if [[ ! -f "$shared_env" ]]; then
  echo "缺少网关密钥文件: $shared_env" >&2
  exit 1
fi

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
