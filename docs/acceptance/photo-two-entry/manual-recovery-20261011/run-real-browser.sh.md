#!/usr/bin/env bash
set -euo pipefail
cd /private/tmp/xiangyang-photo-collection-recovery/backend
pg_bin=/opt/homebrew/bin
test_root=$(mktemp -d /private/tmp/xiangyang-photo-recovery-pg.XXXXXX)
cleanup() {
  if [[ -f "$test_root/data/postmaster.pid" ]]; then "$pg_bin/pg_ctl" -D "$test_root/data" -m fast -w stop >/dev/null; fi
  rm -rf -- "$test_root"
}
trap cleanup EXIT
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export PHOTO_STUDY_TEST_DATABASE_URL="postgresql://codex@127.0.0.1:$port/photo_study_test"
export DATABASE_URL="$PHOTO_STUDY_TEST_DATABASE_URL"
"$pg_bin/initdb" -D "$test_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
"$pg_bin/pg_ctl" -D "$test_root/data" -l "$test_root/server.log" -o "-h 127.0.0.1 -p $port -k $test_root" -w start >/dev/null
"$pg_bin/createdb" -h 127.0.0.1 -p "$port" -U codex photo_study_test
./node_modules/.bin/prisma db push --schema prisma/schema.prisma --skip-generate >/dev/null
node --test --require ts-node/register .runtime/photo-recovery-real-browser.spec.ts
