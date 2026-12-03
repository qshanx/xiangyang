#!/usr/bin/env bash
# Disposable report database; no .env, staging service or external model is used.
set -euo pipefail
cd "$(dirname "$0")/.."
report_root=$(mktemp -d "${TMPDIR:-/tmp}/xiangyang-report-pg.XXXXXX")
cleanup() {
  if [[ -f "$report_root/data/postmaster.pid" ]]; then pg_ctl -D "$report_root/data" -m fast -w stop >/dev/null; fi
  rm -rf -- "$report_root"
}
trap cleanup EXIT
# CI cancellation must enter EXIT cleanup before the supervisor escalates.
trap 'exit 143' TERM
trap 'exit 130' INT
report_port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
report_url="postgresql://codex@127.0.0.1:$report_port/learning_report_test"
initdb -D "$report_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
pg_ctl -D "$report_root/data" -l "$report_root/postgres.log" -o "-h 127.0.0.1 -p $report_port -k $report_root" -w start >/dev/null
createdb -h 127.0.0.1 -p "$report_port" -U codex learning_report_test
# The schema immediately before report persistence is the baseline. Apply actual
# report SQL so its immutable-version trigger and ownership/lease guards are tested.
git show 06641f7b:backend/prisma/schema.prisma > "$report_root/baseline.prisma"
DATABASE_URL="$report_url" ./node_modules/.bin/prisma db push --schema "$report_root/baseline.prisma" --skip-generate >/dev/null
psql "$report_url" -v ON_ERROR_STOP=1 -f prisma/migrations/20260929000100_learning_reports/migration.sql >/dev/null
psql "$report_url" -v ON_ERROR_STOP=1 -f prisma/migrations/20260929101500_report_candidate_snapshot/migration.sql >/dev/null
psql "$report_url" -v ON_ERROR_STOP=1 -f prisma/migrations/20261022150000_coach_agent_state/migration.sql >/dev/null
psql "$report_url" -v ON_ERROR_STOP=1 -f prisma/migrations/20261026140000_photo_page_agent/migration.sql >/dev/null
psql "$report_url" -v ON_ERROR_STOP=1 -f prisma/migrations/20261203140000_coach_textbook_retrieval_trace/migration.sql >/dev/null
export LEARNING_REPORT_TEST_DATABASE_URL="$report_url"
if [[ "$#" -gt 0 ]]; then
  node --test --test-concurrency=1 --require ts-node/register "$@"
else
  node --test --test-concurrency=1 --require ts-node/register \
    test/report-candidate.postgres.spec.ts test/learning-report-store.postgres.spec.ts test/student-report-tool.spec.ts \
    test/parent-learning-report.http.spec.ts test/learning-report-e2e.postgres.spec.ts
fi
