#!/usr/bin/env bash
# 向阳学力 — 开发环境检查（macOS / Linux / Git Bash）

echo "============================================"
echo " 向阳学力 — 开发环境检查"
echo "============================================"
echo ""

PASS=0
FAIL=0

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

check() {
  local label="$1"
  shift
  printf "  %-30s" "$label"
  if "$@" >/dev/null 2>&1; then
    echo "✅"
    PASS=$((PASS+1))
  else
    echo "❌"
    FAIL=$((FAIL+1))
  fi
}

echo "[1/6] 运行环境"
check "Node.js" node --version
check "npm" npm --version

echo "[2/6] 项目配置"
check "backend/.env" test -f "$PROJECT_DIR/backend/.env"
check "backend/.env.example" test -f "$PROJECT_DIR/backend/.env.example"

echo "[3/6] 项目依赖"
check "后端依赖" test -d "$PROJECT_DIR/backend/node_modules"
check "前端依赖" test -d "$PROJECT_DIR/frontend/node_modules"
check "OCR 依赖" test -d "$PROJECT_DIR/ocr-service/node_modules"

echo "[4/6] 本地工具链"
check "Prisma CLI" test -x "$PROJECT_DIR/backend/node_modules/.bin/prisma"
check "后端 TSC" test -x "$PROJECT_DIR/backend/node_modules/.bin/tsc"
check "前端 vue-tsc" test -x "$PROJECT_DIR/frontend/node_modules/.bin/vue-tsc"

echo "[5/6] 数据库客户端（可用 Docker 替代）"
if command -v psql >/dev/null 2>&1 || command -v docker >/dev/null 2>&1; then
  echo "  PostgreSQL / Docker             ✅"
  PASS=$((PASS+1))
else
  echo "  PostgreSQL / Docker             ❌"
  FAIL=$((FAIL+1))
fi

echo "[6/6] 构建产物"
check "后端 dist/main.js" test -f "$PROJECT_DIR/backend/dist/main.js"
check "前端 dist/index.html" test -f "$PROJECT_DIR/frontend/dist/index.html"

echo ""
echo "============================================"
echo "  结果: $PASS 通过, $FAIL 失败"
echo "============================================"
if [ "$FAIL" -gt 0 ]; then
  echo "  ⚠️ 有 $FAIL 项未通过，请按 README-dev.md 完成初始化"
  exit 1
fi
echo "  ✅ 环境检查全部通过"
