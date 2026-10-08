TAP version 13
# Subtest: PDF body blocks keep separate physical-page sources while chunks may span adjacent pages
ok 1 - PDF body blocks keep separate physical-page sources while chunks may span adjacent pages
  ---
  duration_ms: 2.502916
  type: 'test'
  ...
# Subtest: structured import retains all contributing PDF pages through real blockification and chunk compilation
ok 2 - structured import retains all contributing PDF pages through real blockification and chunk compilation
  ---
  duration_ms: 1.579083
  type: 'test'
  ...
# Subtest: same-page reviewed sections never merge into one RAG chunk
ok 3 - same-page reviewed sections never merge into one RAG chunk
  ---
  duration_ms: 0.380916
  type: 'test'
  ...
# Subtest: reviewed short definitions and formulas survive OCR caption and noise heuristics without exposing source-only pages
ok 4 - reviewed short definitions and formulas survive OCR caption and noise heuristics without exposing source-only pages
  ---
  duration_ms: 0.819167
  type: 'test'
  ...
# Subtest: reviewed textbook block metadata survives only with valid types, keeps semantic blocks separate, and excludes source-only pages from RAG
ok 5 - reviewed textbook block metadata survives only with valid types, keeps semantic blocks separate, and excludes source-only pages from RAG
  ---
  duration_ms: 0.417
  type: 'test'
  ...
# Subtest: reviewed textbook source metadata rejects non-whitelisted field types
ok 6 - reviewed textbook source metadata rejects non-whitelisted field types
  ---
  duration_ms: 0.100916
  type: 'test'
  ...
# Subtest: overlap keeps every actual textbook-block contributor through the artifact compiler
ok 7 - overlap keeps every actual textbook-block contributor through the artifact compiler
  ---
  duration_ms: 1.056792
  type: 'test'
  ...
# Subtest: forced chunk splits keep only sources whose spans occur in each child
ok 8 - forced chunk splits keep only sources whose spans occur in each child
  ---
  duration_ms: 2.6575
  type: 'test'
  ...
# [Nest] 98459  - 10/08/2026, 10:54:03 PM    WARN [OcrService] [OcrService] OCR_SERVICE_URL 未设置，OCR 功能不可用。配置后启用自动 OCR。
# Subtest: compiler refuses a silently dropped semantic support block even when other chunks remain usable
ok 9 - compiler refuses a silently dropped semantic support block even when other chunks remain usable
  ---
  duration_ms: 0.924083
  type: 'test'
  ...
# Subtest: compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
ok 10 - compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
  ---
  duration_ms: 0.779667
  type: 'test'
  ...
# Subtest: generic candidate marks outline and section not applicable
ok 11 - generic candidate marks outline and section not applicable
  ---
  duration_ms: 0.127959
  type: 'test'
  ...
# Subtest: parser and OCR failures are controlled and leave no persistence capability to invoke
ok 12 - parser and OCR failures are controlled and leave no persistence capability to invoke
  ---
  duration_ms: 0.101333
  type: 'test'
  ...
# Subtest: textbook candidates fail closed when parser output, chunks, or required outline is incomplete
ok 13 - textbook candidates fail closed when parser output, chunks, or required outline is incomplete
  ---
  duration_ms: 0.170834
  type: 'test'
  ...
# Subtest: reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
ok 14 - reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
  ---
  duration_ms: 0.184583
  type: 'test'
  ...
# Subtest: compiler derives textbook semantic chunk metadata from trusted RAG contributors only
ok 15 - compiler derives textbook semantic chunk metadata from trusted RAG contributors only
  ---
  duration_ms: 0.218584
  type: 'test'
  ...
# Subtest: parser and OCR expose production-assemblable read-only candidate seams
ok 16 - parser and OCR expose production-assemblable read-only candidate seams
  ---
  duration_ms: 3.465
  type: 'test'
  ...
# Subtest: reviewed same-page section metadata wins over page-level outline fallback
ok 17 - reviewed same-page section metadata wins over page-level outline fallback
  ---
  duration_ms: 0.815625
  type: 'test'
  ...
# Subtest: structured manifest is source-locked, complete, pending and cannot supply server version refs
ok 18 - structured manifest is source-locked, complete, pending and cannot supply server version refs
  ---
  duration_ms: 1.480084
  type: 'test'
  ...
# Subtest: pending math requires all structured sections and cannot downgrade to a page-only manifest
ok 19 - pending math requires all structured sections and cannot downgrade to a page-only manifest
  ---
  duration_ms: 0.738167
  type: 'test'
  ...
# Subtest: original OCR stays in immutable contents but only canonical semantic blocks supply RAG
ok 20 - original OCR stays in immutable contents but only canonical semantic blocks supply RAG
  ---
  duration_ms: 1.376083
  type: 'test'
  ...
# Subtest: JSONB key order does not hide the stored body, while textbook array order remains significant
ok 21 - JSONB key order does not hide the stored body, while textbook array order remains significant
  ---
  duration_ms: 0.183291
  type: 'test'
  ...
