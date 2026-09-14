#!/usr/bin/env bash
# --verify checks an existing successful, clean HEAD; never runs tests or publishes.
set -euo pipefail
cd "$(dirname "$0")/.."
# Hooks export repository-local Git variables. Tests create other repositories;
# let Git discover each command's repository from cwd instead of the caller hook.
for key in $(git rev-parse --local-env-vars); do unset "$key"; done
source scripts/local-ci-env.sh
state=.runtime/local-ci
mkdir -p "$state"
clean() { [[ -z "$(git status --porcelain --untracked-files=normal)" ]]; }
sha=$(git rev-parse HEAD)
if [[ "${1:-}" == --verify ]]; then
  clean || { echo 'CI 证明无效：请先提交或整理工作区改动。' >&2; exit 1; }
  [[ -f "$state/success" && "$(cat "$state/success")" == "$sha $(node --version)" ]] || { echo '该提交没有本地 CI 通过记录，请运行 bash scripts/local-ci.sh。' >&2; exit 1; }
  exit 0
fi
[[ "$#" == 0 ]] || { echo '用法: bash scripts/local-ci.sh [--verify]' >&2; exit 2; }
mkdir "$state/lock" 2>/dev/null || { echo '已有本地 CI 在运行；异常退出后请检查 .runtime/local-ci/lock。' >&2; exit 1; }
trap 'result=$?; rmdir "$state/lock"; exit "$result"' EXIT
rm -f "$state/success"
was_clean=false
clean && was_clean=true
report="$state/$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$report"
failed=0
step() {
  local label="$1"; shift
  echo "▶ ${label}（日志：$report/$label.log）"
  if "$@" > "$report/$label.log" 2>&1; then
    echo "PASS $label" | tee -a "$report/summary.txt"
    return 0
  else
    echo "FAIL $label" | tee -a "$report/summary.txt"
    tail -15 "$report/$label.log"
    failed=1
    return 1
  fi
}
# Locked installations prevent a stale node_modules tree from certifying a commit.
for package in backend frontend ocr-service; do
  step "install-$package" npm --prefix "$package" ci --include=dev --no-audit --no-fund || exit 1
done
export CI=true NODE_ENV=test LOCAL_CI_STRICT=1
# Avoid inheriting optional database acceptance targets from a developer shell.
for key in $(node -e 'for(const k of Object.keys(process.env)) if(k.endsWith("DATABASE_URL")) console.log(k)'); do unset "$key"; done
export DATABASE_URL='postgresql://codex@127.0.0.1:1/local_ci_unavailable'
step repository-safety bash scripts/repository-safety-check.sh || true
step prisma npm --prefix backend run prisma:generate || exit 1
step backend bash backend/scripts/test-with-isolated-postgres.sh --ci || true
step rag-tests npm --prefix backend run test:rag-quality || true
step rag-cases bash -c 'cd backend && npm run rag:quality -- --cases test/fixtures/textbook-rag-quality-cases.json' || true
step backend-build npm --prefix backend run build || true
step frontend npm --prefix frontend run test:ci || true
if step frontend-build npm --prefix frontend run build; then
  step browser bash scripts/local-ci-browser.sh || true
fi
step ocr npm --prefix ocr-service test || true
step gateway npm --prefix prototypes/ai-gateway-prototype test || true
cat "$report/summary.txt"
[[ "$failed" == 0 ]] || { echo "CI 失败，禁止推送。报告：$report"; exit 1; }
if [[ "$was_clean" == true ]] && clean && [[ "$(git rev-parse HEAD)" == "$sha" ]]; then
  printf '%s %s\n' "$sha" "$(node --version)" > "$state/success"
  echo "CI 通过：${sha}。可推送后登记本地 CI 状态。"
else
  echo '检查通过，但工作区有未提交改动或测试期间发生变化；未签发提交通过记录。提交后需重新运行。'
fi
