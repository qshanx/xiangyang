#!/usr/bin/env bash
# Local release discipline; cannot replace GitHub-enforced branch protection.
set -euo pipefail
cd "$(dirname "$0")/.."
usage() { echo '用法: bash scripts/verified-pr.sh create "标题" 正文文件 | merge PR编号' >&2; exit 2; }
case "${1:-}" in
  create) [[ "$#" == 3 && -n "$2" && -f "$3" ]] || usage ;;
  merge) [[ "$#" == 2 && "$2" =~ ^[1-9][0-9]*$ ]] || usage ;;
  *) usage ;;
esac
bash scripts/local-ci.sh --verify
sha=$(git rev-parse HEAD)
branch=$(git branch --show-current)
[[ -n "$branch" && "$branch" != main ]] || { echo '请在任务分支执行。' >&2; exit 1; }
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
node scripts/local-ci-attestation.mjs preflight --repository "$repo" --sha "$sha" \
  --tree "$(git rev-parse HEAD^{tree})" --scope "$(cat .runtime/local-ci/scope)"
review_receipt=$(mktemp "${TMPDIR:-/tmp}/xiangyang-pr-review.XXXXXX")
merge_body=''
merge_body_latest=''
trap 'rm -f "$review_receipt"; [[ -z "$merge_body" ]] || rm -f "$merge_body"; [[ -z "$merge_body_latest" ]] || rm -f "$merge_body_latest"' EXIT
assert_merge_metadata() {
  printf '%s' "$1" | node -e '
let text="";process.stdin.on("data",d=>text+=d).on("end",()=>{
  const pr=JSON.parse(text)
  if(pr.headRefOid!==process.argv[1] || pr.baseRefName!=="main" || pr.state!=="OPEN" || pr.isDraft || pr.isCrossRepository) {
    console.error("PR 必须是本仓库 main 的非草稿、未合并 PR，且 head 与当前已测提交一致。")
    process.exit(1)
  }
})' "$sha"
}
read_pr_body() {
  gh pr view "$1" --repo "$repo" --json body | node -e '
let text="";process.stdin.on("data",d=>text+=d).on("end",()=>process.stdout.write(JSON.parse(text).body))'
}
if [[ "$1" == create ]]; then
  review_body="$3"
  # Issue linkage is part of the repository contract, not inferred from the branch.
  rg -q '关联 #[0-9]+' "$3" || { echo 'PR 正文必须明确关联 Issue。' >&2; exit 1; }
  while IFS= read -r issue; do
    gh issue view "${issue#关联 #}" --repo "$repo" --json number >/dev/null
  done < <(rg -o '关联 #[0-9]+' "$3" | sort -u)
else
  merge_body=$(mktemp "${TMPDIR:-/tmp}/xiangyang-pr-body.XXXXXX")
  read_pr_body "$2" > "$merge_body"
  review_body="$merge_body"
  metadata=$(gh pr view "$2" --repo "$repo" --json headRefOid,baseRefName,state,isDraft,isCrossRepository)
  assert_merge_metadata "$metadata"
  git fetch origin main
  git merge-base --is-ancestor origin/main "$sha" || { echo '请同步最新 main 后重新验证。' >&2; exit 1; }
fi
# Read-only reviewers run automatically, reusing only matching valid passing receipts.
node scripts/pr-agent-review.mjs run "$review_body" "$review_receipt"
if [[ "$1" == create ]]; then
  # Long reviews can outlive main or the tested tree; reject drift before any remote write.
  git fetch origin main
  bash scripts/local-ci.sh --verify
  [[ "$(git rev-parse HEAD)" == "$sha" ]] || { echo '提交已变化，停止 PR 操作。' >&2; exit 1; }
  node scripts/pr-agent-review.mjs verify "$review_body" "$review_receipt"
  git push -u origin "$branch"
fi
# A failed publication must never be hidden by a later successful gh command.
bash scripts/publish-local-ci.sh
GH_TOKEN="${GH_TOKEN:-$(gh auth token)}" GITHUB_REPOSITORY="$repo" bash scripts/require-successful-ci.sh "$sha"
git fetch origin main
bash scripts/local-ci.sh --verify
[[ "$(git rev-parse HEAD)" == "$sha" ]] || { echo '提交已变化，停止 PR 操作。' >&2; exit 1; }
if [[ "$1" == merge ]]; then
  merge_body_latest=$(mktemp "${TMPDIR:-/tmp}/xiangyang-pr-body-current.XXXXXX")
  read_pr_body "$2" > "$merge_body_latest"
  cmp -s "$merge_body" "$merge_body_latest" || { echo 'PR 正文已变化，请重新审查。' >&2; exit 1; }
  assert_merge_metadata "$(gh pr view "$2" --repo "$repo" --json headRefOid,baseRefName,state,isDraft,isCrossRepository)"
  git merge-base --is-ancestor origin/main "$sha" || { echo 'main 已变化，请同步后重新验证。' >&2; exit 1; }
fi
node scripts/pr-agent-review.mjs verify "$review_body" "$review_receipt"
if [[ "$1" == create ]]; then
  gh pr create --repo "$repo" --base main --head "$branch" --title "$2" --body-file "$3"
else
  gh pr merge "$2" --repo "$repo" --merge --match-head-commit "$sha"
fi
