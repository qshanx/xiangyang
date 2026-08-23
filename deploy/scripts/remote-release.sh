#!/usr/bin/env bash

set -euo pipefail

TARGET="${1:?target is required}"
REPOSITORY_SSH_URL="${2:?repository SSH URL is required}"
DEPLOY_SHA="${3:?deploy SHA is required}"

case "$TARGET" in
  domestic)
    SOURCE_DIR=/data/xiangyang-source
    ;;
  ai-gateway)
    SOURCE_DIR=/root/xiangyang-source
    ;;
  *)
    echo "不支持的发布目标: $TARGET" >&2
    exit 2
    ;;
esac

if [[ ! "$DEPLOY_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "非法 Git SHA: $DEPLOY_SHA" >&2
  exit 2
fi

if [[ ! -d "$SOURCE_DIR/.git" ]]; then
  git clone --filter=blob:none --no-checkout "$REPOSITORY_SSH_URL" "$SOURCE_DIR"
else
  current_url="$(git -C "$SOURCE_DIR" remote get-url origin)"
  if [[ "$current_url" != "$REPOSITORY_SSH_URL" ]]; then
    echo "服务器仓库地址不匹配，拒绝覆盖: $current_url" >&2
    exit 1
  fi
fi

exec 9>"$SOURCE_DIR.deploy.lock"
flock -n 9 || {
  echo "已有发布任务在运行" >&2
  exit 1
}

git -C "$SOURCE_DIR" fetch --prune origin main
git -C "$SOURCE_DIR" cat-file -e "$DEPLOY_SHA^{commit}"
git -C "$SOURCE_DIR" checkout --detach --force "$DEPLOY_SHA"

bash "$SOURCE_DIR/deploy/scripts/deploy-target.sh" "$TARGET" "$DEPLOY_SHA"
