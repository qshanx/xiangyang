# 历史：默认预算失败（当时未记录Git SHA，保留失败原始输出）

仅将本机工作区绝对路径替换为`<workspace>`；其余执行输出保留。全部输入为合成夹具，无教材/生产数据/凭据。

```text
TAP version 13
# Subtest: PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
not ok 1 - PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
  ---
  duration_ms: 12125.411334
  type: 'test'
  location: '<workspace>/backend/test/document-versioning-postgres.integration.spec.ts:11:1'
  failureType: 'testCodeFailure'
  error: |-
    
    Invalid `prisma.$queryRawUnsafe()` invocation:
    
    
    Transaction API error: Transaction already closed: A query cannot be executed on an expired transaction. The timeout for this transaction was 5000 ms, however 6005 ms passed since the start of the transaction. Consider increasing the interactive transaction timeout or doing less work in the transaction.
  code: 'ERR_TEST_FAILURE'
  stack: |-
    $n.handleRequestError (<workspace>/backend/node_modules/.prisma/client/runtime/library.js:121:7315)
    $n.handleAndLogRequestError (<workspace>/backend/node_modules/.prisma/client/runtime/library.js:121:6623)
    $n.request (<workspace>/backend/node_modules/.prisma/client/runtime/library.js:121:6307)
    async l (<workspace>/backend/node_modules/.prisma/client/runtime/library.js:130:9633)
    async Object.createMany (<workspace>/backend/test/document-versioning-postgres.integration.spec.ts:28:9)
    async <workspace>/backend/src/knowledge-admin/document-versioning.service.ts:378:29
    async Proxy._transactionWithCallback (<workspace>/backend/node_modules/.prisma/client/runtime/library.js:130:8000)
    async TestContext.<anonymous> (<workspace>/backend/test/document-versioning-postgres.integration.spec.ts:52:21)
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
# duration_ms 14587.292042
```
