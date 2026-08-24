---
status: accepted
---

# LearningEvidence 使用追加式事实记录

向阳学力把学生、教师和家长未来共同消费的学习真相记录为追加式 `LearningEvidenceRecord`，由版本化 `LearningEvidence.record/query` Interface 独占写入。角色 Controller、画像、报告和任务页面不得直接创建、修改或删除事实；它们只能通过受信任的学习 Module 产生事实，或读取授权后的投影。

首批接入点是 V1/V2 `LearningUnit Ask` 成功链，随后接入微测、费曼阐述、错题订正、变式题和每日任务完成。Ask 的用户消息、助手消息、会话计数和 `tutor_answered` 事实同事务提交；微测的 `StudyRecord`、可选 `WrongQuestion` 和 `practice_submitted` 事实同事务提交；订正的 `WrongQuestion` 状态、`WrongQuestionReview` 和 `correction_completed` 事实同事务提交；变式题的 `StudyRecord`、可选新错题和 `practice_submitted` 事实同事务提交；Intervention 的 `StudyTasksDaily` 完成状态和 `task_completed` 事实也同事务提交。各链路共用输入指纹、幂等冲突和重放规则。事实只保留行为、来源引用、内容引用、结果、发生时间和追溯上下文，不复制完整私密问答正文。

## Considered Options

- 继续把事实塞进 `StudyRecord.result`：改表较少，但无法依靠唯一约束提供并发安全幂等，也会继续混合可更新进度记录与追加式事实。
- 先异步双写事实：接入快，但业务提交成功后事实可能永久缺失，不满足统一画像和干预的证据链要求。
- 新增追加式 `LearningEvidenceRecord`：用唯一幂等键、负载指纹和事务内写入提供稳定语义；采用此方案。

## Consequences

- 同一幂等键和相同负载返回原 `evidenceRef` 与 `duplicate`；同一键不同负载返回 `conflict`，不创建第二条事实。
- 事实表不提供 update/delete Interface。纠错必须追加新的更正事实并引用原事实，不能覆盖历史。
- 当前已迁入 V1/V2 Ask、微测、费曼阐述、错题订正、变式题和每日任务完成事实；Ask、微测、订正、变式题和任务完成已与各自业务状态原子提交，旧 `/student/practice/submit` 也已改为同一微测命令的兼容 Adapter。任务创建/反馈、教师任务、家长支持和其他旧写入仍在兼容窗，不能宣称全部学习事实已经收口。
- 发布采用 expand-first：先执行新增表 migration，再发布写入代码。应用回滚时旧版本会忽略新表；确认新事实未被下游消费前可单独删除表，开始被画像/投影消费后不得丢表回滚，只能停止新写入并保留已有证据。
- `LearningEvidence` 留在业务服务和 PostgreSQL；无状态 AI 网关不得存储或查询学习事实。
- 每条新事实与 `learning-evidence.recorded.v1` Outbox 事件同事务追加；交付、重试和消费者幂等由 ADR-0003 约束。
