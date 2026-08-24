# ADR-0007：LearningProjection 是三端授权视图的唯一公共边界

- 状态：accepted
- 日期：2026-08-25

## 背景

学生、家长和教师需要使用同一份学习洞察，但可见字段和授权范围不同。`LearnerInsight` 是可从 LearningEvidence 重建的内部读模型；若将它直接交给角色 Controller，各端会重复查关系、裁字段和判断数据是否过期，也会把内部 JSON 形状变成事实公共契约。

## 决策

- 学习核心根 `public/v1` 只对角色读取方开放 `LearningProjection.read` 与 `LEARNING_PROJECTION`；继续不导出 `LearnerInsightReader`。
- 首个视图为 `learner_insight`。LearningProjection 必须先调用 LearningAccess，拒绝决策立即失败关闭，允许决策才读内部 Insight。
- 学生本人获得 `learner_full`；已确认家长获得 `guardian_summary`，不返回 evidenceRefs 或单证据计数；任课教师获得 `instructor_summary`，且结果保留经验证的 `teachingScope` 和 `learning_summary_without_private_content` 字段策略。当前 Insight 没有知识点—学科映射，仅有 `subject_summary` 的教师决策必须失败关闭，不得把全学科摘要返回给单学科教师。
- 三端的计算值均来自同一 Insight，投影层只做授权、字段裁剪和稳定契约转换，不另算一套掌握度。
- 当 Insight 没有证据时显式返回 `insufficient_data` 和 `asOf: null`，不用读取时间、mock 数字或 AI 补齐。当 Insight `sourceVersion` 落后于追加式证据数时返回 `freshness: updating`；倒退或不一致则返回稳定依赖错误。
- 当前不为投影新建持久化表。生产新鲜度 Adapter 以指定学生的 LearningEvidence 追加记录数作为真相版本。

## 后果

- 未来三端 Module 可复用同一窄 Interface，不需知道关系表、Insight 快照、Prisma 或消费凭证。
- 角色字段边界在后端受公开契约测试保护，前端隐藏字段不再是安全措施。
- 首切片只表达当前 Insight 真实支持的活动计数和知识点阶段。进度、习惯、风险、周报、班级工作清单和证据详情下钻必须在后续有真实事实与业务规则后单独激活。

## 未采用方案

- 将 LearnerInsight Reader 从根公共入口导出，由三端各自裁剪：会导致越权风险、规则分叉和内部模型锁定。
- 为三端各建一份画像表或统计服务：同一学习者的计算值可能不一致，且无法保证证据同源。
- 在投影延迟时直接返回“最新”或由 AI 填充结论：会隐藏一致性状态并生成不可审计数据。
