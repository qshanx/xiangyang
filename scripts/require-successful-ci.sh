#!/usr/bin/env bash

set -euo pipefail

deploy_sha="${1:?deploy SHA is required}"

[[ "$deploy_sha" =~ ^[0-9a-f]{40}$ ]] || {
  echo "非法 Git SHA: $deploy_sha" >&2
  exit 2
}
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
: "${GH_TOKEN:?GH_TOKEN is required}"

ci_run_id="$(gh api \
  "repos/$GITHUB_REPOSITORY/actions/runs?head_sha=$deploy_sha&status=completed&per_page=100" \
  --jq '[.workflow_runs[] | select(.name == "CI" and .conclusion == "success")] | first | .id // empty')"

if [[ ! "$ci_run_id" =~ ^[0-9]+$ ]]; then
  echo "拒绝发布：$deploy_sha 没有成功完成的 CI 工作流。" >&2
  exit 1
fi

echo "已确认 CI 成功：run $ci_run_id，SHA $deploy_sha"
