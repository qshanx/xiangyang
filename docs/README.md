# 向阳学力 — 后台管理系统

> **开发环境标准化手册 → [README-dev.md](README-dev.md)**
> **开发守则 → [DEV-STANDARDS.md](DEV-STANDARDS.md)**
> **检查范围与 PR 门禁 → [local-ci.md](local-ci.md)**
> **UI 开发入口 → [当前设计系统](ui-design-system.md) · [组件使用合同](../frontend/src/components/README.md)**
> **当前接管基线 → [接管基线-2026-07-17.md](接管基线-2026-07-17.md)**

---

## 项目结构

```
xiangyang/
├── scripts/               # 开发脚本
│   ├── local-staging.sh   # 隔离本地部署唯一入口
│   ├── start-dev.sh       # 兼容入口，转发至 local-staging
│   ├── stop-dev.sh        # 兼容入口，转发至 local-staging
│   ├── restart-dev.sh     # 兼容入口，转发至 local-staging
│   ├── check-env.sh       # 环境检查
│   └── health-check.sh    # 隔离环境 status 兼容入口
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

详细说明见 [README-dev.md](README-dev.md#四本地部署与数据库)。整套 staging 依赖 macOS launchctl，其他平台不能绕过该入口直启。以下地址为默认实例；专用实例以 `local-staging.sh status` 输出为准。

首次启动前，需由项目负责人预先配置 `backend/.env`；仅执行 sync 时，还需项目负责人预置快照脚本 `.local-staging/create-remote-snapshot.sh`，并配置远端快照输入（`.local-staging/remote.env` 及对应 SSH 凭据）。钩子内部复制基础配置，再覆写 `DATABASE_URL`、端口和隔离资产路径，生成 `.local-staging/backend.env`；Agent 不手工读取或修改真实 `.env`。

```bash
# 1. 首次安装依赖
(cd backend && npm ci && npx prisma generate)
(cd frontend && npm ci)
(cd ocr-service && npm ci)

# 2. 日常使用已有 xiangyang_staging；首次缺少库或需要刷新数据时显式 sync
bash scripts/local-staging.sh start
bash scripts/local-staging.sh status
# bash scripts/local-staging.sh sync

# 3. 默认实例访问地址
# 前端: http://127.0.0.1:5181
# 后端: http://127.0.0.1:3011
# OCR:  http://127.0.0.1:3091/health
```

使用已有真实账号；账号或数据缺失交由负责人核实，不运行 seed 或 db push。

---

## 开发与验证

源码、文档和单组件测试无需先启动整套服务。完整联调使用上述隔离环境入口；`health-check.sh` 仅为 `local-staging.sh status` 兼容入口，任一检查失败返回非零，不能替代功能路径验收。

稳定后运行 `bash scripts/local-ci.sh`，默认自动规划受影响组件的部分 CI；全量需阿磊对本次任务明确同意。详细规范见 [DEV-STANDARDS.md](DEV-STANDARDS.md) 与 [local-ci.md](local-ci.md)。
