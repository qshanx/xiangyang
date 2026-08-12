#!/usr/bin/env bash
# 向阳学力 — 按 PID/端口停止开发服务（macOS / Linux / Git Bash）

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
RUNTIME_DIR="$PROJECT_DIR/.runtime"

stop_pid_file() {
  local file="$1" name="$2"
  [ -f "$file" ] || return 0
  local pid
  pid="$(sed -n '1p' "$file")"
  if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    echo "  $name PID=$pid 已停止"
  fi
  rm -f "$file"
}

stop_port() {
  local port="$1" name="$2"
  if command -v lsof >/dev/null 2>&1; then
    local pids
    pids="$(lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
    for pid in $pids; do
      kill "$pid" 2>/dev/null || true
      echo "  $name 端口 $port PID=$pid 已停止"
    done
  elif command -v taskkill >/dev/null 2>&1; then
    local pid
    pid="$(netstat -ano 2>/dev/null | awk -v port=":$port" '$2 ~ port && $4 == "LISTENING" {print $5; exit}')"
    [ -z "$pid" ] || taskkill /F /PID "$pid" >/dev/null 2>&1 || true
  fi
}

echo "停止向阳学力开发服务..."
stop_pid_file "$RUNTIME_DIR/backend.pid" "后端"
stop_pid_file "$RUNTIME_DIR/frontend.pid" "前端"
stop_pid_file "$RUNTIME_DIR/ocr.pid" "OCR"
stop_port 3001 "后端"
stop_port 5173 "前端"
stop_port 3090 "OCR"
echo "完成"
