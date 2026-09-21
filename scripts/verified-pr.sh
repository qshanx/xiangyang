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
if [[ "$1" == create ]]; then
  # Issue linkage is part of the repository contract, not inferred from the branch.
  rg -q '关联 #[0-9]+' "$3" || { echo 'PR 正文必须明确关联 Issue。' >&2; exit 1; }
  while IFS= read -r issue; do
    gh issue view "${issue#关联 #}" --repo "$repo" --json number >/dev/null
  done < <(rg -o '关联 #[0-9]+' "$3" | sort -u)
  git push -u origin "$branch"
else
  metadata=$(gh pr view "$2" --repo "$repo" --json headRefOid,baseRefName,state,isDraft,isCrossRepository)
  printf '%s' "$metadata" | node -e '
let text="";process.stdin.on("data",d=>text+=d).on("end",()=>{
  const pr=JSON.parse(text)
  if(pr.headRefOid!==process.argv[1] || pr.baseRefName!=="main" || pr.state!=="OPEN" || pr.isDraft || pr.isCrossRepository) {
    console.error("PR 必须是本仓库 main 的非草稿、未合并 PR，且 head 与当前已测提交一致。")
    process.exit(1)
  }
})' "$sha"
  git fetch origin main
  git merge-base --is-ancestor origin/main "$sha" || { echo '请同步最新 main 后重新验证。' >&2; exit 1; }
fi
# A failed publication must never be hidden by a later successful gh command.
bash scripts/publish-local-ci.sh
GH_TOKEN="${GH_TOKEN:-$(gh auth token)}" GITHUB_REPOSITORY="$repo" bash scripts/require-successful-ci.sh "$sha"
bash scripts/local-ci.sh --verify
[[ "$(git rev-parse HEAD)" == "$sha" ]] || { echo '提交已变化，停止 PR 操作。' >&2; exit 1; }
if [[ "$1" == create ]]; then
  gh pr create --repo "$repo" --base main --head "$branch" --title "$2" --body-file "$3"
else
  gh pr merge "$2" --repo "$repo" --merge --match-head-commit "$sha"
fi
