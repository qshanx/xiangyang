# ADR-0026：教材约束题必须经过审核知识点目录与题目复核

- 状态：accepted
- 日期：2026-08-31

## 背景

教材章节是内容范围，不是稳定的最小知识点。直接由模型或节标题创建知识点，会使题目范围、教材版本和人工教学口径漂移。即使题目引用教材，未经复核直接进入学生练习也会把模型输出变成学习事实的上游来源。

## 决策

- `TextbookKnowledgePointCandidateSupply` 可在显式开关下，从一个有效 lesson 的 active section 证据生成 `pending_human_review` 候选 manifest。模型只看到有界正文和 section 序号；stable refs、section binding 与排序均由服务端附加。候选不写 `KnowledgePoint`、不公开 HTTP、也不进入学生端。
- `ReviewedLessonKnowledgePointCatalog` 只接受人工审批 manifest、审批引用、可信 actor 与 active lesson/section binding 的精确匹配；没有公开 HTTP，也不从未经人工审批的模型输出创建知识点。
- `LESSON_GROUNDED_QUESTION_SUPPLY` 保持 Content 内部。它只从同一 ready document version 的绑定 section 读取有界证据；模型只能接收片段，来源 stable refs 由 reader 写入，不能由模型声明。
- 只有题型、答案和确定性答案约束均合法的输出才可保存。所有生成题固定为 `pending_review/draft/status=0`，沿用既有题目审核/发布流程后才可能进入学生选择。
- 网关别名、地址或密钥缺失时不降级为无来源题；入口返回不可用且不写入题目。

## 后果

- 更换教材只需重新版本化、绑定和审核相应的知识点 manifest，题目来源可追溯到具体教材 generation/section/content。
- T2 不提供课前/课后测、学习事实、错因、反思或行动追踪；这些需要后续由 LearningUnit、LearningEvidence 和 LearningPlan 的既有 owner 接线。

## 未采用方案

- 用章节标题自动建知识点：范围过粗且没有教材证据；模型候选只能作为待审核草稿。
- 让模型输出 source ref 或直接发布题：来源和判分约束不可审计，且会绕过题目审核。
