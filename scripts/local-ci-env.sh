#!/usr/bin/env bash
# Shared local prerequisites; no production credentials are required.
set -euo pipefail
# Desktop control socket is unrelated to CI and prevents safe cache reuse.
unset BROWSER_USE_ACCESS_PIPE_PATH
for candidate in /opt/homebrew/opt/postgresql@16/bin /opt/homebrew/opt/postgresql@15/bin /usr/local/opt/postgresql@16/bin; do
  if [[ -d "$candidate" ]]; then export PATH="$candidate:$PATH"; fi
done
binaries="node npm git curl"
components=",${LOCAL_CI_COMPONENTS:-${LOCAL_CI_SCOPE:-full}},"
if [[ "${build_only:-false}" != true && ( "$components" == *,full,* || "$components" == *,backend,* || "$components" == *,backend-*,* || "$components" == *,read-aloud,* || "$components" == *,coach-prompts,* || "$components" == *,config,* ) ]]; then binaries="$binaries pg_ctl initdb createdb psql"; fi
for binary in $binaries; do
  command -v "$binary" >/dev/null || { echo "缺少 $binary；请安装 Node 22 / PostgreSQL 后重试。" >&2; exit 1; }
done
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]] || { echo '本地 CI 要求 Node 22。' >&2; exit 1; }
if [[ "${build_only:-false}" != true && ( "$components" == *,full,* || "$components" == *,frontend,* || "$components" == *,frontend-*,* || "$components" == *,browser-file,* || "$components" == *,desktop-smoke,* || "$components" == *,*browser-postgres,* || "$components" == *,photo-desktop-postgres,* || "$components" == *,coach-agent,* ) ]]; then
  needs_chrome=true
  if [[ -z "${CHROME_EXECUTABLE_PATH:-}" ]]; then
    chrome_pin="${XDG_CONFIG_HOME:-$HOME/.config}/xiangyang/local-ci/chrome-path"
    if [[ -f "$chrome_pin" ]]; then
      IFS= read -r CHROME_EXECUTABLE_PATH < "$chrome_pin" || true
    elif [[ -x '/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' ]]; then
      CHROME_EXECUTABLE_PATH='/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
    elif [[ -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ]]; then
      CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    else
      CHROME_EXECUTABLE_PATH="$(command -v google-chrome || command -v google-chrome-stable || command -v chromium || true)"
    fi
  fi
  [[ -x "$CHROME_EXECUTABLE_PATH" ]] || { echo '请检查 Chrome 安装、chrome-path 或 CHROME_EXECUTABLE_PATH。' >&2; exit 1; }
  export CHROME_EXECUTABLE_PATH
fi
