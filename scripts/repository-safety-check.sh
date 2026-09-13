#!/usr/bin/env bash

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

failed=0

fail() {
  printf '❌ %s\n' "$1" >&2
  failed=1
}

while IFS= read -r -d '' path; do
  [[ -f "$path" ]] || continue
  size="$(wc -c < "$path")"
  if (( size > 95000000 )); then
    fail "Git 跟踪文件超过 95 MB: $path ($size bytes)"
  fi
done < <(git ls-files -z)

while IFS= read -r path; do
  [[ -z "$path" ]] && continue
  fail "敏感配置文件不应进入 Git: $path"
done < <(git ls-files | grep -E '(^|/)\.env($|\.)' | grep -vE '\.env\.example$' || true)

if git grep -Il -E 'BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY' -- . \
  ':(exclude)*.example' ':(exclude)*.md' | grep -q .; then
  fail 'Git 跟踪文件中发现私钥内容'
fi

if (( failed != 0 )); then
  exit 1
fi

echo "✅ 仓库安全检查通过"
