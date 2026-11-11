#!/usr/bin/env bash
# Run after git push; registers metadata only, never uploads local logs or secrets.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$#" == 0 ]] || { echo '用法: bash scripts/publish-local-ci.sh' >&2; exit 2; }
bash scripts/local-ci.sh --verify
sha=$(git rev-parse HEAD)
tree=$(git rev-parse HEAD^{tree})
scope=$(cat .runtime/local-ci/scope)
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
gh api "repos/$repo/commits/$sha" --jq .sha | { read -r remote_sha; [[ "$remote_sha" == "$sha" ]]; }
attestation=$(node scripts/local-ci-attestation.mjs issue \
  --repository "$repo" --sha "$sha" --tree "$tree" --scope "$scope")
target_url=$(printf '%s' "$attestation" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).targetUrl))')
description=$(printf '%s' "$attestation" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).description))')
if node -e 'const c=require("./.runtime/local-ci/coverage.json");process.exit(c.checks?.includes("release-flow")?0:1)'; then
  description="$description; checks=release-flow"
fi
if node -e 'const c=require("./.runtime/local-ci/coverage.json");process.exit(c.checks?.includes("frontend-browser-files")?0:1)'; then
  description="$description; checks=frontend-browser-files"
fi
if node -e 'const c=require("./.runtime/local-ci/coverage.json");process.exit(c.checks?.includes("desktop-only")&&c.checks?.includes("mobile-not-run")?0:1)'; then
  description="$description; desktop-only; mobile-not-run"
fi
gh api --method POST "repos/$repo/statuses/$sha" \
  -f state=success -f context=local-ci -f description="$description" -f target_url="$target_url" \
  --jq '{state, context, sha}'
