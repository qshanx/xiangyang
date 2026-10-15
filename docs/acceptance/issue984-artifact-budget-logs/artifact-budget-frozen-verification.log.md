# 正式专项封存：提交5b11e8ad，源码哈希及前后不变，33通过／0跳过

仅将本机工作区绝对路径替换为`<workspace>`并去掉空白行的尾随空格；非空执行输出保留。全部输入为合成夹具，无教材/生产数据/凭据。

```text
{"startedAt": "2026-10-09T13:05:42.296621+00:00", "codeCommit": "5b11e8ad6f0327f73c5f453937c1e8767e986bbb", "sourceHashes": {"backend/src/knowledge-admin/document-versioning.service.ts": "7c939e33bf49ef3e1ec55b1891bb26ad4f146f196b60c882b65baab775f69f02", "backend/test/document-versioning-postgres.integration.spec.ts": "de9bed0051ac34cf29be2b2171c462784a6d2ec11e2e280edff80566addf385b", "backend/test/document-versioning.service.spec.ts": "a1a95fc23a601f119bb5299bd657b152a5e92326c991371b859a311834b157d1", "backend/test/document-version-write-cutover.spec.ts": "8cf9c1876dd0393aae6da1b3cab71e60585feda3ce653b8e0718c2ea30e8b1ab"}, "database": "isolated xiangyang_staging", "bothDatabaseContractsEnabled": true}
TAP version 13
# Subtest: write cutover is disabled unless its environment value is exactly enabled
ok 1 - write cutover is disabled unless its environment value is exactly enabled
  ---
  duration_ms: 0.559959
  type: 'test'
  ...
# Subtest: cutover creates one reservation/root then distinct command receipts for a duplicate source
ok 2 - cutover creates one reservation/root then distinct command receipts for a duplicate source
  ---
  duration_ms: 0.973583
  type: 'test'
  ...
# Subtest: verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
ok 3 - verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
  ---
  duration_ms: 0.325833
  type: 'test'
  ...
# Subtest: verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
ok 4 - verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
  ---
  duration_ms: 0.356459
  type: 'test'
  ...
# Subtest: verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
ok 5 - verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
  ---
  duration_ms: 0.146459
  type: 'test'
  ...
# Subtest: PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
ok 6 - PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
  ---
  duration_ms: 118.874125
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
ok 7 - PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
  ---
  duration_ms: 69.766417
  type: 'test'
  ...
# Subtest: PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
ok 8 - PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
  ---
  duration_ms: 59.09325
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
ok 9 - PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
  ---
  duration_ms: 104.603666
  type: 'test'
  ...
# Subtest: PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
ok 10 - PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
  ---
  duration_ms: 82.358375
  type: 'test'
  ...
# Subtest: PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
ok 11 - PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
  ---
  duration_ms: 85.576708
  type: 'test'
  ...
# Subtest: PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
ok 12 - PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
  ---
  duration_ms: 12096.546667
  type: 'test'
  ...
# Subtest: PostgreSQL \#107 migration exposes same-root and immutable-version database guards
ok 13 - PostgreSQL \#107 migration exposes same-root and immutable-version database guards
  ---
  duration_ms: 31.29775
  type: 'test'
  ...
# Subtest: PostgreSQL \#107 service promotion atomically projects root/KB from private rows and rejects a forged artifact hash without partial rows
ok 14 - PostgreSQL \#107 service promotion atomically projects root/KB from private rows and rejects a forged artifact hash without partial rows
  ---
  duration_ms: 53.371875
  type: 'test'
  ...
# Subtest: PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers
ok 15 - PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers
  ---
  duration_ms: 54.6735
  type: 'test'
  ...
# Subtest: same root idempotency key replays only the identical canonical building request
ok 16 - same root idempotency key replays only the identical canonical building request
  ---
  duration_ms: 1.206458
  type: 'test'
  ...
# Subtest: terminal idempotency replay returns its receipt without staging another source or leaking a worker token
ok 17 - terminal idempotency replay returns its receipt without staging another source or leaking a worker token
  ---
  duration_ms: 0.145375
  type: 'test'
  ...
# Subtest: begin compensates a newly staged unbound source when the version create fails
ok 18 - begin compensates a newly staged unbound source when the version create fails
  ---
  duration_ms: 0.5075
  type: 'test'
  ...
# Subtest: a same-key begin loser cleans only its different staged object after the winner receipt is observed
ok 19 - a same-key begin loser cleans only its different staged object after the winner receipt is observed
  ---
  duration_ms: 0.150541
  type: 'test'
  ...
# Subtest: a different-fingerprint begin loser cleans its different staged object before surfacing conflict
ok 20 - a different-fingerprint begin loser cleans its different staged object before surfacing conflict
  ---
  duration_ms: 0.145833
  type: 'test'
  ...
# Subtest: a source-storage verification mismatch fails before a building generation is allocated
ok 21 - a source-storage verification mismatch fails before a building generation is allocated
  ---
  duration_ms: 0.126833
  type: 'test'
  ...
# Subtest: retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
ok 22 - retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
  ---
  duration_ms: 0.181167
  type: 'test'
  ...
# Subtest: retrieval resume rotates its token/state and rejects a late vector writer
ok 23 - retrieval resume rotates its token/state and rejects a late vector writer
  ---
  duration_ms: 0.133583
  type: 'test'
  ...
# Subtest: non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
ok 24 - non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
  ---
  duration_ms: 0.507792
  type: 'test'
  ...
# Subtest: cleanup claims a building version before blob deletion so a live worker cannot promote it
ok 25 - cleanup claims a building version before blob deletion so a live worker cannot promote it
  ---
  duration_ms: 0.597417
  type: 'test'
  ...
# Subtest: resume rotates state/token and rejects a late worker artifact write
ok 26 - resume rotates state/token and rejects a late worker artifact write
  ---
  duration_ms: 0.290625
  type: 'test'
  ...
# Subtest: build inspection exposes only resumable state and artifact fence, never the worker token
ok 27 - build inspection exposes only resumable state and artifact fence, never the worker token
  ---
  duration_ms: 0.056917
  type: 'test'
  ...
# Subtest: partial generic artifact manifest cannot promote or move the current pointer
ok 28 - partial generic artifact manifest cannot promote or move the current pointer
  ---
  duration_ms: 0.756708
  type: 'test'
  ...
# Subtest: failed CAS beats a late promote and leaves the current pointer unchanged
ok 29 - failed CAS beats a late promote and leaves the current pointer unchanged
  ---
  duration_ms: 0.119875
  type: 'test'
  ...
# Subtest: a building candidate can complete a vector generation before document publication
ok 30 - a building candidate can complete a vector generation before document publication
  ---
  duration_ms: 0.50275
  type: 'test'
  ...
# Subtest: a delayed retrieval generation cannot move the pointer back behind a newer ready generation
ok 31 - a delayed retrieval generation cannot move the pointer back behind a newer ready generation
  ---
  duration_ms: 0.116375
  type: 'test'
  ...
# Subtest: root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
ok 32 - root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
  ---
  duration_ms: 0.08325
  type: 'test'
  ...
# Subtest: knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
ok 33 - knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
  ---
  duration_ms: 0.127125
  type: 'test'
  ...
1..33
# tests 33
# suites 0
# pass 33
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 18408.586291
{"finishedAt": "2026-10-09T13:06:00.802355+00:00", "exitCode": 0, "sourceUnchanged": true}
```
