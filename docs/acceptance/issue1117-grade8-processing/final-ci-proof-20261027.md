# AC-19 最终代码树部分 CI 原始证明

## 版本边界

- 实际受测提交：`737c7e408a7a353826faa00463c08b69335a9040`
- 受测 tree：`57b4441bfe44553eddb859703f5cb20c4e98e064`
- 父提交：`1f503963713a32f8813d633b9e821ae7ad7e1439`
- 父提交已包含全部生产实现、完整 PostgreSQL 回归及默认教材门禁登记；受测提交相对父提交只增加/更新四份验收证据，不改变运行时代码、测试或 CI 路由。
- 命令：`bash scripts/local-ci.sh`
- 运行目录：`.runtime/local-ci/20261027-043523-57526/`
- 计划范围：`partial`
- 实际组件：`backend-textbook`、`config`
- 计划基线：`8a1cf32a40f2403fe80c3f9259e5cdb75a2c2f46`

## 计划选中的实际差异

```text
backend/test/grade8-vector-jsonb.postgres.integration.spec.ts
docs/acceptance/issue1117-grade8-processing/grade8-vector-jsonb-postgres.green.tap.md
docs/acceptance/issue1117-grade8-processing/grade8-vector-jsonb-postgres.red.tap.md
docs/acceptance/issue1117-grade8-processing/vector-batch-stage-red-green-20261027.md
docs/acceptance/issue1117-grade8-processing/vector-hash-precision.green.tap.md
scripts/local-ci-modules.mjs
scripts/test/local-ci-modules.spec.mjs
```

## 默认 `backend-textbook` 确实触达完整导入链

以下内容直接摘自 `backend-textbook.log` 第 830–835 行，不是手工单文件命令：

```tap
# {"database":"isolated loopback PostgreSQL with actual migrations","fullChain":["acceptVerifiedTextbook","DocumentImportService","quality review","embedding","retrieval validation","promotion"],"oldReady":"document-version:1:1","failedVersion":"document-version:1:2","recoveredReady":"document-version:1:3","vectorCount":25,"dimension":1024,"failedReceiptRecovered":true,"replayNoModelOrGeneration":true,"oldReadyArtifactHash":"b2b23d35d28ee5e3a57ee141893167485a01b221fad288b5a19ffeec2d520fff","preFixRawHashMismatchReproduced":true}
# Subtest: same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
ok 138 - same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
  ---
  duration_ms: 293.633709
  type: 'test'
```

该阶段总计：

```text
1..493
# tests 493
# suites 0
# pass 459
# fail 0
# cancelled 0
# skipped 34
# todo 0
# duration_ms 60786.13425
```

## 原始阶段摘要

```text
PASS repository-safety (8s)
PASS install-backend (0s)
PASS prisma (2s)
PASS backend-textbook (65s)
PASS backend-build (0s)
PASS install-backend (0s)
PASS configuration (163s)
PASS configuration-archive (1s)
PASS configuration-postgres (4s)
CI 通过：737c7e408a7a353826faa00463c08b69335a9040。可推送后登记本地 CI 状态。
```

## 运行期原始文件哈希

```text
38e70559347b2b99ba9531771247a8597cd17a3d68479bbbce51f8e9beaaa2df  plan.json
f579e725b8eac9dd4105be2a415d5255e5310492f315d120a977bc691d5ad78d  backend-textbook.log
926d5a97f619b4aa037cb29bde299609cca5f06fe8ba1951941e018ee4f6ef7d  backend-build.log
8fd0f3b8fa44197b70caabc5e1a8f749d8fb87f0f0ce9ef2b6025cb9b29a563d  configuration.log
067f950bd988da3d1d0e9d5707a13d0dc17813ad647f52b3adadd6a00d0f1a53  configuration-postgres.log
ca880be806f38bc2504875ec58d0ec720d7d5d8ccb8e90daedd6b6b8d8cc6306  summary.txt
```

这些哈希只用于绑定本机原始日志；可审查的关键命令、计划范围、实际差异、完整链测试结果和阶段摘要已原样保存在本文。生产 25/25、其他教材隔离、真实 AI 教练和来源页仍由 AC-17 发布后验收，本文不把隔离 CI 冒充生产完成。
