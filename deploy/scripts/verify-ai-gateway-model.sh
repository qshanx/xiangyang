#!/usr/bin/env bash

# 在网关所在主机内执行真实最小模型请求。模型密钥只从受限 .env 读取，
# 不传给 GitHub Actions，也不写入日志或进程参数。
set -Eeuo pipefail
script_dir="$(cd "$(dirname "$0")" && pwd)"

env_file=""
runtime_env=""
port=""

while (($#)); do
  case "$1" in
    --env-file)
      env_file="${2:?--env-file requires a value}"
      shift 2
      ;;
    --runtime-env)
      runtime_env="${2:?--runtime-env requires a value}"
      shift 2
      ;;
    --port)
      port="${2:?--port requires a value}"
      shift 2
      ;;
    *)
      echo "用法：$0 --env-file /secure/gateway.env --runtime-env /release/runtime.env --port 3107" >&2
      exit 2
      ;;
  esac
done

[[ -n "$env_file" && -r "$env_file" ]] || {
  echo "模型探针缺少可读的网关环境文件" >&2
  exit 2
}
[[ -n "$runtime_env" && -r "$runtime_env" ]] || {
  echo "模型探针缺少当前发布的运行配置" >&2
  exit 2
}
[[ "$port" =~ ^[0-9]{1,5}$ ]] && ((port >= 1 && port <= 65535)) || {
  echo "模型探针端口非法" >&2
  exit 2
}

set -a
# shellcheck disable=SC1090
source "$env_file"
source "$runtime_env"
set +a

[[ -n "${GATEWAY_SECRET:-}" ]] || {
  echo "模型探针缺少 GATEWAY_SECRET" >&2
  exit 1
}

probe_timeout="${AI_GATEWAY_MODEL_PROBE_TIMEOUT_SECONDS:-25}"
[[ "$probe_timeout" =~ ^[0-9]{1,3}$ ]] && ((probe_timeout >= 5 && probe_timeout <= 120)) || {
  echo "AI_GATEWAY_MODEL_PROBE_TIMEOUT_SECONDS 必须在 5 到 120 秒之间" >&2
  exit 2
}

retry_all_errors=false
if curl --help all 2>/dev/null | grep -Fq -- '--retry-all-errors'; then
  retry_all_errors=true
fi

curl_with_retries() {
  if [[ "$retry_all_errors" == true ]]; then
    curl --retry 5 --retry-all-errors --retry-delay 2 "$@"
  else
    curl --retry 5 --retry-delay 2 "$@"
  fi
}

temp_dir="$(mktemp -d)"
trap 'rm -rf "$temp_dir"' EXIT
header_file="$temp_dir/header"
payload_file="$temp_dir/payload.json"
response_file="$temp_dir/response.json"

umask 077
printf 'Authorization: Bearer %s\n' "$GATEWAY_SECRET" > "$header_file"
printf '%s\n' '{"messages":[{"role":"user","content":"Reply with exactly OK."}],"max_tokens":4,"temperature":0,"stream":false}' > "$payload_file"

status="$(curl_with_retries --silent --show-error \
  --connect-timeout 5 \
  --max-time "$probe_timeout" \
  --output "$response_file" \
  --write-out '%{http_code}' \
  --request POST \
  --header 'Content-Type: application/json' \
  --header "@$header_file" \
  --data-binary "@$payload_file" \
  "http://127.0.0.1:$port/v1/chat/completions")" || {
  echo "AI 网关模型探针网络请求失败" >&2
  exit 1
}

if [[ ! "$status" =~ ^2[0-9][0-9]$ ]]; then
  echo "AI 网关模型探针失败（HTTP $status；响应已脱敏丢弃）" >&2
  exit 1
fi

node - "$response_file" <<'NODE'
const fs = require('node:fs')
const responsePath = process.argv[2]
let payload
try {
  payload = JSON.parse(fs.readFileSync(responsePath, 'utf8'))
} catch {
  process.stderr.write('AI 网关模型探针返回的不是合法 JSON\n')
  process.exit(1)
}

