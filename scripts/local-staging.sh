#!/usr/bin/env bash
# 本地 staging：数据库和运行配置均在 .local-staging；sync 从国内真实库刷新快照。
set -Eeuo pipefail

# Keep the caller's supported Node version ahead of optional tool directories.
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

root=$(cd "$(dirname "$0")/.." && pwd)
staging="$root/.local-staging"
runtime="$staging/runtime"
pg_root="$staging/postgres"
pg_data="$pg_root/data"
pg_log="$pg_root/postgres.log"
env_file="$staging/backend.env"
# An optional private instance configuration keeps acceptance worktrees isolated.
if [[ -f "$staging/instance.env" ]]; then
  # shellcheck disable=SC1090
  source "$staging/instance.env"
fi
instance="${LOCAL_STAGING_INSTANCE:-}"
[[ -z "$instance" || "$instance" =~ ^[a-z0-9-]+$ ]] || { echo '非法 staging 实例名称' >&2; exit 2; }
shared_gateway="${LOCAL_STAGING_SHARED_GATEWAY:-0}"
[[ "$shared_gateway" == 0 || "$shared_gateway" == 1 ]] || { echo '非法 staging 共享 gateway 配置' >&2; exit 2; }
export LOCAL_STAGING_SHARED_GATEWAY="$shared_gateway"
pg_port=${LOCAL_STAGING_PG_PORT:-55433} backend_port=${LOCAL_STAGING_BACKEND_PORT:-3011}
frontend_port=${LOCAL_STAGING_FRONTEND_PORT:-5181} ocr_port=${LOCAL_STAGING_OCR_PORT:-3091}
for port in "$pg_port" "$backend_port" "$frontend_port" "$ocr_port"; do
  [[ "$port" =~ ^[0-9]{1,5}$ && "$port" -ge 1024 && "$port" -le 65535 ]] || { echo '非法 staging 端口' >&2; exit 2; }
done
db_name=xiangyang_staging db_user=xiangyang_staging
pg_url="postgresql://$db_user@127.0.0.1:$pg_port/$db_name"
db_url="$pg_url?schema=public"
label="com.xiangyang.local-staging${instance:+.$instance}" domain="gui/$(id -u)"
plist="$staging/com.xiangyang.local-staging.plist" node_path="$staging/node-path"
remote_env="$staging/remote.env"

