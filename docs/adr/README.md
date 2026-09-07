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
| [0016](./0016-audited-legacy-textbook-backfill-uses-document-versioning.md) | accepted | 旧教材经审计快照进入 DocumentVersioning，课程只绑定 ready stable refs |
| [0017](./0017-knowledge-document-processing-is-durable.md) | accepted（阶段一） | 教材处理由数据库租约任务承接；原子版本发布留待 DocumentVersioning B2 |
| [0018](./0018-learning-coach-actions-are-durable-facts.md) | accepted | 学习教练反思与行动使用持久化事实 |
| [0019](./0019-question-bank-taxonomy-is-normalized.md) | accepted | 题库分类与命名测试使用规范化关系和版本化编排 |
| [0020](./0020-learner-attempt-facts-and-versioned-question-rag-evidence.md) | accepted | 学生画像由追加式作答事实重建，测试 RAG 证据固定到教材版本 |
| [0021](./0021-lesson-five-step-learning-is-shared-progress.md) | accepted | 五步课时学习由单一进度脊柱与固定题库共同约束 |
