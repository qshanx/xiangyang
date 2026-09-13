#!/usr/bin/env bash

set -euo pipefail

common_dir="$(cd "$(git rev-parse --git-common-dir)" && pwd -P)"
primary_root="$(dirname "$common_dir")"
integration_root="${1:-${primary_root}-main}"

git fetch origin main

if [[ -e "$integration_root" ]]; then
  test "$(git -C "$integration_root" branch --show-current)" = "main"
else
  git worktree add "$integration_root" main
fi

git -C "$integration_root" merge --ff-only origin/main
git config --local xiangyang.integrationWorktree "$(cd "$integration_root" && pwd -P)"
echo "本地 main 集成 worktree 已就绪：$(git config --local --get xiangyang.integrationWorktree)"
