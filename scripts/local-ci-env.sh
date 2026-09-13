#!/usr/bin/env bash
# Shared local prerequisites; no production credentials are required.
set -euo pipefail
for candidate in /opt/homebrew/opt/postgresql@16/bin /opt/homebrew/opt/postgresql@15/bin /usr/local/opt/postgresql@16/bin; do
  if [[ -d "$candidate" ]]; then export PATH="$candidate:$PATH"; fi
done
for binary in node npm git pg_ctl initdb createdb psql curl; do
  command -v "$binary" >/dev/null || { echo "缺少 $binary；请安装 Node 22 / PostgreSQL 后重试。" >&2; exit 1; }
done
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]] || { echo '本地 CI 要求 Node 22。' >&2; exit 1; }
if [[ -z "${CHROME_EXECUTABLE_PATH:-}" ]]; then
  if [[ -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ]]; then
    export CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  else
    export CHROME_EXECUTABLE_PATH="$(command -v google-chrome || command -v chromium || true)"
  fi
fi
[[ -x "$CHROME_EXECUTABLE_PATH" ]] || { echo '请安装 Chrome 或配置 CHROME_EXECUTABLE_PATH。' >&2; exit 1; }
