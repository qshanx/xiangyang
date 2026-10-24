#!/usr/bin/env bash

# 安装位置：/usr/local/sbin/xiangyang-release
# 执行身份：root；只允许由受限的 xiangyang-deploy 用户经 sudo 调用。
set -Eeuo pipefail

TARGET="${1:?target is required}"
SOURCE_DIR=/data/xiangyang-source
REPOSITORY_SSH_URL=git@github.com:Seekers2001/xiangyang.git
REPOSITORY_KEY=/root/.ssh/xiangyang-github-read

if [[ "$TARGET" != domestic && "$TARGET" != domestic-frontend ]]; then
  echo "不支持的发布目标: $TARGET" >&2
  exit 2
fi
if [[ "$#" == 2 && "$2" == artifact-protocol ]]; then
  echo 'xiangyang-artifact-v1'
  exit 0
fi
DEPLOY_SHA="${2:?deploy SHA is required}"
if [[ "$#" != 2 && ( "$#" != 4 || "${3:-}" != --artifact || ! "${4:-}" =~ ^[0-9a-f]{64}$ ) ]]; then
  echo '发布仅接受 target SHA [--artifact SHA256]' >&2
  exit 2
fi
if [[ ! "$DEPLOY_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "非法 Git SHA: $DEPLOY_SHA" >&2
  exit 2
fi
if [[ ! -r "$REPOSITORY_KEY" ]]; then
  echo "缺少服务器读取私有仓库的 Deploy Key: $REPOSITORY_KEY" >&2
  exit 1
fi

export GIT_SSH_COMMAND="ssh -i $REPOSITORY_KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes"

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
latest_main_sha="$(git -C "$SOURCE_DIR" rev-parse origin/main)"
if [[ "$DEPLOY_SHA" != "$latest_main_sha" ]]; then
  echo "发布版本不是当前 origin/main 最新提交，拒绝覆盖较新版本: $DEPLOY_SHA（当前: $latest_main_sha）" >&2
  exit 1
fi
git -C "$SOURCE_DIR" checkout --detach --force "$DEPLOY_SHA"

unset XIANGYANG_RELEASE_ARTIFACT_FILE
if [[ "${3:-}" == --artifact ]]; then
  # stdin is data, never shell. Keep it root-owned and delete it on every exit.
  artifact_dir="$(mktemp -d /data/xiangyang-artifact.XXXXXX)"
  trap 'rm -rf "$artifact_dir"' EXIT
  trap 'exit 1' HUP INT QUIT TERM
  node "$SOURCE_DIR/scripts/release-artifact.mjs" receive "$4" "$artifact_dir/bundle.xyb.gz"
  export XIANGYANG_RELEASE_ARTIFACT_FILE="$artifact_dir/bundle.xyb.gz"
  bash "$SOURCE_DIR/deploy/scripts/deploy-target.sh" "$TARGET" "$DEPLOY_SHA" < /dev/null
  exit 0
fi

exec bash "$SOURCE_DIR/deploy/scripts/deploy-target.sh" "$TARGET" "$DEPLOY_SHA"
