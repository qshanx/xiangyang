#!/usr/bin/env bash
# Run after git push; registers metadata only, never uploads local logs or secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$#" == 0 ]] || { echo '用法: bash scripts/publish-local-ci.sh' >&2; exit 2; }
bash scripts/local-ci.sh --verify
sha=$(git rev-parse HEAD)
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
gh api "repos/$repo/commits/$sha" --jq .sha | { read -r remote_sha; [[ "$remote_sha" == "$sha" ]]; }
gh api --method POST "repos/$repo/statuses/$sha" -f state=success -f context=local-ci -f description="Local Node 22 CI passed; scope=$(cat .runtime/local-ci/scope 2>/dev/null || echo full)" --jq '{state, context, sha}'
