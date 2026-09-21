#!/usr/bin/env bash
# Full browser acceptance with a generated PNG exam. Uses only an isolated PostgreSQL instance.
set -euo pipefail
cd "$(dirname "$0")/../.."

test_root=$(mktemp -d "${TMPDIR:-/tmp}/xiangyang-test-center-browser.XXXXXX")
fixture="$test_root/real-exam.png"
api_pid=''
vite_pid=''

cleanup() {
  status=$?
  if [[ "$status" -ne 0 ]]; then
    [[ ! -f "$test_root/api.log" ]] || cat "$test_root/api.log" >&2
    [[ ! -f "$test_root/vite.log" ]] || cat "$test_root/vite.log" >&2
  fi
  [[ -z "$vite_pid" ]] || kill "$vite_pid" 2>/dev/null || true
  [[ -z "$api_pid" ]] || kill "$api_pid" 2>/dev/null || true
  [[ ! -f "$test_root/data/postmaster.pid" ]] || pg_ctl -D "$test_root/data" -m fast -w stop >/dev/null || true
  rm -rf -- "$test_root"
}
trap cleanup EXIT

wait_for() {
  local url="$1"
  for _ in $(seq 1 30); do
    curl --fail --silent "$url" >/dev/null && return 0
    sleep 1
  done
  return 1
}

node - "$fixture" <<'JS'
const sharp = require('./backend/node_modules/sharp')
const output = process.argv[2]
const svg = `<svg width="1200" height="900" xmlns="http://www.w3.org/2000/svg">
  <rect width="100%" height="100%" fill="white"/>
  <text x="80" y="110" font-size="52" font-family="Arial, sans-serif">Grade 5 Mathematics Quiz</text>
  <text x="80" y="250" font-size="40" font-family="Arial, sans-serif">1. 1 + 1 = ( )   [5 points]</text>
  <text x="120" y="330" font-size="36" font-family="Arial, sans-serif">A. 2     B. 3</text>
  <text x="80" y="480" font-size="40" font-family="Arial, sans-serif">2. Explain how to add 1 and 1.   [5 points]</text>
</svg>`
sharp(Buffer.from(svg)).png().toFile(output)
JS

port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export TEST_CENTER_DATABASE_URL="postgresql://codex@127.0.0.1:$port/test_center_test"
initdb -D "$test_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$test_root/data" -l "$test_root/postgres.log" -o "-h 127.0.0.1 -p $port -k $test_root" -w start >/dev/null
createdb -h 127.0.0.1 -p "$port" -U codex test_center_test

node - "$test_root/baseline.prisma" <<'JS'
const fs = require('node:fs')
const schema = fs.readFileSync('backend/prisma/schema.prisma', 'utf8')
const baseline = schema
  .replace(/\nmodel TestCenter\w+ \{[\s\S]*?\n\}/g, '')
  .replace(/^\s+testCenter\w+\s+TestCenter[^\n]+\n/gm, '')
fs.writeFileSync(process.argv[2], baseline)
JS

DATABASE_URL="$TEST_CENTER_DATABASE_URL" ./backend/node_modules/.bin/prisma db push --schema "$test_root/baseline.prisma" --skip-generate >/dev/null
psql "$TEST_CENTER_DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/prisma/migrations/20260921100000_test_center/migration.sql >/dev/null

TEST_CENTER_DATABASE_URL="$TEST_CENTER_DATABASE_URL" ./backend/node_modules/.bin/ts-node backend/scripts/test-center-browser-server.ts >"$test_root/api.log" 2>&1 &
api_pid=$!
for _ in $(seq 1 30); do
  curl --fail --silent http://127.0.0.1:55440/api/teacher/test-center/papers -H 'Authorization: Bearer teacher-fixture' >/dev/null && break
  sleep 1
done
curl --fail --silent http://127.0.0.1:55440/api/teacher/test-center/papers -H 'Authorization: Bearer teacher-fixture' >/dev/null

VITE_API_PROXY_TARGET=http://127.0.0.1:55440 ./frontend/node_modules/.bin/vite --host 127.0.0.1 --port 5174 >"$test_root/vite.log" 2>&1 &
vite_pid=$!
wait_for http://127.0.0.1:5174/teacher/test-center

TEST_BASE_URL=http://127.0.0.1:5174 \
CHROME_EXECUTABLE_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' \
TEST_CENTER_BROWSER_FIXTURE="$fixture" \
node --test frontend/test/test-center.browser.integration.spec.mjs
