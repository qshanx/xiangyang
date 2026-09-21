#!/usr/bin/env bash
# Isolated PostgreSQL acceptance; never reads the configured business database.
set -euo pipefail
cd "$(dirname "$0")/.."
test_root=$(mktemp -d "${TMPDIR:-/tmp}/xiangyang-test-center.XXXXXX")
cleanup() {
  if [[ -f "$test_root/data/postmaster.pid" ]]; then pg_ctl -D "$test_root/data" -m fast -w stop >/dev/null; fi
  rm -rf -- "$test_root"
}
trap cleanup EXIT
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export TEST_CENTER_DATABASE_URL="postgresql://codex@127.0.0.1:$port/test_center_test"
initdb -D "$test_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$test_root/data" -l "$test_root/server.log" -o "-h 127.0.0.1 -p $port -k $test_root" -w start >/dev/null
createdb -h 127.0.0.1 -p "$port" -U codex test_center_test
# Reconstruct the baseline by omitting only the new test-center models and inverse relations.
node - "$test_root/baseline.prisma" <<'JS'
const fs=require('node:fs')
const schema=fs.readFileSync('prisma/schema.prisma','utf8')
const baseline=schema.replace(/\nmodel TestCenter\w+ \{[\s\S]*?\n\}/g,'').replace(/^\s+testCenter\w+\s+TestCenter[^\n]+\n/gm,'')
fs.writeFileSync(process.argv[2],baseline)
JS
DATABASE_URL="$TEST_CENTER_DATABASE_URL" ./node_modules/.bin/prisma db push --schema "$test_root/baseline.prisma" --skip-generate >/dev/null
psql "$TEST_CENTER_DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20260921100000_test_center/migration.sql >/dev/null
node --test --require ts-node/register test/test-center.domain.spec.ts test/test-center.postgres.integration.spec.ts
