# CLAUDE.md —— 项目章程

## 进会话读取（分级）

默认读取本文件全文与 `PROJECT_STATUS.md` 顶部红线块。定位非显然路径，或新建、删除、重命名文件前，读取 `CLAUDE_MAP.md`；改变 Module 权责、状态、Interface、依赖或核心流转前，读取 `ARCHITECTURE.md`。不确定是否相关时，升级为完整读取 MAP 与 STATUS。

## 硬规则

- 只修改真实运行源码；构建产物、交付副本与历史材料不是源码。实际入口与误导目录由 `CLAUDE_MAP.md` 维护。
- 当前工作区可能含他人的未提交改动；不得覆盖、回退或顺手整理无关内容。
- 用户、教材、课程、知识库、聊天和学习事实仅由业务服务及 PostgreSQL 权威管理；AI Gateway 保持无状态，不接业务数据库。
- 新能力优先形成深 Module：以小 Interface 隐藏复杂实现；不增加只转发的浅 Module，也不为单一实现制造假 Seam。
- 学生、家长、教师端共享同一份学习事实、画像和任务状态；角色端只做授权后的命令与投影，不复制领域状态。
- 不把未来方案写成当前事实。Module 权责、状态、Interface、依赖或核心流转变化时，同次更新 `ARCHITECTURE.md`；接口或 Schema 变化先明确兼容、迁移与回滚，难回退决策写 ADR。
- 不读取、修改或提交真实 `.env`、密钥、教材原文、学生数据与生产备份；具体别碰区由 MAP 维护。
- 修改业务代码后按影响范围运行后端、前端与 OCR 的测试和构建；未验证不得提交。
- 有意义的治理、架构、修复或重构事件追加到 `PROJECT_LOG.md`；当前风险和已量过指标只更新 `PROJECT_STATUS.md`。
- 未经阿磊明确要求，不提交、不推送、不发布，也不安装 Git Hook。

## 路标

- 修改错题本、课程五步或 AI 教练及共享能力前 → 按 [AGENTS.md 项目导航](AGENTS.md#项目导航) 读取模块入口；跨模块读取双方，保留父级安全与验证约束。
- 产品目标、业务流程或验收变化 → 先读 [产品规则入口](docs/product/README.md)，按主题核对已确认条款、被替代范围和 Issue 后续决定；历史方案不作为恢复旧 UI 或旧门槛的授权。
- 非显然路径、真实入口、别碰区与扩展文档 → `CLAUDE_MAP.md`
- 当前健康、P0 行动与删除区 → `PROJECT_STATUS.md`
- 当前 Module 权责、依赖与核心流转 → `ARCHITECTURE.md`
- 历史事件与决策线索 → `PROJECT_LOG.md`
- 领域术语、架构决策、接口契约、测试和回归 → `CONTEXT.md`、`docs/adr/README.md`、`CONTRACT.md`、`TESTS.md`、`REGRESSION.md`
