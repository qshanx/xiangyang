# 架构决策索引

| ADR | 状态 | 决策 |
|---|---|---|
| [0001](./0001-ai-gateway-owns-model-credentials.md) | accepted | 境外 AI 网关持有模型凭据 |
| [0002](./0002-learning-evidence-is-append-only.md) | accepted | LearningEvidence 使用追加式事实记录 |
| [0003](./0003-learning-events-use-transactional-outbox.md) | accepted | 学习事件使用事务型 Outbox 交付 |
| [0004](./0004-learner-insight-is-a-rebuildable-internal-read-model.md) | accepted | LearnerInsight 是可重建的内部读模型 |
| [0005](./0005-learning-access-centralizes-relationship-authorization.md) | accepted | LearningAccess 集中关系授权与访问审计 |
| [0006](./0006-learning-access-owns-guardian-relation-lifecycle.md) | accepted | LearningAccess 拥有亲子关系生命周期 |
| [0007](./0007-learning-projection-is-the-authorized-role-view.md) | accepted | LearningProjection 是三端授权视图的唯一公共边界 |
| [0008](./0008-paper-assessment-intake-precedes-learning-evidence.md) | accepted | 试卷 OCR intake 在确认前不成为 LearningEvidence |
| [0009](./0009-learning-plan-owns-daily-decisions-not-task-state.md) | accepted | LearningPlan 拥有每日决策，Intervention 继续拥有正式任务状态 |
| [0010](./0010-ai-coach-separates-deterministic-learning-policy-from-generative-coaching.md) | accepted | AI 教练分离确定性学习决策与生成式教学表达 |
| [0011](./0011-periodic-learning-summary-is-an-immutable-deep-module.md) | accepted | PeriodicLearningSummary 独立拥有不可变周期总结与角色快照 |
| [0012](./0012-role-bound-session-and-shared-self-access.md) | accepted | 会话绑定 activeRole，共享账号通过 shared_self 授权 |
| [0013](./0013-document-versioning-owns-immutable-document-generations.md) | accepted | DocumentVersioning 拥有不可变教材文档 generation；#106 B1 只 expand/dry-run，#107 才切写和激活 |
| [0014](./0014-learning-asset-owns-private-chat-attachment-lifecycle.md) | accepted | LearningAsset 拥有私有聊天附件、单 usage 撤权与 intent-only cleanup；#49B 才接入会话 UoW |
| [0015](./0015-wrong-question-lifecycle-owner.md) | accepted | WrongQuestion 生命周期由单一聚合 owner 管理 |
| [0016](./0016-audited-legacy-textbook-backfill-uses-document-versioning.md) | accepted | 旧教材回填经审计快照进入 DocumentVersioning |
| [0018](./0018-learning-coach-actions-are-durable-facts.md) | accepted | 学习教练反思与行动使用持久化事实 |
| [0019](./0019-teacher-owns-teaching-class-lifecycle.md) | accepted | 教学班生命周期由教师拥有 |
| [0020](./0020-lesson-five-step-learning-is-shared-progress.md) | accepted | 课时五步学习使用单一持久进度 |
| [0021](./0021-lesson-five-step-fixed-question-bank.md) | accepted | 五步课时学习由单一进度与固定题库约束 |
| [0022](./0022-vocabulary-content-is-versioned.md) | accepted | 已发布词汇内容更正形成新版本 |
| [0023](./0023-ai-coach-assessments-are-a-separate-persisted-aggregate.md) | accepted | AI 教练评测会话是独立持久化聚合 |
| [0024](./0024-knowledge-document-processing-page-reviewed-read.md) | accepted（阶段一） | 教材处理由数据库租约任务承接；原子版本发布留待 DocumentVersioning B2 |
| [0025](./0025-knowledge-document-processing-is-durable.md) | accepted（阶段一） | 教材处理由可恢复后台任务承接，保留正文阶段限制 |
| [0026](./0026-textbook-grounded-questions-require-reviewed-catalog.md) | accepted | 教材约束题先经过审核知识点目录与题目复核 |
| [0027](./0027-question-bank-taxonomy-is-normalized.md) | accepted | 题库分类与命名测试使用规范化关系和版本化编排 |
| [0028](./0028-learner-attempt-facts-and-versioned-question-rag-evidence.md) | accepted | 追加式作答事实与固定教材版本的测试 RAG 证据 |
| [0029](./0029-guardian-report-reads-timestamped-owner-progress.md) | accepted | 家长报告按错题 owner 的带时间进度还原历史 |

## 历史记录

ADR-0017 已废止，原件缺失。独立 New API 后台范围已收回，模型管理沿用向阳现有入口。见[收回记录](../../PROJECT_LOG.md#2026-09-04--收回独立后台并准备线上超级管理员)及[当前架构](../../ARCHITECTURE.md)。原路径为 `docs/adr/0017-new-api-owns-independent-gateway-configuration.md`。
