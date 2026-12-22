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
# CI cancellation must enter EXIT cleanup before the supervisor escalates.
trap 'exit 143' TERM
trap 'exit 130' INT
port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
export PHOTO_STUDY_TEST_DATABASE_URL="postgresql://codex@127.0.0.1:$port/photo_study_test"
export DATABASE_URL="$PHOTO_STUDY_TEST_DATABASE_URL"
export JWT_SECRET='photo-study-isolated-secret'
"$pg_bin/initdb" -D "$test_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
"$pg_bin/pg_ctl" -D "$test_root/data" -l "$test_root/server.log" -o "-h 127.0.0.1 -p $port -k $test_root" -w start >/dev/null
"$pg_bin/createdb" -h 127.0.0.1 -p "$port" -U codex photo_study_test
# Pin the approved main baseline before applying the phase A migration.
git show 7789e527a506cc1f22ba33d5b02df0d610848f14:backend/prisma/schema.prisma > "$test_root/pre-task.prisma"
./node_modules/.bin/prisma db push --schema "$test_root/pre-task.prisma" --skip-generate >/dev/null
./node_modules/.bin/prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$test_root/pre-task.prisma" > "$test_root/baseline-diff.txt"
# School organization depends only on the users table in this baseline.
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261202000000_school_organization/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002000000_photo_question_confirmation/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002001000_photo_recognition_evidence/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002002000_photo_structure_lineage/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002003000_photo_group_presentation/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002004000_photo_effective_enrollment/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002005000_photo_group_view_state/migration.sql >/dev/null
# Keep the isolated upgrade database aligned with the current application schema.
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002100000_telemetry_journey_latency/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261006090000_photo_study_client_latency_trace/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261002220000_lesson_animation_progress/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261003010000_vocabulary_original_order/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261021010000_expand_document_version_content_type/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261022150000_coach_agent_state/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261024210000_product_analytics_experience_timing/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261026140000_photo_page_agent/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261101010000_photo_saved_questions/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261201090000_wrong_question_review_schedule/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261201140000_wrong_question_reflection/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261201203000_teaching_class_owner/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261202120000_teaching_class_shared_invite/migration.sql >/dev/null
  "$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261202130000_teaching_class_task_closure/migration.sql >/dev/null
./node_modules/.bin/prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma > "$test_root/schema-diff.txt"
# Keep the pre-assignment diff and reconcile the schema after the school migration.
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/migrations/20261202150000_administrative_class_school/migration.sql >/dev/null
"$pg_bin/psql" "$DATABASE_URL" -v ON_ERROR_STOP=1 \
  -f prisma/migrations/20261203140000_coach_textbook_retrieval_trace/migration.sql \
  -f prisma/migrations/20261203140100_coach_textbook_usage_index/migration.sql \
  -f prisma/migrations/20261203140200_coach_v2_textbook_sources_index/migration.sql \
  -f prisma/migrations/20261203140300_coach_textbook_failure_index/migration.sql \
  -f prisma/migrations/20261203140400_coach_v2_textbook_failure_index/migration.sql \
  -f prisma/migrations/20261210220000_bind_test_center_question_reviews/migration.sql \
  -f prisma/migrations/20261214193000_coach_presentation_check/migration.sql \
  -f prisma/migrations/20261221172000_coach_illustration_daily/migration.sql \
  -f prisma/migrations/20261222153000_coach_illustration_remove_daily_caps/migration.sql >/dev/null
./node_modules/.bin/prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma > "$test_root/school-schema-diff.txt"
cmp "$test_root/baseline-diff.txt" "$test_root/school-schema-diff.txt" || {
  sed -n '1,120p' "$test_root/school-schema-diff.txt"
  exit 1
}
node --test --require ts-node/register test/photo-study-batch.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-direct-map.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-coaching.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-study-collection.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-study-manual-real-http.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-study-revision.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-source-first.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-subject-collection.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-page-agent.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-agent-model.postgres.integration.spec.ts
node --test --require ts-node/register test/photo-page-agent.real.postgres.integration.spec.ts
