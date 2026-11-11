# 九上数学待复核候选发布边界

关联：#1030。范围仅限九年级上册数学待人工复核候选包生成器，不改变已审核教材导入、生产数据库或学生教材内容。

## Problem Statement

策略要求九上数学候选包仅供教师私有复核，但生成器曾覆盖策略字段，可能把未逐页核验内容暴露给学生、RAG 和 AI 教练。

## Acceptance Criteria

| 编号 | 验收要求 |
| --- | --- |
| AC-01 | 候选包保持 `teacherPrivateOnly=true`，且 `studentVisible=false`、`rag=false`、`aiCoach=false`、`questionBank=false`；`requiresHumanReview=true`。 |
| AC-02 | 候选包仍锁定九上数学原书身份、5 章、30 节目录；页数、目录标题或 review 状态漂移时拒绝生成。 |

## Verification Contract

- V-01 / AC-01：运行 `node --test --require ./node_modules/ts-node/register test/grade9-upper-math-private-review-candidate.spec.ts`，断言全部发布边界字段。
- V-02 / AC-02：同一测试覆盖原书页数漂移、目录标题漂移和非 `pending` review 状态拒绝。
- V-03 / AC-01~02：运行默认 `bash scripts/local-ci.sh`，记录实际受影响 backend 与配置检查结果。
- V-04 / AC-01：用同一个 `backend/scripts/grade9-upper-math-private-review-boundary-regression.ts`、同一固定输入和同一组六字段断言，分别加载父提交旧实现与当前实现；旧实现必须失败，当前实现必须通过。原始结果见 `docs/acceptance/issue1030-grade9-math-review-boundary-regression.md`。

## Out of Scope

本期不导入 staging 或生产数据库，不完成逐页人工复核，不启用九上数学学生 RAG/AI 教练，不创建题库题目。
