# 向阳学力系统 — 部署文档

## 前置要求

| 软件 | 版本要求 | 用途 |
|------|---------|------|
| Node.js | >= 18 | 运行环境 |
| PostgreSQL | >= 14 | 数据库 |
| Redis | >= 6（可选） | 缓存 |
| Nginx | >= 1.18 | 反向代理 |
| PM2 | 最新 | 进程管理 |

## 目录结构

```
/var/www/xiangyang/
├── backend/
│   ├── dist/              # 编译后的后端代码
│   ├── node_modules/       # 依赖（部署时安装）
│   ├── prisma/             # 数据库 Schema 和 Seed
│   ├── package.json
│   ├── .env                # 环境变量（手动配置）
│   └── logs/               # 运行日志
├── frontend/
│   └── dist/               # 编译后的前端静态文件
├── deploy/
│   ├── start-backend.sh
│   ├── stop-backend.sh
│   ├── restart-backend.sh
│   ├── pm2.config.js
│   └── nginx.conf.example
└── docs/
    ├── 环境变量说明.md
    ├── 上线前检查清单.md
    └── 回滚方案.md
```

## 部署步骤

### 1. 上传部署包

```bash
# 将 deploy-package 上传到服务器
scp -r deploy-package user@your-server:/var/www/xiangyang
cd /var/www/xiangyang
```

### 2. 安装后端依赖

```bash
cd backend
npm install --production
```

### 3. 配置环境变量

```bash
cp .env.example .env
vim .env
# 填写真实数据库连接、JWT_SECRET、ENCRYPTION_KEY 等
```

### 4. 初始化数据库

```bash
cd backend
npx prisma generate
npx prisma db push --accept-data-loss
# 如需初始化种子数据：
npx prisma db seed
```

### 5. 启动后端

```bash
cd /var/www/xiangyang
pm2 start deploy/pm2.config.js --env production
pm2 save
pm2 startup
```

### 5.1 保留兼容入口审计日志

在首次启动后执行一次（可重复执行）：

```bash
bash deploy/enable-pm2-log-retention.sh
```

这会安装并配置 `pm2-logrotate`：每天轮转、压缩、保留 180 个归档。请预留约 2 GB 磁盘空间；日志文件 `logs/out.log` 与轮转归档必须连续保留至少 30 天，才能审计 AI V1/V2 兼容入口并决定是否下线。

### 6. 配置 Nginx

```bash
# 复制配置
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/xiangyang

# 修改配置中的域名
sudo vim /etc/nginx/sites-available/xiangyang

# 启用站点
sudo ln -s /etc/nginx/sites-available/xiangyang /etc/nginx/sites-enabled/

# 测试配置
sudo nginx -t

# 重载 Nginx
sudo systemctl reload nginx
```

### 7. 验证部署

```bash
# 验证后端
curl http://localhost:3001/api/auth/health
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"123456wa"}'

# 验证前端
curl http://your-domain.com

# 验证敏感字段安全
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"123456wa"}' | jq -r '.data.accessToken')
curl -s http://localhost:3001/api/users/1 \
  -H "Authorization: Bearer $TOKEN" | jq '.data | has("password")'
# 应输出 false
```

### 8. 修改默认密码

部署成功后，使用管理员账号登录，在用户管理中修改 admin 密码。

## PM2 常用命令

```bash
pm2 status                           # 查看状态
pm2 logs xiangyang-backend         # 查看日志
pm2 restart xiangyang-backend      # 重启
pm2 stop xiangyang-backend         # 停止
pm2 delete xiangyang-backend       # 删除进程
pm2 startup                         # 开机自启
```

## Nginx 日志

```bash
tail -f /var/log/nginx/access.log
tail -f /var/log/nginx/error.log
```

## 测试账号

| 角色 | 账号 | 密码 | 说明 |
|------|------|------|------|
| 管理员 | admin | 123456wa | 部署后请立即修改密码 |
