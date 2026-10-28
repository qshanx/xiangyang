# Issue #1030｜九上数学待复核边界回归证据

版本：`e4d1f24d49f33a6fb4ddfe5c35cf4de201c8b651`

## 当前实现

命令：

```text
node --test --require ./node_modules/ts-node/register test/grade9-upper-math-private-review-candidate.spec.ts
```

结果：`2` 个测试通过，`0` 失败。正常候选包断言 `teacherPrivateOnly=true`、`studentVisible=false`、`rag=false`、`aiCoach=false`、`questionBank=false`、`requiresHumanReview=true`；页数、目录标题和 review 状态漂移用例均拒绝。

## 修复前同例复现

从父提交 `83534e9^` 读取同一生成器，在相同固定策略和 5 章/30 节 manifest 上执行，得到：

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

这就是本次回归测试新增断言要阻止的旧行为；当前提交在同例上改为教师私有边界并通过上述 2/2 测试。

## CI

提交后的默认 `bash scripts/local-ci.sh` 已通过：`backend-textbook`、`backend-build`、`configuration`、`configuration-archive`、`configuration-postgres`、`repository-safety`、`prisma`、`install-backend` 均 PASS；文档补充提交后 docs 门禁亦 PASS。

本证据仅覆盖候选包发布边界，不代表教材逐页人工复核、staging/生产导入或学生 RAG/AI 教练验收完成。
