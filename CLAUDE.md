# CLAUDE.md —— 项目章程

## 进入会话的读取顺序

默认先读本文件全文和 `PROJECT_STATUS.md` 顶部红线块。定位非显然路径、新建/删除/重命名文件前读 `CLAUDE_MAP.md`；理解整体结构或改变 Module 权责、状态、Interface、依赖和核心流转前读 `ARCHITECTURE.md`。

## 硬规则

- 业务服务运行源码入口是 `backend/src/`、`frontend/src/` 和 `ocr-service/`；当前境外 AI 网关仍从 `prototypes/ai-gateway-prototype/` 发布，迁出前它也是运行源码。不要把构建产物或交付副本当源码修改。
- 当前工作区可能包含他人的未提交改动；禁止覆盖、回退或顺手整理与当前任务无关的内容。
- 用户、教材、课程、知识库、聊天和学习事实只由业务服务及其 PostgreSQL 权威管理；AI 网关保持无状态，不接业务数据库。
- 新能力优先形成“深 Module”：小 Interface 隐藏复杂实现；不要增加只做转发的浅 Module，也不要为单一实现制造假 Seam。
- 学生、家长、教师端共享同一份学习事实、画像和任务状态；角色端只做授权后的命令与投影，不复制一套领域数据。
- 不把未来方案写成当前事实。Module 权责、状态归属、Interface、依赖或核心流转改变时，同次更新 `ARCHITECTURE.md`。
- Prisma Schema 或对外接口变更前先明确兼容与迁移方式；难回退决策写 ADR。
- 不修改真实 `.env`、密钥、教材原文、学生数据和生产备份；这些内容不得提交 Git。
- 修改业务代码后按影响范围运行后端、前端、OCR 测试与构建；未验证不得提交。
- 有意义的治理、架构、修复或重构事件追加到 `PROJECT_LOG.md`；当前健康状态只更新 `PROJECT_STATUS.md`。
- 未经阿磊明确要求，不提交、不推送、不发布，也不安装 Git Hook。

## 路标

- 非显然路径、假入口和别碰区 → `CLAUDE_MAP.md`
- 当前 Module 权责、依赖与运行流转 → `ARCHITECTURE.md`
- 当前红线和健康指标 → `PROJECT_STATUS.md`
- 变更历史 → `PROJECT_LOG.md`
- 稳定领域术语 → `CONTEXT.md`
- 架构决策 → `docs/adr/README.md`
- 产品基线 → `docs/向阳学习产品-PRD与决策过程/README.md`
- 可复用学习核心迁移方案 → `docs/可复用学习核心模块改造方案.md`
- 深 Module、窄 Interface 与状态所有权详细设计 → `docs/深模块窄接口-可复用学习核心详细设计方案.md`
- 当前对外接口与 V1/V2 兼容边界 → `CONTRACT.md`
- 关键特征测试和待补缺口 → `TESTS.md`
- 变更影响与选测命令 → `REGRESSION.md`
- 开发与验证规范 → `docs/DEV-STANDARDS.md`

## Agent skills

### Issue tracker

研发 Spec 与票据统一使用本仓库 GitHub Issues。详见 `docs/agents/issue-tracker.md`。

### Triage labels

使用五个默认分流标签管理票据状态。详见 `docs/agents/triage-labels.md`。

### Domain docs

采用单上下文布局：根目录 `CONTEXT.md` + `docs/adr/`。详见 `docs/agents/domain.md`。
