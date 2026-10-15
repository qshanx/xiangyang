# 历史：补齐回执真实数据库11通过／0跳过

仅将本机工作区绝对路径替换为`<workspace>`并去掉空白行的尾随空格；非空执行输出保留。全部输入为合成夹具，无教材/生产数据/凭据。

```text
TAP version 13
# Subtest: write cutover is disabled unless its environment value is exactly enabled
ok 1 - write cutover is disabled unless its environment value is exactly enabled
  ---
  duration_ms: 0.368792
  type: 'test'
  ...
# Subtest: cutover creates one reservation/root then distinct command receipts for a duplicate source
ok 2 - cutover creates one reservation/root then distinct command receipts for a duplicate source
  ---
  duration_ms: 0.72925
  type: 'test'
  ...
# Subtest: verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
ok 3 - verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
  ---
  duration_ms: 0.309166
  type: 'test'
  ...
# Subtest: verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
ok 4 - verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
  ---
  duration_ms: 0.188
  type: 'test'
  ...
# Subtest: verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
ok 5 - verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
  ---
  duration_ms: 0.136958
  type: 'test'
  ...
# Subtest: PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
ok 6 - PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
  ---
  duration_ms: 98.217708
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
ok 7 - PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
  ---
  duration_ms: 58.902084
  type: 'test'
  ...
# Subtest: PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
ok 8 - PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
  ---
  duration_ms: 51.565542
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
ok 9 - PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
  ---
  duration_ms: 92.363541
  type: 'test'
  ...
# Subtest: PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
ok 10 - PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
  ---
  duration_ms: 67.3215
  type: 'test'
  ...
# Subtest: PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
ok 11 - PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
  ---
  duration_ms: 82.001
  type: 'test'
  ...
1..11
# tests 11
# suites 0
# pass 11
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2610.0265
```
