# counterexample-postgres

同一测试暂时恢复三处旧行为，实际失败两项：人工补全后重复收录、批次剩余预算未限制单页。它不是历史完整提交运行。

原日志 `.runtime/local-ci/20261026-181100-69436/photo-study-migration.log`；SHA256 `ca4ab2846bdee01bb9696fdaab6709f5ebdce1cc952c1c1c7ffe2bc13a432bbb`。以下完整保留原日志，未筛选通过行。

````text
psql:prisma/migrations/20261002220000_lesson_animation_progress/migration.sql:22: NOTICE:  identifier "lesson_animation_progress_learner_id_lesson_id_catalog_version_key" will be truncated to "lesson_animation_progress_learner_id_lesson_id_catalog_version_"
TAP version 13
# Subtest: private persisted photo batches, idempotency and revision
ok 1 - private persisted photo batches, idempotency and revision
  ---
  duration_ms: 2777.845334
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 11121.484375
TAP version 13
# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen
ok 1 - recognized crop handoff saves the corrected question for the existing four-step learning screen
  ---
  duration_ms: 128.657375
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 6124.200916
TAP version 13
# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
  ---
  duration_ms: 375.182125
  type: 'test'
  ...
# Subtest: natural wrong-question explicit submissions persist through HTTP retry, response loss and restart (deterministic model)
ok 2 - natural wrong-question explicit submissions persist through HTTP retry, response loss and restart (deterministic model)
  ---
  duration_ms: 814.323417
  type: 'test'
  ...
# {"model":"deterministic-synthetic","questionType":"single_choice","wrongQuestionId":3,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-single-complete","completedAt":"2026-10-26T10:11:56.318Z"},"canonical":{"userId":7,"questionId":3,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-single","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"multiple_choice","wrongQuestionId":4,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-multiple-complete","completedAt":"2026-10-26T10:11:56.453Z"},"canonical":{"userId":7,"questionId":4,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-multiple","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"true_false","wrongQuestionId":5,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-judgment-complete","completedAt":"2026-10-26T10:11:56.585Z"},"canonical":{"userId":7,"questionId":5,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-judgment","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"fill_blank","wrongQuestionId":6,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-blanks-complete","completedAt":"2026-10-26T10:11:56.724Z"},"canonical":{"userId":7,"questionId":6,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-blanks","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"open","wrongQuestionId":7,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-open-complete","completedAt":"2026-10-26T10:11:56.859Z"},"canonical":{"userId":7,"questionId":7,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-open","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 13417.121959
TAP version 13
# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
ok 1 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
  ---
  duration_ms: 94.304417
  type: 'test'
  ...
