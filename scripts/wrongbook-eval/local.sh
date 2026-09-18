#!/usr/bin/env bash
# Isolated local runner: full real Nest/database flow, synthetic student, optional real model.
set -euo pipefail
cd "$(dirname "$0")/../.."
mode=${1:-controlled}
[[ "$mode" == controlled || "$mode" == real ]] || { echo 'Usage: bash scripts/wrongbook-eval/local.sh controlled|real [runner options]'; exit 1; }
[[ $# == 0 ]] || shift
[[ -d backend/node_modules ]] || { echo '先运行 npm --prefix backend ci，再运行 npm --prefix backend run prisma:generate'; exit 1; }
pg_bin=${WRONGBOOK_EVAL_PG_BIN:-/opt/homebrew/opt/postgresql@16/bin}
[[ -x "$pg_bin/pg_ctl" ]] || { echo '设置 WRONGBOOK_EVAL_PG_BIN 为 PostgreSQL bin 目录'; exit 1; }
[[ "$mode" != real || ( -n "${WRONGBOOK_EVAL_CONFIG_ENV:-}" && -n "${WRONGBOOK_EVAL_MODEL_ID:-}" ) ]] || { echo '真实模型需要 WRONGBOOK_EVAL_CONFIG_ENV 和 WRONGBOOK_EVAL_MODEL_ID'; exit 1; }
root=$(mktemp -d "${TMPDIR:-/tmp}/wrongbook-eval-pg.XXXXXX")
server_pid=''
cleanup(){
  if [[ -n "$server_pid" ]]; then kill "$server_pid" 2>/dev/null || true; wait "$server_pid" 2>/dev/null || true; fi
  if [[ -f "$root/data/postmaster.pid" ]]; then "$pg_bin/pg_ctl" -D "$root/data" -m fast -w stop >/dev/null; fi
  rm -rf -- "$root"
}
trap cleanup EXIT
free_port(){ node -e 'const s=require("net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'; }
pg_port=$(free_port)
export WRONGBOOK_EVAL_PORT=$(free_port)
export WRONGBOOK_EVAL_DATABASE_URL="postgresql://conversation_test@127.0.0.1:$pg_port/wrongbook_eval"
export WRONGBOOK_EVAL_MODEL_KIND="$mode"
export WRONGBOOK_EVAL_TOKEN='wrongbook-eval-local'
"$pg_bin/initdb" -D "$root/data" -U conversation_test --auth-local=trust --auth-host=trust >/dev/null
"$pg_bin/pg_ctl" -D "$root/data" -l "$root/pg.log" -o "-h 127.0.0.1 -p $pg_port -k $root" -w start >/dev/null
"$pg_bin/createdb" -h 127.0.0.1 -p "$pg_port" -U conversation_test wrongbook_eval
DATABASE_URL="$WRONGBOOK_EVAL_DATABASE_URL" backend/node_modules/.bin/prisma db push --schema backend/prisma/schema.prisma --skip-generate > "$root/schema.log" 2>&1
(cd backend && exec node --require ts-node/register test/fixtures/wrongbook-eval-server.ts) > "$root/server.log" 2>&1 &
server_pid=$!
ready=false
for ((i=0;i<45;i++)); do
  if curl --silent -H 'Authorization: Bearer wrongbook-eval-local' "http://127.0.0.1:$WRONGBOOK_EVAL_PORT/api/student/wrong-questions/0/coaching" | rg -q '404|错题不存在'; then ready=true; break; fi
  kill -0 "$server_pid" 2>/dev/null || { echo '隔离服务启动失败，未读取任何学生记录。'; exit 1; }
  sleep 1
done
[[ "$ready" == true ]] || { echo '隔离服务启动超时'; exit 1; }
node --experimental-strip-types scripts/wrongbook-eval/run.mjs --execute --base-url "http://127.0.0.1:$WRONGBOOK_EVAL_PORT" --model-kind "$mode" --model-label "${WRONGBOOK_EVAL_MODEL_LABEL:-local-$mode}" "$@"