const content = payload?.choices?.[0]?.message?.content
if (typeof content !== 'string' || content.trim().length === 0) {
  process.stderr.write('AI 网关模型探针响应缺少模型文本\n')
  process.exit(1)
}
NODE

echo "✅ AI 网关模型探针通过"

embedding_route_file="$temp_dir/embedding-route.json"
node - "$embedding_route_file" "$env_file" "$runtime_env" <<'NODE'
const fs = require('node:fs')
const output = process.argv[2]
let routeValue = ''
for (const path of process.argv.slice(3)) {
  const line = fs.readFileSync(path, 'utf8').split(/\r?\n/)
    .find(candidate => candidate.startsWith('AI_GATEWAY_EMBEDDING_ROUTES='))
  if (line) routeValue = line.slice(line.indexOf('=') + 1).trim()
}
let routes = {}
try { routes = JSON.parse(routeValue || '{}') } catch {
  process.stderr.write('AI 网关 embedding 路由配置不是合法 JSON\n')
  process.exit(1)
}
const entries = Object.entries(routes)
if (entries.length === 0) {
  fs.writeFileSync(output, JSON.stringify({ enabled: false }))
  process.exit(0)
}
const alias = 'grade8-math-embedding-v1'
const definition = routes[alias]
if (!definition) {
  fs.writeFileSync(output, JSON.stringify({ enabled: false }))
  process.exit(0)
}
if (definition.dimension !== 1024) {
  process.stderr.write('八上数学 embedding 路由维度必须为 1024\n')
  process.exit(1)
}
fs.writeFileSync(output, JSON.stringify({ enabled: true, alias, dimension: definition.dimension }))
NODE

embedding_enabled="$(node -e 'const x=require(process.argv[1]); process.stdout.write(String(x.enabled))' "$embedding_route_file")"
if [[ "$embedding_enabled" == true ]]; then
  embedding_alias="$(node -e 'const x=require(process.argv[1]); process.stdout.write(x.alias)' "$embedding_route_file")"
  embedding_dimension="$(node -e 'const x=require(process.argv[1]); process.stdout.write(String(x.dimension))' "$embedding_route_file")"
  embedding_payload_file="$temp_dir/embedding-payload.json"
  embedding_response_file="$temp_dir/embedding-response.json"
  node - "$embedding_payload_file" "$embedding_alias" "$embedding_dimension" <<'NODE'
const fs = require('node:fs')
fs.writeFileSync(process.argv[2], JSON.stringify({
  model: process.argv[3], input: ['八上数学语义向量发布探针一', '八上数学语义向量发布探针二'],
  dimension: Number(process.argv[4]), text_type: 'document',
}))
NODE
  embedding_status="$(curl_with_retries --silent --show-error \
    --connect-timeout 5 --max-time "$probe_timeout" \
    --output "$embedding_response_file" --write-out '%{http_code}' \
    --request POST --header 'Content-Type: application/json' --header "@$header_file" \
    --data-binary "@$embedding_payload_file" "http://127.0.0.1:$port/v1/embeddings")" || {
    echo "AI 网关 embedding 文档探针网络请求失败" >&2
    exit 1
  }
  if [[ ! "$embedding_status" =~ ^2[0-9][0-9]$ ]]; then
    node - "$embedding_response_file" "$embedding_status" <<'NODE'
const fs = require('node:fs')
let code = 'unclassified'
try { const payload = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); if (/^[a-z_]{1,64}$/.test(payload?.error?.code)) code = payload.error.code } catch {}
process.stderr.write(`AI 网关 embedding 文档探针失败（HTTP ${process.argv[3]}；错误类别 ${code}）\n`)
NODE
    exit 1
  fi
  node - "$embedding_response_file" "$embedding_dimension" <<'NODE'
