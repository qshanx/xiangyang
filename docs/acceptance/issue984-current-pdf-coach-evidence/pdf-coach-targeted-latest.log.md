```text
TAP version 13
# Subtest: write cutover is disabled unless its environment value is exactly enabled
ok 1 - write cutover is disabled unless its environment value is exactly enabled
  ---
  duration_ms: 0.498083
  type: 'test'
  ...
# Subtest: ready verified replay classification rejects changed actor, manifest and target without writes
ok 2 - ready verified replay classification rejects changed actor, manifest and target without writes
  ---
  duration_ms: 0.86125
  type: 'test'
  ...
# Subtest: cutover creates one reservation/root then distinct command receipts for a duplicate source
ok 3 - cutover creates one reservation/root then distinct command receipts for a duplicate source
  ---
  duration_ms: 0.843667
  type: 'test'
  ...
# Subtest: verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
ok 4 - verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
  ---
  duration_ms: 0.104083
  type: 'test'
  ...
# Subtest: verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
ok 5 - verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
  ---
  duration_ms: 0.36875
  type: 'test'
  ...
# Subtest: verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
ok 6 - verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
  ---
  duration_ms: 0.117334
  type: 'test'
  ...
# Subtest: PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
ok 7 - PostgreSQL reservation makes two online commands with one KB/hash share exactly one root # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.12375
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
ok 8 - PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.090459
  type: 'test'
  ...
# Subtest: PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
ok 9 - PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.277666
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
ok 10 - PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.246958
  type: 'test'
  ...
# Subtest: PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
ok 11 - PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.109083
  type: 'test'
  ...
# Subtest: PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
ok 12 - PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.067084
  type: 'test'
  ...
# Subtest: same root idempotency key replays only the identical canonical building request
ok 13 - same root idempotency key replays only the identical canonical building request
  ---
  duration_ms: 1.190083
  type: 'test'
  ...
# Subtest: terminal idempotency replay returns its receipt without staging another source or leaking a worker token
ok 14 - terminal idempotency replay returns its receipt without staging another source or leaking a worker token
  ---
  duration_ms: 0.137292
  type: 'test'
  ...
# Subtest: begin compensates a newly staged unbound source when the version create fails
ok 15 - begin compensates a newly staged unbound source when the version create fails
  ---
  duration_ms: 3.959459
  type: 'test'
  ...
# Subtest: a same-key begin loser cleans only its different staged object after the winner receipt is observed
ok 16 - a same-key begin loser cleans only its different staged object after the winner receipt is observed
  ---
  duration_ms: 0.428166
  type: 'test'
  ...
# Subtest: a different-fingerprint begin loser cleans its different staged object before surfacing conflict
ok 17 - a different-fingerprint begin loser cleans its different staged object before surfacing conflict
  ---
  duration_ms: 0.714667
  type: 'test'
  ...
# Subtest: a source-storage verification mismatch fails before a building generation is allocated
ok 18 - a source-storage verification mismatch fails before a building generation is allocated
  ---
  duration_ms: 0.449375
  type: 'test'
  ...
# Subtest: retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
ok 19 - retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
  ---
  duration_ms: 0.434375
  type: 'test'
  ...
# Subtest: retrieval resume rotates its token/state and rejects a late vector writer
ok 20 - retrieval resume rotates its token/state and rejects a late vector writer
  ---
  duration_ms: 0.258459
  type: 'test'
  ...
# Subtest: non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
ok 21 - non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
  ---
  duration_ms: 0.63625
  type: 'test'
  ...
# Subtest: cleanup claims a building version before blob deletion so a live worker cannot promote it
ok 22 - cleanup claims a building version before blob deletion so a live worker cannot promote it
  ---
  duration_ms: 0.651291
  type: 'test'
  ...
# Subtest: resume rotates state/token and rejects a late worker artifact write
ok 23 - resume rotates state/token and rejects a late worker artifact write
  ---
  duration_ms: 0.305
  type: 'test'
  ...
# Subtest: build inspection exposes only resumable state and artifact fence, never the worker token
ok 24 - build inspection exposes only resumable state and artifact fence, never the worker token
  ---
  duration_ms: 0.061166
  type: 'test'
  ...
# Subtest: partial generic artifact manifest cannot promote or move the current pointer
ok 25 - partial generic artifact manifest cannot promote or move the current pointer
  ---
  duration_ms: 0.817875
  type: 'test'
  ...
# Subtest: failed CAS beats a late promote and leaves the current pointer unchanged
ok 26 - failed CAS beats a late promote and leaves the current pointer unchanged
  ---
  duration_ms: 0.131417
  type: 'test'
  ...
# Subtest: a building candidate can complete a vector generation before document publication
ok 27 - a building candidate can complete a vector generation before document publication
  ---
  duration_ms: 0.546583
  type: 'test'
  ...
# Subtest: a delayed retrieval generation cannot move the pointer back behind a newer ready generation
ok 28 - a delayed retrieval generation cannot move the pointer back behind a newer ready generation
  ---
  duration_ms: 0.125042
  type: 'test'
  ...
# Subtest: root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
ok 29 - root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
  ---
  duration_ms: 0.088083
  type: 'test'
  ...
# Subtest: knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
ok 30 - knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
  ---
  duration_ms: 0.168667
  type: 'test'
  ...
# Subtest: mixed ready PDF and completed legacy source reconcile parsing without inventing vector readiness
ok 31 - mixed ready PDF and completed legacy source reconcile parsing without inventing vector readiness
  ---
  duration_ms: 0.166083
  type: 'test'
  ...
# Subtest: ready receipt projection repair rejects superseded pointers and identity mismatches before mutation
ok 32 - ready receipt projection repair rejects superseded pointers and identity mismatches before mutation
  ---
  duration_ms: 0.191041
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 33 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 1.943584
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 34 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 1.381875
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 35 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.407791
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 36 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.211875
  type: 'test'
  ...
# Subtest: verified textbook import requires every physical page to be reviewed
ok 37 - verified textbook import requires every physical page to be reviewed
  ---
  duration_ms: 0.678333
  type: 'test'
  ...
# Subtest: verified textbook import rejects a failed physical page
ok 38 - verified textbook import rejects a failed physical page
  ---
  duration_ms: 0.07675
  type: 'test'
  ...
# Subtest: verified math textbook requires an independent formula review for formula risk pages
ok 39 - verified math textbook requires an independent formula review for formula risk pages
  ---
  duration_ms: 0.250875
  type: 'test'
  ...
# Subtest: verified math textbook rejects a formula review with failures
ok 40 - verified math textbook rejects a formula review with failures
  ---
  duration_ms: 0.056625
  type: 'test'
  ...
# Subtest: grade 3 math textbook requires a reviewed outline and preserves it for compilation
ok 41 - grade 3 math textbook requires a reviewed outline and preserves it for compilation
  ---
  duration_ms: 0.440375
  type: 'test'
  ...
# Subtest: candidate textbook accepts a pending manifest only in candidate mode
ok 42 - candidate textbook accepts a pending manifest only in candidate mode
  ---
  duration_ms: 0.056709
  type: 'test'
  ...
# Subtest: Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
ok 43 - Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.185167
  type: 'test'
  ...
# Subtest: Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
ok 44 - Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
  ---
  duration_ms: 0.120334
  type: 'test'
  ...
# Subtest: teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
ok 45 - teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
  ---
  duration_ms: 0.214334
  type: 'test'
  ...
# Subtest: teacher-reviewable HTTP import requires course editing before calling any importer
ok 46 - teacher-reviewable HTTP import requires course editing before calling any importer
  ---
  duration_ms: 0.294291
  type: 'test'
  ...
# Subtest: Grade 9 rejects a count-matching but altered source directory before reading the course
ok 47 - Grade 9 rejects a count-matching but altered source directory before reading the course
  ---
  duration_ms: 0.332
  type: 'test'
  ...
# Subtest: Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
ok 48 - Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
  ---
  duration_ms: 0.178333
  type: 'test'
  ...
# Subtest: Grade 9 accepts the exact system fallback lesson content before promotion
ok 49 - Grade 9 accepts the exact system fallback lesson content before promotion
  ---
  duration_ms: 0.092375
  type: 'test'
  ...
# Subtest: Grade 9 preserves changed or teacher-authored placeholder content
ok 50 - Grade 9 preserves changed or teacher-authored placeholder content
  ---
  duration_ms: 0.326083
  type: 'test'
  ...
# Subtest: Grade 9 refuses source page and chapter range drift with unchanged directory titles
ok 51 - Grade 9 refuses source page and chapter range drift with unchanged directory titles
  ---
  duration_ms: 0.335667
  type: 'test'
  ...
# Subtest: Grade 9 verifies existing binding source and precise section even without knowledge points
ok 52 - Grade 9 verifies existing binding source and precise section even without knowledge points
  ---
  duration_ms: 2.367416
  type: 'test'
  ...
# Subtest: Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
ok 53 - Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
  ---
  duration_ms: 0.236041
  type: 'test'
  ...
# Subtest: Grade 9 updates its generated section body but preserves teacher edits and reviews
ok 54 - Grade 9 updates its generated section body but preserves teacher edits and reviews
  ---
  duration_ms: 4.792792
  type: 'test'
  ...
# Subtest: teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
ok 55 - teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
  ---
  duration_ms: 5.636875
  type: 'test'
  ...
# Subtest: current ready teacher-reviewable replay reconciles projection without course preflight, sync or compilation
ok 56 - current ready teacher-reviewable replay reconciles projection without course preflight, sync or compilation
  ---
  duration_ms: 1.162625
  type: 'test'
  ...
# Subtest: Grade 9 math anchors follow unit order before each unit lesson order
ok 57 - Grade 9 math anchors follow unit order before each unit lesson order
  ---
  duration_ms: 0.424208
  type: 'test'
  ...
# Subtest: Grade 9 math synchronization cannot report success or replace points without structured bodies
ok 58 - Grade 9 math synchronization cannot report success or replace points without structured bodies
  ---
  duration_ms: 0.100042
  type: 'test'
  ...
# Subtest: Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
ok 59 - Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
  ---
  duration_ms: 2.631
  type: 'test'
  ...
# Subtest: Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
ok 60 - Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
  ---
  duration_ms: 0.260334
  type: 'test'
  ...
# Subtest: Grade 9 validates both knowledge-base and course grade and subject codes
ok 61 - Grade 9 validates both knowledge-base and course grade and subject codes
  ---
  duration_ms: 0.224083
  type: 'test'
  ...
# Subtest: candidate textbook keeps a reviewer-supplied outline for RAG compilation
ok 62 - candidate textbook keeps a reviewer-supplied outline for RAG compilation
  ---
  duration_ms: 1.43075
  type: 'test'
  ...
# Subtest: page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
ok 63 - page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
  ---
  duration_ms: 2.350666
  type: 'test'
  ...
# Subtest: candidate textbook rejects an active knowledge base before reading files
ok 64 - candidate textbook rejects an active knowledge base before reading files
  ---
  duration_ms: 0.105583
  type: 'test'
  ...
# Subtest: RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
ok 65 - RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
  ---
  duration_ms: 1.2115
  type: 'test'
  ...
# Subtest: RAG-only import derives a reviewed outline from page section paths when one is absent
ok 66 - RAG-only import derives a reviewed outline from page section paths when one is absent
  ---
  duration_ms: 0.973542
  type: 'test'
  ...
# Subtest: reviewed manifest splits same-page sections before RAG compilation
ok 67 - reviewed manifest splits same-page sections before RAG compilation
  ---
  duration_ms: 0.954833
  type: 'test'
  ...
1..67
# tests 67
# suites 0
# pass 61
# fail 0
# cancelled 0
# skipped 6
# todo 0
# duration_ms 3786.702542
```
