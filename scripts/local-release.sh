#!/usr/bin/env bash
# Build locally, then send straight to the public server. GitHub relay is optional.
set -euo pipefail
cd "$(dirname "$0")/.."
target="${1:-}"; sha="${2:-}"
if [[ "$#" -lt 2 || "$#" -gt 3 || ( "$#" == 3 && "$3" != --prepare && "$3" != --via-github ) || ! "$sha" =~ ^[0-9a-f]{40}$ || ( "$target" != domestic && "$target" != domestic-frontend ) ]]; then
  echo '用法: bash scripts/local-release.sh domestic|domestic-frontend <main完整SHA> [--prepare（只打包）|--via-github（经 GitHub 发布）]' >&2
  exit 2
fi
app_only="${XIANGYANG_RELEASE_APP_ONLY:-0}"
if [[ "$app_only" != 0 && ( "$app_only" != 1 || "$target" != domestic ) ]]; then
  echo 'XIANGYANG_RELEASE_APP_ONLY=1 仅适用于国内前后端产物。' >&2
  exit 2
fi
release_started=$SECONDS
phase_started=$SECONDS
phase_mark() { printf '发布耗时 本机/%s: %ss\n' "$1" "$((SECONDS - phase_started))"; phase_started=$SECONDS; }
root="$PWD"
repo=qshanx/xiangyang
signer_config="${XDG_CONFIG_HOME:-$HOME/.config}/xiangyang/local-ci/signer.env"
if [[ -z "${LOCAL_CI_SIGNING_KEY_FILE:-}" && -r "$signer_config" ]]; then
  set -a
  # User-owned local signer configuration; never print its values or key contents.
  source "$signer_config"
  set +a
fi
surface="${VITE_AI_LEARNING_ROUND_SURFACE:-$(sed -n 's/^VITE_AI_LEARNING_ROUND_SURFACE=//p' deploy/targets/domestic-production.env)}"
[[ "$surface" == true || "$surface" == false ]] || { echo 'VITE_AI_LEARNING_ROUND_SURFACE 只能是 true 或 false' >&2; exit 2; }
bash scripts/local-ci.sh --verify
[[ "$(git rev-parse HEAD)" == "$sha" ]] || { echo '请在目标 SHA 的干净且已验证工作区运行。' >&2; exit 1; }
[[ "$(gh api "repos/$repo/commits/main" --jq .sha)" == "$sha" ]] || { echo '目标不是 GitHub main 最新提交。' >&2; exit 1; }
: "${LOCAL_CI_SIGNING_KEY_FILE:?请使用既有本地 CI 签名配置}"
: "${LOCAL_CI_SIGNER_ID:?请使用既有本地 CI 签发人配置}"
: "${LOCAL_CI_RUNNER_ID:?请使用既有本地 CI runner 配置}"

state="$root/.runtime/local-release"
mkdir -p "$state"
mkdir "$state/lock" 2>/dev/null || { echo '已有本地产物发布任务或残留锁，请检查 .runtime/local-release/lock。' >&2; exit 1; }
temporary=""
trap '[[ -z "$temporary" ]] || rm -f "$temporary"; rmdir "$state/lock"' EXIT
tree="$(git rev-parse "$sha^{tree}")"
check_ci() {
  gh api "repos/$repo/commits/$sha/statuses?per_page=100" \
    --jq '[.[] | select(.context == "local-ci") | {context,state,target_url}][0:1]' > "$state/statuses.json"
  node "$(pwd -P)/scripts/local-ci-attestation.mjs" verify --repository "$repo" --sha "$sha" --tree "$tree" --statuses "$state/statuses.json"
}
check_ci
phase_mark "预检"
source_dir="$state/source"
if [[ ! -d "$source_dir/.git" ]]; then
  git clone --shared --no-checkout "$root" "$source_dir"
