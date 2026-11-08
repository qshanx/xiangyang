#!/usr/bin/env bash

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

failed=0

fail() {
  printf '❌ %s\n' "$1" >&2
  failed=1
}

# Read Git's NUL-delimited paths once; stat in one process instead of spawning
# wc for every file. Buffer paths preserve non-UTF-8 filenames and whitespace.
if ! node --input-type=module <<'NODE'
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
const paths = execFileSync('git', ['ls-files', '-z'], { maxBuffer: 64 * 1024 * 1024 })
let failed = false, start = 0
for (let end = 0; end < paths.length; end++) {
  if (paths[end] !== 0) continue
  const path = paths.subarray(start, end); start = end + 1
  try {
    const stat = statSync(path)
    if (stat.isFile() && stat.size > 95000000) {
      console.error(`❌ Git 跟踪文件超过 95 MB: ${path.toString()} (${stat.size} bytes)`)
      failed = true
    }
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') {
      console.error(`❌ 无法检查 Git 跟踪文件: ${path.toString()} (${error.code})`)
      failed = true
    }
  }
}
if (failed) process.exitCode = 1
NODE
then
  failed=1
fi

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
