# 向阳协作原则

## 经验教训

改代码前先读[工程经验](LESSONS.md)。按任务查相关案例和正式规则，用原场景验证问题是否解决。

## 架构原则

沿真实入口核对源码、调用方和测试，保护已有行为和他人的改动。实现方式自主决定。业务数据由业务服务和 PostgreSQL 管理，新增模型调用经无状态网关，网关不接业务数据库。接口或数据结构变更前明确兼容、迁移和回滚；更新受影响的契约，难以回退的决策记入 [ADR](docs/adr/README.md)。

## 项目导航

### 产品与设计

按任务从[产品规则](docs/product/README.md)定位对应模块、术语和已确认需求，跨模块核对双方。结合 Issue 后续决定，以真实页面和用户目标验收。历史记录仅供追溯。

### UI 与组件开发入口

以确认的设计与交互为准，保护可用性和其他页面。涉及共享组件或主题时查[设计系统](docs/ui-design-system.md)与[组件契约](frontend/src/components/README.md)，按[实际改动取证](docs/local-ci.md#ui-验收证据)。

### 电脑端 UI 与手机端范围

当前只验电脑端，手机适配与测试暂停至单独恢复。保护两端已有行为，说明未验范围。

### 工程与交付

实施、验证或交付按[任务工作流](docs/agents/ai-task-workflow.md)推进，收尾按其中的[回收规则](docs/agents/ai-task-workflow.md#任务收尾)执行。遇到路径疑问查[项目地图](CLAUDE_MAP.md)。验证沿用[本地 CI](docs/local-ci.md)，不重复调度。

## 授权边界

不读取、修改或提交真实 `.env`、密钥、学生数据、教材原文和生产备份。敏感路径先查[保护范围](CLAUDE_MAP.md#别碰区)，教材识别、正文、RAG、复核和入库按[专项流程](skills/xiangyang-textbook-rag-ingestion/SKILL.md)核对授权。不伪造学习记录或验证结果。业务改动未经验证不得提交。不得绕过现有门禁，未经授权不提交、推送、合并、发布或安装钩子。交付与取消均须指定验收人在 GitHub 独立确认，按[关单规则](docs/agents/issue-closure-gate.md)办理，AI 不代签。
