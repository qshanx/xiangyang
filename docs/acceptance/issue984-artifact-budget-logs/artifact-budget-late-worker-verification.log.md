# 最终专项封存：fff17851，包含真实旧worker写入拒绝

仅替换本机工作区路径并清理空白行尾随空格；保留全部非空输出。合成夹具，无生产数据/教材/凭据。

```text
{"startedAt": "2026-10-09T13:18:14.388244+00:00", "codeCommit": "fff17851ef76376c3bd061fc66d8dec9a2fe7244", "sourceHashes": {"backend/src/knowledge-admin/document-versioning.service.ts": "7c939e33bf49ef3e1ec55b1891bb26ad4f146f196b60c882b65baab775f69f02", "backend/test/document-versioning-postgres.integration.spec.ts": "de9bed0051ac34cf29be2b2171c462784a6d2ec11e2e280edff80566addf385b", "backend/test/document-versioning.service.spec.ts": "a1a95fc23a601f119bb5299bd657b152a5e92326c991371b859a311834b157d1", "backend/test/document-version-write-cutover.spec.ts": "5994dac52df5b615d5f5a73c58d43f7a64c13dd0d5aca4bedae9c9c7f52f85cf"}, "database": "isolated xiangyang_staging", "bothDatabaseContractsEnabled": true}
TAP version 13
# Subtest: write cutover is disabled unless its environment value is exactly enabled
ok 1 - write cutover is disabled unless its environment value is exactly enabled
  ---
  duration_ms: 0.377791
  type: 'test'
  ...
# Subtest: cutover creates one reservation/root then distinct command receipts for a duplicate source
ok 2 - cutover creates one reservation/root then distinct command receipts for a duplicate source
  ---
  duration_ms: 0.776375
  type: 'test'
  ...
# Subtest: verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
ok 3 - verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
  ---
  duration_ms: 0.319
  type: 'test'
  ...
# Subtest: verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
ok 4 - verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
  ---
  duration_ms: 0.20125
  type: 'test'
  ...
# Subtest: verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
ok 5 - verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
  ---
  duration_ms: 0.138542
  type: 'test'
  ...
# Subtest: PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
ok 6 - PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
  ---
  duration_ms: 88.627
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
ok 7 - PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
  ---
  duration_ms: 60.739666
  type: 'test'
  ...
# Subtest: PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
ok 8 - PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
  ---
  duration_ms: 58.52525
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
ok 9 - PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
  ---
  duration_ms: 89.9015
  type: 'test'
  ...
# Subtest: PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
ok 10 - PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
  ---
  duration_ms: 71.319208
  type: 'test'
  ...
# Subtest: PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
ok 11 - PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
  ---
  duration_ms: 81.900167
  type: 'test'
  ...
# Subtest: PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
ok 12 - PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
  ---
  duration_ms: 12100.423959
  type: 'test'
  ...
# Subtest: PostgreSQL \#107 migration exposes same-root and immutable-version database guards
ok 13 - PostgreSQL \#107 migration exposes same-root and immutable-version database guards
  ---
  duration_ms: 33.514708
  type: 'test'
  ...
# Subtest: PostgreSQL \#107 service promotion atomically projects root/KB from private rows and rejects a forged artifact hash without partial rows
ok 14 - PostgreSQL \#107 service promotion atomically projects root/KB from private rows and rejects a forged artifact hash without partial rows
  ---
  duration_ms: 57.731708
  type: 'test'
  ...
# Subtest: PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers
ok 15 - PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers
  ---
  duration_ms: 56.357792
  type: 'test'
  ...
# Subtest: same root idempotency key replays only the identical canonical building request
ok 16 - same root idempotency key replays only the identical canonical building request
  ---
  duration_ms: 1.572958
  type: 'test'
  ...
# Subtest: terminal idempotency replay returns its receipt without staging another source or leaking a worker token
ok 17 - terminal idempotency replay returns its receipt without staging another source or leaking a worker token
  ---
  duration_ms: 0.210958
  type: 'test'
  ...
# Subtest: begin compensates a newly staged unbound source when the version create fails
ok 18 - begin compensates a newly staged unbound source when the version create fails
  ---
  duration_ms: 1.099709
  type: 'test'
  ...
# Subtest: a same-key begin loser cleans only its different staged object after the winner receipt is observed
ok 19 - a same-key begin loser cleans only its different staged object after the winner receipt is observed
  ---
  duration_ms: 0.20775
  type: 'test'
  ...
# Subtest: a different-fingerprint begin loser cleans its different staged object before surfacing conflict
ok 20 - a different-fingerprint begin loser cleans its different staged object before surfacing conflict
  ---
  duration_ms: 0.422125
  type: 'test'
  ...
# Subtest: a source-storage verification mismatch fails before a building generation is allocated
ok 21 - a source-storage verification mismatch fails before a building generation is allocated
  ---
  duration_ms: 0.378
  type: 'test'
  ...
# Subtest: retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
ok 22 - retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
  ---
  duration_ms: 0.577458
  type: 'test'
  ...
# Subtest: retrieval resume rotates its token/state and rejects a late vector writer
ok 23 - retrieval resume rotates its token/state and rejects a late vector writer
  ---
  duration_ms: 0.49075
  type: 'test'
  ...
# Subtest: non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
ok 24 - non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
  ---
  duration_ms: 0.739208
  type: 'test'
  ...
# Subtest: cleanup claims a building version before blob deletion so a live worker cannot promote it
ok 25 - cleanup claims a building version before blob deletion so a live worker cannot promote it
  ---
  duration_ms: 0.832209
  type: 'test'
  ...
# Subtest: resume rotates state/token and rejects a late worker artifact write
ok 26 - resume rotates state/token and rejects a late worker artifact write
  ---
  duration_ms: 0.35975
  type: 'test'
  ...
# Subtest: build inspection exposes only resumable state and artifact fence, never the worker token
ok 27 - build inspection exposes only resumable state and artifact fence, never the worker token
  ---
  duration_ms: 0.0685
  type: 'test'
  ...
# Subtest: partial generic artifact manifest cannot promote or move the current pointer
ok 28 - partial generic artifact manifest cannot promote or move the current pointer
  ---
  duration_ms: 1.059375
  type: 'test'
  ...
# Subtest: failed CAS beats a late promote and leaves the current pointer unchanged
ok 29 - failed CAS beats a late promote and leaves the current pointer unchanged
  ---
  duration_ms: 0.175583
  type: 'test'
  ...
# Subtest: a building candidate can complete a vector generation before document publication
ok 30 - a building candidate can complete a vector generation before document publication
  ---
  duration_ms: 1.250458
  type: 'test'
  ...
# Subtest: a delayed retrieval generation cannot move the pointer back behind a newer ready generation
ok 31 - a delayed retrieval generation cannot move the pointer back behind a newer ready generation
  ---
  duration_ms: 0.167125
  type: 'test'
  ...
# Subtest: root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
ok 32 - root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
  ---
  duration_ms: 0.122333
  type: 'test'
  ...
# Subtest: knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
ok 33 - knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
  ---
  duration_ms: 0.180375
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
# duration_ms 18228.883375
{"finishedAt": "2026-10-09T13:18:32.713496+00:00", "exitCode": 0, "sourceUnchanged": true}
```
