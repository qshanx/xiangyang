#!/usr/bin/env bash
# Copy into scripts/ when landing the relay. Call from the existing release executor.
set -euo pipefail

sha="${1:?需要实际被测 SHA}"
summary="${2:?需要该轮正式 CI 的 summary.txt}"
exit_code="${3:?需要正式 CI 进程退出码}"
repo=qshanx/xiangyang
test "$#" -eq 3
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || exit 2
[[ "$exit_code" =~ ^[0-9]{1,3}$ ]] || exit 2
test "$(basename "$summary")" = summary.txt
run="$(basename "$(dirname "$summary")")"
[[ "$run" =~ ^[0-9]{8}-[0-9]{6}-[0-9]+$ ]] || exit 2
test "$(git rev-parse HEAD)" = "$sha"
test "$(gh api "repos/$repo/commits/main" --jq .sha)" = "$sha"
scope="$(jq -er 'select(.source == "release-batch" and (.base | test("^[0-9a-f]{40}$"))) | .scope | strings' "$(dirname "$summary")/plan.json")"
[[ "$scope" =~ ^(full|partial|docs|config|frontend|backend|ocr|gateway|coach-prompts|read-aloud)$ ]] || exit 2

if grep -q '^FAIL ' "$summary"; then
  result=failed
elif grep -q '^PASS ' "$summary"; then
  # A green summary and the signed release gate are two different receipts.
  result=unverified
  if [[ "$exit_code" == 0 ]] && (unset LOCAL_CI_TRUSTED_SIGNERS_FILE
      GH_TOKEN="$(gh auth token)" GITHUB_REPOSITORY="$repo" bash scripts/require-successful-ci.sh "$sha"
     ) | grep -F "，范围 ${scope}，" >/dev/null; then
    result=verified
  fi
else
  exit 2
fi

jq -n --arg sha "$sha" --arg run "$run" --arg result "$result" \
  '{event_type:"xiangyang-ci-terminal-v1",client_payload:{sha:$sha,run:$run,result:$result}}' |
  gh api --method POST "repos/$repo/dispatches" --input -
