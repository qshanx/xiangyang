```text
TAP version 13
# Subtest: PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault
not ok 1 - PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault
  ---
  duration_ms: 105.576042
  type: 'test'
  location: '<workspace>/backend/test/document-versioning-postgres.integration.spec.ts:11:1'
  failureType: 'testCodeFailure'
  error: |-
    The validation function is expected to return "true". Received false
    
    Caught error:
    
    PrismaClientUnknownRequestError: 
    Invalid `prisma.documentVersionWriteReceipt.create()` invocation:
    
    
    Error occurred during query execution:
    ConnectorError(ConnectorError { user_facing_error: None, kind: QueryError(PostgresError { code: "23514", message: "new row for relation \"document_version_write_receipts\" violates check constraint \"document_version_write_receipts_status_shape_ck\"", severity: "ERROR", detail: Some("Failing row contains (46, document-write:68737-1791558088572, verified_import, 68737-1791558088572, e7d9965b0bbd0ddb5dad8a99d777eaf688cb5c7147d077ef60a35d33d6b4014d, 191, 503, 2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881, 1, null, null, 566, document-version:566:1, ready, 1, null, null, null, 2026-10-09 15:01:28.622, 2026-10-09 15:01:28.622)."), column: None, hint: None }), transient: false })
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
# duration_ms 1821.2515
```
