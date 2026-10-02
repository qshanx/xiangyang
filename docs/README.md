# 向阳学力 — 后台管理系统

> **开发环境标准化手册 → [README-dev.md](README-dev.md)**
> **开发守则 → [DEV-STANDARDS.md](DEV-STANDARDS.md)**
> **UI 开发入口 → [当前设计系统](ui-design-system.md) · [组件使用合同](../frontend/src/components/README.md)**
> **当前接管基线 → [接管基线-2026-07-17.md](接管基线-2026-07-17.md)**

---

## 项目结构

```
xiangyang/
├── scripts/               # 开发脚本
│   ├── start-dev.sh       # 启动（Git Bash 默认）
│   ├── stop-dev.sh        # 停止
│   ├── restart-dev.sh     # 重启
│   ├── check-env.sh       # 环境检查
│   └── health-check.sh    # 全链路健康检查
├── backend/               # NestJS 后端
│   ├── src/               # 源码
│   ├── prisma/            # 数据库 Schema + Seed
│   └── dist/              # 编译产物
├── frontend/              # Vue 3 前端
│   ├── src/               # 源码
│   └── dist/              # 构建产物
├── README.md              # 本文件
├── README-dev.md          # 开发环境手册
└── DEV-STANDARDS.md       # 开发守则
```

---

## 技术栈

| 层 | 技术 | 说明 |
|----|------|------|
| 前端 | Vue 3 + Vite 5 + Element Plus | SPA |
| 后端 | NestJS + Express | API 服务 |
| 数据库 | PostgreSQL + Prisma ORM | 关系型数据库 |
| 缓存 | Redis（可选） | 会话/缓存 |
| AI | DeepSeek API / RAG | 课程生成 + 智能对话 |

---

## 快速开始

详细说明见 [README-dev.md](README-dev.md#四启动方式)。

```bash
# 1. 首次安装与初始化
cp backend/.env.example backend/.env
cd backend && npm ci && npx prisma generate && npx prisma db push && npm run seed
cd ../frontend && npm ci
cd ../ocr-service && npm ci
cd ..

# 2. 一键启动（macOS / Linux / Git Bash）
bash scripts/start-dev.sh

# 3. 访问
前端: http://localhost:5173
后端: http://localhost:3001
OCR:  http://localhost:3090/health

# 4. 默认管理员（首次登录后请立即修改）
用户名: admin
密码: 123456wa
```

---

## 开发前必须运行

```bash
bash scripts/health-check.sh
```

全部 PASS 后才能开始业务开发。更多规范见 [DEV-STANDARDS.md](DEV-STANDARDS.md)。
