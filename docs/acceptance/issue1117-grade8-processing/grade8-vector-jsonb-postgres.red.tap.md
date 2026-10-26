实现版本：`e9eb18d97abc73514ebaecf05c0d2bf35d0aab55`

测试源码：把提交 `1f503963` 的 `backend/test/grade8-vector-jsonb.postgres.integration.spec.ts` 原样放入历史版本；测试运行器与绿色用例相同。该测试先制造检索校验失败，再使用同一 verified-import receipt 恢复，并继续执行完整 `DocumentImportService` 向量写入和晋级。旧 ready 同时包含 source、正文、block 和 chunk，失败及恢复后均以独立 Prisma 连接做全量深比较。

命令：

```text
LOCAL_CI_TEST_FILES='["test/grade8-vector-jsonb.postgres.integration.spec.ts"]' bash scripts/test-with-isolated-postgres.sh --ci
```

原始 TAP（Prisma 更新提示不属于测试输出，已省略）：

```tap
TAP version 13
# Subtest: same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
not ok 1 - same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
  ---
  duration_ms: 290.953417
  type: 'test'
  location: '/private/tmp/xiangyang-grade8-full-chain-red/backend/test/grade8-vector-jsonb.postgres.integration.spec.ts:88:22'
  failureType: 'testCodeFailure'
  error: '已审核教材候选未通过: VECTOR_PROMOTION_FAILED'
  code: 'ERR_TEST_FAILURE'
  name: 'ConflictException'
  stack: |-
    DocumentVersionWriteCutover.compileVerifiedTextbook (/private/tmp/xiangyang-grade8-full-chain-red/backend/src/knowledge-admin/document-version-write-cutover.service.ts:241:44)
    async TestContext.<anonymous> (/private/tmp/xiangyang-grade8-full-chain-red/backend/test/grade8-vector-jsonb.postgres.integration.spec.ts:260:23)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2350.948625
```

该失败发生在恢复后的候选 `document-version:1:3` 执行 retrieval promotion 时；历史实现把底层向量哈希复验统一折叠为 `VECTOR_PROMOTION_FAILED`。同一测试在修复版本中的绿色 JSON 输出给出旧 ready `1:1`、首次失败 `1:2` 和恢复 ready `1:3`，并在晋级后直接证明原始 JSON 数字拼写哈希不等而十二位规范哈希相等。
