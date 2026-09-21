#!/usr/bin/env bash
# Explicit acceptance only: uses a synthetic fixture and CC Switch, never CI.
set -euo pipefail
cd "$(dirname "$0")/../.."

: "${TEST_CENTER_REAL_AI_ACCEPTANCE:?set to 1 explicitly}"
: "${TEST_CENTER_REAL_FIXTURE:?absolute path to a synthetic exam image is required}"
test_root=$(mktemp -d "${TMPDIR:-/tmp}/xiangyang-test-center-real.XXXXXX")
api_pid=''
cleanup() {
  result=$?
  if [[ "$result" -ne 0 && -f "$test_root/api.log" ]]; then cat "$test_root/api.log" >&2; fi
  [[ -z "$api_pid" ]] || kill "$api_pid" 2>/dev/null || true
  [[ ! -f "$test_root/data/postmaster.pid" ]] || pg_ctl -D "$test_root/data" -m fast -w stop >/dev/null || true
  rm -rf -- "$test_root"
}
trap cleanup EXIT

port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export TEST_CENTER_DATABASE_URL="postgresql://codex@127.0.0.1:$port/test_center_test"
initdb -D "$test_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$test_root/data" -l "$test_root/postgres.log" -o "-h 127.0.0.1 -p $port -k $test_root" -w start >/dev/null
createdb -h 127.0.0.1 -p "$port" -U codex test_center_test

node - "$test_root/baseline.prisma" <<'JS'
const fs = require('node:fs')
const schema = fs.readFileSync('backend/prisma/schema.prisma', 'utf8')
fs.writeFileSync(process.argv[2], schema
  .replace(/\nmodel TestCenter\w+ \{[\s\S]*?\n\}/g, '')
  .replace(/^\s+testCenter\w+\s+TestCenter[^\n]+\n/gm, ''))
JS
DATABASE_URL="$TEST_CENTER_DATABASE_URL" ./backend/node_modules/.bin/prisma db push --schema "$test_root/baseline.prisma" --skip-generate >/dev/null
psql "$TEST_CENTER_DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/prisma/migrations/20260921100000_test_center/migration.sql >/dev/null

TEST_CENTER_REAL_CC_SWITCH=1 CC_SWITCH_MODEL_KEY="${CC_SWITCH_MODEL_KEY:-ANTHROPIC_DEFAULT_HAIKU_MODEL}" \
  ./backend/node_modules/.bin/ts-node backend/scripts/test-center-browser-server.ts >"$test_root/api.log" 2>&1 &
api_pid=$!
for _ in $(seq 1 30); do
  curl --fail --silent http://127.0.0.1:55440/api/teacher/test-center/papers -H 'Authorization: Bearer teacher-fixture' >/dev/null && break
  sleep 1
done
curl --fail --silent http://127.0.0.1:55440/api/teacher/test-center/papers -H 'Authorization: Bearer teacher-fixture' >/dev/null
TEST_CENTER_REAL_AI_ACCEPTANCE=1 TEST_CENTER_REAL_HTTP_URL=http://127.0.0.1:55440 \
  ./backend/node_modules/.bin/ts-node backend/scripts/test-center-real-http-client.ts "$TEST_CENTER_REAL_FIXTURE"
