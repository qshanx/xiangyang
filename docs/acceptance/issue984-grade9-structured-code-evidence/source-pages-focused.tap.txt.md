TAP version 13
# Subtest: PDF body blocks keep separate physical-page sources while chunks may span adjacent pages
ok 1 - PDF body blocks keep separate physical-page sources while chunks may span adjacent pages
  ---
  duration_ms: 2.493
  type: 'test'
  ...
# Subtest: structured import retains all contributing PDF pages through real blockification and chunk compilation
ok 2 - structured import retains all contributing PDF pages through real blockification and chunk compilation
  ---
  duration_ms: 1.639125
  type: 'test'
  ...
# Subtest: same-page reviewed sections never merge into one RAG chunk
ok 3 - same-page reviewed sections never merge into one RAG chunk
  ---
  duration_ms: 0.374208
  type: 'test'
  ...
# Subtest: reviewed textbook block metadata survives only with valid types, keeps semantic blocks separate, and excludes source-only pages from RAG
ok 4 - reviewed textbook block metadata survives only with valid types, keeps semantic blocks separate, and excludes source-only pages from RAG
  ---
  duration_ms: 0.646708
  type: 'test'
  ...
# Subtest: reviewed textbook source metadata rejects non-whitelisted field types
ok 5 - reviewed textbook source metadata rejects non-whitelisted field types
  ---
  duration_ms: 0.122709
  type: 'test'
  ...
# Subtest: overlap keeps every actual textbook-block contributor through the artifact compiler
ok 6 - overlap keeps every actual textbook-block contributor through the artifact compiler
  ---
  duration_ms: 1.307791
  type: 'test'
  ...
# Subtest: forced chunk splits keep only sources whose spans occur in each child
ok 7 - forced chunk splits keep only sources whose spans occur in each child
  ---
  duration_ms: 1.213459
  type: 'test'
  ...
# [Nest] 37406  - 10/08/2026, 10:10:38 PM    WARN [OcrService] [OcrService] OCR_SERVICE_URL 未设置，OCR 功能不可用。配置后启用自动 OCR。
# Subtest: compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
ok 8 - compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
  ---
  duration_ms: 1.924416
  type: 'test'
  ...
# Subtest: generic candidate marks outline and section not applicable
ok 9 - generic candidate marks outline and section not applicable
  ---
  duration_ms: 0.145834
  type: 'test'
  ...
# Subtest: parser and OCR failures are controlled and leave no persistence capability to invoke
ok 10 - parser and OCR failures are controlled and leave no persistence capability to invoke
  ---
  duration_ms: 0.153042
  type: 'test'
  ...
# Subtest: textbook candidates fail closed when parser output, chunks, or required outline is incomplete
ok 11 - textbook candidates fail closed when parser output, chunks, or required outline is incomplete
  ---
  duration_ms: 0.087917
  type: 'test'
  ...
# Subtest: reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
ok 12 - reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
  ---
  duration_ms: 0.207625
  type: 'test'
  ...
# Subtest: compiler derives textbook semantic chunk metadata from trusted RAG contributors only
ok 13 - compiler derives textbook semantic chunk metadata from trusted RAG contributors only
  ---
  duration_ms: 0.1945
  type: 'test'
  ...
# Subtest: parser and OCR expose production-assemblable read-only candidate seams
ok 14 - parser and OCR expose production-assemblable read-only candidate seams
  ---
  duration_ms: 3.483083
  type: 'test'
  ...
# Subtest: reviewed same-page section metadata wins over page-level outline fallback
ok 15 - reviewed same-page section metadata wins over page-level outline fallback
  ---
  duration_ms: 0.641209
  type: 'test'
  ...
# Subtest: resolve uses block pages and outline range to build durable citations
ok 16 - resolve uses block pages and outline range to build durable citations
  ---
  duration_ms: 1.243209
  type: 'test'
  ...
# Subtest: citation uses every page of actual contributing structured blocks and excludes nearby unrelated pages
ok 17 - citation uses every page of actual contributing structured blocks and excludes nearby unrelated pages
  ---
  duration_ms: 0.157875
  type: 'test'
  ...
