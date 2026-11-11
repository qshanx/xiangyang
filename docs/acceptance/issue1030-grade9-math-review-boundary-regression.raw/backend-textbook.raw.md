npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 61 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: the candidate generator gives the model only bounded textbook text, never stable source references
ok 1 - the candidate generator gives the model only bounded textbook text, never stable source references
  ---
  duration_ms: 0.592
  type: 'test'
  ...
# Subtest: the gateway generator sends only bounded textbook excerpts and accepts one JSON object response
ok 2 - the gateway generator sends only bounded textbook excerpts and accepts one JSON object response
  ---
  duration_ms: 0.609541
  type: 'test'
  ...
# Subtest: an absent model alias or non-JSON model response fails closed
ok 3 - an absent model alias or non-JSON model response fails closed
  ---
  duration_ms: 0.250209
  type: 'test'
  ...
# Subtest: verified textbook HTTP import delegates uploaded source, manifest and authenticated actor
ok 4 - verified textbook HTTP import delegates uploaded source, manifest and authenticated actor
  ---
  duration_ms: 0.731625
  type: 'test'
  ...
# Subtest: teacher-reviewable textbook HTTP import preserves the narrow import mode
ok 5 - teacher-reviewable textbook HTTP import preserves the narrow import mode
  ---
  duration_ms: 0.119584
  type: 'test'
  ...
# Subtest: verified textbook RAG-only HTTP import delegates only the reviewed manifest and authenticated actor
ok 6 - verified textbook RAG-only HTTP import delegates only the reviewed manifest and authenticated actor
  ---
  duration_ms: 0.115459
  type: 'test'
  ...
# Subtest: verified textbook upload stores files under the configured versioned incoming root
ok 7 - verified textbook upload stores files under the configured versioned incoming root
  ---
  duration_ms: 0.758333
  type: 'test'
  ...
# Subtest: purchased curriculum bundle scanner records each non-directory member with its own hash
ok 8 - purchased curriculum bundle scanner records each non-directory member with its own hash
  ---
  duration_ms: 14.946
  type: 'test'
  ...
# Subtest: purchased curriculum bundle scanner preserves UTF-8 paths when a ZIP omits the language-encoding flag
ok 9 - purchased curriculum bundle scanner preserves UTF-8 paths when a ZIP omits the language-encoding flag
  ---
  duration_ms: 3.009791
  type: 'test'
  ...
# Subtest: source bundle chunks are reassembled before the existing immutable retain path runs
ok 10 - source bundle chunks are reassembled before the existing immutable retain path runs
  ---
  duration_ms: 5.4905
  type: 'test'
  ...
# Subtest: verified textbook source is extracted only when the reviewed manifest hash matches the immutable bundle member
ok 11 - verified textbook source is extracted only when the reviewed manifest hash matches the immutable bundle member
  ---
  duration_ms: 4.677041
  type: 'test'
  ...
# Subtest: a source bundle cannot cross knowledge bases when either textbook catalogue identity is missing
ok 12 - a source bundle cannot cross knowledge bases when either textbook catalogue identity is missing
  ---
  duration_ms: 1.564417
  type: 'test'
  ...
# Subtest: a source bundle from another knowledge base is reusable only for the identical textbook directory
ok 13 - a source bundle from another knowledge base is reusable only for the identical textbook directory
  ---
  duration_ms: 1.152792
  type: 'test'
  ...
# Subtest: curriculum question manifest rejects a missing answer analysis before it can write a question
ok 14 - curriculum question manifest rejects a missing answer analysis before it can write a question
  ---
  duration_ms: 67.2425
  type: 'test'
  ...
# Subtest: lesson plan selection imports only chapter-matched teaching DOCX files
ok 15 - lesson plan selection imports only chapter-matched teaching DOCX files
  ---
  duration_ms: 0.386166
  type: 'test'
  ...
# Subtest: lesson plan importer extracts only manifest-verified DOCX source members into durable storage
ok 16 - lesson plan importer extracts only manifest-verified DOCX source members into durable storage
  ---
  duration_ms: 11.179125
  type: 'test'
  ...
# [Nest] 34310  - 10/28/2026, 11:51:53 PM    WARN [OcrService] [OcrService] OCR_SERVICE_URL 未设置，OCR 功能不可用。配置后启用自动 OCR。
# Subtest: compiler refuses a silently dropped semantic support block even when other chunks remain usable
ok 17 - compiler refuses a silently dropped semantic support block even when other chunks remain usable
  ---
  duration_ms: 1.002167
  type: 'test'
  ...
# Subtest: compiler preserves but does not require a pending AI knowledge-point candidate to enter retrieval
ok 18 - compiler preserves but does not require a pending AI knowledge-point candidate to enter retrieval
  ---
  duration_ms: 0.648958
  type: 'test'
  ...
# Subtest: compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
ok 19 - compiler produces lossless private artifact candidates, manifest, stable structure hash, and root projection without persistence
  ---
  duration_ms: 0.405166
  type: 'test'
  ...
# Subtest: generic candidate marks outline and section not applicable
ok 20 - generic candidate marks outline and section not applicable
  ---
  duration_ms: 0.106458
  type: 'test'
  ...
# Subtest: parser and OCR failures are controlled and leave no persistence capability to invoke
ok 21 - parser and OCR failures are controlled and leave no persistence capability to invoke
  ---
  duration_ms: 0.143375
  type: 'test'
  ...
# Subtest: textbook candidates fail closed when parser output, chunks, or required outline is incomplete
ok 22 - textbook candidates fail closed when parser output, chunks, or required outline is incomplete
  ---
  duration_ms: 0.126334
  type: 'test'
  ...
# Subtest: reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
ok 23 - reviewed textbook manifests retain page provenance while excluding known non-retrievable blocks
  ---
  duration_ms: 0.195458
  type: 'test'
  ...
# Subtest: compiler derives textbook semantic chunk metadata from trusted RAG contributors only
ok 24 - compiler derives textbook semantic chunk metadata from trusted RAG contributors only
  ---
  duration_ms: 0.2165
  type: 'test'
  ...
# Subtest: parser and OCR expose production-assemblable read-only candidate seams
ok 25 - parser and OCR expose production-assemblable read-only candidate seams
  ---
  duration_ms: 4.780792
  type: 'test'
  ...
# Subtest: reviewed same-page section metadata wins over page-level outline fallback
ok 26 - reviewed same-page section metadata wins over page-level outline fallback
  ---
  duration_ms: 0.799042
  type: 'test'
  ...
# Subtest: an audited legacy textbook becomes one ready immutable generation while the legacy source stays outside lifecycle mutation
ok 27 - an audited legacy textbook becomes one ready immutable generation while the legacy source stays outside lifecycle mutation
  ---
  duration_ms: 1.243084
  type: 'test'
  ...
# Subtest: artifact drift after the approved audit fails before source staging or version allocation
ok 28 - artifact drift after the approved audit fails before source staging or version allocation
  ---
  duration_ms: 0.24875
  type: 'test'
  ...
# Subtest: a replay resumes an interrupted building generation instead of allocating generation two
ok 29 - a replay resumes an interrupted building generation instead of allocating generation two
  ---
  duration_ms: 0.226083
  type: 'test'
  ...
# Subtest: backfill deterministically excludes hidden non-RAG failed noise and derives the new root quality from retained blocks
ok 30 - backfill deterministically excludes hidden non-RAG failed noise and derives the new root quality from retained blocks
  ---
  duration_ms: 0.1545
  type: 'test'
  ...
# Subtest: a failed block that is visible or RAG-eligible cannot be normalized into a ready generation
ok 31 - a failed block that is visible or RAG-eligible cannot be normalized into a ready generation
  ---
  duration_ms: 0.151291
  type: 'test'
  ...
# Subtest: apply entrypoint stays default-off and requires an explicit audit report, backup, and approved counts
ok 32 - apply entrypoint stays default-off and requires an explicit audit report, backup, and approved counts
  ---
  duration_ms: 0.137333
  type: 'test'
  ...
# Subtest: quality gate records references but not sampled textbook text when Gateway approves
ok 33 - quality gate records references but not sampled textbook text when Gateway approves
  ---
  duration_ms: 0.943292
  type: 'test'
  ...
# Subtest: quality gate rejects low-confidence output and fails closed when Gateway is unavailable
ok 34 - quality gate rejects low-confidence output and fails closed when Gateway is unavailable
  ---
  duration_ms: 0.430125
  type: 'test'
  ...
# Subtest: quality gate distinguishes source-grounded AI summaries from textbook quotations
ok 35 - quality gate distinguishes source-grounded AI summaries from textbook quotations
  ---
  duration_ms: 0.189833
  type: 'test'
  ...
# Subtest: quality gate fails closed before model review when an AI summary has no resolvable source grounding
ok 36 - quality gate fails closed before model review when an AI summary has no resolvable source grounding
  ---
  duration_ms: 0.134583
  type: 'test'
  ...
# Subtest: list versions uses stable refs, fixed descending ordering and a signed actor-bound opaque cursor
ok 37 - list versions uses stable refs, fixed descending ordering and a signed actor-bound opaque cursor
  ---
  duration_ms: 2.035333
  type: 'test'
  ...
# Subtest: reader rejects invalid document/version refs, invalid limits and cursor signing dependency failures without storage reads
ok 38 - reader rejects invalid document/version refs, invalid limits and cursor signing dependency failures without storage reads
  ---
  duration_ms: 0.213625
  type: 'test'
  ...
# Subtest: compare accepts only two ready versions belonging to the same logical document
ok 39 - compare accepts only two ready versions belonging to the same logical document
  ---
  duration_ms: 0.286292
  type: 'test'
  ...
# Subtest: outline summaries return only stable references and structural metadata
ok 40 - outline summaries return only stable references and structural metadata
  ---
  duration_ms: 0.272375
  type: 'test'
  ...
# Subtest: ready rows without immutable source or structure hash fail closed, and storage failures map to 503
ok 41 - ready rows without immutable source or structure hash fail closed, and storage failures map to 503
  ---
  duration_ms: 0.270208
  type: 'test'
  ...
# Subtest: reader authorizes every page against the target knowledge base before reading version rows
ok 42 - reader authorizes every page against the target knowledge base before reading version rows
  ---
  duration_ms: 0.24225
  type: 'test'
  ...
# Subtest: reader rejects stored version refs whose document or generation identity disagrees with the row
ok 43 - reader rejects stored version refs whose document or generation identity disagrees with the row
  ---
  duration_ms: 0.095167
  type: 'test'
  ...
# Subtest: authorized version summaries expose immutable retrieval target and pointer counts without raw vectors
ok 44 - authorized version summaries expose immutable retrieval target and pointer counts without raw vectors
  ---
  duration_ms: 0.155375
  type: 'test'
  ...
# Subtest: authorized failed version exposes persisted quality reasons while excluding private samples and provider payloads
ok 45 - authorized failed version exposes persisted quality reasons while excluding private samples and provider payloads
  ---
  duration_ms: 0.337084
  type: 'test'
  ...
# Subtest: version diagnostics do not expose internal paths through failure-code strings
ok 46 - version diagnostics do not expose internal paths through failure-code strings
  ---
  duration_ms: 0.2865
  type: 'test'
  ...
# Subtest: default source storage limit accepts the reviewed grade 3 textbook size
ok 47 - default source storage limit accepts the reviewed grade 3 textbook size
  ---
  duration_ms: 0.379667
  type: 'test'
  ...
# Subtest: backfill copies an audited legacy source into staging without deleting the original
ok 48 - backfill copies an audited legacy source into staging without deleting the original
  ---
  duration_ms: 5.697541
  type: 'test'
  ...
# Subtest: backfill source copy fails closed on path escape, symlink, or audited hash drift
ok 49 - backfill source copy fails closed on path escape, symlink, or audited hash drift
  ---
  duration_ms: 3.606167
  type: 'test'
  ...
# Subtest: backfill accepts an audited absolute legacy path only when it remains inside the trusted root
ok 50 - backfill accepts an audited absolute legacy path only when it remains inside the trusted root
  ---
  duration_ms: 2.268875
  type: 'test'
  ...
# Subtest: verified textbook staging accepts the internal verified_import receipt scope
ok 51 - verified textbook staging accepts the internal verified_import receipt scope
  ---
  duration_ms: 9.219875
  type: 'test'
  ...
# Subtest: verified textbook staging resolves configured roots when the request is handled
ok 52 - verified textbook staging resolves configured roots when the request is handled
  ---
  duration_ms: 7.499958
  type: 'test'
  ...
# Subtest: local source storage only stages a trusted regular staging file into its content-addressed immutable ref
ok 53 - local source storage only stages a trusted regular staging file into its content-addressed immutable ref
  ---
  duration_ms: 4.679417
  type: 'test'
  ...
# Subtest: local source storage rejects staging escapes, symlinks, non-files and size/hash mismatches
ok 54 - local source storage rejects staging escapes, symlinks, non-files and size/hash mismatches
  ---
  duration_ms: 1.982542
  type: 'test'
  ...
# Subtest: cleanup needs a service authorization, affects only the exact immutable object, and is replay-safe
ok 55 - cleanup needs a service authorization, affects only the exact immutable object, and is replay-safe
  ---
  duration_ms: 3.003375
  type: 'test'
  ...
# Subtest: write cutover is disabled unless its environment value is exactly enabled
ok 56 - write cutover is disabled unless its environment value is exactly enabled
  ---
  duration_ms: 0.421667
  type: 'test'
  ...
# Subtest: failed verified textbook receipt reopens once and compiles a fresh generation with the same command
ok 57 - failed verified textbook receipt reopens once and compiles a fresh generation with the same command
  ---
  duration_ms: 0.451125
  type: 'test'
  ...
# Subtest: reopened verified textbook receipt resumes with its persisted retry generation after an interrupted request
ok 58 - reopened verified textbook receipt resumes with its persisted retry generation after an interrupted request
  ---
  duration_ms: 0.125042
  type: 'test'
  ...
# Subtest: expired verified textbook receipt is terminalized before retrying with a fresh generation
ok 59 - expired verified textbook receipt is terminalized before retrying with a fresh generation
  ---
  duration_ms: 0.138958
  type: 'test'
  ...
