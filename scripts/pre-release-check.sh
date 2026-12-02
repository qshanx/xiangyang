#!/usr/bin/env bash
# 向阳学力 — 旧预检入口
# 用法：
#   bash scripts/pre-release-check.sh --ci    # 转交本地 CI
#   XIANGYANG_ACCEPTANCE_BASE_URL=https://staging.example.com \
#     bash scripts/pre-release-check.sh --live # 只读健康检查
#   --live 可通过 REPORT_DIR 保存健康检查耗时与原始输出。

set -euo pipefail

run_health_report() (
  local scratch started ended elapsed exit_code classification
  local stdout_pid stderr_pid capture_failed=false
  local step_log="$REPORT_DIR/steps/01-health.log"
  local timings="$REPORT_DIR/step-timings.json"

  umask 077
  if ! mkdir -p -- "$REPORT_DIR/steps" ||
     ! scratch=$(mktemp -d "$REPORT_DIR/.health.XXXXXX"); then
    echo "健康检查报告不可写：$REPORT_DIR" >&2
    exec "$@"
  fi
  trap 'rm -rf -- "$scratch" || true' EXIT
  if ! mkfifo "$scratch/stdout.pipe" "$scratch/stderr.pipe" ||
     ! started=$(date +%s); then
    echo "无法准备健康检查报告：$REPORT_DIR" >&2
    "$@"
    exit
  fi

  # Keep draining each pipe if tee cannot write its capture file.
  (tee "$scratch/stdout" || { cat; exit 1; }) < "$scratch/stdout.pipe" &
  stdout_pid=$!
  (tee "$scratch/stderr" || { cat; exit 1; }) < "$scratch/stderr.pipe" >&2 &
  stderr_pid=$!
  if "$@" > "$scratch/stdout.pipe" 2> "$scratch/stderr.pipe"; then
    exit_code=0
  else
    exit_code=$?
  fi
  ended=$(date +%s) || capture_failed=true
  wait "$stdout_pid" || capture_failed=true
  wait "$stderr_pid" || capture_failed=true
  if [[ "$capture_failed" == true ]]; then
    echo "无法记录完整的健康检查报告：$REPORT_DIR" >&2
    exit "$exit_code"
  fi

  elapsed=$((ended >= started ? ended - started : 0))
  case "$exit_code" in
    0) classification=OK ;;
    5|6|7) classification=NETWORK_UNREACHABLE ;;
    22) classification=HTTP_FAILURE ;;
    28) classification=TIMEOUT ;;
    *) classification=CURL_FAILURE ;;
  esac
  if ! (
    printf '=== stdout ===\n' &&
    cat "$scratch/stdout" &&
    printf '\n=== stderr ===\n' &&
    cat "$scratch/stderr" &&
    printf '\n=== diagnosis ===\n%s (exit %d)，耗时 %d 秒\n' "$classification" "$exit_code" "$elapsed"
  ) > "$scratch/health.log" ||
     ! printf '{\n  "startedAt": %d,\n  "endedAt": %d,\n  "totalSeconds": %d,\n  "steps": [{"name":"health","startedAt":%d,"endedAt":%d,"durationSeconds":%d,"exitCode":%d,"classification":"%s"}]\n}\n' \
       "$started" "$ended" "$elapsed" "$started" "$ended" "$elapsed" "$exit_code" "$classification" > "$scratch/step-timings.json" ||
     [[ -d "$step_log" || -d "$timings" ]] ||
     ! mv -f -- "$scratch/health.log" "$step_log" ||
     ! mv -f -- "$scratch/step-timings.json" "$timings"; then
    echo "无法保存健康检查报告：$REPORT_DIR" >&2
  fi
  if [[ "$exit_code" -ne 0 ]]; then
    printf '健康检查失败：%s (exit %d)，耗时 %d 秒\n' "$classification" "$exit_code" "$elapsed" >&2
  fi
  exit "$exit_code"
)

case "${1:---ci}" in
  --ci)
    SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
    exec bash "$SCRIPT_DIR/local-ci.sh" "${@:2}"
    ;;
  --live)
    : "${XIANGYANG_ACCEPTANCE_BASE_URL:?--live 模式必须配置 XIANGYANG_ACCEPTANCE_BASE_URL}"
    if [[ ! "$XIANGYANG_ACCEPTANCE_BASE_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
      echo "验收地址必须是不带路径的 HTTPS 基础地址" >&2
      exit 2
    fi
    set -- curl --disable --fail --silent --show-error "$XIANGYANG_ACCEPTANCE_BASE_URL/api/health"
    if [[ -z "${REPORT_DIR:-}" ]]; then
      exec "$@"
    fi
    run_health_report "$@"
    ;;
  *)
    echo "用法：bash scripts/pre-release-check.sh [--ci|--live]" >&2
    exit 2
    ;;
esac