# Subtest: resolve projects a ready document version ref without deriving it from the row id
ok 18 - resolve projects a ready document version ref without deriving it from the row id
  ---
  duration_ms: 0.224375
  type: 'test'
  ...
# Subtest: resolve omits documentVersionRef when a ready source row cannot prove one
ok 19 - resolve omits documentVersionRef when a ready source row cannot prove one
  ---
  duration_ms: 0.102042
  type: 'test'
  ...
# Subtest: selectForAnswer only exposes sources explicitly cited by the answer
ok 20 - selectForAnswer only exposes sources explicitly cited by the answer
  ---
  duration_ms: 0.509041
  type: 'test'
  ...
# Subtest: resolve gives synthetic outline results a durable textbook page range
ok 21 - resolve gives synthetic outline results a durable textbook page range
  ---
  duration_ms: 0.837875
  type: 'test'
  ...
# Subtest: resolve treats English CONTENTS continuations as the durable outline source range
ok 22 - resolve treats English CONTENTS continuations as the durable outline source range
  ---
  duration_ms: 0.546833
  type: 'test'
  ...
# Subtest: resolve keeps a sparse English table continuation immediately before the first unit
ok 23 - resolve keeps a sparse English table continuation immediately before the first unit
  ---
  duration_ms: 0.636167
  type: 'test'
  ...
# Subtest: resolve recognizes Unit/Lesson table pages without a CONTENTS heading
ok 24 - resolve recognizes Unit/Lesson table pages without a CONTENTS heading
  ---
  duration_ms: 0.5445
  type: 'test'
  ...
# Subtest: resolve recognizes a one-page Unit index even when OCR omits all Lesson rows
ok 25 - resolve recognizes a one-page Unit index even when OCR omits all Lesson rows
  ---
  duration_ms: 0.382375
  type: 'test'
  ...
# Subtest: resolve recognizes spaced Chinese TOC headings and chapter labels across continuation pages
ok 26 - resolve recognizes spaced Chinese TOC headings and chapter labels across continuation pages
  ---
  duration_ms: 0.16725
  type: 'test'
  ...
# Subtest: resolve includes the adjacent self-reading footnote of a one-page Chinese TOC
ok 27 - resolve includes the adjacent self-reading footnote of a one-page Chinese TOC
  ---
  duration_ms: 0.087583
  type: 'test'
  ...
# Subtest: resolve includes final Chinese unit and tail TOC pages
ok 28 - resolve includes final Chinese unit and tail TOC pages
  ---
  duration_ms: 0.098542
  type: 'test'
  ...
# Subtest: resolve recognizes bare Chinese numeral roots on an elementary math TOC continuation
ok 29 - resolve recognizes bare Chinese numeral roots on an elementary math TOC continuation
  ---
  duration_ms: 0.076625
  type: 'test'
  ...
# Subtest: resolve prefers verified PDF page ranges when legacy chunk ranges overlap
ok 30 - resolve prefers verified PDF page ranges when legacy chunk ranges overlap
  ---
  duration_ms: 0.113541
  type: 'test'
  ...
# Subtest: resolve prefers a nearby printed chapter heading over a stale TOC chunk range
ok 31 - resolve prefers a nearby printed chapter heading over a stale TOC chunk range
  ---
  duration_ms: 0.088041
  type: 'test'
  ...
# Subtest: resolve exposes the persisted chapter path, section display code and physical page range
ok 32 - resolve exposes the persisted chapter path, section display code and physical page range
  ---
  duration_ms: 0.070375
  type: 'test'
  ...
# Subtest: deterministic section location keeps the verified outline start page when the body chunk starts later
ok 33 - deterministic section location keeps the verified outline start page when the body chunk starts later
  ---
  duration_ms: 0.063292
  type: 'test'
  ...
# Subtest: synthetic section location opens the original PDF even when OCR produced no body chunk
ok 34 - synthetic section location opens the original PDF even when OCR produced no body chunk
  ---
  duration_ms: 0.058875
  type: 'test'
  ...
1..34
# tests 34
# suites 0
# pass 34
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2772.046584
