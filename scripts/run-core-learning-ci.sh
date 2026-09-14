#!/usr/bin/env bash
# Local equivalent of all core-learning jobs. Requires Node 22, Chrome and PostgreSQL binaries.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
[[ "$#" == 0 || "$#" == 1 && "${1:-}" == --prepared ]] || { echo "Use no arguments, or --prepared from the full local CI" >&2; exit 2; }
export CORE_CI_ARTIFACTS="$root/artifacts/core-learning"
mkdir -p "$CORE_CI_ARTIFACTS"
for binary in node npm initdb pg_ctl createdb; do command -v "$binary" >/dev/null || { echo "Required: $binary" >&2; exit 1; }; done
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]] || { echo 'Use Node 22, as in CI' >&2; exit 1; }
run() { local name="$1"; shift; "$@" 2>&1 | tee "$CORE_CI_ARTIFACTS/$name.log"; }
if [[ "${1:-}" != --prepared ]]; then
  run backend-install npm --prefix backend ci
  (cd backend && run prisma-generate npx prisma generate)
  run backend-build npm --prefix backend run build
  run frontend-install npm --prefix frontend ci
  run frontend-build npm --prefix frontend run build
fi
run gate-self-tests node --test scripts/test/core-learning-*.spec.mjs scripts/local-ci-contract.test.mjs
node scripts/run-core-learning-tests.mjs backend
node scripts/run-core-learning-tests.mjs frontend
# Select unused ports instead of touching an existing developer service.
free_port() { node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
export CORE_CI_PREVIEW_PORT="$(free_port)"
bash scripts/run-core-learning-browser.sh browser
database_dir="$(mktemp -d "/tmp/xiangyang-core-ci.XXXXXX")"
cleanup() {
  pg_ctl -D "$database_dir" -m fast -w stop >/dev/null 2>&1 || true
  rm -rf "$database_dir"
}
trap cleanup EXIT
database_port="$(free_port)"
run postgres-init initdb -D "$database_dir" -U conversation_test -A trust
pg_ctl -D "$database_dir" -l "$CORE_CI_ARTIFACTS/postgres.log" -o "-h 127.0.0.1 -p $database_port -k $database_dir" -w start
createdb -h 127.0.0.1 -p "$database_port" -U conversation_test natural_conversation
createdb -h 127.0.0.1 -p "$database_port" -U conversation_test learning_projects_test
export WRONG_QUESTION_ACCEPTANCE_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$database_port/natural_conversation"
export LEARNING_PROJECT_TEST_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$database_port/learning_projects_test"
(cd backend && DATABASE_URL="$WRONG_QUESTION_ACCEPTANCE_DATABASE_URL" run wrongbook-schema npx prisma db push --skip-generate)
(cd backend && DATABASE_URL="$LEARNING_PROJECT_TEST_DATABASE_URL" run project-schema npx prisma db push --skip-generate)
node scripts/run-core-learning-tests.mjs postgres
export CORE_CI_PORT="$(free_port)"
bash scripts/run-core-learning-browser.sh browser-postgres
echo "All local core-learning gates passed. Logs: $CORE_CI_ARTIFACTS"