# Subtest: partial failure, edited titles, target races, authorization and collection before teaching
    # Subtest: item 2 failure preserves item 1 and same-request retry only retries the failure
    ok 1 - item 2 failure preserves item 1 and same-request retry only retries the failure
      ---
      duration_ms: 53.010625
      type: 'test'
      ...
    # Subtest: manual collection stays open for a second crop and completes only after pending work is cleared
    ok 2 - manual collection stays open for a second crop and completes only after pending work is cleared
      ---
      duration_ms: 50.436334
      type: 'test'
      ...
    # Subtest: foreign candidates fail before model or content work
    ok 3 - foreign candidates fail before model or content work
      ---
      duration_ms: 13.845125
      type: 'test'
      ...
    # Subtest: an edited invalid title cannot persist an old answer
    ok 4 - an edited invalid title cannot persist an old answer
      ---
      duration_ms: 15.333084
      type: 'test'
      ...
    # Subtest: solve then teacher seeds and reads the same reviewed private answer
    ok 5 - solve then teacher seeds and reads the same reviewed private answer
      ---
      duration_ms: 16.694041
      type: 'test'
      ...
    # Subtest: concurrent solves at one revision share the first persisted review and fence teaching once
    ok 6 - concurrent solves at one revision share the first persisted review and fence teaching once
      ---
      duration_ms: 23.669458
      type: 'test'
      ...
    # Subtest: solve changes private context without resetting history and fences an in-flight coaching reply
    ok 7 - solve changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 18.071625
      type: 'test'
      ...
    # Subtest: collect changes private context without resetting history and fences an in-flight coaching reply
    ok 8 - collect changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 25.9095
      type: 'test'
      ...
    # Subtest: private answer changes roll back an in-flight coaching image together with its reply
    ok 9 - private answer changes roll back an in-flight coaching image together with its reply
      ---
      duration_ms: 22.755458
      type: 'test'
      ...
    # Subtest: target changes during model review roll back content and placement, then requires a fresh confirmation
    ok 10 - target changes during model review roll back content and placement, then requires a fresh confirmation
      ---
      duration_ms: 40.158166
      type: 'test'
      ...
    # Subtest: collection rejects the reviewed target and candidate versions after another device changes them
    ok 11 - collection rejects the reviewed target and candidate versions after another device changes them
      ---
      duration_ms: 51.487375
      type: 'test'
      ...
    # Subtest: a confirmed request cannot replay a different request that collected the candidate first
    ok 12 - a confirmed request cannot replay a different request that collected the candidate first
      ---
      duration_ms: 29.065458
      type: 'test'
      ...
    # Subtest: every selected card revision is validated before accepting a mixed snapshot manifest
    ok 13 - every selected card revision is validated before accepting a mixed snapshot manifest
      ---
      duration_ms: 13.365958
      type: 'test'
      ...
    # Subtest: collection without teaching retains the image and cannot create a competing photo session later
    ok 14 - collection without teaching retains the image and cannot create a competing photo session later
      ---
      duration_ms: 46.842125
      type: 'test'
      ...
    # Subtest: unprocessed pages prevent completion after all selected candidates are collected
    ok 15 - unprocessed pages prevent completion after all selected candidates are collected
      ---
      duration_ms: 23.735417
      type: 'test'
      ...
    # Subtest: owner failure rolls back both content and correction rows and remains retryable
    ok 16 - owner failure rolls back both content and correction rows and remains retryable
      ---
      duration_ms: 23.517625
      type: 'test'
      ...
    # Subtest: an edit while solve is in flight cannot persist or return the superseded answer
    ok 17 - an edit while solve is in flight cannot persist or return the superseded answer
      ---
      duration_ms: 13.050417
      type: 'test'
      ...
    # Subtest: authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
    ok 18 - authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
      ---
      duration_ms: 130.16575
      type: 'test'
      ...
    1..18
ok 2 - partial failure, edited titles, target races, authorization and collection before teaching
  ---
  duration_ms: 639.705459
  type: 'test'
  ...
1..2
# tests 20
# suites 0
# pass 20
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5092.15775
TAP version 13
# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
ok 1 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
  ---
  duration_ms: 396.505333
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3914.932792
TAP version 13
# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
  ---
  duration_ms: 2352.78275
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5786.307208
TAP version 13
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"6c653d78-6abb-48be-b9de-9ce5d8ac2b06","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"189e67fe-0050-4df4-8cd3-967d4640b5e2","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"981e3d5e-82f0-49ff-b3a5-353d8fe4e937","attempt":1,"modelId":1,"elapsedMs":3,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1a39d813-31f5-4965-b1f0-137dfe0d6c0e","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a376dc47-4297-4ae2-9ca1-e654274fe425","attempt":1,"modelId":1,"elapsedMs":22,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"78ba4422-5a03-408b-b7a8-19333722080f","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:15 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"420cb2c4-c54e-4845-a33d-128a97a922c3","attempt":1,"modelId":1,"elapsedMs":21,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6b4eb182-f00c-4897-968c-a86ac3b8062b","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4323ce37-a3d5-4881-9ff5-4032e41bc13c","attempt":1,"modelId":1,"elapsedMs":23,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7eee1fe4-f72e-4699-8f3f-edd45fe99401","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0e796adf-bfe8-4186-a612-723f2b1bfe7f","attempt":1,"modelId":1,"elapsedMs":21,"outcome":"success"}
# Subtest: five independent choice questions persist their own options, references and idempotent collections
ok 1 - five independent choice questions persist their own options, references and idempotent collections
  ---
  duration_ms: 471.929083
  type: 'test'
  ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"87075f51-0f84-4627-b405-b2b9fd26a75f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4e800abe-fad1-438b-b2ab-4d290f2a2af0","attempt":1,"modelId":2,"elapsedMs":4,"outcome":"success"}
