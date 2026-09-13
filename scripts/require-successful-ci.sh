#!/usr/bin/env bash

set -euo pipefail

deploy_sha="${1:?deploy SHA is required}"

[[ "$deploy_sha" =~ ^[0-9a-f]{40}$ ]] || {
  echo "非法 Git SHA: $deploy_sha" >&2
  exit 2
}
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
: "${GH_TOKEN:?GH_TOKEN is required}"

state="$(gh api "repos/$GITHUB_REPOSITORY/commits/$deploy_sha/status" --jq '[.statuses[] | select(.context == "local-ci")][0].state // "missing"')" || exit 1
if [[ "$state" != success ]]; then
  echo "拒绝发布：$deploy_sha 没有本地 CI 成功记录（$state）。" >&2
  exit 1
fi
echo "已确认本地 CI 成功：SHA $deploy_sha"
