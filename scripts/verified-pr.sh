#!/usr/bin/env bash
# Local release discipline; cannot replace GitHub-enforced branch protection.
set -euo pipefail
cd "$(dirname "$0")/.."
usage() { echo '用法: bash scripts/verified-pr.sh [--issue1154-desktop] create "标题" 正文文件 | merge PR编号' >&2; exit 2; }
desktop_exception=false
if [[ "${1:-}" == --issue1154-desktop ]]; then desktop_exception=true; shift; fi
case "${1:-}" in
  create) [[ "$#" == 3 && -n "$2" && -f "$3" ]] || usage ;;
  merge) [[ "$#" == 2 && "$2" =~ ^[1-9][0-9]*$ ]] || usage ;;
  *) usage ;;
esac
sha=$(git rev-parse HEAD)
branch=$(git branch --show-current)
[[ -n "$branch" && "$branch" != main ]] || { echo '请在任务分支执行。' >&2; exit 1; }
[[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo '工作区不干净。' >&2; exit 1; }
if [[ "$desktop_exception" == true ]]; then
  [[ "$branch" == codex/issue1154-desktop-stream-slice ]] || { echo '本次例外只适用于 #1154 桌面切片分支。' >&2; exit 1; }
else bash scripts/local-ci.sh --verify; fi
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
if [[ "$desktop_exception" == true && "$repo" != qshanx/xiangyang ]]; then echo '例外只适用于向阳仓库。' >&2; exit 1; fi
if [[ "$desktop_exception" == false ]]; then
  node scripts/local-ci-attestation.mjs preflight --repository "$repo" --sha "$sha" \
    --tree "$(git rev-parse HEAD^{tree})" --scope "$(cat .runtime/local-ci/scope)"
fi
review_receipt=$(mktemp "${TMPDIR:-/tmp}/xiangyang-pr-review.XXXXXX")
merge_body=''
merge_body_latest=''
owns_pause=false
trap 'rm -f "$review_receipt"; [[ -z "$merge_body" ]] || rm -f "$merge_body"; [[ -z "$merge_body_latest" ]] || rm -f "$merge_body_latest"; [[ "$owns_pause" != true ]] || rm -f "$pause"' EXIT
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
if [[ "$desktop_exception" == true ]]; then rg -q '关联 #1154([^0-9]|$)' "$review_body" || { echo '例外必须关联 #1154。' >&2; exit 1; }; fi
# Read-only reviewers run automatically, reusing only matching valid passing receipts.
node scripts/pr-agent-review.mjs run "$review_body" "$review_receipt"
if [[ "$1" == create ]]; then
  # Long reviews can outlive main or the tested tree; reject drift before any remote write.
  git fetch origin main
  if [[ "$desktop_exception" == false ]]; then bash scripts/local-ci.sh --verify; fi
  [[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo '工作区已变化。' >&2; exit 1; }
  [[ "$(git rev-parse HEAD)" == "$sha" ]] || { echo '提交已变化，停止 PR 操作。' >&2; exit 1; }
  node scripts/pr-agent-review.mjs verify "$review_body" "$review_receipt"
  if [[ "$desktop_exception" == true ]]; then
    configured=$(git config --path --get core.hooksPath || true)
    previous=$(git config --path --get xiangyang.previousHooksPath || true)
    [[ -n "$configured" && -f "$configured/pre-push" && "$(git hash-object "$configured/pre-push")" == "$(git rev-parse origin/main:.githooks/pre-push)" ]] || { echo '现有推送钩子不是已核对的项目钩子，停止例外。' >&2; exit 1; }
    [[ -z "$previous" || ! -x "$previous/pre-push" || "$(git hash-object "$previous/pre-push")" == 0fe96641f9a5f15c316d1170c63aa1b844164ffa ]] || { echo '存在未核对的既有钩子，停止例外。' >&2; exit 1; }
    pause=.runtime/local-ci/automatic-paused
    mkdir -p .runtime/local-ci
    ( set -o noclobber; : > "$pause" ) 2>/dev/null || { echo 'CI 已暂停，请先核对。' >&2; exit 1; }
    owns_pause=true
    if ! git -c core.hooksPath="$PWD/.githooks" push -u origin "$branch"; then rm -f "$pause"; exit 1; fi
    rm -f "$pause"
    owns_pause=false
  else git push -u origin "$branch"; fi
fi
# A failed publication must never be hidden by a later successful gh command.
if [[ "$desktop_exception" == false ]]; then
  bash scripts/publish-local-ci.sh
  GH_TOKEN="${GH_TOKEN:-$(gh auth token)}" GITHUB_REPOSITORY="$repo" bash scripts/require-successful-ci.sh "$sha"
else echo '本次例外不签发或登记 CI 证明；合并后须检查最终 main。'; fi
git fetch origin main
if [[ "$desktop_exception" == false ]]; then bash scripts/local-ci.sh --verify; fi
[[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo '工作区已变化。' >&2; exit 1; }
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