# Subtest: historical verified choice cards cannot bypass option validation through cached references or solutions
    # Subtest: repeated-ABC-card
    ok 1 - repeated-ABC-card
      ---
      duration_ms: 105.741584
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"50e1112a-6924-405a-87dc-50d3e59ae19e","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7a2ac162-e837-4260-8aa3-2a33e96f22c0","attempt":1,"modelId":3,"elapsedMs":4,"outcome":"success"}
    # Subtest: repeated-ABC-solution
    ok 2 - repeated-ABC-solution
      ---
      duration_ms: 97.535708
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e23c14ee-de73-4964-831b-9a83734b2b97","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"29ab64b7-5beb-4599-a772-c5cbdea12eb4","attempt":1,"modelId":4,"elapsedMs":1,"outcome":"success"}
    # Subtest: case-colliding-labels-card
    ok 3 - case-colliding-labels-card
      ---
      duration_ms: 97.353834
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9c471dc1-266a-4fb6-88cf-28177c853a47","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"59c081b1-56c9-4bd3-a164-ea72533d821d","attempt":1,"modelId":5,"elapsedMs":4,"outcome":"success"}
    # Subtest: case-colliding-labels-solution
    ok 4 - case-colliding-labels-solution
      ---
      duration_ms: 105.10125
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f2e8c070-8096-45c6-abe8-4092b4937294","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"28689cac-cbca-4722-a468-b96eea74d20e","attempt":1,"modelId":6,"elapsedMs":3,"outcome":"success"}
    # Subtest: over-eight-options-card
    ok 5 - over-eight-options-card
      ---
      duration_ms: 98.14925
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9ae6137f-3178-4e3c-b379-174f43268341","attempt":1,"modelId":7,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3c18d9d7-f1e8-413a-a27a-30f952cbbcff","attempt":1,"modelId":7,"elapsedMs":4,"outcome":"success"}
    # Subtest: over-eight-options-solution
    ok 6 - over-eight-options-solution
      ---
      duration_ms: 99.029958
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c52dab3b-e557-4965-ab58-82ce991eedea","attempt":1,"modelId":8,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e7d60679-f1f1-4e68-87c9-f2d50ae8a6a6","attempt":1,"modelId":8,"elapsedMs":4,"outcome":"success"}
    # Subtest: empty-option-content-card
    ok 7 - empty-option-content-card
      ---
      duration_ms: 101.137667
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"bd388aec-909b-4f0c-93f3-511165cd2056","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:16 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"027f0dfe-f138-424c-9fca-ea85673a8e68","attempt":1,"modelId":9,"elapsedMs":5,"outcome":"success"}
    # Subtest: empty-option-content-solution
    ok 8 - empty-option-content-solution
      ---
      duration_ms: 93.854875
      type: 'test'
      ...
    1..8
ok 2 - historical verified choice cards cannot bypass option validation through cached references or solutions
  ---
  duration_ms: 799.140834
  type: 'test'
  ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e0db1d47-e4d2-4857-b88a-2dd5b74fb394","attempt":1,"modelId":10,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"86f10dfd-77ba-4e4f-aea9-8ca3e6f6b72c","attempt":1,"modelId":10,"elapsedMs":2,"outcome":"success"}