# Subtest: ready verified replay classification rejects changed actor, manifest and target without writes
ok 60 - ready verified replay classification rejects changed actor, manifest and target without writes
  ---
  duration_ms: 1.177709
  type: 'test'
  ...
# Subtest: cutover creates one reservation/root then distinct command receipts for a duplicate source
ok 61 - cutover creates one reservation/root then distinct command receipts for a duplicate source
  ---
  duration_ms: 0.88775
  type: 'test'
  ...
# Subtest: verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
ok 62 - verified textbook cutover rejects a source whose computed hash differs from the approved manifest before writing a root
  ---
  duration_ms: 0.104208
  type: 'test'
  ...
# Subtest: verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
ok 63 - verified textbook replacement binds the source hash to the existing PDF root in the same knowledge base
  ---
  duration_ms: 0.266917
  type: 'test'
  ...
# Subtest: verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
ok 64 - verified textbook replacement rejects an existing root whose PDF hash differs from the verified source
  ---
  duration_ms: 0.301459
  type: 'test'
  ...
# Subtest: PostgreSQL reservation makes two online commands with one KB/hash share exactly one root
ok 65 - PostgreSQL reservation makes two online commands with one KB/hash share exactly one root # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.27575
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically
ok 66 - PostgreSQL receipt-bound begin creates receipt, version and immutable source atomically # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.136875
  type: 'test'
  ...
# Subtest: PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker
ok 67 - PostgreSQL reclaim atomically replaces an expired receipt/version lease and rejects the late worker # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.12025
  type: 'test'
  ...
# Subtest: PostgreSQL failed receipt recovery retains the failed generation and begins a fresh retry generation
ok 68 - PostgreSQL failed receipt recovery retains the failed generation and begins a fresh retry generation # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.079333
  type: 'test'
  ...
# Subtest: PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses
ok 69 - PostgreSQL receipt-bound artifact write rolls back when either single-side receipt or attempt CAS loses # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.067208
  type: 'test'
  ...
# Subtest: PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt
ok 70 - PostgreSQL terminal receipt update failure rolls back version, root projection, pointer, and receipt # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.064542
  type: 'test'
  ...
# Subtest: PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume
ok 71 - PostgreSQL restart reclaims the persisted receipt, continues receipt-bound work, and still rejects bare resume # SKIP ISSUE_B2B_DATABASE_URL is required for the PostgreSQL contract
  ---
  duration_ms: 0.059875
  type: 'test'
  ...
# Subtest: dry-run uses stable document-id keyset pages, records generation-one candidates, and is deterministic without leaking source names
ok 72 - dry-run uses stable document-id keyset pages, records generation-one candidates, and is deterministic without leaking source names
  ---
  duration_ms: 1.533417
  type: 'test'
  ...
# Subtest: missing policy, unknown policy values, textbook relation conflicts, and incomplete vector inputs fail closed with stable codes
ok 73 - missing policy, unknown policy values, textbook relation conflicts, and incomplete vector inputs fail closed with stable codes
  ---
  duration_ms: 0.697625
  type: 'test'
  ...
# Subtest: candidate fingerprint changes when full legacy artifact content drifts without count changes
ok 74 - candidate fingerprint changes when full legacy artifact content drifts without count changes
  ---
  duration_ms: 0.494958
  type: 'test'
  ...
# Subtest: local source reader stays inside an explicit trusted root and rejects symlinks and size drift
ok 75 - local source reader stays inside an explicit trusted root and rejects symlinks and size drift
  ---
  duration_ms: 8.82075
  type: 'test'
  ...
# Subtest: source and legacy artifacts are checked without object-store/database writes
ok 76 - source and legacy artifacts are checked without object-store/database writes
  ---
  duration_ms: 0.291667
  type: 'test'
  ...
# Subtest: apply is deliberately rejected by the default-off B1 cutover gate even with complete approval arguments
ok 77 - apply is deliberately rejected by the default-off B1 cutover gate even with complete approval arguments
  ---
  duration_ms: 0.125625
  type: 'test'
  ...
# Subtest: CLI accepts the specified separated apply arguments and stops at the default-off gate before reading any policy path
ok 78 - CLI accepts the specified separated apply arguments and stops at the default-off gate before reading any policy path
  ---
  duration_ms: 1592.957958
  type: 'test'
  ...
# Subtest: approval validation closes on policy bytes, report hash, counts, or current input fingerprint drift without invoking apply
ok 79 - approval validation closes on policy bytes, report hash, counts, or current input fingerprint drift without invoking apply
  ---
  duration_ms: 0.976541
  type: 'test'
  ...
# Subtest: targeted audit store scopes keyset reads to the explicitly approved document ids
ok 80 - targeted audit store scopes keyset reads to the explicitly approved document ids
  ---
  duration_ms: 0.477375
  type: 'test'
  ...
# Subtest: version HTTP endpoints pass only normalized request context and never calculate a diff in the controller
ok 81 - version HTTP endpoints pass only normalized request context and never calculate a diff in the controller
  ---
  duration_ms: 0.771166
  type: 'test'
  ...
# Subtest: version HTTP endpoints fail malformed route/query values before reader access
ok 82 - version HTTP endpoints fail malformed route/query values before reader access
  ---
  duration_ms: 0.292542
  type: 'test'
  ...
# Subtest: version HTTP endpoints require the existing authenticated admin context
ok 83 - version HTTP endpoints require the existing authenticated admin context
  ---
  duration_ms: 0.142625
  type: 'test'
  ...
# Subtest: document version admin read assembly stays behind the existing knowledge admin HTTP permission boundary
ok 84 - document version admin read assembly stays behind the existing knowledge admin HTTP permission boundary
  ---
  duration_ms: 0.845167
  type: 'test'
  ...
# Subtest: read DTOs and controller source do not leak private content, sources, vectors, storage paths, or private ports
ok 85 - read DTOs and controller source do not leak private content, sources, vectors, storage paths, or private ports
  ---
  duration_ms: 0.139875
  type: 'test'
  ...
# Retained inactive synthetic rollback fixture: knowledgeBaseId=1; no roles/grants; no actual textbook
# Subtest: PostgreSQL current ready import projection uses the real transaction and independent rollback readback
ok 86 - PostgreSQL current ready import projection uses the real transaction and independent rollback readback
  ---
  duration_ms: 683.904708
  type: 'test'
  ...
# Subtest: PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault
ok 87 - PostgreSQL current ready import projection repair preserves artifacts and receipts and rolls back a fault
  ---
  duration_ms: 95.368459
  type: 'test'
  ...
# Subtest: PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
ok 88 - PostgreSQL artifact writes exceeding five seconds remain atomic with a bounded transaction budget
  ---
  duration_ms: 12080.022166
  type: 'test'
  ...
# Subtest: PostgreSQL \#107 migration exposes same-root and immutable-version database guards
ok 89 - PostgreSQL \#107 migration exposes same-root and immutable-version database guards
  ---
  duration_ms: 29.544166
  type: 'test'
  ...
# Subtest: PostgreSQL \#107 service promotion atomically projects root/KB from private rows and rejects a forged artifact hash without partial rows
ok 90 - PostgreSQL \#107 service promotion atomically projects root/KB from private rows and rejects a forged artifact hash without partial rows
  ---
  duration_ms: 50.964167
  type: 'test'
  ...
# Subtest: PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers
ok 91 - PostgreSQL rejects ready artifact mutation, child reparenting and cross-root current pointers
  ---
  duration_ms: 58.05025
  type: 'test'
  ...
# Retained inactive promotion budget fixture: knowledgeBaseId=6; no roles/grants; no actual textbook
# Subtest: PostgreSQL promotion exceeding five seconds preserves the previous ready version and atomically retries
ok 92 - PostgreSQL promotion exceeding five seconds preserves the previous ready version and atomically retries
  ---
  duration_ms: 12176.788541
  type: 'test'
  ...
# Subtest: vector integrity hash is stable across JSONB subprecision decimal round trips
ok 93 - vector integrity hash is stable across JSONB subprecision decimal round trips
  ---
  duration_ms: 0.459958
  type: 'test'
  ...
# Subtest: same root idempotency key replays only the identical canonical building request
ok 94 - same root idempotency key replays only the identical canonical building request
  ---
  duration_ms: 0.696792
  type: 'test'
  ...
# Subtest: terminal idempotency replay returns its receipt without staging another source or leaking a worker token
ok 95 - terminal idempotency replay returns its receipt without staging another source or leaking a worker token
  ---
  duration_ms: 0.155666
  type: 'test'
  ...
# Subtest: begin compensates a newly staged unbound source when the version create fails
ok 96 - begin compensates a newly staged unbound source when the version create fails
  ---
  duration_ms: 0.387
  type: 'test'
  ...
# Subtest: a same-key begin loser cleans only its different staged object after the winner receipt is observed
ok 97 - a same-key begin loser cleans only its different staged object after the winner receipt is observed
  ---
  duration_ms: 0.144625
  type: 'test'
  ...
# Subtest: a different-fingerprint begin loser cleans its different staged object before surfacing conflict
ok 98 - a different-fingerprint begin loser cleans its different staged object before surfacing conflict
  ---
  duration_ms: 0.127083
  type: 'test'
  ...
# Subtest: a source-storage verification mismatch fails before a building generation is allocated
ok 99 - a source-storage verification mismatch fails before a building generation is allocated
  ---
  duration_ms: 0.1665
  type: 'test'
  ...
# Subtest: retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
ok 100 - retrieval writer rejects a vector with the wrong dimension or non-finite value before persisting it
  ---
  duration_ms: 0.162542
  type: 'test'
  ...
# Subtest: retrieval resume rotates its token/state and rejects a late vector writer
ok 101 - retrieval resume rotates its token/state and rejects a late vector writer
  ---
  duration_ms: 0.26875
  type: 'test'
  ...
# Subtest: non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
ok 102 - non-ready cleanup audits first, deletes the blob, then removes version-private records in dependency order
  ---
  duration_ms: 0.5155
  type: 'test'
  ...
# Subtest: cleanup claims a building version before blob deletion so a live worker cannot promote it
ok 103 - cleanup claims a building version before blob deletion so a live worker cannot promote it
  ---
  duration_ms: 0.550125
  type: 'test'
  ...
# Subtest: resume rotates state/token and rejects a late worker artifact write
ok 104 - resume rotates state/token and rejects a late worker artifact write
  ---
  duration_ms: 0.229042
  type: 'test'
  ...
# Subtest: build inspection exposes only resumable state and artifact fence, never the worker token
ok 105 - build inspection exposes only resumable state and artifact fence, never the worker token
  ---
  duration_ms: 0.058208
  type: 'test'
  ...
# Subtest: partial generic artifact manifest cannot promote or move the current pointer
ok 106 - partial generic artifact manifest cannot promote or move the current pointer
  ---
  duration_ms: 0.850334
  type: 'test'
  ...
# Subtest: failed CAS beats a late promote and leaves the current pointer unchanged
ok 107 - failed CAS beats a late promote and leaves the current pointer unchanged
  ---
  duration_ms: 0.126833
  type: 'test'
  ...
# Subtest: a building candidate can complete a vector generation before document publication
ok 108 - a building candidate can complete a vector generation before document publication
  ---
  duration_ms: 0.535709
  type: 'test'
  ...
# Subtest: a delayed retrieval generation cannot move the pointer back behind a newer ready generation
ok 109 - a delayed retrieval generation cannot move the pointer back behind a newer ready generation
  ---
  duration_ms: 0.12425
  type: 'test'
  ...
# Subtest: root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
ok 110 - root projection accepts parser totals that include blank pages/sheets but rejects artifact lower bounds and row-count drift
  ---
  duration_ms: 0.105292
  type: 'test'
  ...
# Subtest: knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
ok 111 - knowledge-base projection ignores failed roots and marks a ready versioned textbook selectable
  ---
  duration_ms: 0.128333
  type: 'test'
  ...
# Subtest: mixed ready PDF and completed legacy source reconcile parsing without inventing vector readiness
ok 112 - mixed ready PDF and completed legacy source reconcile parsing without inventing vector readiness
  ---
  duration_ms: 1.431542
  type: 'test'
  ...
# Subtest: ready receipt projection repair rejects superseded pointers and identity mismatches before mutation
ok 113 - ready receipt projection repair rejects superseded pointers and identity mismatches before mutation
  ---
  duration_ms: 0.191
  type: 'test'
  ...
# Subtest: candidate generation is default-off and requires a bounded lesson, model alias and output path
ok 114 - candidate generation is default-off and requires a bounded lesson, model alias and output path
  ---
  duration_ms: 0.52
  type: 'test'
  ...
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 115 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 792.623875
  type: 'test'
  ...
# Subtest: first import is auditable and an identical rerun performs no writes
ok 116 - first import is auditable and an identical rerun performs no writes
  ---
  duration_ms: 2.140917
  type: 'test'
  ...
# Subtest: rerun preserves manual corrections and changed OCR candidates
ok 117 - rerun preserves manual corrections and changed OCR candidates
  ---
  duration_ms: 0.658083
  type: 'test'
  ...
# Subtest: multiple points keep their identity and never receive one lesson body
ok 118 - multiple points keep their identity and never receive one lesson body
  ---
  duration_ms: 0.413208
  type: 'test'
  ...
# Subtest: fills an unreviewed placeholder but preserves named or reviewed points
ok 119 - fills an unreviewed placeholder but preserves named or reviewed points
  ---
  duration_ms: 2.297917
  type: 'test'
  ...
# Subtest: CAS preserves an administrator edit made after the import read
ok 120 - CAS preserves an administrator edit made after the import read
  ---
  duration_ms: 0.374459
  type: 'test'
  ...
# Subtest: last lesson failure rolls back all writes and can be safely retried
ok 121 - last lesson failure rolls back all writes and can be safely retried
  ---
  duration_ms: 1.0985
  type: 'test'
  ...
# Subtest: missing final page, non-draft course or enabled KB refuses body writes
ok 122 - missing final page, non-draft course or enabled KB refuses body writes
  ---
  duration_ms: 0.517458
  type: 'test'
  ...
