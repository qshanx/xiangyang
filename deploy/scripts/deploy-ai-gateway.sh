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
compose_file="$PROJECT_DIR/deploy/templates/ai-gateway-docker-compose.yml"
previous_release=""
switched=0
compose_profile=()

read_shared_env_value() {
  local name="$1"
  sed -n -E "s/^[[:space:]]*${name}[[:space:]]*=[[:space:]]*([^#[:space:]]+).*/\\1/p" "$shared_env" | tail -n 1
}

start_gateway() {
  local cwd="$1"
  local release_sha
  release_sha="$(basename "$cwd")"
  AI_GATEWAY_RELEASE_DIR="$cwd" \
  AI_GATEWAY_SHARED_ENV="$shared_env" \
  AI_GATEWAY_IMAGE_TAG="$release_sha" \
  AI_GATEWAY_PORT="$APP_PORT" \
    docker compose \
      "${compose_profile[@]}" \
      --project-name "$COMPOSE_PROJECT_NAME" \
      --file "$compose_file" \
      up --detach --build --remove-orphans
}

rollback() {
  local exit_code=$?
  trap - ERR
  if (( switched == 1 )) && [[ -n "$previous_release" ]]; then
    echo "AI 网关发布失败，回滚到: $previous_release" >&2
    ln -sfn "$previous_release" "$DEPLOY_PATH/current.next"
    mv -Tf "$DEPLOY_PATH/current.next" "$DEPLOY_PATH/current"
    start_gateway "$DEPLOY_PATH/current" || true
  fi
  exit "$exit_code"
}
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
[[ -f "$compose_file" ]] || {
  echo "缺少网关 Docker Compose 模板: $compose_file" >&2
  exit 1
}
git -C "$PROJECT_DIR" archive "$DEPLOY_SHA" prototypes/ai-gateway-prototype \
  | tar -x --strip-components=2 -C "$release_dir"

if [[ ! -f "$shared_env" ]] && [[ -f "$DEPLOY_PATH/current/.env" ]]; then
  cp -L "$DEPLOY_PATH/current/.env" "$shared_env"
  chmod 600 "$shared_env"
fi
if [[ ! -f "$shared_env" ]]; then
  echo "缺少网关密钥文件: $shared_env" >&2
  exit 1
fi
if [[ "$(read_shared_env_value AI_GATEWAY_CHAT_BACKEND)" == "litellm" ]]; then
  [[ -n "$(read_shared_env_value LITELLM_SERVICE_KEY)" ]] || {
    echo "AI_GATEWAY_CHAT_BACKEND=litellm 时必须配置 LITELLM_SERVICE_KEY" >&2
    exit 1
  }
  compose_profile=(--profile litellm)
fi
ln -s "$shared_env" "$release_dir/.env"

if [[ -L "$DEPLOY_PATH/current" ]]; then
  previous_release="$(readlink -f "$DEPLOY_PATH/current")"
fi
ln -sfn "$release_dir" "$DEPLOY_PATH/current.next"
mv -Tf "$DEPLOY_PATH/current.next" "$DEPLOY_PATH/current"
switched=1

start_gateway "$DEPLOY_PATH/current"
curl --fail --silent --show-error --retry 5 --retry-all-errors --retry-delay 2 \
  "http://127.0.0.1:$APP_PORT/health" >/dev/null
bash "$PROJECT_DIR/deploy/scripts/verify-ai-gateway-model.sh" \
  --env-file "$shared_env" \
  --port "$APP_PORT"

trap - ERR
echo "✅ AI 网关发布成功: $DEPLOY_SHA"
