#!/usr/bin/env bash
# Explicit acceptance only: uses a synthetic fixture and CC Switch, never CI.
set -euo pipefail
cd "$(dirname "$0")/../.."

[[ "${TEST_CENTER_REAL_AI_ACCEPTANCE:-}" == 1 ]] || { echo 'Set TEST_CENTER_REAL_AI_ACCEPTANCE=1 explicitly.' >&2; exit 2; }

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

bash backend/scripts/setup-test-center-database.sh


TEST_CENTER_REAL_CC_SWITCH=1 CC_SWITCH_MODEL_KEY="${CC_SWITCH_MODEL_KEY:-ANTHROPIC_DEFAULT_HAIKU_MODEL}" \
  ./backend/node_modules/.bin/ts-node backend/scripts/test-center-browser-server.ts >"$test_root/api.log" 2>&1 &
api_pid=$!
for _ in $(seq 1 30); do
  curl --fail --silent http://127.0.0.1:55440/api/teacher/test-center/papers -H 'Authorization: Bearer teacher-fixture' >/dev/null && break
  sleep 1
done
curl --fail --silent http://127.0.0.1:55440/api/teacher/test-center/papers -H 'Authorization: Bearer teacher-fixture' >/dev/null
if [[ -n "${TEST_CENTER_REAL_BATCH_DIR:-}" ]]; then
  ./backend/node_modules/.bin/ts-node backend/scripts/test-center-real-materials-client.ts "$TEST_CENTER_REAL_BATCH_DIR"
  exit
fi
node - "$test_root" <<'JS'
const fs = require('node:fs/promises')
const sharp = require('./backend/node_modules/sharp')
const { PDFDocument } = require('./backend/node_modules/pdf-lib')
async function fixtures() {
  const png = await sharp('backend/scripts/fixtures/test-center-four-questions.svg').png().toBuffer()
  await fs.writeFile(`${process.argv[2]}/exam.png`, png)
  const pdf = await PDFDocument.create()
  const image = await pdf.embedPng(png)
  pdf.addPage([600, 700]).drawImage(image, { x: 0, y: 0, width: 600, height: 700 })
  await fs.writeFile(`${process.argv[2]}/exam.pdf`, await pdf.save())
}
fixtures().catch(error => { console.error(error); process.exitCode = 1 })
JS
for fixture in "${TEST_CENTER_REAL_FIXTURE:-$test_root/exam.png}" "${TEST_CENTER_REAL_FIXTURE:-$test_root/exam.pdf}"; do
  TEST_CENTER_REAL_AI_ACCEPTANCE=1 TEST_CENTER_REAL_HTTP_URL=http://127.0.0.1:55440 \
    ./backend/node_modules/.bin/ts-node backend/scripts/test-center-real-http-client.ts "$fixture"
  [[ -z "${TEST_CENTER_REAL_FIXTURE:-}" ]] || break
done
