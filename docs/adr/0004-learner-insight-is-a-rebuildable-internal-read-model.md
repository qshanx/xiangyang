---
status: accepted
---

# LearnerInsight 是可重建的内部读模型

向阳学力从 `learning-evidence.recorded.v1` 事件生成 `LearnerInsightSnapshot`，用于保存学习者当前的证据化状态。`LearningEvidenceRecord` 仍是可审计真相；Insight 快照和消费凭证都是可删除后重建的派生数据，不能反向修改事实。

`LearnerInsight` 留在学习核心内部。学生、家长、教师和未来角色 Module 不直接读取它，而是由后续 `LearningProjection` 在 `LearningAccess` 授权后裁剪成角色视图。当前内部可见 Interface 只有 `snapshot(query)`；事件消费和全量重建属于实现及受审计运维能力，不进入角色端公共契约。

## Considered Options

- 页面查询时临时关联练习、错题、任务和对话表：无需新表，但三端会形成不同算法，查询成本和历史口径不可控。
- 直接继续写旧 `StudentPortrait`：接入快，但无法证明每个结论来自哪些追加式事实，也难以安全重算。
- 从 LearningEvidence 派生可重建快照：规则集中、可幂等消费、可从事实回放验证；采用此方案。

## Consequences

- 生产消费者按 `eventId` 保存 `LearnerInsightProcessedEvent`，并与快照在同一事务提交；重复交付不会重复累计。
- 同一学习者的归约使用 PostgreSQL 事务级 advisory lock 串行化，不同学习者仍可并行，避免并发事件发生丢失更新。
- 快照以 `occurredAt + 数字 evidenceId` 决定事实先后；乱序和同毫秒事件不会让较旧状态覆盖较新状态。
- 重建通过 `LearningEvidenceReader` 的复合游标逐页读取全部事实。游标与排序都使用 `occurredAt + evidenceId`，后来入库的旧事实不会被跳过。
- 重建开始时记录当前快照版本，最终替换在学生级锁内执行版本比较；回放期间若实时事件已更新快照，重建放弃旧结果并重新回放，不能覆盖新事件或删除其凭证。
- 当前只形成“数据不足、需要强化、等待阐述、初步掌握”。纠错完成和变式练习不能单独宣称掌握；稳定掌握必须等待后续间隔复测事实和明确阈值。
- 快照保留来源版本、最近证据引用、相关学习循环和知识点计数，不存私密 AI 对话或完整单题答案。
- 当前不发布 `learner-insight.updated.v1`，也不接学生、家长或教师页面。待 `LearningProjection` 和授权边界落地后再单独激活，避免角色端绑定内部 JSON 状态。
- 发布采用 expand-first：先执行新增快照和消费凭证表 migration，再发布消费者。应用回滚时可停止消费者并保留派生表；需要校验时从 LearningEvidence 重新构建。
