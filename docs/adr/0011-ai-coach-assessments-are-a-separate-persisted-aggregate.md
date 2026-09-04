# ADR-0011：AI 教练评测会话作为独立持久化聚合

- 状态：accepted
- 接受日期：2026-09-02
- 关联：ADR-0010、[知识学习双入口与统一测试会话 V1](../PRD-知识学习双入口与统一测试会话V1.md)

## 背景

课前小测在对话中完成，课后小测在测试中心完成；二者的题目、作答、逐题批改、错因和补救都必须只有一份服务端事实。

现有 `LearningRound` 只保存当前知识点学习过程的一次 `microAssessmentSnapshot`，并以 `explanation → micro_assessment → teachback` 的阶段机运行。它不能同时保存前测和课后测；更关键的是，课前小测诊断的是同一课程最近已完成的内容，未必属于本次正在开始的 `LearningRound`。`LearningEvidence` 则是完成后的追加式事实流，不能承担可恢复答题状态。

## 决策

新增独立的 **评测会话（LearningAssessment）** 持久化聚合；`LearningUnit` 仍是唯一的公开业务 Interface。

一条评测会话至少包含：

- 评测类型：`pre_class` 或 `post_class`；
- 学生、课时、课程和可选知识点的稳定引用；
- 可选 `LearningRound` 关联：课后测必须关联，前测可为空；
- 不可变题目和评分要点快照，以及其来源/选择引用；
- 作答、逐题结果、错因、补救、状态版本、幂等收据与完成时间；
- 评测完成后由学习核心追加的 `LearningEvidence` 引用。

`LearningRound` 继续负责当前学习的阶段与恢复。`LearningAssessment` 完成后，LearningUnit 只向对话和测试中心暴露按权限裁剪的展示与结果摘要；前端不得自行批改或持久化第二份成绩、错因。

## 后果

- 前测可在没有当前学习轮次时恢复或完成，课后测也可以可靠地返回原对话。
- 题目快照和提交结果可独立幂等、审计、恢复，不会挤占 `LearningRound` 的微测状态。
- 增加一个评测聚合、迁移和公开 Interface 扩展；不能复用 OCR 试卷的 `PaperAssessmentAttempt`，因为后者有独立的上传/确认所有权。

## 不做的事

- 不接入外部软件；不创建第三个学生主导航入口。
- 不把测试中心变成新的学习或掌握度状态拥有者。
- 不把 `LearningEvidence` 作为答题工作区，也不把 `LearningRound.microAssessmentSnapshot` 扩展成多个无类型 JSON 槽位。
