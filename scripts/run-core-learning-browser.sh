#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
export CORE_CI_ARTIFACTS="${CORE_CI_ARTIFACTS:-$root/artifacts/core-learning}"
mkdir -p "$CORE_CI_ARTIFACTS"
if [[ -z "${CHROME_EXECUTABLE_PATH:-}" ]]; then
  if [[ -x '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' ]]; then
    export CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  else
    export CHROME_EXECUTABLE_PATH="$(command -v google-chrome || command -v google-chrome-stable || true)"
  fi
fi
[[ -x "$CHROME_EXECUTABLE_PATH" ]] || { echo 'Chrome executable is required; browser tests cannot be skipped' >&2; exit 1; }
[[ -f frontend/dist/index.html ]] || { echo 'Run the frontend build first' >&2; exit 1; }
suite="${1:-browser}"
case "$suite" in
  browser|desktop-smoke|browser-file)
    port="${CORE_CI_PREVIEW_PORT:-0}"
    readiness_log="$CORE_CI_ARTIFACTS/preview.log"
    : >"$readiness_log"
    (cd frontend && unset LOCAL_CI_TEST_FILES LOCAL_CI_BUSINESS_MODULE LOCAL_CI_MODULE_COMPONENTS LOCAL_CI_REUSE_BROWSER_FILE LOCAL_CI_DESKTOP_ONLY LOCAL_CI_DIAGNOSTIC_FILE_REUSE && exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$port" --strictPort) >"$CORE_CI_ARTIFACTS/preview.log" 2>&1 &
    ;;
  browser-postgres)
    : "${WRONG_QUESTION_ACCEPTANCE_DATABASE_URL:?Dedicated synthetic database URL is required}"
    port="${CORE_CI_PORT:-55452}"
    export CORE_CI_PORT="$port" CORE_CI_FRONTEND_DIST="$root/frontend/dist"
    export CORE_CI_INTEGRATION_URL="http://127.0.0.1:$port"
    readiness_log="$CORE_CI_ARTIFACTS/integration-server.log"
    : >"$readiness_log"
    (cd backend && exec node --require ts-node/register test/fixtures/wrong-question-conversation-server.ts) >"$CORE_CI_ARTIFACTS/integration-server.log" 2>&1 &
    ;;
  *) echo 'Use browser, desktop-smoke or browser-postgres' >&2; exit 1 ;;
esac
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true' EXIT
ready_url=''
for attempt in $(seq 1 30); do
  kill -0 "$server_pid" 2>/dev/null || { echo 'Test server exited before readiness' >&2; exit 1; }
  if [[ "$suite" == browser || "$suite" == desktop-smoke || "$suite" == browser-file ]]; then
    ready_url="$(sed -nE 's@.*Local:.*(http://127[.]0[.]0[.]1:[0-9]+).*@\1@p' "$readiness_log" 2>/dev/null | head -1 || true)"
  elif grep -Fxq "Synthetic automation only ready on $port" "$readiness_log" 2>/dev/null; then
    ready_url="http://127.0.0.1:$port"
  fi
  [[ -z "$ready_url" ]] || break
  sleep 1
done
[[ -n "$ready_url" ]] || { echo 'Our test server did not announce readiness' >&2; exit 1; }
kill -0 "$server_pid"
curl --fail --silent --max-time 2 "$ready_url/student/ai-teacher" >/dev/null
if [[ "$suite" == browser || "$suite" == desktop-smoke || "$suite" == browser-file ]]; then export TEST_BASE_URL="$ready_url"; fi
if [[ "$suite" == browser-file ]]; then
  node scripts/run-core-learning-tests.mjs browser --browser-file "${2:?browser test file is required}"
elif [[ "$suite" == desktop-smoke ]]; then
  node scripts/run-core-learning-tests.mjs browser --desktop-smoke
else
  node scripts/run-core-learning-tests.mjs "$suite"
fi
