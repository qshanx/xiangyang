#!/usr/bin/env bash

set -euo pipefail

deploy_sha="${1:?deploy SHA is required}"

[[ "$deploy_sha" =~ ^[0-9a-f]{40}$ ]] || {
  echo "非法 Git SHA: $deploy_sha" >&2
  exit 2
}
: "${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is required}"
: "${GH_TOKEN:?GH_TOKEN is required}"

tree="$(gh api "repos/$GITHUB_REPOSITORY/git/commits/$deploy_sha" --jq .tree.sha)" || exit 1
[[ "$tree" =~ ^[0-9a-f]{40}$ ]] || { echo "GitHub 返回的代码树 SHA 无效" >&2; exit 1; }
statuses="$(mktemp)"
trap 'rm -f "$statuses"' EXIT
gh api "repos/$GITHUB_REPOSITORY/commits/$deploy_sha/statuses?per_page=100" > "$statuses"
node scripts/local-ci-attestation.mjs verify \
  --repository "$GITHUB_REPOSITORY" --sha "$deploy_sha" --tree "$tree" --statuses "$statuses"
