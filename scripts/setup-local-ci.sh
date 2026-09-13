#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/local-ci-env.sh
printf 'Node %s · PostgreSQL %s\nChrome: %s\n' "$(node --version)" "$(pg_ctl --version)" "$CHROME_EXECUTABLE_PATH"
[[ "${1:-}" == --check ]] && exit 0
[[ "$#" == 0 ]] || { echo '用法: bash scripts/setup-local-ci.sh [--check]' >&2; exit 2; }
for package in backend frontend ocr-service; do (cd "$package" && npm ci --include=dev --no-audit --no-fund); done
scope=--local
if [[ "$(git config --get extensions.worktreeConfig || true)" == true ]]; then scope=--worktree; fi
hooks="$(pwd)/.githooks"
previous="$(git config --get core.hooksPath || true)"
if [[ "$previous" != "$hooks" ]]; then
  previous="${previous:-$(git rev-parse --git-path hooks)}"
  [[ "$previous" == /* ]] || previous="$(pwd)/$previous"
  if ! grep -q "scripts/local-ci.sh" "$previous/pre-push" 2>/dev/null; then
    git config "$scope" xiangyang.previousHooksPath "$previous"
  fi
  git config "$scope" core.hooksPath "$hooks"
fi
chmod +x .githooks/pre-commit .githooks/pre-push
echo '本地 CI 已安装；已有 Git 保护钩子已保留。运行 bash scripts/local-ci.sh。'