# Subtest: uses each bound section page range as the English review body
ok 123 - uses each bound section page range as the English review body
  ---
  duration_ms: 0.691417
  type: 'test'
  ...
# Subtest: rejects a lesson whose title no longer matches its bound section
ok 124 - rejects a lesson whose title no longer matches its bound section
  ---
  duration_ms: 0.226625
  type: 'test'
  ...
# Subtest: replaces only a provisional name and preserves multiple named teaching concepts
ok 125 - replaces only a provisional name and preserves multiple named teaching concepts
  ---
  duration_ms: 0.085167
  type: 'test'
  ...
# Subtest: grade 7 upper math reconciliation preserves the ready-version page ranges as knowledge-point bodies
ok 126 - grade 7 upper math reconciliation preserves the ready-version page ranges as knowledge-point bodies
  ---
  duration_ms: 0.64075
  type: 'test'
  ...
# Subtest: grade 7 upper math reconciliation rejects a mismatched textbook section instead of binding wrong content
ok 127 - grade 7 upper math reconciliation rejects a mismatched textbook section instead of binding wrong content
  ---
  duration_ms: 0.355875
  type: 'test'
  ...
# Subtest: only accepts a Grade 8 math textbook knowledge base with ready, structured document versions
ok 128 - only accepts a Grade 8 math textbook knowledge base with ready, structured document versions
  ---
  duration_ms: 1.283375
  type: 'test'
  ...
# Subtest: accepts ready textbook sources for Grade 7/8 math and English only
ok 129 - accepts ready textbook sources for Grade 7/8 math and English only
  ---
  duration_ms: 0.101459
  type: 'test'
  ...
# Subtest: Grade 9 ready receipt replay checks the locked current root before any course synchronization
ok 130 - Grade 9 ready receipt replay checks the locked current root before any course synchronization
  ---
  duration_ms: 1.779792
  type: 'test'
  ...
# Subtest: whole-book bootstrap creates one course, one unit per outline, and binds every lesson to a ready source scope
ok 131 - whole-book bootstrap creates one course, one unit per outline, and binds every lesson to a ready source scope
  ---
  duration_ms: 2.122833
  type: 'test'
  ...
# Subtest: bootstrap fails closed before creating a course when a requested generation is absent, non-ready, or belongs to another knowledge base
ok 132 - bootstrap fails closed before creating a course when a requested generation is absent, non-ready, or belongs to another knowledge base
  ---
  duration_ms: 0.125917
  type: 'test'
  ...
# Subtest: a replacement textbook may bootstrap one ready document without pretending every course has an upper and lower volume
ok 133 - a replacement textbook may bootstrap one ready document without pretending every course has an upper and lower volume
  ---
  duration_ms: 0.39125
  type: 'test'
  ...
# Subtest: re-running the same bootstrap from another authorized administrator reuses matching bindings
ok 134 - re-running the same bootstrap from another authorized administrator reuses matching bindings
  ---
  duration_ms: 1.040291
  type: 'test'
  ...
# Subtest: an explicit replacement authorization updates each active lesson binding without adding an ambiguous second one
ok 135 - an explicit replacement authorization updates each active lesson binding without adding an ambiguous second one
  ---
  duration_ms: 0.33225
  type: 'test'
  ...
# Subtest: a normal textbook bootstrap refuses to replace an active binding implicitly
ok 136 - a normal textbook bootstrap refuses to replace an active binding implicitly
  ---
  duration_ms: 0.241
  type: 'test'
  ...
# Subtest: review-only candidate courses stay drafts and exclude explicitly marked supplementary outlines
ok 137 - review-only candidate courses stay drafts and exclude explicitly marked supplementary outlines
  ---
  duration_ms: 0.767667
  type: 'test'
  ...
# {"database":"isolated loopback PostgreSQL with actual migrations","fullChain":["acceptVerifiedTextbook","DocumentImportService","quality review","embedding","retrieval validation","promotion"],"oldReady":"document-version:1:1","failedVersion":"document-version:1:2","recoveredReady":"document-version:1:3","vectorCount":25,"dimension":1024,"failedReceiptRecovered":true,"replayNoModelOrGeneration":true,"oldReadyArtifactHash":"b2b23d35d28ee5e3a57ee141893167485a01b221fad288b5a19ffeec2d520fff","preFixRawHashMismatchReproduced":true}
# Subtest: same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
ok 138 - same full verified import recovers its failed receipt and promotes 25 high-precision JSONB vectors
  ---
  duration_ms: 436.19025
  type: 'test'
  ...
# Subtest: 九上数学待复核包锁定原书目录，待复核不阻断教材读取
ok 139 - 九上数学待复核包锁定原书目录，待复核不阻断教材读取
  ---
  duration_ms: 0.768083
  type: 'test'
  ...
# Subtest: 九上数学私有复核包拒绝目录或原书身份漂移
ok 140 - 九上数学私有复核包拒绝目录或原书身份漂移
  ---
  duration_ms: 0.238875
  type: 'test'
  ...
# Subtest: recap package is the corrected four-section fixed contract
ok 141 - recap package is the corrected four-section fixed contract # SKIP
  ---
  duration_ms: 0.433542
  type: 'test'
  ...
# Subtest: shared immutable hash locks serialize the recap and triangle packages
ok 142 - shared immutable hash locks serialize the recap and triangle packages
  ---
  duration_ms: 136.599834
  type: 'test'
  ...
# Subtest: fixed ingress reclaims only a same-host dead owner or recovery handoff and leaves ambiguous legacy directories closed
ok 143 - fixed ingress reclaims only a same-host dead owner or recovery handoff and leaves ambiguous legacy directories closed
  ---
  duration_ms: 209.861708
  type: 'test'
  ...
# Subtest: fixed ingress clears a dead recovery-only handoff after a crash between owner and recovery cleanup
ok 144 - fixed ingress clears a dead recovery-only handoff after a crash between owner and recovery cleanup
  ---
  duration_ms: 179.363083
  type: 'test'
  ...
# Subtest: candidate importer recovers only a killed same-host CJS owner and leaves foreign, malformed, and bare locks closed
ok 145 - candidate importer recovers only a killed same-host CJS owner and leaves foreign, malformed, and bare locks closed # SKIP
  ---
  duration_ms: 0.0835
  type: 'test'
  ...
# Subtest: asset and candidate locks recover a reused PID only when its start identity changed, while legacy owners stay closed
ok 146 - asset and candidate locks recover a reused PID only when its start identity changed, while legacy owners stay closed
  ---
  duration_ms: 130.837625
  type: 'test'
  ...
# Subtest: candidate acquire keeps an attributable durable owner when the final rename reports an unknown post-create failure
ok 147 - candidate acquire keeps an attributable durable owner when the final rename reports an unknown post-create failure
  ---
  duration_ms: 33.200625
  type: 'test'
  ...
# Subtest: candidate recovery removes a nonce-bound pending directory left between durable owner and final lock rename
ok 148 - candidate recovery removes a nonce-bound pending directory left between durable owner and final lock rename
  ---
  duration_ms: 106.573125
  type: 'test'
  ...
# Subtest: recap apply accepts only a verified held candidate lock, never a matching directory argument
ok 149 - recap apply accepts only a verified held candidate lock, never a matching directory argument # SKIP
  ---
  duration_ms: 0.227792
  type: 'test'
  ...
# Subtest: recap cleanup releases candidate and disconnects even when one asset lock release fails
ok 150 - recap cleanup releases candidate and disconnects even when one asset lock release fails
  ---
  duration_ms: 77.846167
  type: 'test'
  ...
# Subtest: receipt output failure leaves the durable import state to the armed release validator
ok 151 - receipt output failure leaves the durable import state to the armed release validator
  ---
  duration_ms: 0.266958
  type: 'test'
  ...
# Subtest: fixed ingress rejects an extra file or symlink before accepting any candidate
ok 152 - fixed ingress rejects an extra file or symlink before accepting any candidate
  ---
  duration_ms: 1.693917
  type: 'test'
  ...
# Subtest: runtime discovery and rebind retain split source identity for all four offline candidates
ok 153 - runtime discovery and rebind retain split source identity for all four offline candidates # SKIP
  ---
  duration_ms: 0.033542
  type: 'test'
  ...
# Subtest: four sidecars become visible only with one exact commit marker and never partially replace an existing candidate
ok 154 - four sidecars become visible only with one exact commit marker and never partially replace an existing candidate # SKIP
  ---
  duration_ms: 0.015708
  type: 'test'
  ...
# Subtest: a visible recap marker with a missing sidecar fails closed before it can create a mixed replay receipt
ok 155 - a visible recap marker with a missing sidecar fails closed before it can create a mixed replay receipt # SKIP
  ---
  duration_ms: 0.013708
  type: 'test'
  ...
# Subtest: already-applied replay clears only its exact interrupted recovery before the next replay
ok 156 - already-applied replay clears only its exact interrupted recovery before the next replay # SKIP
  ---
  duration_ms: 0.011708
  type: 'test'
  ...
# Subtest: receipt or commit failure restores all new sidecars and leaves no visibility marker
ok 157 - receipt or commit failure restores all new sidecars and leaves no visibility marker # SKIP
  ---
  duration_ms: 0.011042
  type: 'test'
  ...
# Subtest: receipt write outcomes fail closed before any candidate sidecar write
ok 158 - receipt write outcomes fail closed before any candidate sidecar write # SKIP
  ---
  duration_ms: 0.01125
  type: 'test'
  ...
# Subtest: CJS reclaims receipt-created assets when arming the first recap recovery record fails
ok 159 - CJS reclaims receipt-created assets when arming the first recap recovery record fails # SKIP
  ---
  duration_ms: 0.010375
  type: 'test'
  ...
# Subtest: marker write failure preserves the same receipt and recovery record when sidecar restoration also fails
ok 160 - marker write failure preserves the same receipt and recovery record when sidecar restoration also fails # SKIP
  ---
  duration_ms: 0.011625
  type: 'test'
  ...
# Subtest: candidate post-link failures preserve the same receipt and recovery record for first and partial writes
ok 161 - candidate post-link failures preserve the same receipt and recovery record for first and partial writes # SKIP
  ---
  duration_ms: 0.00975
  type: 'test'
  ...
# Subtest: source asset cleanup removes only immutable objects created by this run
ok 162 - source asset cleanup removes only immutable objects created by this run
  ---
  duration_ms: 47.416583
  type: 'test'
  ...
# Subtest: import-time cleanup keeps an immutable object that a triangle sidecar already references
ok 163 - import-time cleanup keeps an immutable object that a triangle sidecar already references
  ---
  duration_ms: 103.626209
  type: 'test'
  ...
# Subtest: deployment compensation resumes the same receipt after an interrupted immutable lock owner, then restores only this receipt and its new immutable assets
ok 164 - deployment compensation resumes the same receipt after an interrupted immutable lock owner, then restores only this receipt and its new immutable assets # SKIP
  ---
  duration_ms: 0.093083
  type: 'test'
  ...
# Subtest: deployment compensation resumes the same receipt after marker removal when candidate restore or immutable cleanup fails
ok 165 - deployment compensation resumes the same receipt after marker removal when candidate restore or immutable cleanup fails # SKIP
  ---
  duration_ms: 0.030917
  type: 'test'
  ...
# Subtest: deployment compensation restores a durable recap after post-commit teardown fails
ok 166 - deployment compensation restores a durable recap after post-commit teardown fails # SKIP
  ---
  duration_ms: 0.027958
  type: 'test'
  ...
# Subtest: recap rollback treats a completed shared-PDF and removed-manifest cleanup as idempotent
ok 167 - recap rollback treats a completed shared-PDF and removed-manifest cleanup as idempotent # SKIP
  ---
  duration_ms: 0.024125
  type: 'test'
  ...
# Subtest: recap compensation resumes the same receipt after a pending asset becomes triangle-shared during interrupted cleanup
ok 168 - recap compensation resumes the same receipt after a pending asset becomes triangle-shared during interrupted cleanup # SKIP
  ---
  duration_ms: 0.026042
  type: 'test'
  ...
# Subtest: shared asset cleanup fails closed for a malformed candidate sidecar or unsafe candidate root
ok 169 - shared asset cleanup fails closed for a malformed candidate sidecar or unsafe candidate root
  ---
  duration_ms: 6.648333
  type: 'test'
  ...
# Subtest: domestic release arms recap compensation before import and requires durable recovery artifacts
ok 170 - domestic release arms recap compensation before import and requires durable recovery artifacts
  ---
  duration_ms: 2.594708
  type: 'test'
  ...
# Subtest: domestic release removes either review marker when install copies it then fails
ok 171 - domestic release removes either review marker when install copies it then fails
  ---
  duration_ms: 42.44825
  type: 'test'
  ...
# Subtest: domestic release fails closed when either fixed Grade 7 math review ingress is absent
ok 172 - domestic release fails closed when either fixed Grade 7 math review ingress is absent
  ---
  duration_ms: 48.860458
  type: 'test'
  ...
# Subtest: triangle package contract preserves five pending themes and rejects altered identities
ok 173 - triangle package contract preserves five pending themes and rejects altered identities
  ---
  duration_ms: 2.820125
  type: 'test'
  ...
# Subtest: triangle receipt output failure cannot turn a durable import into an unarmed error
ok 174 - triangle receipt output failure cannot turn a durable import into an unarmed error
  ---
  duration_ms: 0.092167
  type: 'test'
  ...
# Subtest: fixed ingress rejects a symlink or any path outside the exact three-file package
ok 175 - fixed ingress rejects a symlink or any path outside the exact three-file package
  ---
  duration_ms: 5.684916
  type: 'test'
  ...
# Subtest: triangle cleanup still disconnects when a fixed asset lock cannot be released
ok 176 - triangle cleanup still disconnects when a fixed asset lock cannot be released
  ---
  duration_ms: 56.932541
  type: 'test'
  ...
# Subtest: runtime rebinding accepts a split PDF / active binding / manifest-current source
ok 177 - runtime rebinding accepts a split PDF / active binding / manifest-current source
  ---
  duration_ms: 1.092084
  type: 'test'
  ...
# Subtest: registered PDF mode alone requires one current-ready binding/content version
ok 178 - registered PDF mode alone requires one current-ready binding/content version
  ---
  duration_ms: 0.303166
  type: 'test'
  ...
