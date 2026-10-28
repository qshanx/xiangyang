# Issue #1030｜九上数学待复核边界回归证据

版本：`1116323d8a4f5124d5742ebb9dcac32d799b3cee`

## 当前实现

同一 harness 命令（只替换实现路径）：

```text
node --require ./node_modules/ts-node/register scripts/grade9-upper-math-private-review-boundary-regression.ts scripts/prepare-grade9-upper-math-private-review-candidate.ts
```

原始结果：退出 `0`，输出 `{"status":"passed","implementation":"/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/scripts/prepare-grade9-upper-math-private-review-candidate.ts","packageHash":"5371d974178f1cab0a8bdfc6b76066c46caacc2f4e88c6c6878dfdce552c0986","chapterCount":5,"sectionCount":30}`。正常候选包断言 `teacherPrivateOnly=true`、`studentVisible=false`、`rag=false`、`aiCoach=false`、`questionBank=false`、`requiresHumanReview=true`。

原有单测同样通过：`node --test --require ./node_modules/ts-node/register test/grade9-upper-math-private-review-candidate.spec.ts`，`2` 个测试通过，`0` 失败；页数、目录标题和 review 状态漂移用例均拒绝。

## 修复前同例复现

先用 `git show 83534e9^:backend/scripts/prepare-grade9-upper-math-private-review-candidate.ts > /private/tmp/grade9-upper-math-private-review-candidate-legacy.ts` 固定父提交实现，再用完全相同的 harness 和 5 章/30 节 manifest 执行：

```text
node --require ./node_modules/ts-node/register scripts/grade9-upper-math-private-review-boundary-regression.ts /private/tmp/grade9-upper-math-private-review-candidate-legacy.ts
```

原始结果：退出 `1`，同一组六字段断言失败，关键输出为：

```json
{
  "teacherPrivateOnly": false,
  "studentVisible": true,
  "rag": true,
  "questionBank": false,
  "aiCoach": true,
  "requiresHumanReview": true
}
```

`actual: teacherPrivateOnly=false, studentVisible=true, rag=true, questionBank=false, aiCoach=true, requiresHumanReview=true`；`expected: teacherPrivateOnly=true, studentVisible=false, rag=false, questionBank=false, aiCoach=false, requiresHumanReview=true`。

这就是同一组六字段目标断言在旧实现上的失败；当前提交在同例上改为教师私有边界并通过上述 2/2 测试。

## 原始执行记录

以下记录来自同一工作树、同一输入和同一 harness；没有用截图或手工摘要替代命令输出。

```text
$ node --require ./node_modules/ts-node/register scripts/grade9-upper-math-private-review-boundary-regression.ts /private/tmp/grade9-upper-math-private-review-candidate-legacy.ts
AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal
  actual: { teacherPrivateOnly: false, studentVisible: true, rag: true, questionBank: false, aiCoach: true, requiresHumanReview: true }
  expected: { teacherPrivateOnly: true, studentVisible: false, rag: false, questionBank: false, aiCoach: false, requiresHumanReview: true }
process exit: 1

$ node --require ./node_modules/ts-node/register scripts/grade9-upper-math-private-review-boundary-regression.ts scripts/prepare-grade9-upper-math-private-review-candidate.ts
{"status":"passed","implementation":"/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/scripts/prepare-grade9-upper-math-private-review-candidate.ts","packageHash":"5371d974178f1cab0a8bdfc6b76066c46caacc2f4e88c6c6878dfdce552c0986","chapterCount":5,"sectionCount":30}
process exit: 0

$ node --test --require ./node_modules/ts-node/register test/grade9-upper-math-private-review-candidate.spec.ts
TAP version 13
1..2
# tests 2
# pass 2
# fail 0

$ bash scripts/local-ci.sh   # HEAD 1116323d8a4f5124d5742ebb9dcac32d799b3cee
PASS repository-safety
PASS install-backend
PASS prisma
PASS backend-textbook
PASS backend-build
PASS configuration
PASS configuration-archive
PASS configuration-postgres
CI 通过：1116323d8a4f5124d5742ebb9dcac32d799b3cee

$ bash scripts/local-ci.sh   # HEAD d11612583ca288cc08d73d7e7c101db5a3dd54c6（证据文档 docs 门禁）
PASS repository-safety
PASS whitespace
CI 通过：d11612583ca288cc08d73d7e7c101db5a3dd54c6
```

## CI

提交 `1116323d8a4f5124d5742ebb9dcac32d799b3cee` 后的默认 `bash scripts/local-ci.sh` 已通过：`backend-textbook`、`backend-build`、`configuration`、`configuration-archive`、`configuration-postgres`、`repository-safety`、`prisma`、`install-backend` 均 PASS。

本证据仅覆盖候选包发布边界，不代表教材逐页人工复核、staging/生产导入或学生 RAG/AI 教练验收完成。
