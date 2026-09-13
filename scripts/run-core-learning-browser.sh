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
  browser)
    port="${CORE_CI_PREVIEW_PORT:-4173}"
    export TEST_BASE_URL="http://127.0.0.1:$port"
    (cd frontend && exec node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$port" --strictPort) >"$CORE_CI_ARTIFACTS/preview.log" 2>&1 &
    ;;
  browser-postgres)
    : "${WRONG_QUESTION_ACCEPTANCE_DATABASE_URL:?Dedicated synthetic database URL is required}"
    port="${CORE_CI_PORT:-55452}"
    export CORE_CI_PORT="$port" CORE_CI_FRONTEND_DIST="$root/frontend/dist"
    export CORE_CI_INTEGRATION_URL="http://127.0.0.1:$port"
    (cd backend && exec node --require ts-node/register test/fixtures/wrong-question-conversation-server.ts) >"$CORE_CI_ARTIFACTS/integration-server.log" 2>&1 &
    ;;
  *) echo 'Use browser or browser-postgres' >&2; exit 1 ;;
esac
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true' EXIT
for attempt in $(seq 1 30); do
  kill -0 "$server_pid" 2>/dev/null || { echo 'Test server exited before readiness' >&2; exit 1; }
  if curl --fail --silent --max-time 2 "http://127.0.0.1:$port/student/ai-teacher" >/dev/null; then break; fi
  sleep 1
done
kill -0 "$server_pid"
curl --fail --silent --max-time 2 "http://127.0.0.1:$port/student/ai-teacher" >/dev/null
node scripts/run-core-learning-tests.mjs "$suite"
