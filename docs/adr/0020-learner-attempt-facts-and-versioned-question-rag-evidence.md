# ADR-0020：学生画像由追加式作答事实重建，测试 RAG 证据固定到教材版本

**状态：accepted**

不为每个学生建立独立数据库。公共 `Question` 继续只保存一份；每次已判分作答写入 `LearnerQuestionAttempt`，并固定题目内容版本、答案、用时、得分、来源和关联知识点。作答事实及其知识点关联不可改写，错题次数、同题多次作答和知识点错误频率都从这些事实计算，不再靠覆盖 `WrongQuestion.wrongCount` 推断历史。

画像使用只追加的 `LearnerKnowledgePointSnapshot`。它记录计算版本、截止作答、题次/对错/部分正确计数、累计得分和掌握分，因此算法升级或遗忘模型变化会产生新快照，不会覆盖旧画像。`WrongQuestion` 仍是学生错题本的生命周期读写模型，不取代作答事实。

发布前的 `QuestionSetVersionItemRagEvidence` 必须同时引用该题已关联的知识点、该课时的 active `CourseContentScopeBinding`、ready `KnowledgeDocumentVersion` 和该版本内的 `DocumentVersionBlock`。发布后的测试不能再添加、修改或删除证据；教材文档或课程绑定未来更新时，历史测试仍能读到当时的教材版本与文本块。

## 后果

本迁移为 additive，不回填、不会写生产数据。当前只建立数据关系和数据库约束：学生作答 writer、画像聚合 worker、错题本投影以及 RAG 运行时读取这些证据仍须在后续功能 PR 中接线。回滚先回退应用代码；追加式作答、画像快照和已发布测试证据保留，以维护历史可追溯性。
