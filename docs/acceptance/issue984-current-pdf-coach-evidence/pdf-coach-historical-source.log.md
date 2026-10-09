```text
TAP version 13
# Subtest: resolve uses block pages and outline range to build durable citations
ok 1 - resolve uses block pages and outline range to build durable citations
  ---
  duration_ms: 1.197833
  type: 'test'
  ...
# Subtest: citation uses every page of actual contributing structured blocks and excludes nearby unrelated pages
ok 2 - citation uses every page of actual contributing structured blocks and excludes nearby unrelated pages
  ---
  duration_ms: 0.150333
  type: 'test'
  ...
# Subtest: resolve projects a ready document version ref without deriving it from the row id
ok 3 - resolve projects a ready document version ref without deriving it from the row id
  ---
  duration_ms: 0.225666
  type: 'test'
  ...
# Subtest: resolve omits documentVersionRef when a ready source row cannot prove one
ok 4 - resolve omits documentVersionRef when a ready source row cannot prove one
  ---
  duration_ms: 0.101417
  type: 'test'
  ...
# Subtest: selectForAnswer only exposes sources explicitly cited by the answer
ok 5 - selectForAnswer only exposes sources explicitly cited by the answer
  ---
  duration_ms: 0.5035
  type: 'test'
  ...
# Subtest: resolve gives synthetic outline results a durable textbook page range
ok 6 - resolve gives synthetic outline results a durable textbook page range
  ---
  duration_ms: 0.82325
  type: 'test'
  ...
# Subtest: resolve treats English CONTENTS continuations as the durable outline source range
ok 7 - resolve treats English CONTENTS continuations as the durable outline source range
  ---
  duration_ms: 0.3415
  type: 'test'
  ...
# Subtest: resolve keeps a sparse English table continuation immediately before the first unit
ok 8 - resolve keeps a sparse English table continuation immediately before the first unit
  ---
  duration_ms: 0.252083
  type: 'test'
  ...
# Subtest: resolve recognizes Unit/Lesson table pages without a CONTENTS heading
ok 9 - resolve recognizes Unit/Lesson table pages without a CONTENTS heading
  ---
  duration_ms: 0.355583
  type: 'test'
  ...
# Subtest: resolve recognizes a one-page Unit index even when OCR omits all Lesson rows
ok 10 - resolve recognizes a one-page Unit index even when OCR omits all Lesson rows
  ---
  duration_ms: 0.39025
  type: 'test'
  ...
# Subtest: resolve recognizes spaced Chinese TOC headings and chapter labels across continuation pages
ok 11 - resolve recognizes spaced Chinese TOC headings and chapter labels across continuation pages
  ---
  duration_ms: 0.17375
  type: 'test'
  ...
# Subtest: resolve includes the adjacent self-reading footnote of a one-page Chinese TOC
ok 12 - resolve includes the adjacent self-reading footnote of a one-page Chinese TOC
  ---
  duration_ms: 0.096208
  type: 'test'
  ...
# Subtest: resolve includes final Chinese unit and tail TOC pages
ok 13 - resolve includes final Chinese unit and tail TOC pages
  ---
  duration_ms: 0.127292
  type: 'test'
  ...
# Subtest: resolve recognizes bare Chinese numeral roots on an elementary math TOC continuation
ok 14 - resolve recognizes bare Chinese numeral roots on an elementary math TOC continuation
  ---
  duration_ms: 0.08075
  type: 'test'
  ...
# Subtest: resolve prefers verified PDF page ranges when legacy chunk ranges overlap
ok 15 - resolve prefers verified PDF page ranges when legacy chunk ranges overlap
  ---
  duration_ms: 0.115083
  type: 'test'
  ...
# Subtest: resolve prefers a nearby printed chapter heading over a stale TOC chunk range
ok 16 - resolve prefers a nearby printed chapter heading over a stale TOC chunk range
  ---
  duration_ms: 0.087667
  type: 'test'
  ...
# Subtest: resolve exposes the persisted chapter path, section display code and physical page range
ok 17 - resolve exposes the persisted chapter path, section display code and physical page range
  ---
  duration_ms: 0.070542
  type: 'test'
  ...
# Subtest: deterministic section location keeps the verified outline start page when the body chunk starts later
ok 18 - deterministic section location keeps the verified outline start page when the body chunk starts later
  ---
  duration_ms: 0.065
  type: 'test'
  ...
# Subtest: synthetic section location opens the original PDF even when OCR produced no body chunk
ok 19 - synthetic section location opens the original PDF even when OCR produced no body chunk
  ---
  duration_ms: 0.060167
  type: 'test'
  ...
# Subtest: legacy source chunk preview delegates canonical references to ContentCatalog without calling StudentService
ok 20 - legacy source chunk preview delegates canonical references to ContentCatalog without calling StudentService
  ---
  duration_ms: 0.640875
  type: 'test'
  ...
# Subtest: legacy source chunk preview rejects unknown query keys and bodies before ContentCatalog
ok 21 - legacy source chunk preview rejects unknown query keys and bodies before ContentCatalog
  ---
  duration_ms: 0.312125
  type: 'test'
  ...
# Subtest: legacy source chunk preview preserves ContentCatalog error mapping
ok 22 - legacy source chunk preview preserves ContentCatalog error mapping
  ---
  duration_ms: 0.109667
  type: 'test'
  ...
# Subtest: V1 direct and ticket source downloads resolve, verify, and read the immutable version object
ok 23 - V1 direct and ticket source downloads resolve, verify, and read the immutable version object
  ---
  duration_ms: 8.949583
  type: 'test'
  ...
1..23
# tests 23
# suites 0
# pass 23
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3808.951208
```
