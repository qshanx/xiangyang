#!/usr/bin/env bash
# Targeted real PostgreSQL migration + AI context checks; no production access.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d "${TMPDIR:-/tmp}/rag-cutover-test.XXXXXX")
cleanup() { pg_ctl -D "$root/data" -m fast -w stop >/dev/null 2>&1 || true; rm -rf "$root"; }
trap cleanup EXIT
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
initdb -D "$root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$root/data" -l "$root/postgres.log" -o "-h 127.0.0.1 -p $port -k $root" -w start >/dev/null
node - "$root" <<'JS'
const fs=require('fs');const path=require('path');const root=process.argv[2];
let schema=fs.readFileSync('prisma/schema.prisma','utf8').replace(/^\s*@@schema\([^\n]*\)\n/gm,'').replace(/^\s*schemas = .*\n/gm,'').replace(/^\s*previewFeatures = \["multiSchema"\]\n/gm,'');
fs.writeFileSync(path.join(root,'before.prisma'),schema);
// Use the actual repository trigger definitions, not mocks of their behavior.
let guards=[];
for(const dir of fs.readdirSync('prisma/migrations').sort()){
 if(dir>='20260920220000_activate_rag_schema')continue;
 const file=path.join('prisma/migrations',dir,'migration.sql');if(!fs.existsSync(file))continue;
 const sql=fs.readFileSync(file,'utf8');
 guards.push(...sql.matchAll(/CREATE (?:OR REPLACE )?FUNCTION\b[\s\S]*?\$\$[\s\S]*?\$\$[^;]*;/g));
 guards.push(...sql.matchAll(/CREATE (?:CONSTRAINT )?TRIGGER\b[\s\S]*?;/g));
}
fs.writeFileSync(path.join(root,'guards.sql'),guards.map(m=>m[0]).join('\n'));
JS
for mode in empty stage1; do
  createdb -h 127.0.0.1 -p "$port" -U codex "rag_test_$mode"
  export DATABASE_URL="postgresql://codex@127.0.0.1:$port/rag_test_$mode"
  DATABASE_URL="$DATABASE_URL" ./node_modules/.bin/prisma db push --schema "$root/before.prisma" --skip-generate >/dev/null
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f "$root/guards.sql" >/dev/null
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f test/fixtures/rag-cutover-before.sql >/dev/null
  if [[ "$mode" == stage1 ]]; then
    psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f test/fixtures/rag-cutover-stage1.sql >/dev/null
  fi
  # Changes after the initial snapshot must survive the activation.
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "UPDATE public.knowledge_chunks SET content='RAG_CURRENT_FACT' WHERE chunk_index=0; DELETE FROM public.knowledge_chunks WHERE chunk_index=1; INSERT INTO public.knowledge_chunks(document_id,chunk_index,content,content_hash) SELECT id,2,'RAG_ADDED_FACT',repeat('b',64) FROM public.knowledge_documents;" >/dev/null
  if psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f prisma/migrations/20260920220000_activate_rag_schema/migration.sql >"$root/ungated.log" 2>&1; then
    echo 'ERROR: maintenance gate did not reject unapproved activation' >&2; exit 1
  fi
  # Inject a late failure after the namespace exchange; verify DDL/data rollback.
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
CREATE FUNCTION public.cutover_invalid_reference() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN PERFORM id FROM public.knowledge_documents; RETURN NEW; END $$;
SQL
  if PGOPTIONS='-c xiangyang.rag_cutover=on' psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f prisma/migrations/20260920220000_activate_rag_schema/migration.sql >"$root/rollback.log" 2>&1; then
    echo 'ERROR: unsafe explicit-public trigger reference accepted' >&2; exit 1
  fi
  grep -q 'Explicit public reference' "$root/rollback.log"
  psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
DO $$ BEGIN
 IF EXISTS(SELECT FROM public.cutover_test_identity WHERE live_oid<>to_regclass('public.'||name)::oid)
  OR EXISTS(SELECT FROM pg_namespace WHERE nspname='_rag_cutover_stage') THEN
  RAISE EXCEPTION 'Failed activation did not roll back';
 END IF;
 IF to_regclass('rag.knowledge_chunks') IS NOT NULL THEN
  IF NOT EXISTS(SELECT FROM rag.knowledge_chunks WHERE content='DELETED_FACT') THEN
   RAISE EXCEPTION 'Failed activation overwrote the stage1 snapshot';
  END IF;
 END IF;
END $$;
DROP FUNCTION public.cutover_invalid_reference();
SQL
  PGOPTIONS='-c xiangyang.rag_cutover=on' psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f prisma/migrations/20260920220000_activate_rag_schema/migration.sql >"$root/migration.log"
  echo "Testing $mode pre-cutover database"
  RAG_CUTOVER_DATABASE_URL="$DATABASE_URL" node --test --require ts-node/register test/rag-schema-cutover.postgres.integration.spec.ts
  ISSUE_B2B_DATABASE_URL="$DATABASE_URL" node --test --require ts-node/register test/document-version-write-cutover.spec.ts
  if PGOPTIONS='-c xiangyang.rag_cutover=on' psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f prisma/migrations/20260920220000_activate_rag_schema/migration.sql >"$root/repeat.log" 2>&1; then
    echo 'ERROR: repeated activation was accepted' >&2; exit 1
  fi
done