# Subtest: historical source-ready choice cards cannot enroll using a matching ready reference with repeated options
ok 3 - historical source-ready choice cards cannot enroll using a matching ready reference with repeated options
  ---
  duration_ms: 97.002458
  type: 'test'
  ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"530cfd8d-b194-4ae1-a3fd-0d4185952ebe","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"49d65c6d-294b-4e42-8512-6e3411a091b4","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7178bb4b-ff5e-4c07-b2d5-e122942622cf","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9cac08f2-ff8c-4cad-bbd5-2d0e04da2b32","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e403159c-c9c9-4508-810e-952dbfdf1402","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"62f8b5d0-ec8d-45d5-8673-50bcf33b7fee","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ca802a22-2b9c-4198-b49a-e713805aaeab","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2d1e6142-adf1-4c64-9738-8041fc27056d","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# Subtest: manual source edits survive reference and provider failures through retry and collection
    # Subtest: question-unsolvable
    ok 1 - question-unsolvable
      ---
      duration_ms: 143.753375
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ef37c70d-0c51-4324-a86c-6c4b21de7e06","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"30de7ac5-8afb-40fb-89d3-bfa3bda0f28c","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b9358366-fb57-4efc-91d4-e3d98c95e286","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c7669681-f6fd-4822-9cad-933f482f0e63","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f99b3e45-c710-42b4-a122-4666f4b1a70c","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a9274dc3-a5ef-4d17-a2ce-2e426a014852","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
    # Subtest: question-connection
    ok 2 - question-connection
      ---
      duration_ms: 140.398583
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"fd08ea66-2df6-4c2b-81c1-5f7b2732880e","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"66ba358f-93ce-40bb-ba90-c958dbbbdac1","attempt":1,"modelId":13,"elapsedMs":9,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"72f80eea-d12e-4d85-bf73-eacfb93f243f","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b8e06e0d-874f-48c6-8cd6-6c201cedd998","attempt":1,"modelId":13,"elapsedMs":1,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b8995f8c-730f-4bc8-90b7-a7fba45ffbf3","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1d4a4ca5-e957-4353-857d-1ca49bc408b3","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"success"}
    # Subtest: answer-unsolvable
    ok 3 - answer-unsolvable
      ---
      duration_ms: 144.386708
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"483cc950-14e0-4c7c-8735-f66e6951e94a","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3b76d064-bb81-44db-b9bf-bb6530ec7ffc","attempt":1,"modelId":14,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d91fc7c1-f753-4eb7-af63-57bafff43bfb","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6b7c9874-02d5-4ebd-9914-3a295e3122f4","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9b272db2-6d98-4c9c-8b2f-84b5a8021923","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"success"}
    # Subtest: answer-connection
    ok 4 - answer-connection
      ---
      duration_ms: 132.128459
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d3ce5ae3-8874-432f-a4e8-65a67d21459d","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b1e7cfa9-162f-4887-a1a4-4be4fb6748db","attempt":1,"modelId":15,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7c5aea06-afc0-4321-bd7a-efb3c3138116","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"99ddff14-17b1-4e36-b269-8da83c289044","attempt":1,"modelId":15,"elapsedMs":1,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7f794db3-c261-4069-bd58-8a53411134ab","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9d90e425-f244-4bb3-8b2e-34f5182163d0","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"success"}
    # Subtest: subject-unsolvable
    ok 5 - subject-unsolvable
      ---
      duration_ms: 130.218625
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3da305f1-07b1-4a46-87c0-9d2d97110954","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"098c83a1-5ea7-4828-9337-fbccc958868b","attempt":1,"modelId":16,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0d79942a-a1a4-45f8-8aa8-b7563a8da946","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4c259261-e9c2-4df8-b975-a23c1f7f2f81","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2b842b88-750f-4ac8-a2c0-07b0a84ac701","attempt":1,"modelId":16,"elapsedMs":1,"outcome":"success"}
    # Subtest: subject-connection
    ok 6 - subject-connection
      ---
      duration_ms: 137.480666
      type: 'test'
      ...
    1..6
ok 4 - manual source edits survive reference and provider failures through retry and collection
  ---
  duration_ms: 829.038084
  type: 'test'
  ...
