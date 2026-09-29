#!/usr/bin/env bash
# Only creates and destroys its own loopback PostgreSQL cluster; no caller DB URL.
set -euo pipefail
backend=$(cd "$(dirname "$0")/.." && pwd)
audit=${1:?Usage: bash scripts/rehearse-migrations.sh NEW_OUTPUT_DIRECTORY}
# Reserve a new directory atomically: never mix this run with earlier evidence.
mkdir -p "$(dirname "$audit")"
if ! mkdir "$audit"; then
  echo 'Output directory must not already exist; choose a new audit directory.' >&2
  exit 2
fi
audit=$(cd "$audit" && pwd)
prisma=${PRISMA_BIN:-$backend/node_modules/.bin/prisma}
prisma=$(cd "$(dirname "$prisma")" && pwd)/$(basename "$prisma")
root=$(mktemp -d "${TMPDIR:-/tmp}/xiangyang-migration-rehearsal.XXXXXX")
cleanup() {
  if [[ -f "$root/postgres.log" ]]; then cp "$root/postgres.log" "$audit/postgres.txt"; fi
  if [[ -f "$root/data/postmaster.pid" ]]; then
    pg_ctl -D "$root/data" -m fast -w stop >/dev/null
  fi
  rm -rf -- "$root"
}
trap cleanup EXIT
unset DATABASE_URL DIRECT_URL SHADOW_DATABASE_URL
export PRISMA_BIN="$prisma"
python3 "$backend/scripts/rebuild-initial-baseline.py" --check > "$audit/source-check.txt"
cp "$backend/prisma/schema.prisma" "$root/schema.prisma"
cp -R "$backend/prisma/migrations" "$root/migrations"
# Inject the fixture only into this script's private migration copy.
mkdir "$root/migrations/20260701000000_initial_baseline"
cp "$backend/scripts/fixtures/initial-baseline.sql" "$root/migrations/20260701000000_initial_baseline/migration.sql"
# Frozen SQL inventory, also used to check actual Prisma migration receipts.
python3 - "$root/migrations" > "$audit/migration-sha256.txt" <<'PY'
import hashlib, pathlib, sys
for p in sorted(pathlib.Path(sys.argv[1]).glob('*/migration.sql')):
    print(hashlib.sha256(p.read_bytes()).hexdigest(), p.parent.name)
PY
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
initdb -D "$root/data" -U codex --auth=trust > "$audit/initdb.txt"
pg_ctl -D "$root/data" -l "$root/postgres.log" -o "-h 127.0.0.1 -p $port -k $root" -w start >/dev/null
pg_url="postgresql://codex@127.0.0.1:$port"
createdb -h 127.0.0.1 -p "$port" -U codex before
mv "$root/migrations/20260701000000_initial_baseline" "$root/baseline"
if DATABASE_URL="$pg_url/before" "$prisma" migrate deploy --schema "$root/schema.prisma" > "$audit/empty-migration-failure.txt" 2>&1; then
  echo 'Expected the missing-baseline migration failure' >&2; exit 1
fi
for expected in 'P3018' '42P01' 'relation "users" does not exist'; do
  grep -F "$expected" "$audit/empty-migration-failure.txt" >/dev/null
done
mv "$root/baseline" "$root/migrations/20260701000000_initial_baseline"
createdb -h 127.0.0.1 -p "$port" -U codex after
export DATABASE_URL="$pg_url/after"
# This freshly created empty database has no applications, workers or data to back up.
# Permit the existing guarded cutover only here; never alter a caller database.
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c \
  "ALTER DATABASE after SET xiangyang.rag_cutover = 'on'" > "$audit/isolated-cutover-permit.txt"
"$prisma" migrate deploy --schema "$root/schema.prisma" > "$audit/full-chain.txt" 2>&1
"$prisma" migrate deploy --schema "$root/schema.prisma" > "$audit/replay.txt" 2>&1
grep -F 'No pending migrations to apply.' "$audit/replay.txt" >/dev/null
"$prisma" migrate status --schema "$root/schema.prisma" > "$audit/status.txt" 2>&1
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -At -F ' ' -c \
 'SELECT checksum, migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name' > "$audit/applied-sha256.txt"
diff -u "$audit/migration-sha256.txt" "$audit/applied-sha256.txt"
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$backend/scripts/verify-migration-baseline.sql" > "$audit/objects.txt"
# Diagnostic only: Prisma does not model every SQL trigger/check/composite FK.
"$prisma" migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$root/schema.prisma" --script > "$audit/current-schema-diff.txt"
printf 'PASS: missing baseline reproduced; full chain applied; receipts match; repeat deploy no-op; RAG guards present.\n' | tee "$audit/result.txt"