const fs = require('node:fs')
const payload = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const dimension = Number(process.argv[3])
if (!Array.isArray(payload?.data) || payload.data.length !== 2
  || payload.data.some((row, index) => row?.index !== index || !Array.isArray(row.embedding)
    || row.embedding.length !== dimension || row.embedding.some(value => typeof value !== 'number' || !Number.isFinite(value)))) {
  process.stderr.write('AI 网关 embedding 文档探针响应不完整\n')
  process.exit(1)
}
NODE

  node - "$embedding_payload_file" "$embedding_alias" "$embedding_dimension" <<'NODE'
const fs = require('node:fs')
fs.writeFileSync(process.argv[2], JSON.stringify({
  model: process.argv[3], input: ['八上数学语义向量发布探针一'],
  dimension: Number(process.argv[4]), text_type: 'query',
}))
NODE
  embedding_status="$(curl_with_retries --silent --show-error \
    --connect-timeout 5 --max-time "$probe_timeout" \
    --output "$embedding_response_file" --write-out '%{http_code}' \
    --request POST --header 'Content-Type: application/json' --header "@$header_file" \
    --data-binary "@$embedding_payload_file" "http://127.0.0.1:$port/v1/embeddings")" || {
    echo "AI 网关 embedding 查询探针网络请求失败" >&2
    exit 1
  }
  if [[ ! "$embedding_status" =~ ^2[0-9][0-9]$ ]]; then
    node - "$embedding_response_file" "$embedding_status" <<'NODE'
const fs = require('node:fs')
let code = 'unclassified'
try { const payload = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')); if (/^[a-z_]{1,64}$/.test(payload?.error?.code)) code = payload.error.code } catch {}
process.stderr.write(`AI 网关 embedding 查询探针失败（HTTP ${process.argv[3]}；错误类别 ${code}）\n`)
NODE
    exit 1
  fi
  node - "$embedding_response_file" "$embedding_dimension" <<'NODE'
const fs = require('node:fs')
const payload = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))
const dimension = Number(process.argv[3])
if (!Array.isArray(payload?.data) || payload.data.length !== 1 || payload.data[0]?.index !== 0
  || !Array.isArray(payload.data[0].embedding) || payload.data[0].embedding.length !== dimension
  || payload.data[0].embedding.some(value => typeof value !== 'number' || !Number.isFinite(value))) {
  process.stderr.write('AI 网关 embedding 查询探针响应不完整\n')
  process.exit(1)
}
NODE
  echo "✅ AI 网关 embedding 文档/查询探针通过"
fi

tts_alias="${AI_GATEWAY_TTS_MODEL_ALIAS:-student-en-gb}"

audio_payload_file="$temp_dir/audio-payload.json"
audio_response_file="$temp_dir/audio-response.bin"
audio_header_file="$temp_dir/audio-headers"
printf '{"model":"%s","input":"My brother watches TV after dinner.","locale":"en-GB"}\n' "$tts_alias" > "$audio_payload_file"
audio_status="$(curl_with_retries --silent --show-error \
  --connect-timeout 5 \
  --max-time "$probe_timeout" \
  --dump-header "$audio_header_file" \
  --output "$audio_response_file" \
  --write-out '%{http_code}' \
  --request POST \
  --header 'Content-Type: application/json' \
  --header "@$header_file" \
  --data-binary "@$audio_payload_file" \
  "http://127.0.0.1:$port/v1/audio/speech")" || {
  echo "AI 网关英文朗读探针网络请求失败" >&2
  exit 1
}

if [[ ! "$audio_status" =~ ^2[0-9][0-9]$ ]] || [[ ! -s "$audio_response_file" ]] || ! grep -qi '^content-type: audio/' "$audio_header_file"; then
  echo "AI 网关英文朗读探针失败（HTTP $audio_status；响应正文不输出）" >&2
  node "$script_dir/speech-probe-failure.mjs" "$audio_response_file" >&2
  exit 1
fi

echo "✅ AI 网关英文朗读探针通过"
