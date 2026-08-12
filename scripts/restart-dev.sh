#!/bin/bash
# 向阳学力 — 重启开发服务（Git Bash 版）

echo "============================================"
echo " 向阳学力 — 重启开发服务"
echo "============================================"
echo ""

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "[步骤 1/3] 停止当前服务..."
bash "$SCRIPT_DIR/stop-dev.sh"

echo ""
echo "[步骤 2/3] 等待 2 秒..."
sleep 2

echo "[步骤 3/3] 启动服务..."
bash "$SCRIPT_DIR/start-dev.sh"
