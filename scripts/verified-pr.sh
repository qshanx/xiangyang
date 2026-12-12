#!/usr/bin/env bash
# PR operation is separate from the final main CI and production release.
set -euo pipefail
cd "$(dirname "$0")/.."
usage() { echo '用法: bash scripts/verified-pr.sh create "标题" 正文文件 [--draft] | merge PR编号 [--check]' >&2; exit 2; }
case "${1:-}" in
  create)
    [[ "$#" == 3 || ( "$#" == 4 && "$4" == --draft ) ]] && [[ -n "$2" && -f "$3" ]] || usage
    ;;
  merge) [[ "${2:-}" =~ ^[1-9][0-9]*$ && ( "$#" == 2 || ( "$#" == 3 && "$3" == --check ) ) ]] || usage ;;
  *) usage ;;
esac
sha=$(git rev-parse HEAD)
branch=$(git branch --show-current)
[[ -n "$branch" && "$branch" != main ]] || { echo '请在任务分支执行。' >&2; exit 1; }
[[ -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo '请先提交或整理工作区改动。' >&2; exit 1; }
repo=$(gh repo view --json nameWithOwner --jq .nameWithOwner)
git fetch origin main
if [[ "$1" == create ]]; then
  body_file=$(mktemp)
  trap 'rm -f "$body_file"' EXIT
  cat < "$3" > "$body_file"
  rg -q '关联 #[0-9]+' "$body_file" || { echo 'PR 正文必须明确关联 Issue。' >&2; exit 1; }
  while IFS= read -r issue; do
    gh issue view "${issue#关联 #}" --repo "$repo" --json number >/dev/null
  done < <(rg -o '关联 #[0-9]+' "$body_file" | sort -u)
  node scripts/pr-ui-evidence.mjs "$sha" "$repo" < "$body_file"
  [[ "$(git rev-parse HEAD)" == "$sha" && -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo '工作区已变化。' >&2; exit 1; }
  configured_hooks=$(git config --path --get core.hooksPath || git rev-parse --git-path hooks)
  XIANGYANG_ADDITIONAL_HOOKS_PATH="$configured_hooks" git -c core.hooksPath="$PWD/.githooks" push origin "$branch"
  gh pr create --repo "$repo" --base main --head "$branch" --title "$2" --body-file "$body_file" ${4:+"$4"}
else
  metadata=$(gh pr view "$2" --repo "$repo" --json headRefOid,baseRefName,state,isDraft,isCrossRepository)
  printf '%s' "$metadata" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const p=JSON.parse(s);if(p.headRefOid!==process.argv[1]||p.baseRefName!=="main"||p.state!=="OPEN"||p.isDraft||p.isCrossRepository){console.error("PR 必须是本仓库、main 的未合并非草稿，且 head 与当前提交一致。");process.exit(1)}})' "$sha"
  git merge-base --is-ancestor origin/main "$sha" || { echo '请同步最新 main 后再合并。' >&2; exit 1; }
  body=$(gh pr view "$2" --repo "$repo" --json body --jq .body)
  printf '%s\n' "$body" | rg -q '关联 #[0-9]+' || { echo 'PR 必须关联 Issue。' >&2; exit 1; }
  printf '%s\n' "$body" | node scripts/pr-ui-evidence.mjs "$sha" "$repo" --merge
  [[ "$(git rev-parse HEAD)" == "$sha" && -z "$(git status --porcelain --untracked-files=normal)" ]] || { echo '工作区已变化。' >&2; exit 1; }
  if [[ "${3:-}" == --check ]]; then
    echo "PR #$2 合并前检查通过（${sha}）。"
    exit 0
  fi
  gh pr merge "$2" --repo "$repo" --merge --match-head-commit "$sha"
  echo '合并后在最终 main 提交上运行受影响定向 CI 并登记证明，然后发布。'
fi
