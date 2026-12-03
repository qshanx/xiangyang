#!/usr/bin/env bash
# Local equivalent of all core-learning jobs. Requires Node 22, Chrome and PostgreSQL binaries.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
[[ "$#" == 0 || "$#" == 1 && ( "${1:-}" == --prepared || "${1:-}" == --prepared-browser-postgres || "${1:-}" == --prepared-photo-desktop-postgres || "${1:-}" == --prepared-desktop-browser-postgres ) ]] || { echo "Use a supported prepared mode from local CI" >&2; exit 2; }
browser_postgres_only=false
photo_desktop_only=false
desktop_browser_only=false
if [[ "${1:-}" == --prepared-browser-postgres || "${1:-}" == --prepared-photo-desktop-postgres || "${1:-}" == --prepared-desktop-browser-postgres ]]; then browser_postgres_only=true; fi
if [[ "${1:-}" == --prepared-photo-desktop-postgres ]]; then photo_desktop_only=true; fi
if [[ "${1:-}" == --prepared-desktop-browser-postgres ]]; then desktop_browser_only=true; fi
export CORE_CI_ARTIFACTS="$root/artifacts/core-learning"
mkdir -p "$CORE_CI_ARTIFACTS"
for binary in node npm initdb pg_ctl createdb; do command -v "$binary" >/dev/null || { echo "Required: $binary" >&2; exit 1; }; done
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 22 ]] || { echo 'Use Node 22, as in CI' >&2; exit 1; }
run() { local name="$1"; shift; "$@" 2>&1 | tee "$CORE_CI_ARTIFACTS/$name.log"; }
if [[ "$#" == 0 ]]; then
  run backend-install npm --prefix backend ci
  (cd backend && run prisma-generate npx prisma generate)
  run backend-build npm --prefix backend run build
  run frontend-install npm --prefix frontend ci
  run frontend-build npm --prefix frontend run build
fi
# Select unused ports instead of touching an existing developer service.
free_port() { node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
if [[ "$browser_postgres_only" == false ]]; then
  run gate-self-tests node --test scripts/test/core-learning-*.spec.mjs scripts/local-ci-contract.test.mjs
  node scripts/run-core-learning-tests.mjs backend
  node scripts/run-core-learning-tests.mjs frontend
  export CORE_CI_PREVIEW_PORT="$(free_port)"
  bash scripts/run-core-learning-browser.sh browser
fi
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
createdb -h 127.0.0.1 -p "$database_port" -U conversation_test coach_agent_browser
createdb -h 127.0.0.1 -p "$database_port" -U conversation_test photo_agent_browser_test
export WRONG_QUESTION_ACCEPTANCE_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$database_port/natural_conversation"
export LEARNING_PROJECT_TEST_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$database_port/learning_projects_test"
export COACH_AGENT_BROWSER_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$database_port/coach_agent_browser"
export PHOTO_AGENT_BROWSER_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$database_port/photo_agent_browser_test"
(cd backend && DATABASE_URL="$WRONG_QUESTION_ACCEPTANCE_DATABASE_URL" run wrongbook-schema npx prisma db push --skip-generate)
(cd backend && DATABASE_URL="$LEARNING_PROJECT_TEST_DATABASE_URL" run project-schema npx prisma db push --skip-generate)
(cd backend && DATABASE_URL="$COACH_AGENT_BROWSER_DATABASE_URL" run coach-agent-schema npx prisma db push --skip-generate)
(cd backend && DATABASE_URL="$PHOTO_AGENT_BROWSER_DATABASE_URL" run photo-agent-schema npx prisma db push --skip-generate)
if [[ "$browser_postgres_only" == false ]]; then node scripts/run-core-learning-tests.mjs postgres; fi
export CORE_CI_PORT="$(free_port)"
if [[ "$photo_desktop_only" == true ]]; then
  if [[ "${PHOTO_UPLOAD_RESUME_PILOT:-}" == 1 ]]; then
    : "${PHOTO_UPLOAD_RESUME_EVIDENCE:?Set the private upload-resume evidence directory}"
    : "${PHOTO_UPLOAD_RESUME_RECORDING:?Set the private upload-resume recording path}"
    (cd backend && run photo-upload-resume node --test --require ts-node/register test/photo-upload-resume.browser.postgres.integration.spec.ts)
  else
    (cd backend && PHOTO_AGENT_DESKTOP_ONLY=1 run photo-desktop-postgres node --test --require ts-node/register test/photo-page-agent-desktop-e2e.browser.postgres.integration.spec.ts)
  fi
else
  bash scripts/run-core-learning-browser.sh browser-postgres
  if [[ "$desktop_browser_only" == true ]]; then
    (cd backend && PHOTO_AGENT_DESKTOP_ONLY=1 run photo-agent-browser-postgres node --test --require ts-node/register test/photo-page-agent.browser.postgres.integration.spec.ts)
    (cd backend && PHOTO_AGENT_DESKTOP_ONLY=1 run photo-desktop-postgres node --test --require ts-node/register test/photo-page-agent-desktop-e2e.browser.postgres.integration.spec.ts)
    echo 'DESKTOP_ONLY_MOBILE_NOT_RUN'
  else
    (cd backend && run photo-agent-browser-postgres node --test --require ts-node/register test/photo-page-agent.browser.postgres.integration.spec.ts)
  fi
fi
if [[ "$photo_desktop_only" == true ]]; then
  echo "Photo desktop PostgreSQL diagnostic passed. Logs: $CORE_CI_ARTIFACTS"
elif [[ "$browser_postgres_only" == true ]]; then
  echo "Local core-learning PostgreSQL browser gate passed. Logs: $CORE_CI_ARTIFACTS"
else
  echo "All local core-learning gates passed. Logs: $CORE_CI_ARTIFACTS"
fi
