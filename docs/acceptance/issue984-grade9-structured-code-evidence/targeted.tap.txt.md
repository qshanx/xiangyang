TAP version 13
# Subtest: PDF body blocks keep separate physical-page sources while chunks may span adjacent pages
ok 1 - PDF body blocks keep separate physical-page sources while chunks may span adjacent pages
  ---
  duration_ms: 2.491458
  type: 'test'
  ...
# Subtest: same-page reviewed sections never merge into one RAG chunk
ok 2 - same-page reviewed sections never merge into one RAG chunk
  ---
  duration_ms: 0.388041
  type: 'test'
  ...
# Subtest: reviewed textbook block metadata survives only with valid types, keeps semantic blocks separate, and excludes source-only pages from RAG
ok 3 - reviewed textbook block metadata survives only with valid types, keeps semantic blocks separate, and excludes source-only pages from RAG
  ---
  duration_ms: 0.472958
  type: 'test'
  ...
# Subtest: reviewed textbook source metadata rejects non-whitelisted field types
ok 4 - reviewed textbook source metadata rejects non-whitelisted field types
  ---
  duration_ms: 0.187792
  type: 'test'
  ...
# Subtest: overlap keeps every actual textbook-block contributor through the artifact compiler
ok 5 - overlap keeps every actual textbook-block contributor through the artifact compiler
  ---
  duration_ms: 2.0815
  type: 'test'
  ...
# Subtest: forced chunk splits keep only sources whose spans occur in each child
ok 6 - forced chunk splits keep only sources whose spans occur in each child
  ---
  duration_ms: 1.173958
  type: 'test'
  ...
# [Nest] 37321  - 10/08/2026, 8:59:15 PM    WARN [OcrService] [OcrService] OCR_SERVICE_URL 未设置，OCR 功能不可用。配置后启用自动 OCR。
# Subtest: compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
ok 7 - compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
  ---
  duration_ms: 1.563917
  type: 'test'
  ...
# Subtest: generic candidate marks outline and section not applicable
ok 8 - generic candidate marks outline and section not applicable
  ---
  duration_ms: 0.131625
  type: 'test'
  ...
# Subtest: parser and OCR failures are controlled and leave no persistence capability to invoke
ok 9 - parser and OCR failures are controlled and leave no persistence capability to invoke
  ---
  duration_ms: 0.10175
  type: 'test'
  ...
# Subtest: textbook candidates fail closed when parser output, chunks, or required outline is incomplete
ok 10 - textbook candidates fail closed when parser output, chunks, or required outline is incomplete
  ---
  duration_ms: 0.082666
  type: 'test'
  ...
# Subtest: reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
ok 11 - reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
  ---
  duration_ms: 0.172208
  type: 'test'
  ...
# Subtest: compiler derives textbook semantic chunk metadata from trusted RAG contributors only
ok 12 - compiler derives textbook semantic chunk metadata from trusted RAG contributors only
  ---
  duration_ms: 0.224
  type: 'test'
  ...
# Subtest: parser and OCR expose production-assemblable read-only candidate seams
ok 13 - parser and OCR expose production-assemblable read-only candidate seams
  ---
  duration_ms: 3.767709
  type: 'test'
  ...
# Subtest: reviewed same-page section metadata wins over page-level outline fallback
ok 14 - reviewed same-page section metadata wins over page-level outline fallback
  ---
  duration_ms: 0.771292
  type: 'test'
  ...
# Subtest: structured manifest is source-locked, complete, pending and cannot supply server version refs
ok 15 - structured manifest is source-locked, complete, pending and cannot supply server version refs
  ---
  duration_ms: 1.433333
  type: 'test'
  ...
# Subtest: pending math requires all structured sections and cannot downgrade to a page-only manifest
ok 16 - pending math requires all structured sections and cannot downgrade to a page-only manifest
  ---
  duration_ms: 0.75375
  type: 'test'
  ...
# Subtest: original OCR stays in immutable contents but only canonical semantic blocks supply RAG
ok 17 - original OCR stays in immutable contents but only canonical semantic blocks supply RAG
  ---
  duration_ms: 1.440583
  type: 'test'
  ...
# Subtest: JSONB key order does not hide the stored body, while textbook array order remains significant
ok 18 - JSONB key order does not hide the stored body, while textbook array order remains significant
  ---
  duration_ms: 0.184458
  type: 'test'
  ...
# Subtest: teacher structure is read from the active version and receives server-owned PDF and section refs
ok 19 - teacher structure is read from the active version and receives server-owned PDF and section refs
  ---
  duration_ms: 0.2475
  type: 'test'
  ...
# Subtest: verified textbook import requires every physical page to be reviewed
ok 20 - verified textbook import requires every physical page to be reviewed
  ---
  duration_ms: 0.738709
  type: 'test'
  ...
# Subtest: verified textbook import rejects a failed physical page
ok 21 - verified textbook import rejects a failed physical page
  ---
  duration_ms: 0.092541
  type: 'test'
  ...
