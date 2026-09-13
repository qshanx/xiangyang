#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/local-ci-env.sh
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
mkdir -p .runtime/local-ci
node frontend/node_modules/vite/bin/vite.js preview frontend --host 127.0.0.1 --port "$port" --strictPort > .runtime/local-ci/preview.log 2>&1 &
preview_pid=$!
trap 'kill "$preview_pid" 2>/dev/null || true; wait "$preview_pid" 2>/dev/null || true' EXIT
export TEST_BASE_URL="http://127.0.0.1:$port"
for ((attempt=0; attempt<30; attempt++)); do
  curl --fail --silent "$TEST_BASE_URL/student/ai-teacher" >/dev/null && break
  kill -0 "$preview_pid" 2>/dev/null || { cat .runtime/local-ci/preview.log; exit 1; }
  sleep 1
done
curl --fail --silent "$TEST_BASE_URL/student/ai-teacher" >/dev/null
cd frontend
node --experimental-strip-types --test test/ai-coach-flow.browser.integration.spec.mjs test/wrong-question-coach-entry.browser.integration.spec.mjs