fail() { echo "错误：$*" >&2; exit 1; }
info() { echo "[local-staging] $*"; }
need() { command -v "$1" >/dev/null 2>&1 || fail "缺少命令：$1"; }
layout() { mkdir -p "$runtime" "$staging/public-uploads" "$staging/private-assets"; chmod 700 "$staging" "$runtime" "$staging/public-uploads" "$staging/private-assets"; }
postgres() {
  for command in initdb pg_ctl pg_isready createdb psql; do need "$command"; done
  mkdir -p "$pg_root"; chmod 700 "$pg_root"
  [[ -d "$pg_data" ]] || initdb -D "$pg_data" -U "$db_user" --auth-local=trust --auth-host=trust >/dev/null
  pg_isready -h 127.0.0.1 -p "$pg_port" -U "$db_user" >/dev/null 2>&1 || pg_ctl -D "$pg_data" -l "$pg_log" -o "-h 127.0.0.1 -p $pg_port" -w start >/dev/null
  psql "$pg_url" -Atqc 'SELECT 1' >/dev/null 2>&1 || createdb -h 127.0.0.1 -p "$pg_port" -U "$db_user" "$db_name"
}
set_env() { local key="$1" value="$2" temp="$env_file.tmp"; awk -v key="$key" -v value="$value" '$0 ~ ("^" key "=") { if (!seen++) print key "=" value; next } { print } END { if (!seen) print key "=" value }' "$env_file" > "$temp"; chmod 600 "$temp"; mv "$temp" "$env_file"; }
runtime_env() {
  [[ -f "$root/backend/.env" ]] || fail '缺少 backend/.env'
  cp "$root/backend/.env" "$env_file"; chmod 600 "$env_file"
  mkdir -p "$staging/private-assets/ingress" "$staging/private-assets/storage" "$staging/private-assets/document-version-incoming" "$staging/private-assets/document-version-staging" "$staging/private-assets/document-version-source"
  set_env DATABASE_URL "$db_url"; set_env APP_PORT "$backend_port"; set_env APP_HOST 127.0.0.1
  set_env CORS_ORIGIN "http://127.0.0.1:$frontend_port"; set_env OCR_SERVICE_URL "http://127.0.0.1:$ocr_port/ocr"
  set_env PHOTO_LAYOUT_SERVICE_URL "http://127.0.0.1:$ocr_port/ocr"
  set_env LEARNING_ASSET_INGRESS_ROOT "$staging/private-assets/ingress"; set_env LEARNING_ASSET_STORAGE_ROOT "$staging/private-assets/storage"
  set_env DOCUMENT_VERSION_SOURCE_INCOMING_ROOT "$staging/private-assets/document-version-incoming"; set_env DOCUMENT_VERSION_SOURCE_STAGING_ROOT "$staging/private-assets/document-version-staging"; set_env DOCUMENT_VERSION_SOURCE_ROOT "$staging/private-assets/document-version-source"
  set_env LEARNING_SOURCE_FILE_ROOT "$staging/private-assets/document-version-source"
  local pilot_approval_path=''
  if [[ -f "$staging/v19-coach-approval.json" ]]; then pilot_approval_path="$staging/v19-coach-approval.json"; fi
  set_env LOCAL_V19_COACH_APPROVAL_PATH "$pilot_approval_path"
}
stop() {
  launchctl bootout "$domain/$label" >/dev/null 2>&1 || true
  if [[ "$shared_gateway" != 1 ]]; then launchctl bootout "$domain/$label.gateway" >/dev/null 2>&1 || true; fi
}
# Only the already configured loopback forward is managed; never expose the gateway publicly.
gateway_loopback_configured() {
  [[ -r "$env_file" ]] && node --env-file="$env_file" -e 'process.exit(process.env.AI_GATEWAY_URL === "http://127.0.0.1:33107" ? 0 : 1)'
}
gateway_managed() { [[ "$shared_gateway" != 1 ]] && gateway_loopback_configured; }
# Reserve the fixed gateway port only for instances configured to manage it.
lease_ports() {
  local gateway_env="$root/backend/.env" gateway_exit
  [[ -r "$gateway_env" ]] || gateway_env="$env_file"
  printf '%s' "$pg_port,$backend_port,$frontend_port,$ocr_port"
  [[ "$shared_gateway" != 1 ]] || return 0
  if [[ -r "$gateway_env" ]]; then
    if node --env-file="$gateway_env" -e 'process.exit(process.env.AI_GATEWAY_URL === "http://127.0.0.1:33107" ? 0 : 2)'; then
      printf ',33107'
    else
      gateway_exit=$?
      [[ "$gateway_exit" == 2 ]] || fail '无法读取 gateway 配置，未变更 staging 资源'
    fi
  fi
}
gateway_serve() {
  [[ "$shared_gateway" != 1 ]] || fail '共享 gateway 是外部依赖，本实例不能启动转发'
  remote_config
  need expect; need security; need ssh
  expect -f - "$DOMESTIC_SSH_HOST" "$DOMESTIC_SSH_PORT" "$DOMESTIC_SSH_USER" "$DOMESTIC_SSH_PASSWORD_KEYCHAIN_SERVICE" <<'GATEWAY'
set timeout 90
log_user 0
lassign $argv host port user service
if {[catch {exec security find-generic-password -w -a root -s $service} password]} {
  puts stderr "无法读取现有网关 SSH 凭据"; exit 1
}
spawn ssh -N -o StrictHostKeyChecking=yes -o ExitOnForwardFailure=yes -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no -L 127.0.0.1:33107:127.0.0.1:3107 -p $port $user@$host
expect {
  -re {(?i)password:} { send -- "$password\r"; set timeout -1; exp_continue }
  eof { set result [wait]; exit [lindex $result 3] }
  timeout { puts stderr "网关转发连接超时"; exit 1 }
}
GATEWAY
}
gateway_start() {
  if [[ "$shared_gateway" == 1 ]]; then
    gateway_loopback_configured || fail '共享 gateway 模式要求 AI_GATEWAY_URL=http://127.0.0.1:33107'
    info 'gateway: shared external dependency（本实例不持有、不启动、不停止转发）'
    wait_url gateway "http://127.0.0.1:33107/health"
    return 0
  fi
  gateway_managed || return 0
  remote_config
  need expect; need security; need lsof
  for _ in $(seq 1 5); do lsof -nP -iTCP:33107 -sTCP:LISTEN >/dev/null 2>&1 || break; sleep 1; done
  lsof -nP -iTCP:33107 -sTCP:LISTEN >/dev/null 2>&1 && fail '网关端口 33107 被其他进程占用，请先核对并停止原手工转发'
  local gateway_plist="$staging/com.xiangyang.local-staging.gateway.plist"
  cat > "$gateway_plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>$label.gateway</string><key>ProgramArguments</key><array><string>/bin/bash</string><string>$root/scripts/local-staging.sh</string><string>gateway-serve</string></array><key>WorkingDirectory</key><string>$root</string><key>RunAtLoad</key><true/><key>KeepAlive</key><true/><key>ThrottleInterval</key><integer>10</integer><key>StandardErrorPath</key><string>$runtime/gateway.log</string></dict></plist>
EOF
  chmod 600 "$gateway_plist"
  launchctl bootstrap "$domain" "$gateway_plist"
  wait_url gateway "http://127.0.0.1:33107/health"
}
gateway_status() {
  if [[ "$shared_gateway" == 1 ]]; then
    info 'gateway: shared external dependency（本实例不持有、不启动、不停止转发）'
    status_url gateway "http://127.0.0.1:33107/health"
  elif gateway_managed; then status_url gateway "http://127.0.0.1:33107/health"; else info 'gateway: independent (no managed loopback forward configured)'; fi
}
remote_config() {
  [[ -r "$remote_env" ]] || fail "缺少本地远端配置：$remote_env"
  # shellcheck disable=SC1090
  source "$remote_env"
  [[ "${DOMESTIC_SSH_HOST:-}" =~ ^[A-Za-z0-9.-]+$ ]] || fail 'DOMESTIC_SSH_HOST 非法'
  [[ "${DOMESTIC_SSH_PORT:-}" =~ ^[0-9]{1,5}$ ]] || fail 'DOMESTIC_SSH_PORT 非法'
  [[ "${DOMESTIC_SSH_USER:-}" =~ ^[A-Za-z_][A-Za-z0-9_-]*$ ]] || fail 'DOMESTIC_SSH_USER 非法'
  [[ "${DOMESTIC_SSH_PASSWORD_KEYCHAIN_SERVICE:-}" =~ ^[A-Za-z0-9._-]+$ ]] || fail '钥匙串服务名非法'
}
ssh_capture() {
  local command="$1"
  if [[ "${SSH_ASKPASS_REQUIRE:-}" == force && -x "${SSH_ASKPASS:-}" ]]; then
    /usr/bin/ssh -o StrictHostKeyChecking=yes -o ConnectTimeout=10 -o NumberOfPasswordPrompts=1 \
      -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no \
      -p "$DOMESTIC_SSH_PORT" "$DOMESTIC_SSH_USER@$DOMESTIC_SSH_HOST" "$command"
    return
  fi
  expect -f - "$DOMESTIC_SSH_HOST" "$DOMESTIC_SSH_PORT" "$DOMESTIC_SSH_USER" "$DOMESTIC_SSH_PASSWORD_KEYCHAIN_SERVICE" "$command" <<'EXPECT'
set timeout 1800
log_user 0
lassign $argv host port user service command
set password [exec security find-generic-password -w -a root -s $service]
set output ""
spawn ssh -o StrictHostKeyChecking=yes -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no -p $port $user@$host $command
expect {
  -re {(?i)password:} { send -- "$password\r"; exp_continue }
  -re {.+} { append output $expect_out(0,string); exp_continue }
  eof { }
  timeout { puts stderr "远端快照命令超时"; exit 1 }
}
puts -nonewline $output
EXPECT
}
scp_snapshot() {
  local remote_path="$1" local_path="$2"
  if [[ "${SSH_ASKPASS_REQUIRE:-}" == force && -x "${SSH_ASKPASS:-}" ]]; then
    /usr/bin/scp -P "$DOMESTIC_SSH_PORT" -o StrictHostKeyChecking=yes -o ConnectTimeout=10 \
      -o NumberOfPasswordPrompts=1 -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no \
      "$DOMESTIC_SSH_USER@$DOMESTIC_SSH_HOST:$remote_path" "$local_path"
    return
  fi
  expect -f - "$DOMESTIC_SSH_HOST" "$DOMESTIC_SSH_PORT" "$DOMESTIC_SSH_USER" "$DOMESTIC_SSH_PASSWORD_KEYCHAIN_SERVICE" "$remote_path" "$local_path" <<'EXPECT'
set timeout 1800
log_user 0
lassign $argv host port user service remote_path local_path
set password [exec security find-generic-password -w -a root -s $service]
spawn scp -P $port -o StrictHostKeyChecking=yes -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no $user@$host:$remote_path $local_path
expect {
  -re {(?i)password:} { send -- "$password\r"; exp_continue }
  eof { set result [wait]; exit [lindex $result 3] }
  timeout { puts stderr "下载数据库快照超时"; exit 1 }
}
EXPECT
}
copy_local_snapshot() {
  local source="$1" expected="$2" target="$3" partial="$3.partial" actual
  [[ "$source" == /* && -f "$source" && -r "$source" ]] || fail '本地快照必须是可读的绝对文件路径'
  [[ "$expected" =~ ^[0-9a-f]{64}$ ]] || fail '本地快照必须提供 SHA256'
  cp "$source" "$partial"; chmod 600 "$partial"
  actual=$(shasum -a 256 "$partial" | awk '{print $1}')
  if [[ "$actual" != "$expected" ]]; then rm -f "$partial"; fail '本地快照校验失败，未触及数据库'; fi
  if ! pg_restore --list "$partial" >/dev/null; then rm -f "$partial"; fail '本地快照格式无效，未触及数据库'; fi
  mv "$partial" "$target"
}
sync() {
  layout
  for command in shasum pg_restore dropdb; do need "$command"; done
  local stamp remote_helper remote_output remote_dump remote_hash snapshot partial local_hash
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  if [[ -n "${LOCAL_STAGING_SNAPSHOT_FILE:-}" || -n "${LOCAL_STAGING_SNAPSHOT_SHA256:-}" ]]; then
    mkdir -p "$staging/snapshots"; chmod 700 "$staging/snapshots"
    snapshot="$staging/snapshots/local-$stamp.dump"
    copy_local_snapshot "${LOCAL_STAGING_SNAPSHOT_FILE:-}" "${LOCAL_STAGING_SNAPSHOT_SHA256:-}" "$snapshot"
    local_hash="$LOCAL_STAGING_SNAPSHOT_SHA256"
    info '本地 staging 快照已校验（不是本轮生产同步）'
  else
  remote_config
  for command in expect security scp; do need "$command"; done
  remote_helper="/data/xiangyang-maintenance/local-staging-snapshot-$stamp.sh"
  remote_output=$(ssh_capture "mkdir -p /data/xiangyang-maintenance && chmod 700 /data/xiangyang-maintenance")
  [[ -z "$(printf '%s' "$remote_output" | tr -d '[:space:]')" ]] || fail '远端快照目录初始化失败'
  if [[ "${SSH_ASKPASS_REQUIRE:-}" == force && -x "${SSH_ASKPASS:-}" ]]; then
    /usr/bin/scp -P "$DOMESTIC_SSH_PORT" -o StrictHostKeyChecking=yes -o ConnectTimeout=10 \
      -o NumberOfPasswordPrompts=1 -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no \
      "$staging/create-remote-snapshot.sh" "$DOMESTIC_SSH_USER@$DOMESTIC_SSH_HOST:$remote_helper"
  else
  expect -f - "$DOMESTIC_SSH_HOST" "$DOMESTIC_SSH_PORT" "$DOMESTIC_SSH_USER" "$DOMESTIC_SSH_PASSWORD_KEYCHAIN_SERVICE" "$staging/create-remote-snapshot.sh" "$remote_helper" <<'EXPECT'
set timeout 120
log_user 0
lassign $argv host port user service local_path remote_path
set password [exec security find-generic-password -w -a root -s $service]
spawn scp -P $port -o StrictHostKeyChecking=yes -o PreferredAuthentications=password,keyboard-interactive -o PubkeyAuthentication=no $local_path $user@$host:$remote_path
expect {
  -re {(?i)password:} { send -- "$password\r"; exp_continue }
  eof { set result [wait]; exit [lindex $result 3] }
  timeout { puts stderr "上传远端快照脚本超时"; exit 1 }
}
EXPECT
  fi
  remote_output=$(ssh_capture "if docker container inspect xiangyang-postgres-recovery-20260901 >/dev/null 2>&1; then export PG_BACKUP_DOCKER_CONTAINER=xiangyang-postgres-recovery-20260901; fi; chmod 700 '$remote_helper' && '$remote_helper'; status=\$?; rm -f '$remote_helper'; exit \$status" | tr -d '\r')
  remote_dump=$(printf '%s\n' "$remote_output" | sed -n 's/^LOCAL_STAGING_SNAPSHOT=//p' | tail -n 1)
  remote_hash=$(printf '%s\n' "$remote_output" | awk '/^[0-9a-f]{64} / { print $1 }' | tail -n 1)
  [[ "$remote_dump" =~ ^/data/xiangyang-backups/local-staging-[0-9]{8}T[0-9]{6}Z/database\.dump$ ]] || fail '远端未返回合法快照路径'
  [[ "$remote_hash" =~ ^[0-9a-f]{64}$ ]] || fail '远端未返回快照校验值'
  mkdir -p "$staging/snapshots"; chmod 700 "$staging/snapshots"
  snapshot="$staging/snapshots/production-$stamp.dump"; partial="$snapshot.partial"
  rm -f "$partial"
  scp_snapshot "$remote_dump" "$partial"
  local_hash=$(shasum -a 256 "$partial" | awk '{print $1}')
  [[ "$local_hash" == "$remote_hash" ]] || fail '下载快照校验失败'
  pg_restore --list "$partial" >/dev/null
  mv "$partial" "$snapshot"; chmod 600 "$snapshot"
  fi
  stop; postgres
  # Invalidate the old restored source before any destructive database step.
  node "$root/scripts/local-staging-provenance.mjs" invalidate-snapshot "$root" "$runtime"
  psql "$pg_url" -Atqc "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db_name' AND pid <> pg_backend_pid()" >/dev/null
  dropdb -h 127.0.0.1 -p "$pg_port" -U "$db_user" "$db_name"
  createdb -h 127.0.0.1 -p "$pg_port" -U "$db_user" "$db_name"
  pg_restore --clean --if-exists --no-owner --no-privileges --exit-on-error --dbname="$pg_url" "$snapshot"
  psql "$pg_url" -Atqc "SELECT count(*) FROM \"_prisma_migrations\" WHERE finished_at IS NOT NULL" >/dev/null
  node "$root/scripts/local-staging-provenance.mjs" snapshot "$root" "$runtime" "$snapshot" "$local_hash"
  info "数据库快照已恢复：$snapshot"
  start
}
wait_url() { local name="$1" url="$2"; for _ in $(seq 1 30); do curl -fsS "$url" >/dev/null 2>&1 && { info "$name 已就绪：$url"; return; }; sleep 1; done; fail "$name 未能启动，请查看 $runtime/$name.log"; }
status_url() {
  local name="$1" url="$2"
  if curl --connect-timeout 2 --max-time 5 -fsS "$url" >/dev/null 2>&1; then
    info "$name: ready ($url)"
  else
    info "$name: stopped ($url)"
    return 1
  fi
}
status() {
  local failed=0
  node "$root/scripts/local-staging-lease.mjs" status "$root" "$staging" "$label" "$(lease_ports)" -- "$@" || failed=1
  node "$root/scripts/local-staging-provenance.mjs" status "$root" "$runtime" || failed=1
  if PGCONNECT_TIMEOUT=3 psql "$pg_url" -X -Atqc 'SELECT 1' >/dev/null 2>&1; then
    info 'PostgreSQL: ready'
  else
    info 'PostgreSQL: stopped'
    failed=1
  fi
  status_url backend "http://127.0.0.1:$backend_port/api/health" || failed=1
  status_url frontend "http://127.0.0.1:$frontend_port/" || failed=1
  status_url ocr "http://127.0.0.1:$ocr_port/health" || failed=1
  gateway_status || failed=1
  return "$failed"
}
prepare() {
  node "$root/scripts/local-staging-provenance.mjs" assert-restored "$root" "$runtime"
  for directory in backend frontend ocr-service; do
    [[ -f "$root/$directory/node_modules/.package-lock.json" ]] || fail "$directory 依赖未安装完整；请先安装锁定依赖"
    # Validate the installed transitive tree without installing or contacting a registry.
    (cd "$root/$directory" && npm ls --all --offline >/dev/null 2>&1) || fail "$directory 启动依赖缺失或损坏；请先修复锁定依赖树"
  done
  # Load the actual startup dependencies before stopping an existing instance.
  node "$root/frontend/node_modules/vite/bin/vite.js" --version >/dev/null || fail 'frontend 启动依赖缺失或损坏'
  (
    cd "$root/frontend"
    VITE_API_PROXY_TARGET="http://127.0.0.1:$backend_port" node --input-type=module <<'FRONTEND_DEPS'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { optimizeDeps, resolveConfig } from 'vite'
const load = createRequire(`${process.cwd()}/package.json`)
const dependencies = Object.keys(load('./package.json').dependencies)
for (const name of dependencies) load.resolve(name)
load('sass')
// Check browser exports and their imports without a port or the serving cache.
const cacheDir = mkdtempSync(join(tmpdir(), 'xiangyang-staging-frontend-'))
try {
  const config = await resolveConfig({ cacheDir, optimizeDeps: { entries: [], include: dependencies, noDiscovery: true } }, 'serve')
  const metadata = await optimizeDeps(config, true)
  // Vite warns rather than throws when an explicit dependency cannot be resolved.
  for (const name of dependencies) if (!metadata.optimized[name]) throw Error(`frontend dependency unavailable: ${name}`)
} finally { rmSync(cacheDir, { recursive: true, force: true }) }
FRONTEND_DEPS
  ) >/dev/null || fail 'frontend 启动依赖缺失或损坏'
  node - "$root/ocr-service/package.json" <<'OCR_DEPS' || fail 'ocr-service 启动依赖缺失或损坏'
const { createRequire } = require('node:module')
const load = createRequire(process.argv[2])
for (const name of ['express', 'multer', 'tesseract.js', '@napi-rs/canvas']) load(name)
load.resolve('pdfjs-dist/legacy/build/pdf.mjs')
OCR_DEPS
  node - "$root/backend/package.json" <<'BACKEND_DEPS' || fail 'backend 启动依赖缺失或损坏'
const { createRequire } = require('node:module')
const load = createRequire(process.argv[2])
for (const name of Object.keys(load(process.argv[2]).dependencies)) {
  // The SDK has no root export; load the server entries used by main and the MCP service.
  if (name === '@modelcontextprotocol/sdk') {
    for (const entry of ['server/mcp.js', 'server/streamableHttp.js', 'server/auth/router.js', 'server/auth/middleware/bearerAuth.js', 'server/auth/errors.js']) load(`${name}/${entry}`)
  } else load(name)
}
BACKEND_DEPS
  psql "$pg_url" -Atqc "SELECT 1 FROM \"_prisma_migrations\" LIMIT 1" >/dev/null || fail '本地库没有真实快照；请先恢复数据库备份'
  local node_bin; node_bin=$(command -v node); printf '%s\n' "$node_bin" > "$node_path"; chmod 600 "$node_path"
  # Running staging shares these installed dependencies. Do not replace them
  # while the previous backend is still serving.
  bash "$root/scripts/local-ci.sh" --build backend --prepared
}
stage_runtime() {
  local node_bin; node_bin=$(sed -n '1p' "$node_path")
  rm -rf "$staging/backend-runtime"; mkdir -p "$staging/backend-runtime"
  cp -a "$root/backend/dist" "$staging/backend-runtime/dist"; ln -s "$root/backend/node_modules" "$staging/backend-runtime/node_modules"; ln -s "$staging/public-uploads" "$staging/backend-runtime/uploads"; cp "$env_file" "$staging/backend-runtime/.env"; chmod 600 "$staging/backend-runtime/.env"
  "$node_bin" "$root/scripts/local-staging-provenance.mjs" build "$root" "$runtime"
}
serve() {
  local node_bin; node_bin=$(sed -n '1p' "$node_path")
  (cd "$staging/backend-runtime" && exec env -i PATH="$(dirname "$node_bin"):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin" HOME="$HOME" "$node_bin" --env-file="$env_file" dist/main.js) > "$runtime/backend.log" 2>&1 & local backend=$!
  (cd "$root/frontend" && VITE_API_PROXY_TARGET="http://127.0.0.1:$backend_port" exec "$node_bin" node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$frontend_port" --strictPort) > "$runtime/frontend.log" 2>&1 & local frontend=$!
  (cd "$root/ocr-service" && OCR_PORT="$ocr_port" exec "$node_bin" --watch server.js) > "$runtime/ocr.log" 2>&1 & local ocr=$!
  trap 'kill "$backend" "$frontend" "$ocr" 2>/dev/null || true' EXIT INT TERM
  while kill -0 "$backend" 2>/dev/null && kill -0 "$frontend" 2>/dev/null && kill -0 "$ocr" 2>/dev/null; do sleep 1; done
  exit 1
}
start() {
  prepare; need launchctl
  stop; runtime_env; stage_runtime; gateway_start
  cat > "$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>$label</string><key>ProgramArguments</key><array><string>/bin/bash</string><string>$root/scripts/local-staging.sh</string><string>serve</string></array><key>WorkingDirectory</key><string>$root</string><key>RunAtLoad</key><true/><key>KeepAlive</key><true/></dict></plist>
EOF
  chmod 600 "$plist"; launchctl bootstrap "$domain" "$plist"; launchctl kickstart -k "$domain/$label"
  wait_url backend "http://127.0.0.1:$backend_port/api/health"; wait_url frontend "http://127.0.0.1:$frontend_port/"; wait_url ocr "http://127.0.0.1:$ocr_port/health"
}
# The lease wrapper guards mutations before layout, PostgreSQL, service stop or snapshot work.
lease_run() {
  local ports; ports=$(lease_ports)
  if [[ -z "${LOCAL_STAGING_LEASE_TOKEN:-}" ]]; then
    node "$root/scripts/local-staging-lease.mjs" run "$root" "$staging" "$label" "$ports" -- "$@"
    exit $?
  fi
  node "$root/scripts/local-staging-lease.mjs" assert "$root" "$staging" "$label" "$ports" -- "$@"
}
case "${1:-}" in
  start) lease_run "$@"; layout; postgres; start ;;
  sync) lease_run "$@"; sync ;;
  stop) lease_run "$@"; stop ;;
  status) status "$@" ;;
  gateway-serve) gateway_serve ;;
  serve) serve ;;
  *) echo '用法：bash scripts/local-staging.sh <sync|start|stop|status> [--owner issue:编号]；status --claim-unowned 只登记旧环境，stop --release 明确释放，start --inherit 继承已记录数据'; exit 2 ;;
esac