# Subtest: teacher structure is read from the active version and receives server-owned PDF and section refs
ok 22 - teacher structure is read from the active version and receives server-owned PDF and section refs
  ---
  duration_ms: 0.205667
  type: 'test'
  ...
# Subtest: resolve uses block pages and outline range to build durable citations
ok 23 - resolve uses block pages and outline range to build durable citations
  ---
  duration_ms: 1.223916
  type: 'test'
  ...
# Subtest: citation uses every page of actual contributing structured blocks and excludes nearby unrelated pages
ok 24 - citation uses every page of actual contributing structured blocks and excludes nearby unrelated pages
  ---
  duration_ms: 0.156333
  type: 'test'
  ...
# Subtest: resolve projects a ready document version ref without deriving it from the row id
ok 25 - resolve projects a ready document version ref without deriving it from the row id
  ---
  duration_ms: 0.238458
  type: 'test'
  ...
# Subtest: resolve omits documentVersionRef when a ready source row cannot prove one
ok 26 - resolve omits documentVersionRef when a ready source row cannot prove one
  ---
  duration_ms: 0.103416
  type: 'test'
  ...
# Subtest: selectForAnswer only exposes sources explicitly cited by the answer
ok 27 - selectForAnswer only exposes sources explicitly cited by the answer
  ---
  duration_ms: 0.546125
  type: 'test'
  ...
# Subtest: resolve gives synthetic outline results a durable textbook page range
ok 28 - resolve gives synthetic outline results a durable textbook page range
  ---
  duration_ms: 0.8375
  type: 'test'
  ...
# Subtest: resolve treats English CONTENTS continuations as the durable outline source range
ok 29 - resolve treats English CONTENTS continuations as the durable outline source range
  ---
  duration_ms: 0.347459
  type: 'test'
  ...
# Subtest: resolve keeps a sparse English table continuation immediately before the first unit
ok 30 - resolve keeps a sparse English table continuation immediately before the first unit
  ---
  duration_ms: 0.252791
  type: 'test'
  ...
# Subtest: resolve recognizes Unit/Lesson table pages without a CONTENTS heading
ok 31 - resolve recognizes Unit/Lesson table pages without a CONTENTS heading
  ---
  duration_ms: 0.248167
  type: 'test'
  ...
# Subtest: resolve recognizes a one-page Unit index even when OCR omits all Lesson rows
ok 32 - resolve recognizes a one-page Unit index even when OCR omits all Lesson rows
  ---
  duration_ms: 0.332583
  type: 'test'
  ...
# Subtest: resolve recognizes spaced Chinese TOC headings and chapter labels across continuation pages
ok 33 - resolve recognizes spaced Chinese TOC headings and chapter labels across continuation pages
  ---
  duration_ms: 0.153125
  type: 'test'
  ...
# Subtest: resolve includes the adjacent self-reading footnote of a one-page Chinese TOC
ok 34 - resolve includes the adjacent self-reading footnote of a one-page Chinese TOC
  ---
  duration_ms: 0.085042
  type: 'test'
  ...
# Subtest: resolve includes final Chinese unit and tail TOC pages
ok 35 - resolve includes final Chinese unit and tail TOC pages
  ---
  duration_ms: 0.093959
  type: 'test'
  ...
# Subtest: resolve recognizes bare Chinese numeral roots on an elementary math TOC continuation
ok 36 - resolve recognizes bare Chinese numeral roots on an elementary math TOC continuation
  ---
  duration_ms: 0.074583
  type: 'test'
  ...
# Subtest: resolve prefers verified PDF page ranges when legacy chunk ranges overlap
ok 37 - resolve prefers verified PDF page ranges when legacy chunk ranges overlap
  ---
  duration_ms: 0.111083
  type: 'test'
  ...
# Subtest: resolve prefers a nearby printed chapter heading over a stale TOC chunk range
ok 38 - resolve prefers a nearby printed chapter heading over a stale TOC chunk range
  ---
  duration_ms: 0.085084
  type: 'test'
  ...
# Subtest: resolve exposes the persisted chapter path, section display code and physical page range
ok 39 - resolve exposes the persisted chapter path, section display code and physical page range
  ---
  duration_ms: 0.072041
  type: 'test'
  ...
# Subtest: deterministic section location keeps the verified outline start page when the body chunk starts later
ok 40 - deterministic section location keeps the verified outline start page when the body chunk starts later
  ---
  duration_ms: 0.063083
  type: 'test'
  ...
# Subtest: synthetic section location opens the original PDF even when OCR produced no body chunk
ok 41 - synthetic section location opens the original PDF even when OCR produced no body chunk
  ---
  duration_ms: 0.060459
  type: 'test'
  ...
# Subtest: verified textbook import requires every physical page to be reviewed
ok 42 - verified textbook import requires every physical page to be reviewed
  ---
  duration_ms: 0.691417
  type: 'test'
  ...
# Subtest: verified textbook import rejects a failed physical page
ok 43 - verified textbook import rejects a failed physical page
  ---
  duration_ms: 0.085167
  type: 'test'
  ...
