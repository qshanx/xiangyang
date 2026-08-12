#!/bin/bash
# 停止后端服务
echo "🛑 停止后端..."
pm2 stop xiangyang-backend
pm2 delete xiangyang-backend
echo "✅ 已停止"
