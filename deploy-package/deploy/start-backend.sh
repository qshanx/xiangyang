#!/bin/bash
# 启动后端服务（使用 PM2）
# 用法：bash start-backend.sh

cd "$(dirname "$0")/../backend"

# 检查 .env 是否存在
if [ ! -f .env ]; then
  echo "❌ .env 文件不存在！请先配置 .env"
  echo "   cp .env.example .env"
  echo "   然后编辑 .env 填写真实配置"
  exit 1
fi

# 安装依赖（如尚未安装）
if [ ! -d node_modules ]; then
  echo "📦 安装依赖..."
  npm install --production
fi

# 生成 Prisma Client
echo "🗄️ 同步数据库..."
npx prisma generate
npx prisma db push --accept-data-loss 2>/dev/null || echo "⚠️ db push 跳过（已有数据库可使用 migrate）"

# 启动 PM2
echo "🚀 启动后端 (PM2)..."
pm2 start pm2.config.js --env production

echo "✅ 启动完成"
echo "   查看状态：pm2 status"
echo "   查看日志：pm2 logs xiangyang-backend"
