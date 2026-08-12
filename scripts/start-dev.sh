#!/usr/bin/env bash
# 向阳学力 — 启动开发服务（macOS / Linux / Git Bash）

set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
RUNTIME_DIR="$PROJECT_DIR/.runtime"

require_dir() {
  if [ ! -d "$1/node_modules" ]; then
    echo "❌ $2 依赖未安装，请先在 $1 执行 npm ci"
    exit 1
  fi
}

wait_http() {
  local url="$1" name="$2"
  for _ in $(seq 1 30); do
    if curl -fsS "$url" >/dev/null 2>&1; then
      echo "  ✅ $name 已就绪: $url"
      return 0
    fi
    sleep 1
  done
  echo "  ❌ $name 启动失败，请查看对应日志"
  return 1
}

echo "============================================"
echo " 向阳学力 — 启动开发服务"
echo "============================================"

require_dir "$PROJECT_DIR/backend" "后端"
require_dir "$PROJECT_DIR/frontend" "前端"
require_dir "$PROJECT_DIR/ocr-service" "OCR"
if [ ! -f "$PROJECT_DIR/backend/.env" ]; then
  echo "❌ 缺少 backend/.env，请复制 backend/.env.example 后填写"
  exit 1
fi

bash "$SCRIPT_DIR/stop-dev.sh"
mkdir -p "$RUNTIME_DIR"

(cd "$PROJECT_DIR/backend" && npm run start:dev > "$PROJECT_DIR/backend.log" 2>&1 & echo $! > "$RUNTIME_DIR/backend.pid")
(cd "$PROJECT_DIR/frontend" && npm run dev -- --host 0.0.0.0 > "$PROJECT_DIR/frontend.log" 2>&1 & echo $! > "$RUNTIME_DIR/frontend.pid")
(cd "$PROJECT_DIR/ocr-service" && npm run start:dev > "$PROJECT_DIR/ocr-service.log" 2>&1 & echo $! > "$RUNTIME_DIR/ocr.pid")

FAILED=0
wait_http "http://127.0.0.1:3001/api/health" "后端" || FAILED=1
wait_http "http://127.0.0.1:5173/" "前端" || FAILED=1
wait_http "http://127.0.0.1:3090/health" "OCR" || FAILED=1

echo "日志: backend.log / frontend.log / ocr-service.log"
exit "$FAILED"
