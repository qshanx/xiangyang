TAP version 13
# Subtest: structured manifest is source-locked, complete, pending and cannot supply server version refs
ok 1 - structured manifest is source-locked, complete, pending and cannot supply server version refs
  ---
  duration_ms: 1.972209
  type: 'test'
  ...
# Subtest: pending math requires all structured sections and cannot downgrade to a page-only manifest
ok 2 - pending math requires all structured sections and cannot downgrade to a page-only manifest
  ---
  duration_ms: 0.808792
  type: 'test'
  ...
# Subtest: formatted section or point titles and source anchors cannot masquerade as supported body
ok 3 - formatted section or point titles and source anchors cannot masquerade as supported body
  ---
  duration_ms: 2.141959
  type: 'test'
  ...
# Subtest: short definitions and formulas remain valid supported body
ok 4 - short definitions and formulas remain valid supported body
  ---
  duration_ms: 0.765708
  type: 'test'
  ...
# Subtest: original OCR stays in immutable contents but only canonical semantic blocks supply RAG
ok 5 - original OCR stays in immutable contents but only canonical semantic blocks supply RAG
  ---
  duration_ms: 0.799208
  type: 'test'
  ...
# Subtest: JSONB key order does not hide the stored body, while textbook array order remains significant
ok 6 - JSONB key order does not hide the stored body, while textbook array order remains significant
  ---
  duration_ms: 0.237708
  type: 'test'
  ...
# Subtest: teacher structure is read from the active version and receives server-owned PDF and section refs
ok 7 - teacher structure is read from the active version and receives server-owned PDF and section refs
  ---
  duration_ms: 0.198833
  type: 'test'
  ...
# Subtest: verified textbook import requires every physical page to be reviewed
ok 8 - verified textbook import requires every physical page to be reviewed
  ---
  duration_ms: 0.713542
  type: 'test'
  ...
# Subtest: verified textbook import rejects a failed physical page
ok 9 - verified textbook import rejects a failed physical page
  ---
  duration_ms: 0.082625
  type: 'test'
  ...
# Subtest: verified math textbook requires an independent formula review for formula risk pages
ok 10 - verified math textbook requires an independent formula review for formula risk pages
  ---
  duration_ms: 0.254042
  type: 'test'
  ...
# Subtest: verified math textbook rejects a formula review with failures
ok 11 - verified math textbook rejects a formula review with failures
  ---
  duration_ms: 0.059
  type: 'test'
  ...
# Subtest: grade 3 math textbook requires a reviewed outline and preserves it for compilation
ok 12 - grade 3 math textbook requires a reviewed outline and preserves it for compilation
  ---
  duration_ms: 0.445917
  type: 'test'
  ...
# Subtest: candidate textbook accepts a pending manifest only in candidate mode
ok 13 - candidate textbook accepts a pending manifest only in candidate mode
  ---
  duration_ms: 0.056208
  type: 'test'
  ...
# Subtest: Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
ok 14 - Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.182583
  type: 'test'
  ...
# Subtest: Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
ok 15 - Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
  ---
  duration_ms: 0.093917
  type: 'test'
  ...
# Subtest: teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
ok 16 - teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
  ---
  duration_ms: 0.233416
  type: 'test'
  ...
# Subtest: teacher-reviewable HTTP import requires course editing before calling any importer
ok 17 - teacher-reviewable HTTP import requires course editing before calling any importer
  ---
  duration_ms: 0.32475
  type: 'test'
  ...
# Subtest: Grade 9 rejects a count-matching but altered source directory before reading the course
ok 18 - Grade 9 rejects a count-matching but altered source directory before reading the course
  ---
  duration_ms: 0.345167
  type: 'test'
  ...
# Subtest: Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
ok 19 - Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
  ---
  duration_ms: 0.196083
  type: 'test'
  ...
# Subtest: Grade 9 accepts the exact system fallback lesson content before promotion
ok 20 - Grade 9 accepts the exact system fallback lesson content before promotion
  ---
  duration_ms: 0.090875
  type: 'test'
  ...
# Subtest: Grade 9 preserves changed or teacher-authored placeholder content
ok 21 - Grade 9 preserves changed or teacher-authored placeholder content
  ---
  duration_ms: 0.32675
  type: 'test'
  ...
# Subtest: Grade 9 refuses source page and chapter range drift with unchanged directory titles
ok 22 - Grade 9 refuses source page and chapter range drift with unchanged directory titles
  ---
  duration_ms: 0.319833
  type: 'test'
  ...
# Subtest: Grade 9 verifies existing binding source and precise section even without knowledge points
ok 23 - Grade 9 verifies existing binding source and precise section even without knowledge points
  ---
  duration_ms: 1.030292
  type: 'test'
  ...
# Subtest: Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
ok 24 - Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
  ---
  duration_ms: 0.259917
  type: 'test'
  ...
# Subtest: Grade 9 updates its generated section body but preserves teacher edits and reviews
ok 25 - Grade 9 updates its generated section body but preserves teacher edits and reviews
  ---
  duration_ms: 1.583375
  type: 'test'
  ...
# Subtest: teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
ok 26 - teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
  ---
  duration_ms: 7.180042
  type: 'test'
  ...
# Subtest: Grade 9 math anchors follow unit order before each unit lesson order
ok 27 - Grade 9 math anchors follow unit order before each unit lesson order
  ---
  duration_ms: 0.385792
  type: 'test'
  ...
# Subtest: Grade 9 math synchronization cannot report success or replace points without structured bodies
ok 28 - Grade 9 math synchronization cannot report success or replace points without structured bodies
  ---
  duration_ms: 0.083875
  type: 'test'
  ...
# Subtest: Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
ok 29 - Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
  ---
  duration_ms: 0.224917
  type: 'test'
  ...
# Subtest: Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
ok 30 - Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
  ---
  duration_ms: 0.32925
  type: 'test'
  ...
# Subtest: Grade 9 validates both knowledge-base and course grade and subject codes
ok 31 - Grade 9 validates both knowledge-base and course grade and subject codes
  ---
  duration_ms: 0.228333
  type: 'test'
  ...
# Subtest: candidate textbook keeps a reviewer-supplied outline for RAG compilation
ok 32 - candidate textbook keeps a reviewer-supplied outline for RAG compilation
  ---
  duration_ms: 1.058584
  type: 'test'
  ...
# Subtest: page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
ok 33 - page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
  ---
  duration_ms: 1.198917
  type: 'test'
  ...
# Subtest: candidate textbook rejects an active knowledge base before reading files
ok 34 - candidate textbook rejects an active knowledge base before reading files
  ---
  duration_ms: 0.209625
  type: 'test'
  ...
# Subtest: RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
ok 35 - RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
  ---
  duration_ms: 1.788291
  type: 'test'
  ...
# Subtest: RAG-only import derives a reviewed outline from page section paths when one is absent
ok 36 - RAG-only import derives a reviewed outline from page section paths when one is absent
  ---
  duration_ms: 1.140458
  type: 'test'
  ...
# Subtest: reviewed manifest splits same-page sections before RAG compilation
ok 37 - reviewed manifest splits same-page sections before RAG compilation
  ---
  duration_ms: 0.944084
  type: 'test'
  ...
1..37
# tests 37
# suites 0
# pass 37
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3201.407791