# [Nest] 80936  - 10/26/2026, 6:12:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7f6e3ca3-3f70-4348-9444-7995b82587b7","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2899d159-3428-4c26-88f4-035aad83e37d","attempt":1,"modelId":17,"elapsedMs":11,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"35d1df48-d646-4170-a8e2-7a16e0ee1215","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"21d67973-d802-427c-b824-4ff5471085c0","attempt":1,"modelId":17,"elapsedMs":4,"outcome":"success"}
# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands
    # Subtest: non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
    ok 1 - non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
      ---
      duration_ms: 288.454041
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"802436ad-ceb5-4b79-aec4-2700fdb80f68","attempt":1,"modelId":18,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"324fb4a7-16e1-446c-a0f3-e86901491fa5","attempt":1,"modelId":18,"elapsedMs":11,"outcome":"success"}
    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
    ok 2 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
      ---
      duration_ms: 170.677791
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"de3037c8-be14-41e1-a8cb-1ed2742a760b","attempt":1,"modelId":19,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"f690ff63-a352-4459-a694-c1caba30e9bf","attempt":1,"modelId":19,"elapsedMs":4,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"72d32b79-47a7-4e5a-b024-c6201b0df937","attempt":1,"modelId":19,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9af64954-adee-450c-9c5d-88f2ee10a59f","attempt":1,"modelId":19,"elapsedMs":5,"outcome":"success"}
    # Subtest: full-page source supports pending solve and pending collection without duplicate provider calls
    ok 3 - full-page source supports pending solve and pending collection without duplicate provider calls
      ---
      duration_ms: 245.521
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b4fe76b2-c250-45f8-aad2-46a1131d78a4","attempt":1,"modelId":20,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ed8e84bb-740c-4198-97c8-eb50cecfe4d9","attempt":1,"modelId":20,"elapsedMs":17,"outcome":"success"}
    # Subtest: subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
    ok 4 - subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
      ---
      duration_ms: 157.565292
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c4dae756-cb77-4ace-893e-ce7795f6648c","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d8505df7-777c-4726-a936-e7611272c053","attempt":1,"modelId":21,"elapsedMs":16,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"837faaf6-b8d0-44ee-8c3a-1b1423e93d3c","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"28b05d98-ebfe-46f6-96ea-6f9f9ee53cd6","attempt":1,"modelId":21,"elapsedMs":10,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e943f0c0-5793-4f0a-995a-81866b377213","attempt":1,"modelId":21,"elapsedMs":1,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"988fe509-4e05-4e13-bd7e-e13f01f1057b","attempt":1,"modelId":21,"elapsedMs":11,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b0b5c694-41a6-458c-b666-d8f4fedd96c7","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"27d4df57-5769-4942-a6cb-a887a927771e","attempt":1,"modelId":21,"elapsedMs":9,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2726d68e-4400-408c-91db-d26e04dfb789","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c9cb032b-9336-4a97-a807-e39355bc6c08","attempt":1,"modelId":21,"elapsedMs":14,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5898fd84-06b2-4cec-851e-69ee5953f9d5","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"301b0609-38d8-4723-8b64-effe0f75d42f","attempt":1,"modelId":21,"elapsedMs":13,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"10e7dd29-40fe-4d66-bb2f-7fc0e25b16e0","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"faf73a6d-cd7c-4138-88db-89663a7da4c9","attempt":1,"modelId":21,"elapsedMs":10,"outcome":"success"}
    # Subtest: title, option content/order, regions, split, merge and abandonment reject late reference commits
    ok 5 - title, option content/order, regions, split, merge and abandonment reject late reference commits
      ---
      duration_ms: 443.696417
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c290d4e8-7431-4be0-bef8-b69cf19a88fc","attempt":1,"modelId":22,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b1c7a776-4a5c-4bfc-bd17-c3bfb7ba6b22","attempt":1,"modelId":22,"elapsedMs":6,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9a731c80-ef15-4595-84b2-ca57aa828860","attempt":1,"modelId":22,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6c5c0a75-1e75-4438-9f52-226336cf7425","attempt":1,"modelId":22,"elapsedMs":5,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d41631cf-667e-45f6-8e8b-d3b041262f2a","attempt":1,"modelId":22,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6372c7c2-c525-48f8-89cf-c79954c944b6","attempt":1,"modelId":22,"elapsedMs":5,"outcome":"success"}
    # Subtest: candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
    ok 6 - candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
      ---
      duration_ms: 426.004583
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"dad551ac-c131-4827-8c66-f95cc336ccaf","attempt":1,"modelId":23,"elapsedMs":16,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8d746697-545d-45b0-8b48-fbbe113b1959","attempt":1,"modelId":23,"elapsedMs":19,"outcome":"success"}
    # Subtest: source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
    ok 7 - source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
      ---
      duration_ms: 180.830292
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"bc4133cf-bb14-4ae9-9c67-588d90607493","attempt":1,"modelId":24,"elapsedMs":14,"outcome":"success"}
    # Subtest: expired operation recovery cannot gain another 45 seconds or release a later budget token
    ok 8 - expired operation recovery cannot gain another 45 seconds or release a later budget token
      ---
      duration_ms: 112.481125
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:20 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d2fa4456-c964-4e21-bc34-dd83c441015e","attempt":1,"modelId":25,"elapsedMs":14,"outcome":"success"}
    # Subtest: foreign and stale commands reject before waking a durable task
    ok 9 - foreign and stale commands reject before waking a durable task
      ---
      duration_ms: 82.747292
      type: 'test'
      ...
# [Nest] 80936  - 10/26/2026, 6:12:20 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 80936  - 10/26/2026, 6:12:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"173bf167-e984-4efa-8a4a-4e49daa8448f","attempt":1,"modelId":26,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1a843860-4612-45ba-9153-4adaea2e40d6","attempt":1,"modelId":26,"elapsedMs":9,"outcome":"invalid_response"}
# [Nest] 80936  - 10/26/2026, 6:12:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"695ee9f5-8864-4a26-8eb8-83b47af49413","attempt":1,"modelId":26,"elapsedMs":0,"outcome":"success"}
# [Nest] 80936  - 10/26/2026, 6:12:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b35f415b-8ee8-45f1-8e4b-2dd6a3f72617","attempt":1,"modelId":26,"elapsedMs":4,"outcome":"invalid_response"}
    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback
    ok 10 - strict reference failures preserve complete source and block teaching and enrollment without fallback
      ---
      duration_ms: 161.498958
      type: 'test'
      ...
    1..10
