#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$(mktemp -d /private/tmp/chat-process-test.XXXXXX)
cleanup() {
  [[ -z "${vite_pid:-}" ]] || kill "$vite_pid" 2>/dev/null || true
  pg_ctl -D "$root/data" -m immediate -w stop >/dev/null 2>&1 || true
  rm -rf "$root"
}
trap cleanup EXIT
free_port() { node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
port=$(free_port)
export CHAT_PROCESS_DATABASE_URL="postgresql://codex@127.0.0.1:$port/chat_process_test"
initdb -D "$root/data" -U codex --auth=trust >/dev/null
pg_ctl -D "$root/data" -l "$root/pg.log" -o "-h 127.0.0.1 -p $port -k $root" -w start >/dev/null
createdb -h 127.0.0.1 -p "$port" -U codex chat_process_test
# Rehearse additive migration against the actual schema with just this change removed.
node - "$root/baseline.prisma" <<'JS'
const fs = require('fs')
fs.writeFileSync(process.argv[2], fs.readFileSync('backend/prisma/schema.prisma','utf8').replace(/model ChatMessage \{[\s\S]*?\n\}/, model => model.replace(/^  requestKey   .*\n|^  requestHash  .*\n|^  @@unique\(\[sessionId, requestKey\]\).*\n/gm,'')))
JS
DATABASE_URL="$CHAT_PROCESS_DATABASE_URL" ./backend/node_modules/.bin/prisma db push --schema "$root/baseline.prisma" --skip-generate >/dev/null
psql "$CHAT_PROCESS_DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/prisma/migrations/20260921180000_chat_process/migration.sql >/dev/null
if [[ "${1:-}" == --browser ]]; then
  export CHAT_PROCESS_API_PORT=$(free_port)
  browser_port=$(free_port)
  VITE_API_PROXY_TARGET=http://127.0.0.1:$CHAT_PROCESS_API_PORT ./frontend/node_modules/.bin/vite frontend --config frontend/vite.config.ts --host 127.0.0.1 --port "$browser_port" --strictPort > "$root/vite.log" 2>&1 &
  vite_pid=$!
  export CHAT_PROCESS_BROWSER_URL=http://127.0.0.1:$browser_port
  for _ in $(seq 1 30); do curl --silent --fail "$CHAT_PROCESS_BROWSER_URL" >/dev/null && break; sleep 1; done
fi
cd backend
export LEARNING_EVIDENCE_SOURCE_VERSION_SECRET='synthetic-process-evidence-secret-474-only'
node --test --require ts-node/register test/chat-process.postgres.integration.spec.ts
