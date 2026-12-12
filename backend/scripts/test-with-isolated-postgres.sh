#!/usr/bin/env bash
# Run the full regression suite against an ephemeral loopback-only PostgreSQL cluster.
# Requires installed PostgreSQL binaries and the existing local textbook evidence in backend/reports.
set -euo pipefail
if [[ "$#" -gt 1 || ( "$#" == 1 && "$1" != "--database-only" && "$1" != "--ci" ) ]]; then
  echo 'Usage: bash scripts/test-with-isolated-postgres.sh [--database-only|--ci]' >&2
  exit 2
fi
backend_dir=$(cd "$(dirname "$0")/.." && pwd)
cd "$backend_dir"
pg_bin=$(dirname "$(command -v pg_ctl)")
regression_root=$(mktemp -d "${TMPDIR:-/tmp}/xiangyang-regression-pg.XXXXXX")
cleanup() {
  if [[ -f "$regression_root/data/postmaster.pid" ]]; then
    "$pg_bin/pg_ctl" -D "$regression_root/data" -m fast -w stop >/dev/null
  fi
  rm -rf -- "$regression_root"
}
trap cleanup EXIT
# CI cancellation must enter EXIT cleanup before the supervisor escalates.
trap 'exit 143' TERM
trap 'exit 130' INT
regression_port=$(node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
regression_url="postgresql://codex@127.0.0.1:$regression_port/xiangyang_regression"
"$pg_bin/initdb" -D "$regression_root/data" -U codex --auth-local=trust --auth-host=trust >/dev/null
"$pg_bin/pg_ctl" -D "$regression_root/data" -l "$regression_root/postgres.log" -o "-h 127.0.0.1 -p $regression_port -k $regression_root" -w start >/dev/null
"$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex xiangyang_regression
# The repository begins with incremental migrations, so use the schema immediately
# before B1 as its baseline, then apply the actual B1 and #107 guard migrations.
git show 3f9b0291e6228efd851bb54450f6ef74f809deb1^:backend/prisma/schema.prisma > "$regression_root/pre-b1.prisma"
DATABASE_URL="$regression_url" ./node_modules/.bin/prisma db push --schema "$regression_root/pre-b1.prisma" --skip-generate >/dev/null
"$pg_bin/psql" "$regression_url" -v ON_ERROR_STOP=1 \
  -f prisma/migrations/20260828110000_add_document_versioning_b1/migration.sql \
  -f prisma/migrations/20260828120000_add_document_version_root_compatibility_projection/migration.sql >/dev/null
# Add later fields required by the current generated client. Never regenerate the client here.
node - "$regression_root/pre-rag.prisma" <<'JS'
const fs = require('fs');
const source = fs.readFileSync('prisma/schema.prisma', 'utf8')
  // Rehearse migration-owned telemetry tables in their actual schema below.
  .replace(/^  textbookRetrievalTrace .*\n/gm, '')
  .replace(/^model JourneyLatency \{[\s\S]*?^\}\n/gm, '')
  .replace(/^model AiCallMetric \{[\s\S]*?^\}\n/gm, '')
  .replace(/^  administrativeClasses Class\[\].*\n/m, '')
  .replace(/^  schoolId +Int\? +@map\("school_id"\).*\n/m, '')
  .replace(/^  school +School\?.*\n/m, '')
  .replace(/^  @@index\(\[schoolId\]\)\n/m, '')
  .replace(/^  ownedTeachingClasses Class\[\] @relation\("TeachingClassOwner"\)\n/m, '')
  .replace(/^  teachingOwnerId Int\?.*\n/m, '')
  .replace(/^  teachingOwner User\?.*\n/m, '')
  .replace(/^  teachingInvite(?:Code|Paused) .*\n/gm, '')
  .replace(/^  teacherClosedAt .*\n/m, '')
  .replace(/^  @@unique\(\[teachingOwnerId, gradeId, name\]\)\n/m, '')
  .replace(/^\s*@@schema\([^\n]*\)\n/gm, '')
  .replace(/^\s*schemas = .*\n/gm, '')
  .replace(/^\s*previewFeatures = \["multiSchema"\]\n/gm, '');
fs.writeFileSync(process.argv[2], source);
JS
DATABASE_URL="$regression_url" ./node_modules/.bin/prisma db push --schema "$regression_root/pre-rag.prisma" --skip-generate --accept-data-loss >/dev/null
# Prisma represents these as indexes/different relation names. Restore the exact
# migration-owned constraints after db push, including the composite same-root FK.
"$pg_bin/psql" "$regression_url" -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
ALTER TABLE knowledge_document_versions ADD CONSTRAINT knowledge_document_versions_document_generation_key UNIQUE (document_id, generation);
ALTER TABLE knowledge_document_versions ADD CONSTRAINT knowledge_document_versions_document_idempotency_key UNIQUE (document_id, idempotency_key);
ALTER TABLE knowledge_documents ADD CONSTRAINT knowledge_documents_ready_pointer_fkey FOREIGN KEY (current_ready_version_document_id, current_ready_version_id) REFERENCES knowledge_document_versions(document_id, id) ON DELETE RESTRICT;
SQL
PGOPTIONS="-c xiangyang.rag_cutover=on" "$pg_bin/psql" "$regression_url" -v ON_ERROR_STOP=1 -f prisma/migrations/20260920220000_activate_rag_schema/migration.sql >/dev/null
"$pg_bin/psql" "$regression_url" -v ON_ERROR_STOP=1 \
  -f prisma/migrations/20260909080000_ai_call_metrics/migration.sql \
  -f prisma/migrations/20260914100000_ai_call_latency_details/migration.sql \
  -f prisma/migrations/20261006090000_photo_study_client_latency_trace/migration.sql \
  -f prisma/migrations/20261002100000_telemetry_journey_latency/migration.sql \
  -f prisma/migrations/20261201203000_teaching_class_owner/migration.sql \
  -f prisma/migrations/20261202120000_teaching_class_shared_invite/migration.sql \
  -f prisma/migrations/20261202130000_teaching_class_task_closure/migration.sql \
  -f prisma/migrations/20261203140000_coach_textbook_retrieval_trace/migration.sql \
  -f prisma/migrations/20261203140100_coach_textbook_usage_index/migration.sql \
  -f prisma/migrations/20261203140200_coach_v2_textbook_sources_index/migration.sql \
  -f prisma/migrations/20261203140300_coach_textbook_failure_index/migration.sql \
  -f prisma/migrations/20261203140400_coach_v2_textbook_failure_index/migration.sql >/dev/null
export DATABASE_URL="$regression_url"
export ISSUE107_DATABASE_URL="$regression_url"
export ISSUE693_DATABASE_URL="$regression_url"
export ISSUE694_DATABASE_URL="$regression_url"
export NOTEBOOK_TEST_DATABASE_URL="$regression_url"
export AI_METRICS_TEST_DATABASE_URL="$regression_url"
# The school and Class tables already exist, with the owner added just above.
"$pg_bin/psql" "$regression_url" -v ON_ERROR_STOP=1 -f prisma/migrations/20261202150000_administrative_class_school/migration.sql >/dev/null
export VOCABULARY_LEARNING_TEST_DATABASE_URL="$regression_url"
export TEACHING_CLASS_TEST_DATABASE_URL="$regression_url"
selected_teaching_invite=$(node -e 'const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null; if (files !== null && !Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array"); console.log(files === null || files.includes("test/teaching-class-invite.postgres.integration.spec.ts") ? "1" : "0")')
if [[ "$selected_teaching_invite" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression teaching_class_invite_test
  export TEACHING_CLASS_INVITE_TEST_DATABASE_URL="postgresql://codex@127.0.0.1:$regression_port/teaching_class_invite_test"
fi
selected_teaching_class_exit=$(node -e 'const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null; if (files !== null && !Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array"); console.log(files === null || files.includes("test/teaching-class-exit.postgres.integration.spec.ts") ? "1" : "0")')
if [[ "$selected_teaching_class_exit" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression teaching_class_exit_test
  export TEACHING_CLASS_EXIT_TEST_DATABASE_URL="postgresql://codex@127.0.0.1:$regression_port/teaching_class_exit_test"
fi
# Agent persistence uses a dedicated synthetic database so concurrent legacy
# conversation tests cannot erase its ownership/idempotency fixtures.
selected_coach_agent=$(node -e 'const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null; if (files !== null && !Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array"); console.log(files === null || files.includes("test/coach-agent.postgres.integration.spec.ts") ? "1" : "0")')
if [[ "$selected_coach_agent" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression coach_agent_test
  export COACH_AGENT_TEST_DATABASE_URL="postgresql://codex@127.0.0.1:$regression_port/coach_agent_test"
fi
# #1074 exercises its authenticated Nest HTTP import/read/recovery path against
# a separate current-schema database, rather than sharing fixture state with
# the broad regression suite.
unset ISSUE1074_DATABASE_URL
selected_issue1074=$(node ../scripts/local-ci-backend-selection.mjs --issue1074)
if [[ "$selected_issue1074" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex issue1074_structured_rag
  export ISSUE1074_DATABASE_URL="postgresql://codex@127.0.0.1:$regression_port/issue1074_structured_rag"
  DATABASE_URL="$ISSUE1074_DATABASE_URL" ./node_modules/.bin/prisma db push --schema prisma/schema.prisma --skip-generate >/dev/null
fi
# Version protection and review tests require a dedicated vocabulary database.
# Do not enable unrelated suites when a module supplied its selected test files.
selected_vocabulary=$(node -e 'const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null; if (files !== null && !Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array"); console.log(files === null || files.some(file => ["test/vocabulary-version-protection.postgres.spec.ts", "test/vocabulary-context-review.postgres.spec.ts"].includes(file)) ? "1" : "0")')
if [[ "$selected_vocabulary" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression vocabulary_regression
  vocabulary_url="postgresql://codex@127.0.0.1:$regression_port/vocabulary_regression"
  export VOCABULARY_VERSION_PROTECTION_TEST_DATABASE_URL="$vocabulary_url"
  export VOCABULARY_ADAPTATION_DATABASE_URL="$vocabulary_url"
fi
# Grade 9 reviewable textbook synchronization mutates a fixed catalog profile.
# Keep it isolated from the generic regression database and only create it when
# its real PostgreSQL test is selected.
selected_grade9_sync=$(node -e 'const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null; if (files !== null && !Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array"); console.log(files === null || files.includes("test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts") ? "1" : "0")')
if [[ "$selected_grade9_sync" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression grade9_regression
  grade9_url="postgresql://codex@127.0.0.1:$regression_port/grade9_regression"
  export GRADE9_TEACHER_REVIEWABLE_SYNC_TEST_DATABASE_URL="$grade9_url"
fi
selected_grade8_vector=$(node -e 'const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null; if (files !== null && !Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array"); console.log(files === null || files.includes("test/grade8-vector-jsonb.postgres.integration.spec.ts") ? "1" : "0")')
if [[ "$selected_grade8_vector" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression issue1117_vector_jsonb
  export ISSUE1117_VECTOR_DATABASE_URL="postgresql://codex@127.0.0.1:$regression_port/issue1117_vector_jsonb"
fi
selected_pdf_import=$(node -e 'const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null; console.log(!files || files.includes("test/textbook-pdf-import.postgres.integration.spec.ts") ? "1" : "0")')
if [[ "$selected_pdf_import" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression textbook_pdf_import
  export TEXTBOOK_PDF_IMPORT_TEST_URL="postgresql://codex@127.0.0.1:$regression_port/textbook_pdf_import"
fi
# Opt-in combined real Chromium/Nest/PG test serves the caller's freshly built student bundle.
unset TEXTBOOK_PDF_FLOW_TEST_URL TEXTBOOK_MATH_FLOW_TEST_URL
if [[ "${TEXTBOOK_PDF_FLOW_BROWSER:-}" == 1 ]]; then
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression textbook_pdf_flow
  export TEXTBOOK_PDF_FLOW_TEST_URL="postgresql://codex@127.0.0.1:$regression_port/textbook_pdf_flow"
  # Browser files run concurrently and create the same roles and grades.
  "$pg_bin/createdb" -h 127.0.0.1 -p "$regression_port" -U codex -T xiangyang_regression textbook_math_flow
  export TEXTBOOK_MATH_FLOW_TEST_URL="postgresql://codex@127.0.0.1:$regression_port/textbook_math_flow"
fi
run_learning_report_tests_if_selected() {
  # Module CI passes the exact selected test set. Do not append the independent
  # learning-report suite unless it was selected; full backend CI keeps it.
  if [[ -z "${LOCAL_CI_TEST_FILES:-}" ]]; then
    bash scripts/test-learning-report-postgres.sh
    return
  fi
  local selected_report
  selected_report=$(node -e 'const files = JSON.parse(process.env.LOCAL_CI_TEST_FILES); if (!Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array"); console.log(files.includes("test/learning-report-e2e.postgres.spec.ts") ? "1" : "0")')
  if [[ "$selected_report" == 1 ]]; then
    bash scripts/test-learning-report-postgres.sh
  fi
}
if [[ "${1:-}" == "--database-only" && "$#" == 1 ]]; then
  database_tests=()
  while IFS= read -r database_test; do
    [[ -n "$database_test" ]] && database_tests+=("$database_test")
  done < <(node -e '
    const defaults = [
      "test/document-versioning-postgres.integration.spec.ts",
      "test/textbook-pdf-import.postgres.integration.spec.ts",
      "test/five-step-completion-evidence.postgres.integration.spec.ts",
      "test/five-step-reflection-atomic.postgres.integration.spec.ts",
      "test/grade9-teacher-reviewable-sync.postgres.integration.spec.ts",
    ];
    const files = process.env.LOCAL_CI_TEST_FILES ? JSON.parse(process.env.LOCAL_CI_TEST_FILES) : null;
    if (files !== null && !Array.isArray(files)) throw new Error("LOCAL_CI_TEST_FILES must be an array");
    for (const file of files === null ? defaults : defaults.filter(file => files.includes(file))) console.log(file);
  ')
  if [[ "${#database_tests[@]}" -gt 0 ]]; then
    node --test --require ts-node/register "${database_tests[@]}"
  fi
elif [[ "${1:-}" == "--ci" ]]; then
  npm run test:ci
  run_learning_report_tests_if_selected
else
  npm test
  run_learning_report_tests_if_selected
fi
