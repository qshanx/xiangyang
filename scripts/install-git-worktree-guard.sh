#!/usr/bin/env bash

set -euo pipefail

common_dir="$(cd "$(git rev-parse --git-common-dir)" && pwd -P)"
source_path="$(git rev-parse --show-toplevel)/.githooks"
hooks_path="$common_dir/hooks/xiangyang-worktree-guard"

if [[ ! -x "$source_path/pre-commit" || ! -x "$source_path/pre-push" ]]; then
  echo "未找到可执行的项目 Git 钩子：$source_path" >&2
  exit 1
fi

mkdir -p "$hooks_path"
install -m 0755 "$source_path/pre-commit" "$hooks_path/pre-commit"
install -m 0755 "$source_path/pre-push" "$hooks_path/pre-push"
git config --local core.hooksPath "$hooks_path"
echo "已启用项目 Git 防护钩子：$hooks_path"
