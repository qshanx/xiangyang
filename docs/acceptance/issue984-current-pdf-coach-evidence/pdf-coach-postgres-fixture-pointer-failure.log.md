```text
TAP version 13
# Subtest: PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault
not ok 1 - PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault
  ---
  duration_ms: 116.553209
  type: 'test'
  location: '<workspace>/backend/test/document-versioning-postgres.integration.spec.ts:11:1'
  failureType: 'testCodeFailure'
  error: |-
    The validation function is expected to return "true". Received false
    
    Caught error:
    
    ConflictException: 当前 ready 指针已变化
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  stack: |-
    async TestContext.<anonymous> (<workspace>/backend/test/document-versioning-postgres.integration.spec.ts:16:5)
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
# duration_ms 1852.356916
```
