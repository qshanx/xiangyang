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
# CI cancellation must enter EXIT cleanup before the supervisor escalates.
trap 'exit 143' TERM
trap 'exit 130' INT
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export TEST_CENTER_DATABASE_URL="postgresql://codex@127.0.0.1:$port/test_center_test"
initdb -D "$test_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$test_root/data" -l "$test_root/server.log" -o "-h 127.0.0.1 -p $port -k $test_root" -w start >/dev/null
createdb -h 127.0.0.1 -p "$port" -U codex test_center_test
bash scripts/setup-test-center-database.sh
node --test --require ts-node/register test/test-center.domain.spec.ts test/test-center.postgres.integration.spec.ts test/test-center-confirm.postgres.integration.spec.ts test/test-center-analytics.postgres.integration.spec.ts
# The 50-person fixture performs real serializable publications in the shared test database.
node --test --require ts-node/register test/test-center-correction.postgres.integration.spec.ts
