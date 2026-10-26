实现与测试版本：`1f503963`（包含 `d9f8a768` 的规范哈希修复与默认教材门禁登记）

命令与红色用例完全相同：

```text
LOCAL_CI_TEST_FILES='["test/grade8-vector-jsonb.postgres.integration.spec.ts"]' bash scripts/test-with-isolated-postgres.sh --ci
```

原始 TAP：

```tap
TAP version 13
# {"database":"isolated loopback PostgreSQL with actual migrations","fullChain":["acceptVerifiedTextbook","DocumentImportService","quality review","embedding","retrieval validation","promotion"],"oldReady":"document-version:1:1","failedVersion":"document-version:1:2","recoveredReady":"document-version:1:3","vectorCount":25,"dimension":1024,"failedReceiptRecovered":true,"replayNoModelOrGeneration":true,"oldReadyArtifactHash":"b2b23d35d28ee5e3a57ee141893167485a01b221fad288b5a19ffeec2d520fff","preFixRawHashMismatchReproduced":true}
# Subtest: same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
ok 1 - same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
  ---
  duration_ms: 320.024083
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2444.417875
```

该同例绿色结果覆盖 receipt `failed → accepted → building → ready` 恢复、25 个 1024 维向量、质量复核、检索校验、retrieval generation/pointer 晋级、document ready pointer 切换、旧 ready 的 source/正文/block/chunk 全量深比较不变，以及 ready receipt 再次重放时不新增版本、generation 或模型调用。
