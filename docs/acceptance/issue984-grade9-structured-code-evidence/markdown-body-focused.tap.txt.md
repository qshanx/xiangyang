TAP version 13
# Subtest: structured manifest is source-locked, complete, pending and cannot supply server version refs
ok 1 - structured manifest is source-locked, complete, pending and cannot supply server version refs
  ---
  duration_ms: 4.747208
  type: 'test'
  ...
# Subtest: pending math requires all structured sections and cannot downgrade to a page-only manifest
ok 2 - pending math requires all structured sections and cannot downgrade to a page-only manifest
  ---
  duration_ms: 1.262459
  type: 'test'
  ...
# Subtest: formatted section or point titles and source anchors cannot masquerade as supported body
ok 3 - formatted section or point titles and source anchors cannot masquerade as supported body
  ---
  duration_ms: 5.082042
  type: 'test'
  ...
# Subtest: short definitions and formulas remain valid supported body
ok 4 - short definitions and formulas remain valid supported body
  ---
  duration_ms: 4.281583
  type: 'test'
  ...
# Subtest: actual alphanumeric review, practice and total-review codes cannot turn titles into body
ok 5 - actual alphanumeric review, practice and total-review codes cannot turn titles into body
  ---
  duration_ms: 8.641625
  type: 'test'
  ...
# Subtest: original OCR stays in immutable contents but only canonical semantic blocks supply RAG
ok 6 - original OCR stays in immutable contents but only canonical semantic blocks supply RAG
  ---
  duration_ms: 0.898833
  type: 'test'
  ...
# Subtest: JSONB key order does not hide the stored body, while textbook array order remains significant
ok 7 - JSONB key order does not hide the stored body, while textbook array order remains significant
  ---
  duration_ms: 0.248542
  type: 'test'
  ...
# Subtest: teacher structure is read from the active version and receives server-owned PDF and section refs
ok 8 - teacher structure is read from the active version and receives server-owned PDF and section refs
  ---
  duration_ms: 0.208083
  type: 'test'
  ...
# Subtest: verified textbook import requires every physical page to be reviewed
ok 9 - verified textbook import requires every physical page to be reviewed
  ---
  duration_ms: 2.202458
  type: 'test'
  ...
# Subtest: verified textbook import rejects a failed physical page
ok 10 - verified textbook import rejects a failed physical page
  ---
  duration_ms: 0.108584
  type: 'test'
  ...
# Subtest: verified math textbook requires an independent formula review for formula risk pages
ok 11 - verified math textbook requires an independent formula review for formula risk pages
  ---
  duration_ms: 0.27225
  type: 'test'
  ...
# Subtest: verified math textbook rejects a formula review with failures
ok 12 - verified math textbook rejects a formula review with failures
  ---
  duration_ms: 0.061375
  type: 'test'
  ...
# Subtest: grade 3 math textbook requires a reviewed outline and preserves it for compilation
ok 13 - grade 3 math textbook requires a reviewed outline and preserves it for compilation
  ---
  duration_ms: 0.473958
  type: 'test'
  ...
# Subtest: candidate textbook accepts a pending manifest only in candidate mode
ok 14 - candidate textbook accepts a pending manifest only in candidate mode
  ---
  duration_ms: 0.06175
  type: 'test'
  ...
# Subtest: Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
ok 15 - Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.1945
  type: 'test'
  ...
# Subtest: Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
ok 16 - Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
  ---
  duration_ms: 0.097541
  type: 'test'
  ...
# Subtest: teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
ok 17 - teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
  ---
  duration_ms: 0.231834
  type: 'test'
  ...
# Subtest: teacher-reviewable HTTP import requires course editing before calling any importer
ok 18 - teacher-reviewable HTTP import requires course editing before calling any importer
  ---
  duration_ms: 0.317666
  type: 'test'
  ...
# Subtest: Grade 9 rejects a count-matching but altered source directory before reading the course
ok 19 - Grade 9 rejects a count-matching but altered source directory before reading the course
  ---
  duration_ms: 0.359375
  type: 'test'
  ...
# Subtest: Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
ok 20 - Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
  ---
  duration_ms: 0.198042
  type: 'test'
  ...
# Subtest: Grade 9 accepts the exact system fallback lesson content before promotion
ok 21 - Grade 9 accepts the exact system fallback lesson content before promotion
  ---
  duration_ms: 0.098625
  type: 'test'
  ...
# Subtest: Grade 9 preserves changed or teacher-authored placeholder content
ok 22 - Grade 9 preserves changed or teacher-authored placeholder content
  ---
  duration_ms: 0.326292
  type: 'test'
  ...
# Subtest: Grade 9 refuses source page and chapter range drift with unchanged directory titles
ok 23 - Grade 9 refuses source page and chapter range drift with unchanged directory titles
  ---
  duration_ms: 0.337208
  type: 'test'
  ...
# Subtest: Grade 9 verifies existing binding source and precise section even without knowledge points
ok 24 - Grade 9 verifies existing binding source and precise section even without knowledge points
  ---
  duration_ms: 0.936709
  type: 'test'
  ...
# Subtest: Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
ok 25 - Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
  ---
  duration_ms: 0.225
  type: 'test'
  ...
# Subtest: Grade 9 updates its generated section body but preserves teacher edits and reviews
ok 26 - Grade 9 updates its generated section body but preserves teacher edits and reviews
  ---
  duration_ms: 3.820583
  type: 'test'
  ...
# Subtest: teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
ok 27 - teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
  ---
  duration_ms: 5.459416
  type: 'test'
  ...
# Subtest: Grade 9 math anchors follow unit order before each unit lesson order
ok 28 - Grade 9 math anchors follow unit order before each unit lesson order
  ---
  duration_ms: 0.390667
  type: 'test'
  ...
# Subtest: Grade 9 math synchronization cannot report success or replace points without structured bodies
ok 29 - Grade 9 math synchronization cannot report success or replace points without structured bodies
  ---
  duration_ms: 0.131458
  type: 'test'
  ...
# Subtest: Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
ok 30 - Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
  ---
  duration_ms: 2.126291
  type: 'test'
  ...
# Subtest: Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
ok 31 - Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
  ---
  duration_ms: 0.26725
  type: 'test'
  ...
# Subtest: Grade 9 validates both knowledge-base and course grade and subject codes
ok 32 - Grade 9 validates both knowledge-base and course grade and subject codes
  ---
  duration_ms: 0.305792
  type: 'test'
  ...
# Subtest: candidate textbook keeps a reviewer-supplied outline for RAG compilation
ok 33 - candidate textbook keeps a reviewer-supplied outline for RAG compilation
  ---
  duration_ms: 1.560875
  type: 'test'
  ...
# Subtest: page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
ok 34 - page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
  ---
  duration_ms: 1.149375
  type: 'test'
  ...
# Subtest: candidate textbook rejects an active knowledge base before reading files
ok 35 - candidate textbook rejects an active knowledge base before reading files
  ---
  duration_ms: 0.100459
  type: 'test'
  ...
# Subtest: RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
ok 36 - RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
  ---
  duration_ms: 2.007
  type: 'test'
  ...
# Subtest: RAG-only import derives a reviewed outline from page section paths when one is absent
ok 37 - RAG-only import derives a reviewed outline from page section paths when one is absent
  ---
  duration_ms: 1.05625
  type: 'test'
  ...
# Subtest: reviewed manifest splits same-page sections before RAG compilation
ok 38 - reviewed manifest splits same-page sections before RAG compilation
  ---
  duration_ms: 0.942542
  type: 'test'
  ...
1..38
# tests 38
# suites 0
# pass 38
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3358.985917
