#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
pg_bin=/opt/homebrew/bin
test_root=$(mktemp -d "${TMPDIR:-/tmp}/xiangyang-photo-study.XXXXXX")
cleanup() {
  if [[ -f "$test_root/data/postmaster.pid" ]]; then "$pg_bin/pg_ctl" -D "$test_root/data" -m fast -w stop >/dev/null; fi
  rm -rf -- "$test_root"
}
trap cleanup EXIT
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export PHOTO_STUDY_TEST_DATABASE_URL="postgresql://codex@127.0.0.1:$port/photo_study_test"
export DATABASE_URL="$PHOTO_STUDY_TEST_DATABASE_URL"
export JWT_SECRET='photo-study-isolated-secret'
"$pg_bin/initdb" -D "$test_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
"$pg_bin/pg_ctl" -D "$test_root/data" -l "$test_root/server.log" -o "-h 127.0.0.1 -p $port -k $test_root" -w start >/dev/null
"$pg_bin/createdb" -h 127.0.0.1 -p "$port" -U codex photo_study_test
git show 2952ea029743a9f5b11892fee168f50abb89fb8b:backend/prisma/schema.prisma > "$test_root/pre-task.prisma"
./node_modules/.bin/prisma db push --schema "$test_root/pre-task.prisma" --skip-generate >/dev/null
./node_modules/.bin/prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$test_root/pre-task.prisma" > "$test_root/baseline-diff.txt"
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20260921180000_chat_process/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20260926090000_photo_study/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20260926170000_vocabulary_context_review/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20260927000000_manual_photo_collection/migration.sql >/dev/null
./node_modules/.bin/prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma > "$test_root/schema-diff.txt"
cmp "$test_root/baseline-diff.txt" "$test_root/schema-diff.txt" || { sed -n '1,120p' "$test_root/schema-diff.txt"; exit 1; }
node --test --require ts-node/register test/photo-study-batch.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-coaching.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-study-collection.postgres.integration.spec.ts
