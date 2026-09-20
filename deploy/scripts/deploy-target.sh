#!/usr/bin/env bash

set -euo pipefail

TARGET="${1:?target is required}"
DEPLOY_SHA="${2:?deploy SHA is required}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

case "$TARGET" in
  domestic)
    exec bash "$SCRIPT_DIR/deploy-domestic.sh" "$DEPLOY_SHA"
    ;;
  domestic-frontend)
    exec bash "$SCRIPT_DIR/deploy-domestic-frontend.sh" "$DEPLOY_SHA"
    ;;
  ai-gateway)
    exec bash "$SCRIPT_DIR/deploy-ai-gateway.sh" "$DEPLOY_SHA"
    ;;
  domestic-ai-gateway)
    exec bash "$SCRIPT_DIR/deploy-domestic-ai-gateway.sh" "$DEPLOY_SHA"
    ;;
  *)
    echo "不支持的发布目标: $TARGET" >&2
    exit 2
    ;;
esac
