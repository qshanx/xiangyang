#!/bin/bash
# 向阳学力 — 全链路健康检查（macOS / Linux / Git Bash）
# 每次开发前必须运行，全部 PASS 后才能开始业务开发

echo "============================================"
echo " 向阳学力 — 全链路健康检查"
echo "============================================"
echo ""

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ALL_PASS=0

red()   { echo -e "\033[31m$1\033[0m"; }
green() { echo -e "\033[32m$1\033[0m"; }
yellow(){ echo -e "\033[33m$1\033[0m"; }

check_port() {
  local port=$1 name=$2
  printf "  [端口] %-20s" "$name ($port)"
  if node -e "const n=require('net');const s=n.connect($port,'127.0.0.1');s.once('connect',()=>{s.end();process.exit(0)});s.once('error',()=>process.exit(1));setTimeout(()=>process.exit(1),1000)"; then
    green "✅ LISTENING"
  else
    red "❌ 未监听"
    ALL_PASS=1
  fi
}

check_http() {
  local url=$1 name=$2
  printf "  [HTTP] %-20s" "$name"
  local code=$(curl -s -o /dev/null -w '%{http_code}' "$url" 2>/dev/null)
  if [ "$code" = "200" ] || [ "$code" = "201" ]; then
    green "✅ $code"
  else
    red "❌ $code"
    ALL_PASS=1
  fi
}

check_cmd() {
  local label=$1 cmd=$2
  printf "  [检查] %-20s" "$label"
  if eval "$cmd" >/dev/null 2>&1; then
    green "✅"
  else
    red "❌"
    ALL_PASS=1
  fi
}

echo "── 基础设施 ──"
check_port 5173 "前端 Vite"
check_port 3001 "后端 Nest"
check_port 3090 "OCR 服务"
echo ""

echo "── HTTP 端点 ──"
check_http "http://localhost:5173/" "前端首页"
check_http "http://localhost:3001/api/health" "后端 Health"
check_http "http://localhost:3090/health" "OCR Health"
echo ""

echo "── API 功能 ──"
printf "  [API]  JWT 登录  "
LOGIN_RESPONSE=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"123456wa"}' 2>/dev/null)
LOGIN_CODE=$(printf '%s' "$LOGIN_RESPONSE" | node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{console.log(JSON.parse(d).code)}catch(e){}})")
ACCESS_TOKEN=$(printf '%s' "$LOGIN_RESPONSE" | node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{console.log(JSON.parse(d).data?.accessToken||'')}catch(e){}})")
if [ "$LOGIN_CODE" = "201" ]; then green "✅ code=201"; else red "❌ code=$LOGIN_CODE"; ALL_PASS=1; fi

printf "  [API]  Vite 代理 "
PROXY_CODE=$(curl -s -X POST http://localhost:5173/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"123456wa"}' 2>/dev/null | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{console.log(JSON.parse(d).code)}catch(e){}})")
if [ "$PROXY_CODE" = "201" ]; then green "✅ code=201"; else red "❌ code=$PROXY_CODE"; ALL_PASS=1; fi

printf "  [API]  课程列表    "
if [ -n "$ACCESS_TOKEN" ]; then
  COURSE_CODE=$(curl -s "http://localhost:3001/api/courses-admin?pageSize=1" \
    -H "Authorization: Bearer $ACCESS_TOKEN" 2>/dev/null | \
    node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{try{console.log(JSON.parse(d).code)}catch(e){}})")
else
  COURSE_CODE=""
fi
if [ "$COURSE_CODE" = "200" ]; then green "✅ code=200"; else red "❌ code=$COURSE_CODE"; ALL_PASS=1; fi
echo ""

echo "── 数据库 ──"
check_cmd "Prisma 连接" "cd '$PROJECT_DIR/backend' && printf 'SELECT 1;' | ./node_modules/.bin/prisma db execute --stdin"
check_cmd "Prisma Schema" "cd '$PROJECT_DIR/backend' && ./node_modules/.bin/prisma validate"
printf "  [DB]  Prompt 模板 "
PROMPT_COUNT=$(cd "$PROJECT_DIR/backend" && node -r dotenv/config -e "const{PrismaClient}=require('@prisma/client');(async()=>{const p=new PrismaClient();const c=await p.courseGenerationPrompt.count();console.log(c);await p.\$disconnect()})()" 2>/dev/null)
if [ "$PROMPT_COUNT" -ge 10 ] 2>/dev/null; then green "✅ $PROMPT_COUNT 条"; else yellow "⚠️ $PROMPT_COUNT 条"; fi
echo ""

echo "── 编译校验 ──"
check_cmd "后端 TypeScript" "cd '$PROJECT_DIR/backend' && ./node_modules/.bin/tsc --noEmit"
check_cmd "前端 vue-tsc" "cd '$PROJECT_DIR/frontend' && ./node_modules/.bin/vue-tsc --noEmit"

echo ""
echo "============================================"
if [ $ALL_PASS -eq 0 ]; then
  green "  ✅ 全链路通过，可以开始开发"
else
  red "  ❌ 存在未通过项，请修复后重试"
fi
echo "============================================"
exit $ALL_PASS
