#!/bin/bash
# 重启后端服务
echo "🔄 重启后端..."
pm2 restart xiangyang-backend
echo "✅ 重启完成"
echo "   查看日志：pm2 logs xiangyang-backend"
