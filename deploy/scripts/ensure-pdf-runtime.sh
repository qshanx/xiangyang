#!/usr/bin/env bash
set -Eeuo pipefail

# Run inside the existing privileged release entry, before switching applications.
if ! command -v pdftoppm >/dev/null 2>&1; then
  if command -v dnf >/dev/null 2>&1; then
    dnf install -y poppler-utils
  elif command -v yum >/dev/null 2>&1; then
    yum install -y poppler-utils
  elif command -v apt-get >/dev/null 2>&1; then
    apt-get update
    DEBIAN_FRONTEND=noninteractive apt-get install -y poppler-utils
  else
    echo '缺少 pdftoppm，且没有受支持的包管理器；停止发布。' >&2
    exit 1
  fi
fi
command -v pdftoppm >/dev/null
pdftoppm -v