# Subtest: target discovery uses the runtime course, active binding and current-ready source only
ok 179 - target discovery uses the runtime course, active binding and current-ready source only
  ---
  duration_ms: 0.559958
  type: 'test'
  ...
# Subtest: immutable ingress staging verifies bytes and clears its temporary staging files
ok 180 - immutable ingress staging verifies bytes and clears its temporary staging files
  ---
  duration_ms: 23.296167
  type: 'test'
  ...
# Subtest: candidate envelope writes atomically, fails closed for an existing sidecar without this receipt, and rolls back only its own receipt
ok 181 - candidate envelope writes atomically, fails closed for an existing sidecar without this receipt, and rolls back only its own receipt
  ---
  duration_ms: 197.805334
  type: 'test'
  ...
# Subtest: receipt write failure leaves no visible sidecar or recovery record
ok 182 - receipt write failure leaves no visible sidecar or recovery record
  ---
  duration_ms: 31.658958
  type: 'test'
  ...
# Subtest: outer immutable compensation gate retains assets for a receipt-bound recovery
ok 183 - outer immutable compensation gate retains assets for a receipt-bound recovery
  ---
  duration_ms: 0.181917
  type: 'test'
  ...
# Subtest: CJS reclaims receipt-created assets when arming the triangle recovery record fails
ok 184 - CJS reclaims receipt-created assets when arming the triangle recovery record fails # SKIP
  ---
  duration_ms: 0.027125
  type: 'test'
  ...
# Subtest: receipt deletion failure retains both immutable assets for same-receipt recovery
ok 185 - receipt deletion failure retains both immutable assets for same-receipt recovery # SKIP
  ---
  duration_ms: 0.021167
  type: 'test'
  ...
# Subtest: CJS creates receipt-bound recovery when a receipt is linked before its recovery record
ok 186 - CJS creates receipt-bound recovery when a receipt is linked before its recovery record # SKIP
  ---
  duration_ms: 0.014083
  type: 'test'
  ...
# Subtest: CJS rollback resumes a write-ahead receipt if a crash happens after recovery is armed but before the sidecar is visible
ok 187 - CJS rollback resumes a write-ahead receipt if a crash happens after recovery is armed but before the sidecar is visible # SKIP
  ---
  duration_ms: 0.016417
  type: 'test'
  ...
# Subtest: CJS rollback resumes the same write-ahead receipt after the sidecar becomes visible before the importer observes failure
ok 188 - CJS rollback resumes the same write-ahead receipt after the sidecar becomes visible before the importer observes failure # SKIP
  ---
  duration_ms: 0.011834
  type: 'test'
  ...
# Subtest: fresh envelope rollback removes only the candidate written by its backup
ok 189 - fresh envelope rollback removes only the candidate written by its backup # SKIP
  ---
  duration_ms: 0.012583
  type: 'test'
  ...
# Subtest: release rollback restores only the exact applied sidecar and refuses divergent or symlink input
ok 190 - release rollback restores only the exact applied sidecar and refuses divergent or symlink input # SKIP
  ---
  duration_ms: 0.011917
  type: 'test'
  ...
# Subtest: triangle rollback treats a completed shared-PDF and removed-manifest cleanup as idempotent
ok 191 - triangle rollback treats a completed shared-PDF and removed-manifest cleanup as idempotent # SKIP
  ---
  duration_ms: 0.010833
  type: 'test'
  ...
# Subtest: release rollback resumes immutable cleanup after its sidecar has already been restored
ok 192 - release rollback resumes immutable cleanup after its sidecar has already been restored # SKIP
  ---
  duration_ms: 0.011792
  type: 'test'
  ...
# Subtest: triangle rollback resumes the same receipt when a pending asset becomes shared during interrupted cleanup
ok 193 - triangle rollback resumes the same receipt when a pending asset becomes shared during interrupted cleanup # SKIP
  ---
  duration_ms: 0.011875
  type: 'test'
  ...
# Subtest: domestic release calls only the fixed three-file triangle ingress and preserves its receipt
ok 194 - domestic release calls only the fixed three-file triangle ingress and preserves its receipt
  ---
  duration_ms: 1.663625
  type: 'test'
  ...
# Subtest: 知识库审计按当前目标模型和维度计算可用向量
ok 195 - 知识库审计按当前目标模型和维度计算可用向量
  ---
  duration_ms: 0.809375
  type: 'test'
  ...
# Subtest: document delete preserves files if DB fails (batch=false, fails=false)
ok 196 - document delete preserves files if DB fails (batch=false, fails=false)
  ---
  duration_ms: 0.875291
  type: 'test'
  ...
# Subtest: document delete preserves files if DB fails (batch=false, fails=true)
ok 197 - document delete preserves files if DB fails (batch=false, fails=true)
  ---
  duration_ms: 0.558625
  type: 'test'
  ...
# Subtest: document delete preserves files if DB fails (batch=true, fails=false)
ok 198 - document delete preserves files if DB fails (batch=true, fails=false)
  ---
  duration_ms: 0.325084
  type: 'test'
  ...
# Subtest: document delete preserves files if DB fails (batch=true, fails=true)
ok 199 - document delete preserves files if DB fails (batch=true, fails=true)
  ---
  duration_ms: 0.324083
  type: 'test'
  ...
# Subtest: a completed request is returned as an idempotent receipt without starting OCR again
ok 200 - a completed request is returned as an idempotent receipt without starting OCR again
  ---
  duration_ms: 0.941583
  type: 'test'
  ...
# Subtest: a duplicate source receives an auditable deduplicated receipt instead of a second source run
ok 201 - a duplicate source receives an auditable deduplicated receipt instead of a second source run
  ---
  duration_ms: 0.432958
  type: 'test'
  ...
# Subtest: a failed request is reset to pending so the same source can be retried
ok 202 - a failed request is reset to pending so the same source can be retried
  ---
  duration_ms: 0.190166
  type: 'test'
  ...
# Subtest: same-request unique race returns winning receipt (deduplicated=false)
ok 203 - same-request unique race returns winning receipt (deduplicated=false)
  ---
  duration_ms: 0.221125
  type: 'test'
  ...
# Subtest: same-request unique race returns winning receipt (deduplicated=true)
ok 204 - same-request unique race returns winning receipt (deduplicated=true)
  ---
  duration_ms: 0.194292
  type: 'test'
  ...
# Subtest: late retry cannot reset a job already claimed by a worker
ok 205 - late retry cannot reset a job already claimed by a worker
  ---
  duration_ms: 0.100917
  type: 'test'
  ...