# Subtest: verified math textbook requires an independent formula review for formula risk pages
ok 22 - verified math textbook requires an independent formula review for formula risk pages
  ---
  duration_ms: 0.268417
  type: 'test'
  ...
# Subtest: verified math textbook rejects a formula review with failures
ok 23 - verified math textbook rejects a formula review with failures
  ---
  duration_ms: 0.062125
  type: 'test'
  ...
# Subtest: grade 3 math textbook requires a reviewed outline and preserves it for compilation
ok 24 - grade 3 math textbook requires a reviewed outline and preserves it for compilation
  ---
  duration_ms: 0.490709
  type: 'test'
  ...
# Subtest: candidate textbook accepts a pending manifest only in candidate mode
ok 25 - candidate textbook accepts a pending manifest only in candidate mode
  ---
  duration_ms: 0.061209
  type: 'test'
  ...
# Subtest: Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
ok 26 - Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.190583
  type: 'test'
  ...
# Subtest: Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
ok 27 - Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
  ---
  duration_ms: 0.104
  type: 'test'
  ...
# Subtest: teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
ok 28 - teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
  ---
  duration_ms: 0.26
  type: 'test'
  ...
# Subtest: teacher-reviewable HTTP import requires course editing before calling any importer
ok 29 - teacher-reviewable HTTP import requires course editing before calling any importer
  ---
  duration_ms: 0.323042
  type: 'test'
  ...
# Subtest: Grade 9 rejects a count-matching but altered source directory before reading the course
ok 30 - Grade 9 rejects a count-matching but altered source directory before reading the course
  ---
  duration_ms: 0.369792
  type: 'test'
  ...
# Subtest: Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
ok 31 - Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
  ---
  duration_ms: 0.202375
  type: 'test'
  ...
# Subtest: Grade 9 accepts the exact system fallback lesson content before promotion
ok 32 - Grade 9 accepts the exact system fallback lesson content before promotion
  ---
  duration_ms: 0.096792
  type: 'test'
  ...
# Subtest: Grade 9 preserves changed or teacher-authored placeholder content
ok 33 - Grade 9 preserves changed or teacher-authored placeholder content
  ---
  duration_ms: 0.335
  type: 'test'
  ...
# Subtest: Grade 9 refuses source page and chapter range drift with unchanged directory titles
ok 34 - Grade 9 refuses source page and chapter range drift with unchanged directory titles
  ---
  duration_ms: 0.339625
  type: 'test'
  ...
# Subtest: Grade 9 verifies existing binding source and precise section even without knowledge points
ok 35 - Grade 9 verifies existing binding source and precise section even without knowledge points
  ---
  duration_ms: 0.997333
  type: 'test'
  ...
# Subtest: Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
ok 36 - Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
  ---
  duration_ms: 0.243
  type: 'test'
  ...
# Subtest: Grade 9 updates its generated section body but preserves teacher edits and reviews
ok 37 - Grade 9 updates its generated section body but preserves teacher edits and reviews
  ---
  duration_ms: 1.167042
  type: 'test'
  ...
# Subtest: teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
ok 38 - teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
  ---
  duration_ms: 5.98875
  type: 'test'
  ...
# Subtest: Grade 9 math anchors follow unit order before each unit lesson order
ok 39 - Grade 9 math anchors follow unit order before each unit lesson order
  ---
  duration_ms: 0.433625
  type: 'test'
  ...
# Subtest: Grade 9 math synchronization cannot report success or replace points without structured bodies
ok 40 - Grade 9 math synchronization cannot report success or replace points without structured bodies
  ---
  duration_ms: 0.156333
  type: 'test'
  ...
# Subtest: Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
ok 41 - Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
  ---
  duration_ms: 0.348584
  type: 'test'
  ...
# Subtest: Grade 9 validates both knowledge-base and course grade and subject codes
ok 42 - Grade 9 validates both knowledge-base and course grade and subject codes
  ---
  duration_ms: 0.275833
  type: 'test'
  ...
# Subtest: candidate textbook keeps a reviewer-supplied outline for RAG compilation
ok 43 - candidate textbook keeps a reviewer-supplied outline for RAG compilation
  ---
  duration_ms: 2.37225
  type: 'test'
  ...
# Subtest: page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
ok 44 - page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
  ---
  duration_ms: 1.532583
  type: 'test'
  ...
# Subtest: candidate textbook rejects an active knowledge base before reading files
ok 45 - candidate textbook rejects an active knowledge base before reading files
  ---
  duration_ms: 0.187125
  type: 'test'
  ...
# Subtest: RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
ok 46 - RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
  ---
  duration_ms: 1.421542
  type: 'test'
  ...
# Subtest: RAG-only import derives a reviewed outline from page section paths when one is absent
ok 47 - RAG-only import derives a reviewed outline from page section paths when one is absent
  ---
  duration_ms: 2.61525
  type: 'test'
  ...
# Subtest: reviewed manifest splits same-page sections before RAG compilation
ok 48 - reviewed manifest splits same-page sections before RAG compilation
  ---
  duration_ms: 1.273458
  type: 'test'
  ...
1..48
# tests 48
# suites 0
# pass 48
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4944.188375
