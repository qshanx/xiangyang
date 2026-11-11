# Issue #1030｜九上数学待复核边界回归证据

版本：`6aecdf1227b3465fe5476ebb9be7dd7ac8a9140c`

## 当前实现

同一 harness 命令（只替换实现路径）：

```text
node --require ./node_modules/ts-node/register scripts/grade9-upper-math-private-review-boundary-regression.ts scripts/prepare-grade9-upper-math-private-review-candidate.ts
```

原始结果：退出 `0`，输出 `{"status":"passed","implementation":"/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/scripts/prepare-grade9-upper-math-private-review-candidate.ts","packageHash":"5371d974178f1cab0a8bdfc6b76066c46caacc2f4e88c6c6878dfdce552c0986","chapterCount":5,"sectionCount":30}`。正常候选包断言 `teacherPrivateOnly=true`、`studentVisible=false`、`rag=false`、`aiCoach=false`、`questionBank=false`、`requiresHumanReview=true`。

原有单测同样通过：`node --test --require ./node_modules/ts-node/register test/grade9-upper-math-private-review-candidate.spec.ts`，`2` 个测试通过，`0` 失败；页数、目录标题和 review 状态漂移用例均拒绝。当前 head 的原始输出保存在 `raw/current-harness.raw.md` 与 `raw/current-test.raw.md`。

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

完整阶段原始日志已随本证据提交，位于 `docs/acceptance/issue1030-grade9-math-review-boundary-regression.raw/`：`backend-textbook.raw.md`、`configuration.raw.md`、`summary.md` 以及 docs 门禁的 `docs-repository-safety.raw.md` / `docs-whitespace.raw.md`。这些文件可直接按本节的计划与 head 复核。

当前 head `6aecdf1227b3465fe5476ebb9be7dd7ac8a9140c` 的定向复核已重新执行：同一 harness 输出 `status=passed`、`chapterCount=5`、`sectionCount=30`；同一单测输出 `2/2 pass`、`0 fail`。这两份输出已随本证据提交，避免把历史提交的结果当作当前 head 的唯一依据。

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
 # Subtest: 九上数学待复核包锁定原书目录，待复核不阻断教材读取
 ok 1 - 九上数学待复核包锁定原书目录，待复核不阻断教材读取
 # Subtest: 九上数学私有复核包拒绝目录或原书身份漂移
 ok 2 - 九上数学私有复核包拒绝目录或原书身份漂移
 1..2
 # tests 2
 # pass 2
 # fail 0
 # cancelled 0
 # skipped 0
 # todo 0
 # duration_ms 1803.881666

$ bash scripts/local-ci.sh   # HEAD 1116323d8a4f5124d5742ebb9dcac32d799b3cee
检查范围：partial；计划：.runtime/local-ci/20261028-235131-22952/plan.json
PASS repository-safety (10s)
PASS install-backend (0s)
PASS prisma (3s)
PASS backend-textbook (79s)
PASS backend-build (1s)
PASS install-backend (0s)
PASS configuration (197s)
PASS configuration-archive (3s)
PASS configuration-postgres (4s)
CI 通过：1116323d8a4f5124d5742ebb9dcac32d799b3cee
原始阶段日志：`.runtime/local-ci/20261028-235131-22952/backend-textbook.log`（1..493，459 pass，34 skipped，0 fail）；`.runtime/local-ci/20261028-235131-22952/summary.txt`

$ bash scripts/local-ci.sh   # HEAD d11612583ca288cc08d73d7e7c101db5a3dd54c6（证据文档 docs 门禁）
检查范围：docs；计划：.runtime/local-ci/20261029-000046-88358/plan.json
PASS repository-safety
PASS whitespace
CI 通过：d11612583ca288cc08d73d7e7c101db5a3dd54c6
原始阶段日志：`.runtime/local-ci/20261029-000046-88358/repository-safety.log`、`.runtime/local-ci/20261029-000046-88358/whitespace.log`

$ bash scripts/local-ci.sh   # HEAD f0625fe71e73d312ccdcb0dd777d814cd83097d7（本证据文档提交）
检查范围：docs；计划：.runtime/local-ci/20261029-000511-36602/plan.json
PASS repository-safety (11s)
PASS whitespace (0s)
CI 通过：f0625fe71e73d312ccdcb0dd777d814cd83097d7
原始阶段日志：`.runtime/local-ci/20261029-000511-36602/repository-safety.log`、`.runtime/local-ci/20261029-000511-36602/whitespace.log`
```

## CI

提交 `1116323d8a4f5124d5742ebb9dcac32d799b3cee` 后的默认 `bash scripts/local-ci.sh` 已通过：`backend-textbook`、`backend-build`、`configuration`、`configuration-archive`、`configuration-postgres`、`repository-safety`、`prisma`、`install-backend` 均 PASS。

当前 head 的 docs 范围 `bash scripts/local-ci.sh` 实际执行记录：`6aecdf1227b3465fe5476ebb9be7dd7ac8a9140c`，`repository-safety` 与 `whitespace` 均 PASS。教材代码未在 docs-only 提交中改变；上面的当前 head 定向 harness/单测原始输出覆盖边界实现本身。

本证据仅覆盖候选包发布边界，不代表教材逐页人工复核、staging/生产导入或学生 RAG/AI 教练验收完成。
