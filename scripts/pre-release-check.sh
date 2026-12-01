#!/usr/bin/env bash
# 向阳学力 — 旧预检入口
# 用法：
#   bash scripts/pre-release-check.sh --ci    # 转交本地 CI
#   XIANGYANG_ACCEPTANCE_BASE_URL=https://staging.example.com \
#     bash scripts/pre-release-check.sh --live # 只读健康检查

set -euo pipefail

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
    exec curl --disable --fail --silent --show-error "$XIANGYANG_ACCEPTANCE_BASE_URL/api/health"
    ;;
  *)
    echo "用法：bash scripts/pre-release-check.sh [--ci|--live]" >&2
    exit 2
    ;;
esac
