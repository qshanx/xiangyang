#!/usr/bin/env bash
# Focused real-browser wrong-question acceptance with a synthetic PostgreSQL fixture.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
mode="${1:-}"
if [[ "$#" != 1 || "$mode" != regression && "$mode" != smoke && "$mode" != scheduled-review && "$mode" != active-reflection ]]; then
  echo '用法 bash scripts/run-coach-card-wrongbook.sh regression|smoke|scheduled-review|active-reflection' >&2
  exit 2
fi
if [[ ! -r frontend/dist/index.html || ! -r backend/dist/student/student.service.js ]]; then
  echo '先用 scripts/local-ci.sh --build backend 和 --build frontend 准备同一版本的构建。' >&2
  exit 2
fi
LOCAL_CI_COMPONENTS=coach-agent source scripts/local-ci-env.sh
database_dir="$(mktemp -d /tmp/xiangyang-coach-card.XXXXXX)"
trap 'pg_ctl -D "$database_dir" -m fast -w stop >/dev/null 2>&1 || true; rm -rf -- "$database_dir"' EXIT
export CORE_CI_ARTIFACTS="${CORE_CI_ARTIFACTS:-$root/artifacts/core-learning/coach-card-wrongbook-$mode}"
mkdir -p "$CORE_CI_ARTIFACTS"
database_port="$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')"
initdb -D "$database_dir" -U conversation_test -A trust > "$CORE_CI_ARTIFACTS/postgres-init.log"
pg_ctl -D "$database_dir" -l "$CORE_CI_ARTIFACTS/postgres.log" -o "-h 127.0.0.1 -p $database_port -k $database_dir" -w start
createdb -h 127.0.0.1 -p "$database_port" -U conversation_test coach_agent_browser
export COACH_AGENT_BROWSER_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$database_port/coach_agent_browser"
(
  cd backend
  DATABASE_URL="$COACH_AGENT_BROWSER_DATABASE_URL" node_modules/.bin/prisma db push --skip-generate
) > "$CORE_CI_ARTIFACTS/schema.log"
node frontend/test/coach-card-wrongbook.browser.mjs "$mode"
