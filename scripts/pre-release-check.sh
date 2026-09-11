#!/usr/bin/env bash
# 向阳学力 — 上线门禁
# 用法：
#   bash scripts/pre-release-check.sh --ci    # 代码/构建门禁
#   XIANGYANG_ACCEPTANCE_BASE_URL=https://staging.example.com \
#     bash scripts/pre-release-check.sh --live # 追加真实教材与 AI 教练验收

set -euo pipefail

MODE="${1:---ci}"
if [[ "$MODE" != "--ci" && "$MODE" != "--live" ]]; then
  echo "用法：bash scripts/pre-release-check.sh [--ci|--live]" >&2
  exit 2
fi
if [[ "$MODE" == "--live" ]]; then
  : "${XIANGYANG_ACCEPTANCE_BASE_URL:?--live 模式必须配置 XIANGYANG_ACCEPTANCE_BASE_URL}"
  if [[ ! "$XIANGYANG_ACCEPTANCE_BASE_URL" =~ ^https://[A-Za-z0-9.-]+(:[0-9]+)?$ ]]; then
    echo "验收地址必须是不带路径的 HTTPS 基础地址" >&2
    exit 2
  fi
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_DIR="$PROJECT_DIR/frontend"
OCR_DIR="$PROJECT_DIR/ocr-service"

run_step() {
  local label="$1"
  shift
  echo ""
  echo "▶ $label"
  "$@"
}

run_live_rag() {
  (
    cd "$BACKEND_DIR"
    npm run rag:quality -- \
      --execute \
      --ephemeral-student \
      --base-url "$XIANGYANG_ACCEPTANCE_BASE_URL" \
      --cases test/fixtures/textbook-rag-quality-cases.json \
      --report "$REPORT_PATH"
  )
}

run_live_ai_coach() {
  (
    cd "$BACKEND_DIR"
    node scripts/run-ai-coach-release-smoke.js \
      --base-url "$XIANGYANG_ACCEPTANCE_BASE_URL" \
      --report "$COACH_REPORT_PATH"
  )
}

echo "============================================"
echo " 向阳学力 — 上线前质量门禁（${MODE}）"
echo "============================================"

run_step "仓库安全检查" bash "$PROJECT_DIR/scripts/repository-safety-check.sh"
run_step "生成 Prisma Client" bash -c "cd '$BACKEND_DIR' && npx prisma generate"
if [[ "$MODE" == "--ci" ]]; then
  run_step "后端 CI 代码回归（不上传教材/对话数据）" bash "$BACKEND_DIR/scripts/test-with-isolated-postgres.sh" --ci
else
  run_step "后端全量回归测试（含本地教材数据验收）" bash -c "cd '$BACKEND_DIR' && npm test"
fi
run_step "教材 RAG 质量规则测试" bash -c "cd '$BACKEND_DIR' && npm run test:rag-quality"
run_step "教材 RAG 用例配置校验" bash -c "cd '$BACKEND_DIR' && npm run rag:quality -- --cases test/fixtures/textbook-rag-quality-cases.json"
run_step "后端构建" bash -c "cd '$BACKEND_DIR' && npm run build"
run_step "前端回归测试" bash -c "cd '$FRONTEND_DIR' && npm run test:ci"
run_step "前端构建" bash -c "cd '$FRONTEND_DIR' && npm run build"
run_step "OCR 服务测试" bash -c "cd '$OCR_DIR' && npm test"
run_step "AI 网关协议测试" bash -c "cd '$PROJECT_DIR/prototypes/ai-gateway-prototype' && npm test"

if [[ "$MODE" == "--live" ]]; then
  REPORT_DIR="${RELEASE_ARTIFACT_DIR:-$PROJECT_DIR/.runtime/release-gate}"
  REPORT_PATH="$REPORT_DIR/rag-quality-report.json"
  COACH_REPORT_PATH="$REPORT_DIR/ai-coach-release-smoke-report.json"
  mkdir -p "$REPORT_DIR"

  run_step "目标环境健康检查" curl --fail --silent --show-error "$XIANGYANG_ACCEPTANCE_BASE_URL/api/health"
  run_step "真实 AI 教练验收（注册、选教材、流式和普通问答）" run_live_ai_coach
  run_step "真实教材 RAG 验收（临时学生、问答、溯源原文）" run_live_rag
  echo "验收报告：$REPORT_PATH、$COACH_REPORT_PATH"
fi

echo ""
echo "✅ 上线门禁通过"
