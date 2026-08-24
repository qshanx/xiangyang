---
status: accepted
---

# 学习事件使用事务型 Outbox 交付

向阳学力把每条新 `LearningEvidenceRecord` 与对应的 `learning-evidence.recorded.v1` 事件放在同一 PostgreSQL 事务中。事务提交后，Outbox Pump 扫描待交付事件并通过 `LearningEvents` Interface 至少一次发送给进程内订阅者。三端投影和未来业务 Module 订阅版本化事件，不轮询事实表，也不参与事实写入事务。

## Considered Options

- 业务提交后直接调用订阅者：实现短，但订阅失败会把业务事务拉长或造成事实已提交、事件永久丢失。
- 事实与消息系统双写：可以跨进程，但数据库成功、消息失败时仍会丢事件，需要额外一致性协议。
- 事务型 Outbox：事实、业务状态和待交付事件同进同退，提交后允许重复交付并由消费者幂等；采用此方案。

## Consequences

- 每条事件有稳定 `eventId`；消费者必须保存或推导已处理 eventId，重复收到同一事件不得重复累计画像、提醒或任务。
- 当前只激活 `learning-evidence.recorded.v1`。事件 payload 只携带稳定引用和类型化结果，不携带私密 AI 对话、完整单题答案、输入指纹或未裁剪备注。
- 当前生产 Adapter 是 Prisma Outbox + 单体内 `InProcessLearningEvents`。订阅失败或尚无订阅者时都保留 pending 状态并延迟重试；全部当前订阅者成功接收后才标记 published。
- 当前每条学习证据本身是独立 aggregate，单个 aggregate 只有一个 recorded 事件；不承诺跨 aggregate 全局顺序。未来引入同 aggregate 多版本事件或多实例 Pump 前，必须增加数据库 claim/lease 或外部消息代理 Adapter。
- `LearningEventOutbox` 不是角色端查询表，也不是永久审计真相；可审计真相仍是追加式 `LearningEvidenceRecord`。投影需要历史重建时从 LearningEvidence Reader 回放，而不是依赖已发布 Outbox。
- 发布采用 expand-first：先执行新增表 migration，再发布事实写入和 Pump。回滚应用时保留 Outbox 和事实；已经被消费者处理的事件不得通过删表“撤回”。