ok 5 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
  ---
  duration_ms: 2270.963833
  type: 'test'
  ...
1..5
# tests 29
# suites 0
# pass 29
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 8083.204833
TAP version 13
# Subtest: subject classification, total wrongbook enrollment and later notebook assignment persist without duplicates
ok 1 - subject classification, total wrongbook enrollment and later notebook assignment persist without duplicates
  ---
  duration_ms: 191.395834
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3384.844084
TAP version 13
# Subtest: whole-page Agent persists all questions atomically, requires review, and retains source through collect and reload
ok 1 - whole-page Agent persists all questions atomically, requires review, and retains source through collect and reload
  ---
  duration_ms: 143.78325
  type: 'test'
  ...
# Subtest: manual corrections invalidate prior assessment; explicitly correct or excluded pages can finish without a wrong question
ok 2 - manual corrections invalidate prior assessment; explicitly correct or excluded pages can finish without a wrong question
  ---
  duration_ms: 86.48425
  type: 'test'
  ...
# Subtest: whole-page choice review and collection enforce answer labels and single-choice cardinality
ok 3 - whole-page choice review and collection enforce answer labels and single-choice cardinality
  ---
  duration_ms: 146.878875
  type: 'test'
  ...
# Subtest: exact questions are deduplicated across a learner notebooks without replacing records or losing candidate review
ok 4 - exact questions are deduplicated across a learner notebooks without replacing records or losing candidate review
  ---
  duration_ms: 295.210125
  type: 'test'
  ...
# Subtest: human completion of an incomplete model card uses checked evidence for duplicate detection
not ok 5 - human completion of an incomplete model card uses checked evidence for duplicate detection
  ---
  duration_ms: 123.899208
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/photo-page-agent.postgres.integration.spec.ts:281:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    
    66 !== null
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: ~
  actual: 66
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/photo-page-agent.postgres.integration.spec.ts:286:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: concurrent collection from distinct batches creates only one exact question per learner
ok 6 - concurrent collection from distinct batches creates only one exact question per learner
  ---
  duration_ms: 118.476459
  type: 'test'
  ...
# Subtest: cancel and model binding changes fence delayed tools without inserting candidates
ok 7 - cancel and model binding changes fence delayed tools without inserting candidates
  ---
  duration_ms: 126.439292
  type: 'test'
  ...
# Subtest: an active page aborts at the remaining batch budget and fences late model output
not ok 8 - an active page aborts at the remaining batch budget and fences late model output
  ---
  duration_ms: 61.31325
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/photo-page-agent.postgres.integration.spec.ts:383:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected
    
    + 1793009593268
    - 1793009549266
              ^
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 1793009549266
  actual: 1793009593268
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/backend/test/photo-page-agent.postgres.integration.spec.ts:370:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: the actual 45-second page deadline aborts a hanging model and leaves manual selection available
ok 9 - the actual 45-second page deadline aborts a hanging model and leaves manual selection available
  ---
  duration_ms: 45116.474667
  type: 'test'
  ...
# Subtest: terminal page tools replay the same call and reject a new call without duplicating candidates
ok 10 - terminal page tools replay the same call and reject a new call without duplicating candidates
  ---
  duration_ms: 92.454958
  type: 'test'
  ...
# Subtest: a lost response after the committed tool is recovered by a restarted service without another model call
ok 11 - a lost response after the committed tool is recovered by a restarted service without another model call
  ---
  duration_ms: 84.268959
  type: 'test'
  ...
# Subtest: unreadable work preserves the model suggestion but remains pending and cannot be collected automatically
ok 12 - unreadable work preserves the model suggestion but remains pending and cannot be collected automatically
  ---
  duration_ms: 90.441292
  type: 'test'
  ...
# Subtest: crashed expired page runs recover on reload and a new request; old receipt cannot replay a write
ok 13 - crashed expired page runs recover on reload and a new request; old receipt cannot replay a write
  ---
  duration_ms: 91.895375
  type: 'test'
  ...
# Subtest: uncertain, malformed and plain-text model results preserve the page and offer manual selection
ok 14 - uncertain, malformed and plain-text model results preserve the page and offer manual selection
  ---
  duration_ms: 118.237541
  type: 'test'
  ...
1..14
# tests 14
# suites 0
# pass 12
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 50111.885167

````
