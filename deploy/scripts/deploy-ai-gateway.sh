#!/usr/bin/env bash

set -Eeuo pipefail

DEPLOY_SHA="${1:?deploy SHA is required}"
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck disable=SC1091
source "$PROJECT_DIR/deploy/targets/ai-gateway-prototype.env"

if [[ "$PROJECT_DIR" != /root/xiangyang-source ]]; then
  echo "AI 网关源码目录必须是 /root/xiangyang-source" >&2
  exit 1
fi

release_dir="$RELEASE_PATH/$DEPLOY_SHA"
shared_env="$DEPLOY_PATH/shared/.env"
previous_release=""
switched=0

start_gateway() {
  local cwd="$1"
  set -a
  # shellcheck disable=SC1090
  source "$shared_env"
  set +a
  if pm2 describe "$PM2_NAME" >/dev/null 2>&1; then
    pm2 delete "$PM2_NAME"
  fi
  pm2 start "$cwd/server.mjs" --name "$PM2_NAME" --cwd "$cwd" --time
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
ln -s "$shared_env" "$release_dir/.env"

(
  cd "$release_dir"
  if [[ -f package-lock.json ]]; then
    npm ci --omit=dev
  else
    npm install --omit=dev --ignore-scripts
  fi
  npm test
)

if [[ -L "$DEPLOY_PATH/current" ]]; then
  previous_release="$(readlink -f "$DEPLOY_PATH/current")"
fi
ln -sfn "$release_dir" "$DEPLOY_PATH/current.next"
mv -Tf "$DEPLOY_PATH/current.next" "$DEPLOY_PATH/current"
switched=1

start_gateway "$DEPLOY_PATH/current"
pm2 save
curl --fail --silent --show-error --retry 5 --retry-all-errors --retry-delay 2 \
  "http://127.0.0.1:$APP_PORT/health" >/dev/null

trap - ERR
echo "✅ AI 网关发布成功: $DEPLOY_SHA"
