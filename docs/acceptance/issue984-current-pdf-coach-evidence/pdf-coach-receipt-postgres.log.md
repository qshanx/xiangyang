```text
TAP version 13
# Subtest: write cutover is disabled unless its environment value is exactly enabled
ok 1 - write cutover is disabled unless its environment value is exactly enabled
  ---
  duration_ms: 0.546292
  type: 'test'
  ...
# Subtest: ready verified replay classification rejects changed actor, manifest and target without writes
ok 2 - ready verified replay classification rejects changed actor, manifest and target without writes
  ---
  duration_ms: 0.627583
  type: 'test'
  ...
# Subtest: cutover creates one reservation/root then distinct command receipts for a duplicate source
ok 3 - cutover creates one reservation/root then distinct command receipts for a duplicate source
  ---
  duration_ms: 0.8085
  type: 'test'
  ...
# Subtest: verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
ok 4 - verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
  ---
  duration_ms: 0.108833
  type: 'test'
  ...
# Subtest: verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
ok 5 - verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
  ---
  duration_ms: 0.214625
  type: 'test'
  ...
# Subtest: verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
ok 6 - verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
  ---
  duration_ms: 0.122
  type: 'test'
  ...
# Subtest: PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
ok 7 - PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
  ---
  duration_ms: 95.639125
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
ok 8 - PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
  ---
  duration_ms: 66.5225
  type: 'test'
  ...
# Subtest: PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
ok 9 - PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
  ---
  duration_ms: 61.957958
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
ok 10 - PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
  ---
  duration_ms: 100.332666
  type: 'test'
  ...
# Subtest: PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
ok 11 - PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
  ---
  duration_ms: 76.936458
  type: 'test'
  ...
# Subtest: PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
ok 12 - PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
  ---
  duration_ms: 87.520417
  type: 'test'
  ...
1..12
# tests 12
# suites 0
# pass 12
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2713.92075
```
