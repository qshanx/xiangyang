# ADR-0011：PeriodicLearningSummary 独立拥有不可变周期总结与角色快照

- 状态：accepted
- 日期：2026-08-26

## 背景

现有 `LearnerInsight` 表达随新证据更新的当前学习状态，`LearningProjection` 负责授权与角色裁剪；旧 `StudyReport` 只有 Prisma 模型，没有运行时读写、证据版本、修订链或不可变语义。若继续由 `/student/report` 动态重算，历史报告会随当前数据改变，证据不足时还可能把 0 正确率误判为能力等级 D。

产品需要自然周、自然月自动总结和学生自选日期范围的阶段总结，并从同一总结向学生、家长、教师提供不同内容。旧报告必须保持不变；迟到、回补或纠正的证据只能产生可追溯修订版。

## 决策

- 新建深 Module `PeriodicLearningSummary`，独立拥有总结生成、证据高水位、周期边界的业务使用、版本、修订关系、三端角色快照和生成幂等；它不并入 `LearnerInsight` 或 `LearningProjection`。通用 ISO 周、自然月/显式范围的 Gregorian/timezone 归一化与“已关闭”判定由 `LearningCalendarPolicy.normalizeClosedPeriod()` 独占，且只使用其内部受信任时钟；Summary 不接收调用方 `asOf` 或重复解析时间边界。
- 自动周总结采用学生学习时区内的自然周（周一至周日），月总结采用自然月；周期关闭后异步生成。学生可按明确起止日期手动生成阶段总结。Summary 仍负责允许生成的类型、366 天上限、授权与幂等，Calendar 不拥有这些业务规则。
- 每次生成固定学习者、总结类型、`periodStart`、`periodEnd`、学习时区、`generatedAt`、证据高水位 `sourceVersion` 和 `revisionOf`。相同业务键和证据版本必须幂等重放。
- 即使证据不足也保存 `insufficient_data` 总结与三端快照，不生成能力结论。
- 一份总结生成学生学习报告、家长支持报告、教师教学复盘三份不可变快照。三份快照共享总结与计算口径，但字段、建议和可见范围不同。
- 历史读取经 `LearningProjection` 与 `LearningAccess` 重新校验当前授权；投影层读取已生成快照，不拥有总结状态，也不在读取时生成或重算。
- 手动阶段总结生成成功后三端自动通知。通知失败不得回滚已提交总结，需按稳定事件或 Outbox 独立重试。
- 迟到、回补或纠正证据产生关联原总结的新修订版。默认读取最新修订并标记 `revised`，同时保留原版和完整修订链。
- 班级教学复盘同属本 Module 的独立 class-scoped 历史语义：它只消费 LearningAccess 已审计 roster capture、Intervention 私有任务 aggregate 与 Summary 私有 learner-input manifest，在一个 owner 事务内保存 immutable payload、input hash、Job completion 与 revision chain；不把任务或 Evidence 的内部表纳入 Summary 外键，也不发布无消费者 Outbox。
- 班级复盘的知识点目标明细同样只来自 Intervention 正式任务创建时的 `knowledgePointRef + knowledgePointDisplayNameSnapshot` 与期末 canonical 效果桶。Summary 将该按知识点聚合的 8 桶/分母冻结进新 revision；详情和 revision 链在每次班主任授权后可读取该安全快照并据此形成确定性候选。它不读取当前知识点名称，不保存或返回 learner、答案、Evidence、任务/attempt ref、hash 或备注；latest/history 继续只有安全 aggregate。
- 班级复盘的生成仍由 Summary 独占；所有教师历史读取则由 `LearningProjection` 先按当前班主任—班级关系授权，再经 Summary 的窄只读 Interface 映射 immutable job/latest/history/detail/revision。读取不能启动 Job、归约输入或动态重算，未知、他人和已撤销授权的资源统一隐藏为 `not_found`。
- 旧 `StudyReport` 冻结，不承载新语义；先审计存量数据，再通过独立迁移工单决定回填或退役。旧 `/student/report` 保持兼容，直至新读链完成验收后切换。

## 后果

- 当前状态与历史总结拥有不同生命周期：`LearnerInsight` 可重建，`PeriodicLearningSummary` 只追加版本，`LearningProjection` 只授权读取。
- 数据层需要独立总结、角色快照、修订关系和生成幂等约束；自动生成需要可恢复的异步调度。
- 前端三端历史页可以展示同源但不同内容的报告，并追溯修订；失去关系授权后不能继续读取历史快照。
- 实施必须新增周期边界、证据版本、重复生成、迟到证据、授权裁剪、通知与历史不可变测试。

## 未采用方案

- 并入 `LearnerInsight`：实时状态与历史总结生命周期冲突，重建 Insight 可能意外改写报告语义。
- 由 `LearningProjection` 生成并保存：会让读侧拥有业务事实和失败恢复状态。
- 只保存总结、读取时动态生成角色视图：角色规则升级会静默改变旧报告内容。
- 直接改造或删除 `StudyReport`：未审计存量数据前无法证明安全，也会把旧动态统计语义与新不可变版本语义混在一起。