# Subtest: automatic processing checks final vector completeness once and reuses complete vectors
ok 206 - automatic processing checks final vector completeness once and reuses complete vectors
  ---
  duration_ms: 0.229291
  type: 'test'
  ...
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=2
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=7 documentId=3 score=2.0000
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=4
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35054  - 10/28/2026, 11:52:33 PM    WARN [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_fallback=true
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=4
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35054  - 10/28/2026, 11:52:33 PM    WARN [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_fallback=true
# [Nest] 35054  - 10/28/2026, 11:52:33 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=blocks docId=3 chapters=2
# Subtest: versioned result citations resolve the immutable version artifact, even when legacy IDs collide
ok 207 - versioned result citations resolve the immutable version artifact, even when legacy IDs collide
  ---
  duration_ms: 1.537125
  type: 'test'
  ...
# Subtest: semantic readiness accepts a knowledge base backed only by current version vectors
ok 208 - semantic readiness accepts a knowledge base backed only by current version vectors
  ---
  duration_ms: 0.67825
  type: 'test'
  ...
# Subtest: one conversation keeps background and retrieval on the version selected at its start
ok 209 - one conversation keeps background and retrieval on the version selected at its start
  ---
  duration_ms: 4.190625
  type: 'test'
  ...
# Subtest: a document published after a round snapshot cannot enter context retrieval or directory fallback until the next round
ok 210 - a document published after a round snapshot cannot enter context retrieval or directory fallback until the next round
  ---
  duration_ms: 1.778583
  type: 'test'
  ...
# Subtest: version chunk queries push the selected version ID into PostgreSQL
ok 211 - version chunk queries push the selected version ID into PostgreSQL
  ---
  duration_ms: 0.109666
  type: 'test'
  ...
# Subtest: directory fallback reads and cites only the selected immutable version
ok 212 - directory fallback reads and cites only the selected immutable version
  ---
  duration_ms: 0.517834
  type: 'test'
  ...
# Subtest: a selected version with no structured directory never falls back to legacy blocks
ok 213 - a selected version with no structured directory never falls back to legacy blocks
  ---
  duration_ms: 0.263625
  type: 'test'
  ...
# Subtest: snapshot readiness keeps the selected vectors and requires the active embedding generation model
ok 214 - snapshot readiness keeps the selected vectors and requires the active embedding generation model
  ---
  duration_ms: 0.150917
  type: 'test'
  ...
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=12
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=23
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=24
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=7 outline_chars=320
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=158
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=72
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-2 page=12 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=26
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=5 outline_chars=286
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-3 page=14 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=110
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=457 section=2-1 page=31 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=393 section=2-E1 page=70 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=93
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=408 section=1-1 page=7 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=85
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=434 section=4-1 page=77 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=0 questionChars=94
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=437 section=4-3 page=129 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=88
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=458 section=8-3 page=69 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=439 section=1-1 page=7 bodyChunks=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=63
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=4 matched=3
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="梅岭三章" scopedResults=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=48202 documentId=479 score=12.0000
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=48201 documentId=479 score=8.0000
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=7 total_sections=6 outline_chars=465
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=2 outline_chars=348
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=258
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=42
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=12 total_sections=8 outline_chars=555
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=190
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=26
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=145
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=9
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=7 outline_chars=251
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 35084  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# Subtest: 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
ok 215 - 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
  ---
  duration_ms: 5.551459
  type: 'test'
  ...
# Subtest: 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
ok 216 - 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
  ---
  duration_ms: 0.564542
  type: 'test'
  ...
# Subtest: 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
ok 217 - 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
  ---
  duration_ms: 0.283833
  type: 'test'
  ...
# Subtest: 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
ok 218 - 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
  ---
  duration_ms: 0.660583
  type: 'test'
  ...
# Subtest: 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
ok 219 - 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
  ---
  duration_ms: 1.034292
  type: 'test'
  ...
# Subtest: 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
ok 220 - 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
  ---
  duration_ms: 0.690542
  type: 'test'
  ...
# Subtest: 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
ok 221 - 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
  ---
  duration_ms: 0.256458
  type: 'test'
  ...
# Subtest: 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
ok 222 - 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
  ---
  duration_ms: 0.32775
  type: 'test'
  ...
# Subtest: 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
ok 223 - 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
  ---
  duration_ms: 0.639417
  type: 'test'
  ...
# Subtest: 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
ok 224 - 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
  ---
  duration_ms: 0.463875
  type: 'test'
  ...
# Subtest: 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
ok 225 - 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
  ---
  duration_ms: 0.254916
  type: 'test'
  ...
# Subtest: 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
ok 226 - 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
  ---
  duration_ms: 0.208084
  type: 'test'
  ...
# Subtest: OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
ok 227 - OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
  ---
  duration_ms: 0.161625
  type: 'test'
  ...
# Subtest: 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
ok 228 - 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
  ---
  duration_ms: 0.788
  type: 'test'
  ...
# Subtest: 章节目录问题不依赖语义索引，正文问题仍需要索引
ok 229 - 章节目录问题不依赖语义索引，正文问题仍需要索引
  ---
  duration_ms: 0.069542
  type: 'test'
  ...
# Subtest: 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
ok 230 - 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
  ---
  duration_ms: 0.182417
  type: 'test'
  ...
# Subtest: 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
ok 231 - 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
  ---
  duration_ms: 0.293416
  type: 'test'
  ...
# Subtest: 小学数学裸序号根节点计为正式单元，补充栏目不误计
ok 232 - 小学数学裸序号根节点计为正式单元，补充栏目不误计
  ---
  duration_ms: 0.190417
  type: 'test'
  ...
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
ok 233 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 0.268167
  type: 'test'
  ...
# Subtest: 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
ok 234 - 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
  ---
  duration_ms: 0.83725
  type: 'test'
  ...
# Subtest: 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
ok 235 - 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
  ---
  duration_ms: 0.395958
  type: 'test'
  ...
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=65
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=477 score=80.0000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=69
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=BRIDGING-1 scopedResults=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=453 score=616.0000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=44
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=1 scopedResults=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=395 score=80.0000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=221
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=237
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=3
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=382 score=7.0000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=31
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=201
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=235
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=56
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=0 outline_chars=203
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=17
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=166
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=188
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=191
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=54
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=48
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=228
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=450 section=8-2 page=115 bodyChunks=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=57
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=5-2 scopedResults=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=49484 documentId=441 score=1096.0000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=78
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 四年级下册数学青岛版
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=111
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第十章 青藏地区 / 第二节 “中华水塔" scopedResults=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=458 score=592.0000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第四单元 / 第一章 生物与环境 / 生态系统" scopedResults=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=45413 documentId=460 score=442.0000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=248
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=16
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] exact_outline_match=false; fallback=refusal
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=19
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=2 score=0.5000
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 35087  - 10/28/2026, 11:52:35 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=100000.5000
# Subtest: 列出某章目录时，编号示例不能误路由为单节定位
ok 236 - 列出某章目录时，编号示例不能误路由为单节定位
  ---
  duration_ms: 1.478875
  type: 'test'
  ...
# Subtest: 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
ok 237 - 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
  ---
  duration_ms: 0.092333
  type: 'test'
  ...
# Subtest: 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
ok 238 - 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
  ---
  duration_ms: 0.091333
  type: 'test'
  ...
# Subtest: 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
ok 239 - 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
  ---
  duration_ms: 0.069208
  type: 'test'
  ...
# Subtest: 英文教材不存在的 UNIT 必须返回确定性拒答
ok 240 - 英文教材不存在的 UNIT 必须返回确定性拒答
  ---
  duration_ms: 0.217042
  type: 'test'
  ...
# Subtest: ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
ok 241 - ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
  ---
  duration_ms: 0.059625
  type: 'test'
  ...
# Subtest: 含 PDF 物理起始页的父子节点定位走确定性章节定位
ok 242 - 含 PDF 物理起始页的父子节点定位走确定性章节定位
  ---
  duration_ms: 0.092833
  type: 'test'
  ...
# Subtest: 教材文件名中的中点变体必须命中同一本教材，不能误拒答
ok 243 - 教材文件名中的中点变体必须命中同一本教材，不能误拒答
  ---
  duration_ms: 0.384666
  type: 'test'
  ...
# Subtest: 语义检索移除文件名和溯源格式要求，但保留中文知识问题
ok 244 - 语义检索移除文件名和溯源格式要求，但保留中文知识问题
  ---
  duration_ms: 0.324
  type: 'test'
  ...
# Subtest: 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
ok 245 - 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
  ---
  duration_ms: 2.679
  type: 'test'
  ...
# Subtest: BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
ok 246 - BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
  ---
  duration_ms: 0.992708
  type: 'test'
  ...
# Subtest: 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
ok 247 - 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
  ---
  duration_ms: 0.592291
  type: 'test'
  ...
# Subtest: 目录展示同时保留统一章节码与活动单元原始任务层级
ok 248 - 目录展示同时保留统一章节码与活动单元原始任务层级
  ---
  duration_ms: 0.901667
  type: 'test'
  ...
# Subtest: 完整目录会分别统计普通小节、主题学习项和附录
ok 249 - 完整目录会分别统计普通小节、主题学习项和附录
  ---
  duration_ms: 0.271084
  type: 'test'
  ...
# Subtest: an internal chapter scope filters candidates before semantic ranking
ok 250 - an internal chapter scope filters candidates before semantic ranking
  ---
  duration_ms: 0.2535
  type: 'test'
  ...
# Subtest: 章节范围问题直接返回正式教材目录，不进入普通语义检索
ok 251 - 章节范围问题直接返回正式教材目录，不进入普通语义检索
  ---
  duration_ms: 1.039791
  type: 'test'
  ...
# Subtest: 同一教材的多个附录按标题分别展示，不被相同 label 去重
ok 252 - 同一教材的多个附录按标题分别展示，不被相同 label 去重
  ---
  duration_ms: 0.830375
  type: 'test'
  ...
# Subtest: 询问末章之后的附录名称和页码时走确定性目录检索
ok 253 - 询问末章之后的附录名称和页码时走确定性目录检索
  ---
  duration_ms: 0.345958
  type: 'test'
  ...
# Subtest: 下册目录问题只读取下册教材，不混入上册
ok 254 - 下册目录问题只读取下册教材，不混入上册
  ---
  duration_ms: 0.1755
  type: 'test'
  ...
# Subtest: 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
ok 255 - 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
  ---
  duration_ms: 0.2815
  type: 'test'
  ...
# Subtest: 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
ok 256 - 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
  ---
  duration_ms: 0.337625
  type: 'test'
  ...
# Subtest: 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
ok 257 - 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
  ---
  duration_ms: 0.228042
  type: 'test'
  ...
# Subtest: 点名小节并询问 8-几时使用目录精确定位，不调用向量
ok 258 - 点名小节并询问 8-几时使用目录精确定位，不调用向量
  ---
  duration_ms: 0.434542
  type: 'test'
  ...
# Subtest: 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
ok 259 - 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
  ---
  duration_ms: 0.08575
  type: 'test'
  ...
# Subtest: 章节正文中的“多少”不得误判为询问小节数量
ok 260 - 章节正文中的“多少”不得误判为询问小节数量
  ---
  duration_ms: 0.034417
  type: 'test'
  ...
# Subtest: 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
ok 261 - 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
  ---
  duration_ms: 0.394458
  type: 'test'
  ...
# Subtest: 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
ok 262 - 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
  ---
  duration_ms: 0.144625
  type: 'test'
  ...
# Subtest: 点名章内小节的正文问题不得被按章兜底覆盖
ok 263 - 点名章内小节的正文问题不得被按章兜底覆盖
  ---
  duration_ms: 0.724458
  type: 'test'
  ...
# Subtest: 单元与章组合层级中的正文问题不得误判为章节不存在
ok 264 - 单元与章组合层级中的正文问题不得误判为章节不存在
  ---
  duration_ms: 0.296959
  type: 'test'
  ...
# Subtest: 组合层级中的单章目录请求返回对应目录，不回退正文检索
ok 265 - 组合层级中的单章目录请求返回对应目录，不回退正文检索
  ---
  duration_ms: 0.183875
  type: 'test'
  ...
# Subtest: 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
ok 266 - 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
  ---
  duration_ms: 0.0385
  type: 'test'
  ...
# Subtest: 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
ok 267 - 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
  ---
  duration_ms: 0.148625
  type: 'test'
  ...
# Subtest: 明确询问教材原文时优先从正式教材 PDF 检索
ok 268 - 明确询问教材原文时优先从正式教材 PDF 检索
  ---
  duration_ms: 0.200709
  type: 'test'
  ...
# Subtest: 多个关键概念共同命中优先于通用词重复出现
ok 269 - 多个关键概念共同命中优先于通用词重复出现
  ---
  duration_ms: 0.115666
  type: 'test'
  ...
# Subtest: an explicitly approved textbook catalog creates a lesson-scoped knowledge point and records its source scope in audit
ok 270 - an explicitly approved textbook catalog creates a lesson-scoped knowledge point and records its source scope in audit
  ---
  duration_ms: 0.894833
  type: 'test'
  ...
# Subtest: a catalog entry whose source section is not the active lesson binding is rejected before it can create a knowledge point
ok 271 - a catalog entry whose source section is not the active lesson binding is rejected before it can create a knowledge point
  ---
  duration_ms: 0.204292
  type: 'test'
  ...
# Subtest: the reviewed catalog apply script remains default-off and requires an explicit operator approval reference
ok 272 - the reviewed catalog apply script remains default-off and requires an explicit operator approval reference
  ---
  duration_ms: 0.111209
  type: 'test'
  ...
# Subtest: 离线预检只生成 6 本白名单教材的完整目录同步计划
ok 273 - 离线预检只生成 6 本白名单教材的完整目录同步计划
  ---
  duration_ms: 1.952625
  type: 'test'
  ...
# Subtest: 离线预检拒绝缺失白名单教材或审批哈希不一致
ok 274 - 离线预检拒绝缺失白名单教材或审批哈希不一致
  ---
  duration_ms: 0.490125
  type: 'test'
  ...
# Subtest: 完整目录同步不依赖旧 chunk 的错误页码绑定
ok 275 - 完整目录同步不依赖旧 chunk 的错误页码绑定
  ---
  duration_ms: 0.184625
  type: 'test'
  ...
# Subtest: dry-run 只做目标快照哈希复核，不备份、不开事务
ok 276 - dry-run 只做目标快照哈希复核，不备份、不开事务
  ---
  duration_ms: 0.976791
  type: 'test'
  ...
# Subtest: 显式 apply 在备份后用单事务替换，并复核写入后源哈希
ok 277 - 显式 apply 在备份后用单事务替换，并复核写入后源哈希
  ---
  duration_ms: 1.531584
  type: 'test'
  ...
# Subtest: apply 拒绝覆盖已有备份文件，且不开事务
ok 278 - apply 拒绝覆盖已有备份文件，且不开事务
  ---
  duration_ms: 0.760292
  type: 'test'
  ...
# Subtest: 执行入口不信任计划自报的 documentIds，拒绝夹带非白名单文档
ok 279 - 执行入口不信任计划自报的 documentIds，拒绝夹带非白名单文档
  ---
  duration_ms: 0.631084
  type: 'test'
  ...
# Subtest: 事务内写入后源哈希不一致时回滚，不留下半完成目录
ok 280 - 事务内写入后源哈希不一致时回滚，不留下半完成目录
  ---
  duration_ms: 0.918292
  type: 'test'
  ...
# Subtest: 固定白名单恰好由 6 本全替换、62 本元数据同步、22 本只验证组成
ok 281 - 固定白名单恰好由 6 本全替换、62 本元数据同步、22 本只验证组成
  ---
  duration_ms: 0.637833
  type: 'test'
  ...
# Subtest: payload 使用递归稳定序列化并拒绝任何篡改或越界教材
ok 282 - payload 使用递归稳定序列化并拒绝任何篡改或越界教材
  ---
  duration_ms: 10.295042
  type: 'test'
  ...
# Subtest: 目标分类拒绝元数据组的正文漂移和 verify-only 组的任意漂移
ok 283 - 目标分类拒绝元数据组的正文漂移和 verify-only 组的任意漂移
  ---
  duration_ms: 12.330083
  type: 'test'
  ...
# Subtest: apply 必须同时确认 payload hash、目标快照 hash 和 6 本全替换清单
ok 284 - apply 必须同时确认 payload hash、目标快照 hash 和 6 本全替换清单
  ---
  duration_ms: 0.411917
  type: 'test'
  ...
# Subtest: 真实执行入口的 dry-run 只读加载 90 本并给出目标快照 hash
ok 285 - 真实执行入口的 dry-run 只读加载 90 本并给出目标快照 hash
  ---
  duration_ms: 15.50525
  type: 'test'
  ...
# Subtest: doc439 的 7 条历史来源按页码迁移且只改 chunkId
ok 286 - doc439 的 7 条历史来源按页码迁移且只改 chunkId
  ---
  duration_ms: 0.438
  type: 'test'
  ...
# Subtest: 事务后断言失败时由数据库事务回滚
ok 287 - 事务后断言失败时由数据库事务回滚
  ---
  duration_ms: 0.160875
  type: 'test'
  ...
# Subtest: 备份文件禁止覆盖并写后复核 hash
ok 288 - 备份文件禁止覆盖并写后复核 hash
  ---
  duration_ms: 3.384209
  type: 'test'
  ...
# Subtest: publishes only the existing textbook outline as a student course
ok 289 - publishes only the existing textbook outline as a student course
  ---
  duration_ms: 1.24175
  type: 'test'
  ...
# Subtest: allows another mapped student grade to publish its accepted RAG source
ok 290 - allows another mapped student grade to publish its accepted RAG source
  ---
  duration_ms: 0.12425
  type: 'test'
  ...
# Subtest: publishes the exact staged source even when its accepted file uses a historical storage path
ok 291 - publishes the exact staged source even when its accepted file uses a historical storage path
  ---
  duration_ms: 0.222666
  type: 'test'
  ...
# Subtest: uses the selected source document when legacy imports contain duplicate hashes
ok 292 - uses the selected source document when legacy imports contain duplicate hashes
  ---
  duration_ms: 0.160625
  type: 'test'
  ...
# Subtest: rejects an empty directory instead of inventing a course
ok 293 - rejects an empty directory instead of inventing a course
  ---
  duration_ms: 0.152167
  type: 'test'
  ...
# Subtest: creates a clearly labelled knowledge-base entry when urgent publication allows an unstructured textbook
ok 294 - creates a clearly labelled knowledge-base entry when urgent publication allows an unstructured textbook
  ---
  duration_ms: 0.093125
  type: 'test'
  ...
# Subtest: falls back to 教材导学 rather than publishing a malformed directory
ok 295 - falls back to 教材导学 rather than publishing a malformed directory
  ---
  duration_ms: 0.077625
  type: 'test'
  ...
# Subtest: keeps the staged textbook on the published KB and moves only older files to history
ok 296 - keeps the staged textbook on the published KB and moves only older files to history
  ---
  duration_ms: 0.912292
  type: 'test'
  ...
# Subtest: rejects ambiguous staged source sets before moving any file
ok 297 - rejects ambiguous staged source sets before moving any file
  ---
  duration_ms: 0.207583
  type: 'test'
  ...
# Subtest: catalog preserves source class and explicit textbook metadata
ok 298 - catalog preserves source class and explicit textbook metadata
  ---
  duration_ms: 6.883417
  type: 'test'
  ...
# Subtest: catalog removes OCR suffix from the display name without losing the source file name
ok 299 - catalog removes OCR suffix from the display name without losing the source file name
  ---
  duration_ms: 0.087875
  type: 'test'
  ...
# Subtest: catalog maps the combined high-school folder to 高中 without guessing a concrete grade
ok 300 - catalog maps the combined high-school folder to 高中 without guessing a concrete grade
  ---
  duration_ms: 0.097875
  type: 'test'
  ...
# Subtest: catalog gives high-school compulsory course cards their explicit volume names
ok 301 - catalog gives high-school compulsory course cards their explicit volume names
  ---
  duration_ms: 0.054542
  type: 'test'
  ...
# Subtest: catalog keeps 生物学 source titles under the 生物 student subject
ok 302 - catalog keeps 生物学 source titles under the 生物 student subject
  ---
  duration_ms: 0.096834
  type: 'test'
  ...
# Subtest: structured textbook package requires each source block page reference to match its physical page
ok 303 - structured textbook package requires each source block page reference to match its physical page
  ---
  duration_ms: 10.36175
  type: 'test'
  ...
# Subtest: structured textbook package derives the four ordered lesson modules from source roles and question cards
ok 304 - structured textbook package derives the four ordered lesson modules from source roles and question cards
  ---
  duration_ms: 3.760875
  type: 'test'
  ...
# Subtest: structured textbook package rejects source block text that is not on its declared page
ok 305 - structured textbook package rejects source block text that is not on its declared page
  ---
  duration_ms: 2.078791
  type: 'test'
  ...
# Subtest: structured textbook package requires a source block to be split at physical-page boundaries
ok 306 - structured textbook package requires a source block to be split at physical-page boundaries
  ---
  duration_ms: 2.007208
  type: 'test'
  ...
# Subtest: structured textbook package rejects a block outside its lesson page set or omitted from that lesson block set
ok 307 - structured textbook package rejects a block outside its lesson page set or omitted from that lesson block set
  ---
  duration_ms: 3.319458
  type: 'test'
  ...
# Subtest: structured textbook package keeps source-block figure references and rejects inconsistent question bindings
ok 308 - structured textbook package keeps source-block figure references and rejects inconsistent question bindings
  ---
  duration_ms: 3.956375
  type: 'test'
  ...
# Subtest: structured textbook package requires a reviewed directory and an explicitly named figure for a question
ok 309 - structured textbook package requires a reviewed directory and an explicitly named figure for a question
  ---
  duration_ms: 4.821708
  type: 'test'
  ...
# Subtest: structured textbook package rejects question text that cannot be read on its declared source page
ok 310 - structured textbook package rejects question text that cannot be read on its declared source page
  ---
  duration_ms: 2.676083
  type: 'test'
  ...
# Subtest: structured textbook package rejects unnecessary source pages on a question
ok 311 - structured textbook package rejects unnecessary source pages on a question
  ---
  duration_ms: 2.963208
  type: 'test'
  ...
# Subtest: structured textbook package rejects question text that is not in its bound source blocks
ok 312 - structured textbook package rejects question text that is not in its bound source blocks
  ---
  duration_ms: 2.108667
  type: 'test'
  ...
# Subtest: source questions retain their original lesson module when no knowledge-point relation is proven
ok 313 - source questions retain their original lesson module when no knowledge-point relation is proven
  ---
  duration_ms: 6.944792
  type: 'test'
  ...
# Subtest: source questions reject a cross-lesson block or a source-checked point without a shared source block
ok 314 - source questions reject a cross-lesson block or a source-checked point without a shared source block
  ---
  duration_ms: 5.333583
  type: 'test'
  ...
# Subtest: structured textbook package rejects a source block that links a figure from another physical page
ok 315 - structured textbook package rejects a source block that links a figure from another physical page
  ---
  duration_ms: 1.493958
  type: 'test'
  ...
# Subtest: structured textbook package anchors chapter and lesson metadata to the reviewed outline
ok 316 - structured textbook package anchors chapter and lesson metadata to the reviewed outline
  ---
  duration_ms: 3.732458
  type: 'test'
  ...
# Subtest: knowledge-point candidates keep an exact textbook excerpt and stay out of retrieval until semantic mapping is reviewed
ok 317 - knowledge-point candidates keep an exact textbook excerpt and stay out of retrieval until semantic mapping is reviewed
  ---
  duration_ms: 2.827125
  type: 'test'
  ...
# Subtest: source-grounded AI knowledge points are retrievable and mark their source blocks
ok 318 - source-grounded AI knowledge points are retrievable and mark their source blocks
  ---
  duration_ms: 5.513458
  type: 'test'
  ...
# Subtest: knowledge-point figures must be anchored in the point source blocks
ok 319 - knowledge-point figures must be anchored in the point source blocks
  ---
  duration_ms: 4.379417
  type: 'test'
  ...
# Subtest: native v3 preserves cross-lesson points, unnumbered figures, nested parts, source solutions and Unicode spans
ok 320 - native v3 preserves cross-lesson points, unnumbered figures, nested parts, source solutions and Unicode spans
  ---
  duration_ms: 7.074083
  type: 'test'
  ...
# Subtest: native v3 uses the original body when structured fragments lose fill-in spaces
ok 321 - native v3 uses the original body when structured fragments lose fill-in spaces
  ---
  duration_ms: 5.0985
  type: 'test'
  ...
# Subtest: native v3 reconstructs definition and original solution spaces from source spans
ok 322 - native v3 reconstructs definition and original solution spaces from source spans
  ---
  duration_ms: 2.022333
  type: 'test'
  ...
# Subtest: native v3 rejects forged source text and wrong point ownership
ok 323 - native v3 rejects forged source text and wrong point ownership
  ---
  duration_ms: 6.270458
  type: 'test'
  ...
# Subtest: native v3 rejects corrupted or external images and missing ownership
ok 324 - native v3 rejects corrupted or external images and missing ownership
  ---
  duration_ms: 4.049708
  type: 'test'
  ...
# Subtest: native v3 rejects missing reverse question, solution and article figure ownership
ok 325 - native v3 rejects missing reverse question, solution and article figure ownership
  ---
  duration_ms: 5.725792
  type: 'test'
  ...
# Subtest: native v3 rejects a question span that includes its hidden original solution
ok 326 - native v3 rejects a question span that includes its hidden original solution
  ---
  duration_ms: 2.181208
  type: 'test'
  ...
# Subtest: native v3 rejects circular context, scoring and fabricated approval
ok 327 - native v3 rejects circular context, scoring and fabricated approval
  ---
  duration_ms: 6.184125
  type: 'test'
  ...
# Subtest: native v3 rejects incomplete lesson inventories and a different source
ok 328 - native v3 rejects incomplete lesson inventories and a different source
  ---
  duration_ms: 3.394208
  type: 'test'
  ...
# Subtest: native v3 accepts whole-book payloads above 16 MiB while bounding book and card files separately
ok 329 - native v3 accepts whole-book payloads above 16 MiB while bounding book and card files separately
  ---
  duration_ms: 511.449708
  type: 'test'
  ...
# Subtest: verified import prepare accepts a whole-book v3 package through the real ingress size checks
ok 330 - verified import prepare accepts a whole-book v3 package through the real ingress size checks
  ---
  duration_ms: 155.372083
  type: 'test'
  ...
# {"event":"teacher_assignable_content_shadow_allowlist_loaded","count":0}
# Subtest: a new student sees every ready active textbook without a course binding
ok 331 - a new student sees every ready active textbook without a course binding
  ---
  duration_ms: 1.134
  type: 'test'
  ...
# Subtest: 正文验收目标排除目录后选出首中末三个不同切片
ok 332 - 正文验收目标排除目录后选出首中末三个不同切片
  ---
  duration_ms: 2.428792
  type: 'test'
  ...
# Subtest: 正文验收目标只选正式小节并排除前后置、附录、索引和出版信息
ok 333 - 正文验收目标只选正式小节并排除前后置、附录、索引和出版信息
  ---
  duration_ms: 0.690459
  type: 'test'
  ...
# Subtest: 每本补充计划包含首中末正文题和固定四轮连续对话
ok 334 - 每本补充计划包含首中末正文题和固定四轮连续对话
  ---
  duration_ms: 0.334875
  type: 'test'
  ...
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=2 chars=148 sourceFiles=["讲义.docx","【教材】数学七年级下册（新课标）.pdf"]
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=test
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=test latencyMs=0 responseLength=133
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=2 chars=148 sourceFiles=["讲义.docx","【教材】数学七年级下册（新课标）.pdf"]
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full systemChars=4044 contextChars=224 questionChars=48 historyMessages=0
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=2
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user"]
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=48
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [AI_CALL_START] modelId=1 provider=ollama modelCode=test
# [Nest] 35235  - 10/28/2026, 11:52:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=1 provider=ollama modelCode=test statusCode=200 latencyMs=0 responseLength=121
# Subtest: M7B-02 第二轮原始回答停在追问：真实原文没有重列题干时仍补齐正确解
ok 335 - M7B-02 第二轮原始回答停在追问：真实原文没有重列题干时仍补齐正确解
  ---
  duration_ms: 1.03575
  type: 'test'
  ...
# Subtest: M7B-02 第四轮停在消元中间式：真实原文没有重列题干时仍补齐正确解
ok 336 - M7B-02 第四轮停在消元中间式：真实原文没有重列题干时仍补齐正确解
  ---
  duration_ms: 0.1415
  type: 'test'
  ...
# Subtest: M7B-02 第五轮只有方法：真实原文没有重列题干时仍补齐正确解
ok 337 - M7B-02 第五轮只有方法：真实原文没有重列题干时仍补齐正确解
  ---
  duration_ms: 0.104916
  type: 'test'
  ...
# Subtest: M7B-02 第六轮错抽取：不将系数项和题目常数当成最终解
ok 338 - M7B-02 第六轮错抽取：不将系数项和题目常数当成最终解
  ---
  duration_ms: 0.078042
  type: 'test'
  ...
# Subtest: M7B-02 不将表达式或更长数值的前缀抽成满足方程的解
ok 339 - M7B-02 不将表达式或更长数值的前缀抽成满足方程的解
  ---
  duration_ms: 0.198209
  type: 'test'
  ...
# Subtest: M7B-02 已有正确完整回答不重复追加，没有来源不补写答案
ok 340 - M7B-02 已有正确完整回答不重复追加，没有来源不补写答案
  ---
  duration_ms: 0.137958
  type: 'test'
  ...
# Subtest: M7B-02 网关问答入口使用真实片段补齐，保留来源编号和教材页
ok 341 - M7B-02 网关问答入口使用真实片段补齐，保留来源编号和教材页
  ---
  duration_ms: 1.926125
  type: 'test'
  ...
# Subtest: 方程补齐不依赖固定答案，且对不支持或不唯一的方程组保持原回答
ok 342 - 方程补齐不依赖固定答案，且对不支持或不唯一的方程组保持原回答
  ---
  duration_ms: 0.098459
  type: 'test'
  ...
# Subtest: M7B-02 直连模型入口与网关入口执行同一补齐校验
ok 343 - M7B-02 直连模型入口与网关入口执行同一补齐校验
  ---
  duration_ms: 0.788417
  type: 'test'
  ...
# Subtest: top-level subquestions survive an inline reference to a preceding label
ok 344 - top-level subquestions survive an inline reference to a preceding label
  ---
  duration_ms: 0.750417
  type: 'test'
  ...
# Subtest: central symmetry definition stays separate from its thinking questions
ok 345 - central symmetry definition stays separate from its thinking questions
  ---
  duration_ms: 1.3215
  type: 'test'
  ...
# Subtest: 云端导入默认拒绝明文 HTTP，本机回环地址仍可用
ok 346 - 云端导入默认拒绝明文 HTTP，本机回环地址仍可用
  ---
  duration_ms: 0.744333
  type: 'test'
  ...
# Subtest: 导入审计必须确认当前模型和维度的向量已经就绪
ok 347 - 导入审计必须确认当前模型和维度的向量已经就绪
  ---
  duration_ms: 0.101625
  type: 'test'
  ...
# Subtest: 教材资源清单保留正式教材与唯一资料，并优先选择知识总结副本
ok 348 - 教材资源清单保留正式教材与唯一资料，并优先选择知识总结副本
  ---
  duration_ms: 4.54875
  type: 'test'
  ...
# Subtest: 向量索引只选择正式教材、解析版知识总结和解析版单元测试
ok 349 - 向量索引只选择正式教材、解析版知识总结和解析版单元测试
  ---
  duration_ms: 8.546166
  type: 'test'
  ...
# Subtest: grounded model candidates become a pending human-review manifest with server-attached textbook evidence
ok 350 - grounded model candidates become a pending human-review manifest with server-attached textbook evidence
  ---
  duration_ms: 1.248375
  type: 'test'
  ...
# Subtest: unavailable or unscoped textbook evidence cannot trigger model identification
ok 351 - unavailable or unscoped textbook evidence cannot trigger model identification
  ---
  duration_ms: 0.194167
  type: 'test'
  ...
# Subtest: a model candidate that claims a nonexistent source section is rejected instead of becoming review work
ok 352 - a model candidate that claims a nonexistent source section is rejected instead of becoming review work
  ---
  duration_ms: 0.109333
  type: 'test'
  ...
# Subtest: historical RAG topic placeholder is missing body and cannot be approved
ok 353 - historical RAG topic placeholder is missing body and cannot be approved
  ---
  duration_ms: 1.512333
  type: 'test'
  ...
# Subtest: legacy placeholder passes become needs_re_review in detail and list, while problem remains recordable
ok 354 - legacy placeholder passes become needs_re_review in detail and list, while problem remains recordable
  ---
  duration_ms: 1.030792
  type: 'test'
  ...
# Subtest: short real teaching text remains reviewable and a late placeholder replacement is rejected
ok 355 - short real teaching text remains reviewable and a late placeholder replacement is rejected
  ---
  duration_ms: 0.283584
  type: 'test'
  ...
# Subtest: pass records explicitly confirmed current source and an immutable transition
ok 356 - pass records explicitly confirmed current source and an immutable transition
  ---
  duration_ms: 0.188791
  type: 'test'
  ...
# Subtest: pass rejects missing text, binding, ambiguity, confirmation, wrong base and stale version
ok 357 - pass rejects missing text, binding, ambiguity, confirmation, wrong base and stale version
  ---
  duration_ms: 0.458083
  type: 'test'
  ...
# Subtest: problem needs a reason; stale revision and unauthorized actor cannot write
ok 358 - problem needs a reason; stale revision and unauthorized actor cannot write
  ---
  duration_ms: 0.176958
  type: 'test'
  ...
# Subtest: an authorized administrator still needs the document knowledge-base grant
ok 359 - an authorized administrator still needs the document knowledge-base grant
  ---
  duration_ms: 0.240125
  type: 'test'
  ...
# Subtest: a view-only knowledge-base grant needs course:edit before writing a course review
ok 360 - a view-only knowledge-base grant needs course:edit before writing a course review
  ---
  duration_ms: 0.146334
  type: 'test'
  ...
# Subtest: PDF verification runs outside read and write transactions; changed snapshots cannot pass
ok 361 - PDF verification runs outside read and write transactions; changed snapshots cannot pass
  ---
  duration_ms: 0.61575
  type: 'test'
  ...
# Subtest: stored pass becomes ineffective when text, binding or current ready version changes
ok 362 - stored pass becomes ineffective when text, binding or current ready version changes
  ---
  duration_ms: 0.772792
  type: 'test'
  ...
# Subtest: detail returns the complete body, a lesson-level candidate, and current review state
ok 363 - detail returns the complete body, a lesson-level candidate, and current review state
  ---
  duration_ms: 0.333417
  type: 'test'
  ...
# Subtest: a Grade 9 structure persisted on the active version reads the same immutable PDF without a manifest object
ok 364 - a Grade 9 structure persisted on the active version reads the same immutable PDF without a manifest object
  ---
  duration_ms: 15.655875
  type: 'test'
  ...
# Subtest: missing body and ambiguous lesson bindings cannot pass
ok 365 - missing body and ambiguous lesson bindings cannot pass
  ---
  duration_ms: 0.203667
  type: 'test'
  ...
# Subtest: each detail and file read rechecks the actor and selected knowledge base
ok 366 - each detail and file read rechecks the actor and selected knowledge base
  ---
  duration_ms: 0.417
  type: 'test'
  ...
# Subtest: list pages real course books with complete chapter tree and counts inside the accessible base
ok 367 - list pages real course books with complete chapter tree and counts inside the accessible base
  ---
  duration_ms: 0.580041
  type: 'test'
  ...
# Subtest: teacher reads only a granted textbook scope and cannot save a legacy knowledge-point review
ok 368 - teacher reads only a granted textbook scope and cannot save a legacy knowledge-point review
  ---
  duration_ms: 1.1105
  type: 'test'
  ...
# Subtest: textbook review access is pinned to the active role and its knowledge-base grant
ok 369 - textbook review access is pinned to the active role and its knowledge-base grant
  ---
  duration_ms: 0.988542
  type: 'test'
  ...
# Subtest: review source-file controller opens only the authorized immutable version source
ok 370 - review source-file controller opens only the authorized immutable version source
  ---
  duration_ms: 1.107833
  type: 'test'
  ...
# Subtest: review controller denies a teacher active role even when the account also has administrator membership
ok 371 - review controller denies a teacher active role even when the account also has administrator membership
  ---
  duration_ms: 0.098417
  type: 'test'
  ...
# Subtest: detail explains missing, stale, unrelated, unsectioned and unavailable sources
ok 372 - detail explains missing, stale, unrelated, unsectioned and unavailable sources
  ---
  duration_ms: 0.250208
  type: 'test'
  ...
# Subtest: source file read requires the displayed version and rejects a stale version before storage access
ok 373 - source file read requires the displayed version and rejects a stale version before storage access
  ---
  duration_ms: 0.131375
  type: 'test'
  ...
# Subtest: pass and detail verify the actual immutable PDF object before trusting source metadata
ok 374 - pass and detail verify the actual immutable PDF object before trusting source metadata
  ---
  duration_ms: 0.247917
  type: 'test'
  ...
# Subtest: source and version database digests must both match the immutable object reference
ok 375 - source and version database digests must both match the immutable object reference
  ---
  duration_ms: 0.163625
  type: 'test'
  ...
# Subtest: real immutable storage accepts complete PDF bytes and rejects deleted or corrupted objects
ok 376 - real immutable storage accepts complete PDF bytes and rejects deleted or corrupted objects
  ---
  duration_ms: 8.434334
  type: 'test'
  ...
# Subtest: private structured candidates fail closed before detail returns them when either immutable original is missing, corrupt, or not a PDF
ok 377 - private structured candidates fail closed before detail returns them when either immutable original is missing, corrupt, or not a PDF
  ---
  duration_ms: 22.375208
  type: 'test'
  ...
# Subtest: existing textbook course appears with zero knowledge points
ok 378 - existing textbook course appears with zero knowledge points
  ---
  duration_ms: 0.27425
  type: 'test'
  ...
# Subtest: section knowledge points remain visible and use a proven ancestor lesson only
ok 379 - section knowledge points remain visible and use a proven ancestor lesson only
  ---
  duration_ms: 0.269625
  type: 'test'
  ...
# Subtest: Nest routes textbook review list before the generic course id route
ok 380 - Nest routes textbook review list before the generic course id route
  ---
  duration_ms: 104.135625
  type: 'test'
  ...
# Subtest: unbound teacher recaps require course permission, same course anchor and current source version
ok 381 - unbound teacher recaps require course permission, same course anchor and current source version
  ---
  duration_ms: 64.087583
  type: 'test'
  ...
# Subtest: grade-eight independent original nodes retain PDF identity and reject stale anchors or missing permission
ok 382 - grade-eight independent original nodes retain PDF identity and reject stale anchors or missing permission
  ---
  duration_ms: 4.952875
  type: 'test'
  ...
# Subtest: recap reader hides the whole package when a sidecar changes during its snapshot
ok 383 - recap reader hides the whole package when a sidecar changes during its snapshot
  ---
  duration_ms: 114.533208
  type: 'test'
  ...
# Subtest: recap reader hides the whole package when its commit marker changes during the snapshot
ok 384 - recap reader hides the whole package when its commit marker changes during the snapshot
  ---
  duration_ms: 4.052125
  type: 'test'
  ...
# Subtest: recap reader hides the whole package when a sidecar changes after its confirmed read
ok 385 - recap reader hides the whole package when a sidecar changes after its confirmed read
  ---
  duration_ms: 4.968875
  type: 'test'
  ...
# Subtest: recap reader hides the whole package when the importer lock begins after sidecar confirmation
ok 386 - recap reader hides the whole package when the importer lock begins after sidecar confirmation
  ---
  duration_ms: 5.214166
  type: 'test'
  ...
# Subtest: 完整且页码合法的教材目录通过上线前审计
ok 387 - 完整且页码合法的教材目录通过上线前审计
  ---
  duration_ms: 1.537167
  type: 'test'
  ...
# Subtest: 审计能一次检出缺 Unit、非法页码、噪声标题和缺小节
ok 388 - 审计能一次检出缺 Unit、非法页码、噪声标题和缺小节
  ---
  duration_ms: 0.608167
  type: 'test'
  ...
# Subtest: 中文空格 OCR 单元标签也能检出缺号
ok 389 - 中文空格 OCR 单元标签也能检出缺号
  ---
  duration_ms: 0.545583
  type: 'test'
  ...
# Subtest: 命令行对失败审计输出 JSON 并返回非零退出码
ok 390 - 命令行对失败审计输出 JSON 并返回非零退出码
  ---
  duration_ms: 26.609666
  type: 'test'
  ...
# Subtest: 审计能检出相同 hash 文档的目录结构不一致
ok 391 - 审计能检出相同 hash 文档的目录结构不一致
  ---
  duration_ms: 0.37375
  type: 'test'
  ...
# Subtest: 相同 hash 文档的小节目录原序不同时不得被 sectionNo 排序掩盖
ok 392 - 相同 hash 文档的小节目录原序不同时不得被 sectionNo 排序掩盖
  ---
  duration_ms: 0.173125
  type: 'test'
  ...
# Subtest: 章和节的 sortOrder 重复或不连续时阻断上线
ok 393 - 章和节的 sortOrder 重复或不连续时阻断上线
  ---
  duration_ms: 0.1505
  type: 'test'
  ...
# Subtest: 章节正文锚点或物理页证据缺失时阻断上线
ok 394 - 章节正文锚点或物理页证据缺失时阻断上线
  ---
  duration_ms: 0.198083
  type: 'test'
  ...
# Subtest: 输入 chunks 时正文 chunk 必须同时绑定 chapterPath 和 sectionPath
ok 395 - 输入 chunks 时正文 chunk 必须同时绑定 chapterPath 和 sectionPath
  ---
  duration_ms: 0.346709
  type: 'test'
  ...
# Subtest: 附录、词汇索引、总复习题等目录叶子项可以没有 sections
ok 396 - 附录、词汇索引、总复习题等目录叶子项可以没有 sections
  ---
  duration_ms: 0.277416
  type: 'test'
  ...
# Subtest: 审计结果可输出 JSON 和表格摘要
ok 397 - 审计结果可输出 JSON 和表格摘要
  ---
  duration_ms: 0.281917
  type: 'test'
  ...
# Subtest: 默认只审计【教材】开头的 PDF
ok 398 - 默认只审计【教材】开头的 PDF
  ---
  duration_ms: 0.039417
  type: 'test'
  ...
# Subtest: 尾页 only 解析和切片向量不等量会阻断上线
ok 399 - 尾页 only 解析和切片向量不等量会阻断上线
  ---
  duration_ms: 0.07175
  type: 'test'
  ...
# Subtest: 文本检索模式拒绝残留旧向量，清零后不要求伪造向量
ok 400 - 文本检索模式拒绝残留旧向量，清零后不要求伪造向量
  ---
  duration_ms: 0.06325
  type: 'test'
  ...
# Subtest: 合法 Unit/单元/章标签有完整 sections 时允许 chapterTitle 为空
ok 401 - 合法 Unit/单元/章标签有完整 sections 时允许 chapterTitle 为空
  ---
  duration_ms: 0.06625
  type: 'test'
  ...
# Subtest: 公开 API 客户端可完成查询、AI 问答和原文链接校验
ok 402 - 公开 API 客户端可完成查询、AI 问答和原文链接校验
  ---
  duration_ms: 8.911833
  type: 'test'
  ...
# Subtest: 报告写入前必须脱敏 Token、ticket 和 Authorization
ok 403 - 报告写入前必须脱敏 Token、ticket 和 Authorization
  ---
  duration_ms: 0.232458
  type: 'test'
  ...
# Subtest: 上线真实教材验收包含七年级语文知识库的问答与原文溯源
ok 404 - 上线真实教材验收包含七年级语文知识库的问答与原文溯源
  ---
  duration_ms: 0.837709
  type: 'test'
  ...
# Subtest: 断在相邻 chunk 的教材原文短语必须判为失败
ok 405 - 断在相邻 chunk 的教材原文短语必须判为失败
  ---
  duration_ms: 0.615416
  type: 'test'
  ...
# Subtest: 目录中仅有点号排版差异时，标题短语应视为同一内容
ok 406 - 目录中仅有点号排版差异时，标题短语应视为同一内容
  ---
  duration_ms: 0.136458
  type: 'test'
  ...
# Subtest: 英文目录标题仅有大小写差异时应视为同一内容
ok 407 - 英文目录标题仅有大小写差异时应视为同一内容
  ---
  duration_ms: 0.104375
  type: 'test'
  ...
# Subtest: 章节范围反向和其他章污染都是硬失败
ok 408 - 章节范围反向和其他章污染都是硬失败
  ---
  duration_ms: 0.095542
  type: 'test'
  ...
# Subtest: AI 回答为系统降级文案时必须单独标记为失败
ok 409 - AI 回答为系统降级文案时必须单独标记为失败
  ---
  duration_ms: 0.077333
  type: 'test'
  ...
# Subtest: 完整回答、同章来源和可访问原文同时满足才能通过
ok 410 - 完整回答、同章来源和可访问原文同时满足才能通过
  ---
  duration_ms: 0.131083
  type: 'test'
  ...
# Subtest: 教材答案缺少任一验收要点时，即使总分达到阈值也必须失败
ok 411 - 教材答案缺少任一验收要点时，即使总分达到阈值也必须失败
  ---
  duration_ms: 0.10825
  type: 'test'
  ...
# Subtest: 数值千分位逗号差异不应误判为教材事实缺失
ok 412 - 数值千分位逗号差异不应误判为教材事实缺失
  ---
  duration_ms: 0.323625
  type: 'test'
  ...
# Subtest: 同一教材事实允许预先声明的等价表述，但任一表述都缺失仍须失败
ok 413 - 同一教材事实允许预先声明的等价表述，但任一表述都缺失仍须失败
  ---
  duration_ms: 0.506875
  type: 'test'
  ...
# Subtest: 虚构章节允许原始检索为空，但必须明确拒答且不能伪造来源
ok 414 - 虚构章节允许原始检索为空，但必须明确拒答且不能伪造来源
  ---
  duration_ms: 0.196792
  type: 'test'
  ...
# Subtest: 验收套件通过公开 API 客户端执行每个用例并汇总评分
ok 415 - 验收套件通过公开 API 客户端执行每个用例并汇总评分
  ---
  duration_ms: 0.853042
  type: 'test'
  ...
# Subtest: release preflight accepts only fixed complete ingress files and reports no paths or hashes
ok 416 - release preflight accepts only fixed complete ingress files and reports no paths or hashes
  ---
  duration_ms: 3.2775
  type: 'test'
  ...
# Subtest: a valid restricted receipt replaces the ingress requirement, while an invalid receipt fails closed
ok 417 - a valid restricted receipt replaces the ingress requirement, while an invalid receipt fails closed
  ---
  duration_ms: 2.501083
  type: 'test'
  ...
# Subtest: triangle receipt rejects missing and invalid immutable source sizes before a release starts
ok 418 - triangle receipt rejects missing and invalid immutable source sizes before a release starts
  ---
  duration_ms: 3.132917
  type: 'test'
  ...
# Subtest: the recap receipt accepts the existing private-review contract and rejects a reordered candidate
ok 419 - the recap receipt accepts the existing private-review contract and rejects a reordered candidate
  ---
  duration_ms: 0.60975
  type: 'test'
  ...
# Subtest: missing, extra, mismatched, and linked ingress entries stop before a release can start
ok 420 - missing, extra, mismatched, and linked ingress entries stop before a release can start
  ---
  duration_ms: 4.721583
  type: 'test'
  ...
# Subtest: linked ingress and marker parent directories are rejected before their children are read
ok 421 - linked ingress and marker parent directories are rejected before their children are read
  ---
  duration_ms: 1.265042
  type: 'test'
  ...
# Subtest: domestic deployment invokes the preflight before storage, archive, dependencies, and database backup
ok 422 - domestic deployment invokes the preflight before storage, archive, dependencies, and database backup
  ---
  duration_ms: 0.665417
  type: 'test'
  ...
# Subtest: the local textbook review verifier remains in the TypeScript gate
ok 423 - the local textbook review verifier remains in the TypeScript gate
  ---
  duration_ms: 10253.606291
  type: 'test'
  ...
# Subtest: 原 PDF MCP 校验和审批哈希均匹配时，目录失败进入自动修复
ok 424 - 原 PDF MCP 校验和审批哈希均匹配时，目录失败进入自动修复
  ---
  duration_ms: 1.275125
  type: 'test'
  ...
# Subtest: 没有原 PDF MCP 校验时禁止自动修改
ok 425 - 没有原 PDF MCP 校验时禁止自动修改
  ---
  duration_ms: 0.146375
  type: 'test'
  ...
# Subtest: 内容、模型或来源失败不允许按目录问题自动改库
ok 426 - 内容、模型或来源失败不允许按目录问题自动改库
  ---
  duration_ms: 0.062417
  type: 'test'
  ...
# Subtest: 自动修复只重建通过门禁的教材，并只重跑对应失败教材
ok 427 - 自动修复只重建通过门禁的教材，并只重跑对应失败教材
  ---
  duration_ms: 0.173583
  type: 'test'
  ...
# Subtest: 任一失败项没有完成修改和原问题复测时，闭环不得标记完成
ok 428 - 任一失败项没有完成修改和原问题复测时，闭环不得标记完成
  ---
  duration_ms: 0.113208
  type: 'test'
  ...
# Subtest: a unique lesson binding is only a lesson-level candidate
ok 429 - a unique lesson binding is only a lesson-level candidate
  ---
  duration_ms: 0.817084
  type: 'test'
  ...
# Subtest: candidate source requires matching default KB and current ready version
ok 430 - candidate source requires matching default KB and current ready version
  ---
  duration_ms: 0.176375
  type: 'test'
  ...
# Subtest: ready textbook documents without a course remain visible
ok 431 - ready textbook documents without a course remain visible
  ---
  duration_ms: 0.119375
  type: 'test'
  ...
# Subtest: pending candidate references full blocks without inheriting approval
ok 432 - pending candidate references full blocks without inheriting approval
  ---
  duration_ms: 0.881208
  type: 'test'
  ...
# Subtest: teaching themes only group existing pending knowledge points
ok 433 - teaching themes only group existing pending knowledge points
  ---
  duration_ms: 0.139333
  type: 'test'
  ...
# Subtest: malformed historical JSON is closed, not a detail endpoint crash
ok 434 - malformed historical JSON is closed, not a detail endpoint crash
  ---
  duration_ms: 0.245375
  type: 'test'
  ...
# Subtest: dangling relations and scoreable answerless candidate are rejected
ok 435 - dangling relations and scoreable answerless candidate are rejected
  ---
  duration_ms: 0.057542
  type: 'test'
  ...
# Subtest: trusted same-base PDF registration and current OCR version prevent hash substitution
ok 436 - trusted same-base PDF registration and current OCR version prevent hash substitution
  ---
  duration_ms: 0.151416
  type: 'test'
  ...
# Subtest: private teacher storage validates envelope, blocks symlinks and never reads lessonContent
ok 437 - private teacher storage validates envelope, blocks symlinks and never reads lessonContent
  ---
  duration_ms: 43.315875
  type: 'test'
  ...
# Subtest: interrupted batch recovery accepts applied and untouched files, rejects third-state changes
ok 438 - interrupted batch recovery accepts applied and untouched files, rejects third-state changes
  ---
  duration_ms: 0.102667
  type: 'test'
  ...
# Subtest: empty teaching candidate never replaces original full text
ok 439 - empty teaching candidate never replaces original full text
  ---
  duration_ms: 0.042334
  type: 'test'
  ...
# Subtest: same-page recap and review anchors stay separate and exclude next chapter intro
ok 440 - same-page recap and review anchors stay separate and exclude next chapter intro
  ---
  duration_ms: 1.607917
  type: 'test'
  ...
# Subtest: 1-1 semantic entities retain exact support, cross-page diagrams and original worked solutions
ok 441 - 1-1 semantic entities retain exact support, cross-page diagrams and original worked solutions
  ---
  duration_ms: 2.112042
  type: 'test'
  ...
# Subtest: AI explanation, example-solution and unlocated page preview contracts fail closed
ok 442 - AI explanation, example-solution and unlocated page preview contracts fail closed
  ---
  duration_ms: 0.237292
  type: 'test'
  ...
# Subtest: book editorial references remain complete, review scopes reuse entities and renamed questions stay attached
ok 443 - book editorial references remain complete, review scopes reuse entities and renamed questions stay attached
  ---
  duration_ms: 2.741459
  type: 'test'
  ...
# Subtest: wholebook typed parents keep nested parts, procedure and original partial answer boundaries
ok 444 - wholebook typed parents keep nested parts, procedure and original partial answer boundaries
  ---
  duration_ms: 0.127625
  type: 'test'
  ...
# Subtest: offline recap sidecars require one complete committed textbook package
ok 445 - offline recap sidecars require one complete committed textbook package
  ---
  duration_ms: 25.885334
  type: 'test'
  ...
# Subtest: registered PDF source mode requires trusted current PDF hash and the same binding version
ok 446 - registered PDF source mode requires trusted current PDF hash and the same binding version
  ---
  duration_ms: 0.128042
  type: 'test'
  ...
# Subtest: example analysis, optional subquestion and two original tables keep distinct bounded references
ok 447 - example analysis, optional subquestion and two original tables keep distinct bounded references
  ---
  duration_ms: 0.136375
  type: 'test'
  ...
# Subtest: offline code packages are keyed by immutable textbook source identity
ok 448 - offline code packages are keyed by immutable textbook source identity
  ---
  duration_ms: 0.06525
  type: 'test'
  ...
# Subtest: cross-section original diagram keeps its actual earlier page
ok 449 - cross-section original diagram keeps its actual earlier page
  ---
  duration_ms: 0.028209
  type: 'test'
  ...
# Subtest: V18 release operation is pinned to one textbook and three exact input files
ok 450 - V18 release operation is pinned to one textbook and three exact input files
  ---
  duration_ms: 0.591167
  type: 'test'
  ...
# Subtest: V18 server readback compares full contents and graph metadata, allowing JSONB key order only
ok 451 - V18 server readback compares full contents and graph metadata, allowing JSONB key order only
  ---
  duration_ms: 0.277875
  type: 'test'
  ...
# Subtest: V18 readback accepts the Prisma JSON coordinate roundtrip but rejects changed geometry, hashes and counts
ok 452 - V18 readback accepts the Prisma JSON coordinate roundtrip but rejects changed geometry, hashes and counts
  ---
  duration_ms: 0.353
  type: 'test'
  ...
# Subtest: manual source policies cover all remaining original teaching pages and no chapter divider
ok 453 - manual source policies cover all remaining original teaching pages and no chapter divider
  ---
  duration_ms: 0.899917
  type: 'test'
  ...
# Subtest: same-page ownership, cross-page parents, nested subquestions and procedure numbering stay distinct
ok 454 - same-page ownership, cross-page parents, nested subquestions and procedure numbering stay distinct
  ---
  duration_ms: 15.269625
  type: 'test'
  ...
# Subtest: triangle teaching themes retain the complete 1-1 knowledge-point order
ok 455 - triangle teaching themes retain the complete 1-1 knowledge-point order
  ---
  duration_ms: 0.140959
  type: 'test'
  ...
# Subtest: original partial solutions, empty answer table and original editorial errors are retained
ok 456 - original partial solutions, empty answer table and original editorial errors are retained
  ---
  duration_ms: 0.340334
  type: 'test'
  ...
# Subtest: verified textbook course bootstrap accepts only an active textbook knowledge base with ready outlines
ok 457 - verified textbook course bootstrap accepts only an active textbook knowledge base with ready outlines
  ---
  duration_ms: 0.882708
  type: 'test'
  ...
# Subtest: compiled textbook importer accepts a positive target document ID
ok 458 - compiled textbook importer accepts a positive target document ID
  ---
  duration_ms: 0.541625
  type: 'test'
  ...
# Subtest: compiled textbook importer rejects an invalid target document ID
ok 459 - compiled textbook importer rejects an invalid target document ID
  ---
  duration_ms: 0.171875
  type: 'test'
  ...
# Subtest: compiled importer requires paired structured inputs
ok 460 - compiled importer requires paired structured inputs
  ---
  duration_ms: 0.068584
  type: 'test'
  ...
# Subtest: verified textbook import requires every physical page to be reviewed
ok 461 - verified textbook import requires every physical page to be reviewed
  ---
  duration_ms: 1.361458
  type: 'test'
  ...
# Subtest: verified textbook import rejects a failed physical page
ok 462 - verified textbook import rejects a failed physical page
  ---
  duration_ms: 0.117667
  type: 'test'
  ...
# Subtest: verified math textbook requires an independent formula review for formula risk pages
ok 463 - verified math textbook requires an independent formula review for formula risk pages
  ---
  duration_ms: 0.288209
  type: 'test'
  ...
# Subtest: verified math textbook rejects a formula review with failures
ok 464 - verified math textbook rejects a formula review with failures
  ---
  duration_ms: 0.063958
  type: 'test'
  ...
# Subtest: grade 3 math textbook requires a reviewed outline and preserves it for compilation
ok 465 - grade 3 math textbook requires a reviewed outline and preserves it for compilation
  ---
  duration_ms: 0.485458
  type: 'test'
  ...
# Subtest: candidate textbook accepts a pending manifest only in candidate mode
ok 466 - candidate textbook accepts a pending manifest only in candidate mode
  ---
  duration_ms: 0.062208
  type: 'test'
  ...
# Subtest: Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
ok 467 - Grade 9 all-in-one English can remain teacher-reviewable while the textbook source is usable
  ---
  duration_ms: 0.218833
  type: 'test'
  ...
# Subtest: Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
ok 468 - Grade 9 upper math rejects a page-only upgrade instead of recreating source anchors
  ---
  duration_ms: 0.10025
  type: 'test'
  ...
# Subtest: teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
ok 469 - teacher-reviewable profile is locked to its approved knowledge base, course, and source hash
  ---
  duration_ms: 0.326
  type: 'test'
  ...
# Subtest: teacher-reviewable HTTP import requires course editing before calling any importer
ok 470 - teacher-reviewable HTTP import requires course editing before calling any importer
  ---
  duration_ms: 0.350542
  type: 'test'
  ...
# Subtest: Grade 9 rejects a count-matching but altered source directory before reading the course
ok 471 - Grade 9 rejects a count-matching but altered source directory before reading the course
  ---
  duration_ms: 0.375
  type: 'test'
  ...
# Subtest: Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
ok 472 - Grade 9 preflight rejects an edited placeholder before a textbook version is promoted
  ---
  duration_ms: 0.203125
  type: 'test'
  ...
# Subtest: Grade 9 accepts the exact system fallback lesson content before promotion
ok 473 - Grade 9 accepts the exact system fallback lesson content before promotion
  ---
  duration_ms: 0.09825
  type: 'test'
  ...
# Subtest: Grade 9 preserves changed or teacher-authored placeholder content
ok 474 - Grade 9 preserves changed or teacher-authored placeholder content
  ---
  duration_ms: 0.345209
  type: 'test'
  ...
# Subtest: Grade 9 refuses source page and chapter range drift with unchanged directory titles
ok 475 - Grade 9 refuses source page and chapter range drift with unchanged directory titles
  ---
  duration_ms: 0.365333
  type: 'test'
  ...
# Subtest: Grade 9 verifies existing binding source and precise section even without knowledge points
ok 476 - Grade 9 verifies existing binding source and precise section even without knowledge points
  ---
  duration_ms: 0.932958
  type: 'test'
  ...
# Subtest: Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
ok 477 - Grade 9 preflight refuses to overwrite a teacher-authored lesson knowledge point
  ---
  duration_ms: 0.225458
  type: 'test'
  ...
# Subtest: Grade 9 updates its generated section body but preserves teacher edits and reviews
ok 478 - Grade 9 updates its generated section body but preserves teacher edits and reviews
  ---
  duration_ms: 5.5835
  type: 'test'
  ...
# Subtest: teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
ok 479 - teacher-reviewable import compiles then synchronizes only its locked Grade 9 course
  ---
  duration_ms: 7.679209
  type: 'test'
  ...
# Subtest: current ready teacher-reviewable replay reconciles projection without course preflight, sync or compilation
ok 480 - current ready teacher-reviewable replay reconciles projection without course preflight, sync or compilation
  ---
  duration_ms: 0.914166
  type: 'test'
  ...
# Subtest: Grade 9 math anchors follow unit order before each unit lesson order
ok 481 - Grade 9 math anchors follow unit order before each unit lesson order
  ---
  duration_ms: 0.378958
  type: 'test'
  ...
# Subtest: Grade 9 math synchronization cannot report success or replace points without structured bodies
ok 482 - Grade 9 math synchronization cannot report success or replace points without structured bodies
  ---
  duration_ms: 0.089833
  type: 'test'
  ...
# Subtest: Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
ok 483 - Grade 9 synchronization preserves the previous complete description against a hashed formatted-title draft
  ---
  duration_ms: 2.654375
  type: 'test'
  ...
# Subtest: Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
ok 484 - Grade 9 refuses retired replay, duplicate or wrong-version bindings before rebuilding anchors
  ---
  duration_ms: 0.282708
  type: 'test'
  ...
# Subtest: Grade 9 validates both knowledge-base and course grade and subject codes
ok 485 - Grade 9 validates both knowledge-base and course grade and subject codes
  ---
  duration_ms: 0.229708
  type: 'test'
  ...
# Subtest: candidate textbook keeps a reviewer-supplied outline for RAG compilation
ok 486 - candidate textbook keeps a reviewer-supplied outline for RAG compilation
  ---
  duration_ms: 2.365917
  type: 'test'
  ...
# Subtest: page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
ok 487 - page-reviewed manifest stays knowledge-point-pending and supports an explicit in-place root target
  ---
  duration_ms: 2.335333
  type: 'test'
  ...
# Subtest: lesson-module projection retains the pre-module verified receipt fingerprint
ok 488 - lesson-module projection retains the pre-module verified receipt fingerprint
  ---
  duration_ms: 0.220708
  type: 'test'
  ...
# Subtest: candidate textbook rejects an active knowledge base before reading files
ok 489 - candidate textbook rejects an active knowledge base before reading files
  ---
  duration_ms: 0.169791
  type: 'test'
  ...
# Subtest: RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
ok 490 - RAG-only import stores the reviewed manifest rather than the source PDF and keeps its SHA in page metadata
  ---
  duration_ms: 1.424541
  type: 'test'
  ...
# Subtest: RAG-only import derives a reviewed outline from page section paths when one is absent
ok 491 - RAG-only import derives a reviewed outline from page section paths when one is absent
  ---
  duration_ms: 0.796083
  type: 'test'
  ...
# Subtest: reviewed manifest splits same-page sections before RAG compilation
ok 492 - reviewed manifest splits same-page sections before RAG compilation
  ---
  duration_ms: 0.925292
  type: 'test'
  ...
# Subtest: eight-grade native import adds only its scoped retrieval policy to the receipt identity
ok 493 - eight-grade native import adds only its scoped retrieval policy to the receipt identity
  ---
  duration_ms: 0.329375
  type: 'test'
  ...
1..493
# tests 493
# suites 0
# pass 459
# fail 0
# cancelled 0
# skipped 34
# todo 0
# duration_ms 75246.987083