fi
[[ "$(git -C "$source_dir" remote get-url origin)" == "$root" ]] || { echo '隔离构建目录来源不匹配。' >&2; exit 1; }
git -C "$source_dir" fetch --no-tags origin "$sha"
git -C "$source_dir" -c core.hooksPath=/dev/null checkout --detach --force "$sha"
# This checkout belongs solely to this script. Retain only dependency/build caches.
git -C "$source_dir" clean -ffdx -e .runtime/ -e backend/node_modules/ -e frontend/node_modules/ -e backend/dist/ -e frontend/dist/
build() {
  env -i PATH="$PATH" HOME="$HOME" TMPDIR="${TMPDIR:-/tmp}" \
    VITE_AI_LEARNING_ROUND_SURFACE="$surface" \
    LOCAL_CI_BUILD_CACHE_ROOT="$root/.runtime/build-cache" \
    bash "$source_dir/scripts/local-ci.sh" --build "$1"
}
if [[ "$target" == domestic ]]; then build backend; phase_mark "后端构建"; fi
build frontend
phase_mark "前端构建"
# Refuse to sign a checkout whose inputs changed while the build was running.
bash scripts/local-ci.sh --verify
[[ "$(git rev-parse HEAD)" == "$sha" ]] || { echo '原工作区版本已变化。' >&2; exit 1; }
check_ci
temporary="$state/bundle-$$.xyb.gz"
artifact_digest="$(XIANGYANG_RELEASE_APP_ONLY="$app_only" VITE_AI_LEARNING_ROUND_SURFACE="$surface" node scripts/release-artifact.mjs pack "$source_dir" "$sha" "$target" "$temporary" "$state/statuses.json")"
asset="$state/$target-$artifact_digest.xyb.gz"
mv "$temporary" "$asset"
temporary=""
phase_mark "复核与打包"
echo "已生成本地构建包：$asset"
if [[ "${3:-}" == --prepare ]]; then exit 0; fi

if [[ "${3:-}" != --via-github ]]; then
  export SSH_ALIAS="${DOMESTIC_SSH_ALIAS:-}"
  export SSH_IDENTITY_FILE="${DOMESTIC_SSH_IDENTITY_FILE:-}"
  if [[ -z "$SSH_ALIAS" ]]; then
    export HOST="${DOMESTIC_SSH_HOST:-$(gh variable get DOMESTIC_SSH_HOST --repo "$repo" --env production)}"
    export PORT="${DOMESTIC_SSH_PORT:-$(gh variable get DOMESTIC_SSH_PORT --repo "$repo" --env production)}"
    export USER="${DOMESTIC_SSH_USER:-$(gh variable get DOMESTIC_SSH_USER --repo "$repo" --env production)}"
    if [[ -z "$SSH_IDENTITY_FILE" && -r "$HOME/.ssh/xiangyang-actions-deploy" ]]; then
      export SSH_IDENTITY_FILE="$HOME/.ssh/xiangyang-actions-deploy"
    fi
  fi
  check_ci
  bash deploy/scripts/send-domestic-artifact.sh "$target" "$sha" "$artifact_digest" "$asset"
  phase_mark "上传与服务器发布"
  printf '发布耗时 本机/总计: %ss\n' "$((SECONDS - release_started))"
  echo "本机直传并部署成功：$target $sha"
  exit 0
fi

tag="build-$sha"
if ! gh release view "$tag" --repo "$repo" >/dev/null 2>&1; then
  gh release create "$tag" --repo "$repo" --target "$sha" --prerelease \
    --title "本地构建 $sha" --notes '仅存放签名构建附件；生产发布仍须通过 local-ci 校验和 production 环境审批。'
fi
gh release upload "$tag" "$asset" --repo "$repo"
workflow=deploy-domestic-production.yml
if [[ "$target" == domestic-frontend ]]; then workflow=deploy-domestic-frontend.yml; fi
gh workflow run "$workflow" --repo "$repo" --ref main -f "commit_sha=$sha" -f "artifact_digest=$artifact_digest"
echo "构建包已上传，部署已交给 GitHub（可能等待 production 审批）。"
echo "跟踪：https://github.com/$repo/actions/workflows/$workflow"