# Subtest: verified math textbook requires an independent formula review for formula risk pages
ok 44 - verified math textbook requires an independent formula review for formula risk pages
  ---
  duration_ms: 0.260083
  type: 'test'
  ...
# Subtest: verified math textbook rejects a formula review with failures
ok 45 - verified math textbook rejects a formula review with failures
  ---
  duration_ms: 0.059291
  type: 'test'
  ...
# Subtest: grade 3 math textbook requires a reviewed outline and preserves it for compilation
ok 46 - grade 3 math textbook requires a reviewed outline and preserves it for compilation
  ---
  duration_ms: 0.455708
  type: 'test'
  ...
# Subtest: candidate textbook accepts a pending manifest only in candidate mode
ok 47 - candidate textbook accepts a pending manifest only in candidate mode
  ---
  duration_ms: 0.05775
  type: 'test'
  ...
# Subtest: Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
ok 48 - Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.186375
  type: 'test'
  ...
# Subtest: Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
ok 49 - Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
  ---
  duration_ms: 0.092958
  type: 'test'
  ...
# Subtest: teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
ok 50 - teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
  ---
  duration_ms: 0.234917
  type: 'test'
  ...
# Subtest: teacher-reviewable HTTP import requires course editing before calling any importer
ok 51 - teacher-reviewable HTTP import requires course editing before calling any importer
  ---
  duration_ms: 0.319042
  type: 'test'
  ...
# Subtest: Grade 9 rejects a count-matching but altered source directory before reading the course
ok 52 - Grade 9 rejects a count-matching but altered source directory before reading the course
  ---
  duration_ms: 0.353708
  type: 'test'
  ...
# Subtest: Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
ok 53 - Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
  ---
  duration_ms: 0.194375
  type: 'test'
  ...
# Subtest: Grade 9 accepts the exact system fallback lesson content before promotion
ok 54 - Grade 9 accepts the exact system fallback lesson content before promotion
  ---
  duration_ms: 0.108
  type: 'test'
  ...
# Subtest: Grade 9 preserves changed or teacher-authored placeholder content
ok 55 - Grade 9 preserves changed or teacher-authored placeholder content
  ---
  duration_ms: 0.32075
  type: 'test'
  ...
# Subtest: Grade 9 refuses source page and chapter range drift with unchanged directory titles
ok 56 - Grade 9 refuses source page and chapter range drift with unchanged directory titles
  ---
  duration_ms: 0.327916
  type: 'test'
  ...
# Subtest: Grade 9 verifies existing binding source and precise section even without knowledge points
ok 57 - Grade 9 verifies existing binding source and precise section even without knowledge points
  ---
  duration_ms: 0.917875
  type: 'test'
  ...
# Subtest: Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
ok 58 - Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
  ---
  duration_ms: 0.224916
  type: 'test'
  ...
# Subtest: Grade 9 updates its generated section body but preserves teacher edits and reviews
ok 59 - Grade 9 updates its generated section body but preserves teacher edits and reviews
  ---
  duration_ms: 1.043792
  type: 'test'
  ...
# Subtest: teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
ok 60 - teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
  ---
  duration_ms: 5.755334
  type: 'test'
  ...
# Subtest: Grade 9 math anchors follow unit order before each unit lesson order
ok 61 - Grade 9 math anchors follow unit order before each unit lesson order
  ---
  duration_ms: 0.369292
  type: 'test'
  ...
# Subtest: Grade 9 math synchronization cannot report success or replace points without structured bodies
ok 62 - Grade 9 math synchronization cannot report success or replace points without structured bodies
  ---
  duration_ms: 0.127083
  type: 'test'
  ...
# Subtest: Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
ok 63 - Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
  ---
  duration_ms: 0.326666
  type: 'test'
  ...
# Subtest: Grade 9 validates both knowledge-base and course grade and subject codes
ok 64 - Grade 9 validates both knowledge-base and course grade and subject codes
  ---
  duration_ms: 0.24425
  type: 'test'
  ...
# Subtest: candidate textbook keeps a reviewer-supplied outline for RAG compilation
ok 65 - candidate textbook keeps a reviewer-supplied outline for RAG compilation
  ---
  duration_ms: 1.463
  type: 'test'
  ...
# Subtest: page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
ok 66 - page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
  ---
  duration_ms: 1.282458
  type: 'test'
  ...
# Subtest: candidate textbook rejects an active knowledge base before reading files
ok 67 - candidate textbook rejects an active knowledge base before reading files
  ---
  duration_ms: 0.181375
  type: 'test'
  ...
# Subtest: RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
ok 68 - RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
  ---
  duration_ms: 1.183875
  type: 'test'
  ...
# Subtest: RAG-only import derives a reviewed outline from page section paths when one is absent
ok 69 - RAG-only import derives a reviewed outline from page section paths when one is absent
  ---
  duration_ms: 1.8
  type: 'test'
  ...
# Subtest: reviewed manifest splits same-page sections before RAG compilation
ok 70 - reviewed manifest splits same-page sections before RAG compilation
  ---
  duration_ms: 1.291542
  type: 'test'
  ...
1..70
# tests 70
# suites 0
# pass 70
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4689.431792
