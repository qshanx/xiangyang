# fixed-postgres

修复后实际 PostgreSQL 与真实官方模型；测试版本见 tested-version.md。

原日志 `.runtime/local-ci/20261026-190446-22753/photo-study-migration.log`；SHA256 `cfae18dc83d570a99b60b7e7c703226c342137f83d76f79c99237ea6845d7144`。以下完整保留原日志，未筛选通过行。

````text
psql:prisma/migrations/20261002220000_lesson_animation_progress/migration.sql:22: NOTICE:  identifier "lesson_animation_progress_learner_id_lesson_id_catalog_version_key" will be truncated to "lesson_animation_progress_learner_id_lesson_id_catalog_version_"
TAP version 13
# Subtest: private persisted photo batches, idempotency and revision
ok 1 - private persisted photo batches, idempotency and revision
  ---
  duration_ms: 4530.681875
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
# duration_ms 20842.331458
TAP version 13
# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen
ok 1 - recognized crop handoff saves the corrected question for the existing four-step learning screen
  ---
  duration_ms: 158.404208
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
# duration_ms 7105.834
TAP version 13
# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
  ---
  duration_ms: 840.045667
  type: 'test'
  ...
# Subtest: natural wrong-question explicit submissions persist through HTTP retry, response loss and restart (deterministic model)
ok 2 - natural wrong-question explicit submissions persist through HTTP retry, response loss and restart (deterministic model)
  ---
  duration_ms: 1727.246
  type: 'test'
  ...
# {"model":"deterministic-synthetic","questionType":"single_choice","wrongQuestionId":3,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-single-complete","completedAt":"2026-10-26T11:05:53.027Z"},"canonical":{"userId":7,"questionId":3,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-single","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"multiple_choice","wrongQuestionId":4,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-multiple-complete","completedAt":"2026-10-26T11:05:53.301Z"},"canonical":{"userId":7,"questionId":4,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-multiple","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"true_false","wrongQuestionId":5,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-judgment-complete","completedAt":"2026-10-26T11:05:53.638Z"},"canonical":{"userId":7,"questionId":5,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-judgment","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"fill_blank","wrongQuestionId":6,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-blanks-complete","completedAt":"2026-10-26T11:05:53.905Z"},"canonical":{"userId":7,"questionId":6,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-blanks","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
# {"model":"deterministic-synthetic","questionType":"open","wrongQuestionId":7,"correctReceiptCount":1,"userAnswerCount":1,"completion":{"requestId":"pg-open-complete","completedAt":"2026-10-26T11:05:54.233Z"},"canonical":{"userId":7,"questionId":7,"notebookId":null,"sourceType":"student_upload","userAnswer":"原题错误答案","correctAnswer":"原题正确答案","wrongCount":1,"isMastered":0,"masteredAt":null,"correctionStatus":"pending","stateVersion":1,"errorOccurrenceCount":1,"resolvedAt":null,"sourceVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","sourceContextRef":"synthetic:pg-open","sourceContentVersion":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}}
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 11266.441667
TAP version 13
# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
ok 1 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
  ---
  duration_ms: 167.38025
  type: 'test'
  ...
# Subtest: partial failure, edited titles, target races, authorization and collection before teaching
    # Subtest: item 2 failure preserves item 1 and same-request retry only retries the failure
    ok 1 - item 2 failure preserves item 1 and same-request retry only retries the failure
      ---
      duration_ms: 87.609708
      type: 'test'
      ...
    # Subtest: manual collection stays open for a second crop and completes only after pending work is cleared
    ok 2 - manual collection stays open for a second crop and completes only after pending work is cleared
      ---
      duration_ms: 84.95775
      type: 'test'
      ...
    # Subtest: foreign candidates fail before model or content work
    ok 3 - foreign candidates fail before model or content work
      ---
      duration_ms: 24.210292
      type: 'test'
      ...
    # Subtest: an edited invalid title cannot persist an old answer
    ok 4 - an edited invalid title cannot persist an old answer
      ---
      duration_ms: 34.178708
      type: 'test'
      ...
    # Subtest: solve then teacher seeds and reads the same reviewed private answer
    ok 5 - solve then teacher seeds and reads the same reviewed private answer
      ---
      duration_ms: 29.737583
      type: 'test'
      ...
    # Subtest: concurrent solves at one revision share the first persisted review and fence teaching once
    ok 6 - concurrent solves at one revision share the first persisted review and fence teaching once
      ---
      duration_ms: 57.06275
      type: 'test'
      ...
    # Subtest: solve changes private context without resetting history and fences an in-flight coaching reply
    ok 7 - solve changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 35.864208
      type: 'test'
      ...
    # Subtest: collect changes private context without resetting history and fences an in-flight coaching reply
    ok 8 - collect changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 51.334792
      type: 'test'
      ...
    # Subtest: private answer changes roll back an in-flight coaching image together with its reply
    ok 9 - private answer changes roll back an in-flight coaching image together with its reply
      ---
      duration_ms: 49.1155
      type: 'test'
      ...
    # Subtest: target changes during model review roll back content and placement, then requires a fresh confirmation
    ok 10 - target changes during model review roll back content and placement, then requires a fresh confirmation
      ---
      duration_ms: 81.853625
      type: 'test'
      ...
    # Subtest: collection rejects the reviewed target and candidate versions after another device changes them
    ok 11 - collection rejects the reviewed target and candidate versions after another device changes them
      ---
      duration_ms: 52.386584
      type: 'test'
      ...
    # Subtest: a confirmed request cannot replay a different request that collected the candidate first
    ok 12 - a confirmed request cannot replay a different request that collected the candidate first
      ---
      duration_ms: 72.399417
      type: 'test'
      ...
    # Subtest: every selected card revision is validated before accepting a mixed snapshot manifest
    ok 13 - every selected card revision is validated before accepting a mixed snapshot manifest
      ---
      duration_ms: 28.658333
      type: 'test'
      ...
    # Subtest: collection without teaching retains the image and cannot create a competing photo session later
    ok 14 - collection without teaching retains the image and cannot create a competing photo session later
      ---
      duration_ms: 95.782875
      type: 'test'
      ...
    # Subtest: unprocessed pages prevent completion after all selected candidates are collected
    ok 15 - unprocessed pages prevent completion after all selected candidates are collected
      ---
      duration_ms: 43.777542
      type: 'test'
      ...
    # Subtest: owner failure rolls back both content and correction rows and remains retryable
    ok 16 - owner failure rolls back both content and correction rows and remains retryable
      ---
      duration_ms: 45.04325
      type: 'test'
      ...
    # Subtest: an edit while solve is in flight cannot persist or return the superseded answer
    ok 17 - an edit while solve is in flight cannot persist or return the superseded answer
      ---
      duration_ms: 25.148792
      type: 'test'
      ...
    # Subtest: authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
    ok 18 - authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
      ---
      duration_ms: 261.355416
      type: 'test'
      ...
    1..18
ok 2 - partial failure, edited titles, target races, authorization and collection before teaching
  ---
  duration_ms: 1199.9865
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
# duration_ms 7180.208709
TAP version 13
# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
ok 1 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
  ---
  duration_ms: 431.0175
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
# duration_ms 8210.658083
TAP version 13
# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
  ---
  duration_ms: 1012.98275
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
# duration_ms 4163.50625
TAP version 13
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"be117f6f-8276-4bc4-820a-34ecbb0fca16","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"37997264-49de-4a94-bcf1-8db6f02a7036","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"dd5b9f0f-28dd-4983-ade8-eb4f920125fa","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"80bdc9c4-1b8d-4057-a026-a77a108c41c9","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c557d2a4-dfa1-4d80-a131-d895bbab387d","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"65d8bad9-0014-42fe-84c4-9da49b1cd3c6","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a381a5e4-9aea-4349-bbc7-a4567e3d0843","attempt":1,"modelId":1,"elapsedMs":22,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"fe742ece-8620-4391-a129-d6ffbedd740a","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9da32aa5-2ce5-423d-a55c-9338ffb1c667","attempt":1,"modelId":1,"elapsedMs":22,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"644204ae-4e49-4b30-b112-e77efb1905a9","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3399efec-4d02-40c6-9599-48a84a3b35b2","attempt":1,"modelId":1,"elapsedMs":20,"outcome":"success"}
# Subtest: five independent choice questions persist their own options, references and idempotent collections
ok 1 - five independent choice questions persist their own options, references and idempotent collections
  ---
  duration_ms: 425.622541
  type: 'test'
  ...
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f2e9f9bd-fcb4-4c26-8a8a-65a34d881685","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ced681c4-7659-4421-a1ed-8521fd704dbe","attempt":1,"modelId":2,"elapsedMs":7,"outcome":"success"}
# Subtest: historical verified choice cards cannot bypass option validation through cached references or solutions
    # Subtest: repeated-ABC-card
    ok 1 - repeated-ABC-card
      ---
      duration_ms: 103.071375
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"67284816-ee41-49bd-9a02-49981e9bb4ed","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"85c47cab-7909-4688-aa1e-bc6a032b4dc9","attempt":1,"modelId":3,"elapsedMs":3,"outcome":"success"}
    # Subtest: repeated-ABC-solution
    ok 2 - repeated-ABC-solution
      ---
      duration_ms: 93.038917
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"53d7b1b0-d6e7-4191-b97f-fbb9b98f28d4","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"01660c26-1d50-45d6-b0f7-1733f8ba331b","attempt":1,"modelId":4,"elapsedMs":3,"outcome":"success"}
    # Subtest: case-colliding-labels-card
    ok 3 - case-colliding-labels-card
      ---
      duration_ms: 92.840333
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"cf8a7bfc-35d6-4128-be7e-5e5bf5af5d71","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d7dff991-d72e-465a-9c41-4cdd9b5c32b8","attempt":1,"modelId":5,"elapsedMs":5,"outcome":"success"}
    # Subtest: case-colliding-labels-solution
    ok 4 - case-colliding-labels-solution
      ---
      duration_ms: 94.929417
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"861f0c95-bcc1-4d11-9802-5459e58626b3","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2199e7fe-ab12-427c-9bc0-efaad6598f53","attempt":1,"modelId":6,"elapsedMs":4,"outcome":"success"}
    # Subtest: over-eight-options-card
    ok 5 - over-eight-options-card
      ---
      duration_ms: 97.7095
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9169ea0e-652e-4fa0-add9-f24910a44fec","attempt":1,"modelId":7,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"531808f2-f61a-476e-845b-376d70d2a0a6","attempt":1,"modelId":7,"elapsedMs":3,"outcome":"success"}
    # Subtest: over-eight-options-solution
    ok 6 - over-eight-options-solution
      ---
      duration_ms: 100.017708
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"a854ebaa-9d46-475e-95a3-2dfacd241fbe","attempt":1,"modelId":8,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2d617634-3bf9-48f0-93fb-e7378ffbff08","attempt":1,"modelId":8,"elapsedMs":3,"outcome":"success"}
    # Subtest: empty-option-content-card
    ok 7 - empty-option-content-card
      ---
      duration_ms: 122.814292
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7fc3d6e1-c565-4d58-b3b4-a3ddebc6765a","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"fe4d3038-5253-424f-9f58-ac75d528590f","attempt":1,"modelId":9,"elapsedMs":4,"outcome":"success"}
    # Subtest: empty-option-content-solution
    ok 8 - empty-option-content-solution
      ---
      duration_ms: 122.816167
      type: 'test'
      ...
    1..8
ok 2 - historical verified choice cards cannot bypass option validation through cached references or solutions
  ---
  duration_ms: 828.567667
  type: 'test'
  ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c9a10e76-2963-4210-a356-74a0c19ceba3","attempt":1,"modelId":10,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ec0a39f9-b525-432c-918d-6ae50d9d1143","attempt":1,"modelId":10,"elapsedMs":4,"outcome":"success"}
# Subtest: historical source-ready choice cards cannot enroll using a matching ready reference with repeated options
ok 3 - historical source-ready choice cards cannot enroll using a matching ready reference with repeated options
  ---
  duration_ms: 114.664958
  type: 'test'
  ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0e6b2ed6-0324-40c9-b1fa-e56f520b23b3","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"35347aeb-0ae2-4854-8203-bc2bbbfacd65","attempt":1,"modelId":11,"elapsedMs":6,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8a31c625-17c2-40d9-98af-9c9e7957be05","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"08511077-19eb-4cd0-a8ca-25d3290743b6","attempt":1,"modelId":11,"elapsedMs":1,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2ba885e0-7de4-46f3-9e4d-2312a9ba35ba","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e0274f10-1f71-4bc0-800a-58dfdba73c63","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b5cc7048-1751-4644-b2f2-329ab52d448b","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6183c078-32d8-4250-b0c9-2841deee86d5","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# Subtest: manual source edits survive reference and provider failures through retry and collection
    # Subtest: question-unsolvable
    ok 1 - question-unsolvable
      ---
      duration_ms: 217.400916
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:18 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d5f06612-9298-4de7-ac91-e6660a1d428a","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b73a1c0d-e66f-4ea2-8549-cea3a147a685","attempt":1,"modelId":12,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"159e7cc9-03b6-43ce-8d35-6d95de049113","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4a121357-725d-4638-a089-b45ae6a3a403","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5d6ce034-b6e4-42b3-8e96-8ad5f1c483ae","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"5769b518-9856-4366-a8ed-d4232fd109a1","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
    # Subtest: question-connection
    ok 2 - question-connection
      ---
      duration_ms: 155.104959
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"35af818b-9a02-46ac-af0d-1d2b4baf6494","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"538e771b-97e3-479c-9abe-1342f84c054b","attempt":1,"modelId":13,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7408511c-9688-449d-ac2f-219898cf2480","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6e3fb213-735b-4ff8-a637-ceadf3ee3e77","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0fb3211a-874f-4040-938f-704e94c31da9","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ce9c1774-95d4-46e1-bbda-28e157d10b6e","attempt":1,"modelId":13,"elapsedMs":0,"outcome":"success"}
    # Subtest: answer-unsolvable
    ok 3 - answer-unsolvable
      ---
      duration_ms: 130.940833
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"404c8a67-014a-4f40-aee3-a9fa68a6b413","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2359c450-5b38-4200-9b0e-4e8b21d7aa3c","attempt":1,"modelId":14,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"fff79c5d-454f-4644-bc4d-ca1b00463fe4","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"823fd066-3e5e-4601-8cf4-bb4c6ec34e8d","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5b1f2d81-65a1-489f-8a69-e8cac4a079fa","attempt":1,"modelId":14,"elapsedMs":0,"outcome":"success"}
    # Subtest: answer-connection
    ok 4 - answer-connection
      ---
      duration_ms: 127.638834
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"bb41e16e-50ed-464b-a1ea-3cf48bb1218a","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"f6fcb29f-dd27-4658-a4bf-1ba6034b35f4","attempt":1,"modelId":15,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7ce2b5ec-9636-4fbc-b704-a4553715f5f2","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"753dbdaf-734c-4c6a-bdb1-69cae699078b","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c777e5f8-80c9-4ff8-8e09-51ff0b2c885d","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b460df89-05d6-46cf-b001-5cac3fca3f6a","attempt":1,"modelId":15,"elapsedMs":0,"outcome":"success"}
    # Subtest: subject-unsolvable
    ok 5 - subject-unsolvable
      ---
      duration_ms: 129.205166
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e0e93ec3-b918-4b8f-995a-eade88ab9b69","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"73ed6e8d-6349-4ef9-9b1a-25fcb93db9e4","attempt":1,"modelId":16,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"94d02189-cd44-49a2-96ce-644f0ab98aa8","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7558b965-fec0-4803-892f-5f6a9495700e","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"127d676d-bc9f-4fa3-b304-534590bf07e8","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"success"}
    # Subtest: subject-connection
    ok 6 - subject-connection
      ---
      duration_ms: 132.202375
      type: 'test'
      ...
    1..6
ok 4 - manual source edits survive reference and provider failures through retry and collection
  ---
  duration_ms: 893.168875
  type: 'test'
  ...
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"faf6624c-1319-4131-a6b8-89dd91ff6bcc","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"3646a9d9-38b0-4cfd-b288-e0ce36cccd8d","attempt":1,"modelId":17,"elapsedMs":8,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"9dc7931e-7966-4a38-a035-457b1a7767fa","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"624290c8-6f7f-4cfc-ae63-91ef93e2cffb","attempt":1,"modelId":17,"elapsedMs":5,"outcome":"success"}
# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands
    # Subtest: non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
    ok 1 - non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
      ---
      duration_ms: 279.754958
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"61c3e1c5-6ee5-4c73-bf5e-409ed4d8d930","attempt":1,"modelId":18,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:19 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c3b97c02-2988-4a51-8b8d-54faaaa0d04c","attempt":1,"modelId":18,"elapsedMs":9,"outcome":"success"}
    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
    ok 2 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
      ---
      duration_ms: 170.486833
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"d6bcf789-14d0-4610-a293-d8f3493e59cd","attempt":1,"modelId":19,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ebc0346e-d42f-44a7-a790-2641534f260a","attempt":1,"modelId":19,"elapsedMs":5,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"86bf0258-1bed-4a1c-9bfd-cb40f35074c8","attempt":1,"modelId":19,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"26d7f2f4-cfd6-4d83-ac67-9764e266f452","attempt":1,"modelId":19,"elapsedMs":4,"outcome":"success"}
    # Subtest: full-page source supports pending solve and pending collection without duplicate provider calls
    ok 3 - full-page source supports pending solve and pending collection without duplicate provider calls
      ---
      duration_ms: 179.23
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0f4c3a03-49be-4feb-9d2b-a047c986e399","attempt":1,"modelId":20,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e58a02fa-91ef-4fc9-800d-79e6a715c7df","attempt":1,"modelId":20,"elapsedMs":18,"outcome":"success"}
    # Subtest: subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
    ok 4 - subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
      ---
      duration_ms: 147.032583
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1b0c31e9-fb5c-40a8-8a48-f0503ce9e1ac","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"5cb8427d-9904-49f7-957c-001c9be5be94","attempt":1,"modelId":21,"elapsedMs":15,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"84c4d127-be73-40f6-a994-e9a48340a745","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0181ae40-79d9-448b-8c7e-09627722883e","attempt":1,"modelId":21,"elapsedMs":11,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2f0ffd8f-f4ec-4870-83e2-254e51dee056","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1f487a13-d4ba-4f36-912c-88b3179abf22","attempt":1,"modelId":21,"elapsedMs":9,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6a3e86e0-932d-4459-9977-f27f4340dd5a","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"5636e043-c41c-47fa-bb3f-a618fe599a26","attempt":1,"modelId":21,"elapsedMs":9,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b4497fea-fc97-4f36-bcb7-ec87032897fa","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1683ab2e-737b-4d8c-aa6d-dc6af33b2548","attempt":1,"modelId":21,"elapsedMs":10,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"8bbee557-4761-4d30-b908-7fbf3783d422","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"27b05740-d9ef-4106-ab62-e089b4b80f44","attempt":1,"modelId":21,"elapsedMs":14,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"70e54d28-908a-40a7-9ca6-9440dbdbf2a5","attempt":1,"modelId":21,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"72e89748-0ee6-48e6-9d88-bf28c38619b4","attempt":1,"modelId":21,"elapsedMs":9,"outcome":"success"}
    # Subtest: title, option content/order, regions, split, merge and abandonment reject late reference commits
    ok 5 - title, option content/order, regions, split, merge and abandonment reject late reference commits
      ---
      duration_ms: 418.5485
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"68a45689-f30f-4a5d-98c4-bcbd7f8bf88a","attempt":1,"modelId":22,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:20 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8a06c04c-d1ee-43c7-ad23-76a3910a2e07","attempt":1,"modelId":22,"elapsedMs":5,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"8756b1fc-dd2a-48cf-b2bb-39a1f74b1ab8","attempt":1,"modelId":22,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"cbdd2962-142e-4364-a54d-154b35d953c2","attempt":1,"modelId":22,"elapsedMs":4,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"262bcf58-f98e-47dd-9c7c-922868bc2602","attempt":1,"modelId":22,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2997ed40-b6ce-4692-a705-1052986000d1","attempt":1,"modelId":22,"elapsedMs":4,"outcome":"success"}
    # Subtest: candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
    ok 6 - candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
      ---
      duration_ms: 381.461667
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ef8bd422-6474-438f-9d94-fa03797fb069","attempt":1,"modelId":23,"elapsedMs":16,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6247f880-49bf-4b37-a002-fcef60aa8f9b","attempt":1,"modelId":23,"elapsedMs":20,"outcome":"success"}
    # Subtest: source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
    ok 7 - source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
      ---
      duration_ms: 172.462458
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"73ff99fd-6027-4f34-80e0-ccc7e2e2fc88","attempt":1,"modelId":24,"elapsedMs":16,"outcome":"success"}
    # Subtest: expired operation recovery cannot gain another 45 seconds or release a later budget token
    ok 8 - expired operation recovery cannot gain another 45 seconds or release a later budget token
      ---
      duration_ms: 91.898875
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"bfd3a2a8-d5ab-4792-9fce-90279a7a4883","attempt":1,"modelId":25,"elapsedMs":17,"outcome":"success"}
    # Subtest: foreign and stale commands reject before waking a durable task
    ok 9 - foreign and stale commands reject before waking a durable task
      ---
      duration_ms: 78.448542
      type: 'test'
      ...
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2adeaa19-650a-4501-999d-5ce5ac1f9852","attempt":1,"modelId":26,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"aae5757f-cadc-4d42-96f6-32d0c8632d14","attempt":1,"modelId":26,"elapsedMs":7,"outcome":"invalid_response"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"93dd09d4-3fd2-43c1-b0f4-5ab9127e40ba","attempt":1,"modelId":26,"elapsedMs":0,"outcome":"success"}
# [Nest] 35021  - 10/26/2026, 7:06:21 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"322e3400-e7ad-4ce3-907f-1e861de7d101","attempt":1,"modelId":26,"elapsedMs":4,"outcome":"invalid_response"}
    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback
    ok 10 - strict reference failures preserve complete source and block teaching and enrollment without fallback
      ---
      duration_ms: 138.840792
      type: 'test'
      ...
    1..10
ok 5 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
  ---
  duration_ms: 2059.282375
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
# duration_ms 7278.116625
TAP version 13
# Subtest: subject classification, total wrongbook enrollment and later notebook assignment persist without duplicates
ok 1 - subject classification, total wrongbook enrollment and later notebook assignment persist without duplicates
  ---
  duration_ms: 713.612791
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
# duration_ms 3621.837916
TAP version 13
# Subtest: whole-page Agent persists all questions atomically, requires review, and retains source through collect and reload
ok 1 - whole-page Agent persists all questions atomically, requires review, and retains source through collect and reload
  ---
  duration_ms: 130.173834
  type: 'test'
  ...
# Subtest: manual corrections invalidate prior assessment; explicitly correct or excluded pages can finish without a wrong question
ok 2 - manual corrections invalidate prior assessment; explicitly correct or excluded pages can finish without a wrong question
  ---
  duration_ms: 75.896167
  type: 'test'
  ...
# Subtest: whole-page choice review and collection enforce answer labels and single-choice cardinality
ok 3 - whole-page choice review and collection enforce answer labels and single-choice cardinality
  ---
  duration_ms: 127.230916
  type: 'test'
  ...
# Subtest: exact questions are deduplicated across a learner notebooks without replacing records or losing candidate review
ok 4 - exact questions are deduplicated across a learner notebooks without replacing records or losing candidate review
  ---
  duration_ms: 216.492709
  type: 'test'
  ...
# Subtest: human completion of an incomplete model card uses checked evidence for duplicate detection
ok 5 - human completion of an incomplete model card uses checked evidence for duplicate detection
  ---
  duration_ms: 94.830375
  type: 'test'
  ...
# Subtest: concurrent collection from distinct batches creates only one exact question per learner
ok 6 - concurrent collection from distinct batches creates only one exact question per learner
  ---
  duration_ms: 99.48725
  type: 'test'
  ...
# Subtest: cancel and model binding changes fence delayed tools without inserting candidates
ok 7 - cancel and model binding changes fence delayed tools without inserting candidates
  ---
  duration_ms: 112.477792
  type: 'test'
  ...
# Subtest: an active page aborts at the remaining batch budget and fences late model output
ok 8 - an active page aborts at the remaining batch budget and fences late model output
  ---
  duration_ms: 1045.218667
  type: 'test'
  ...
# Subtest: the actual 45-second page deadline aborts a hanging model and leaves manual selection available
ok 9 - the actual 45-second page deadline aborts a hanging model and leaves manual selection available
  ---
  duration_ms: 45504.842667
  type: 'test'
  ...
# Subtest: terminal page tools replay the same call and reject a new call without duplicating candidates
ok 10 - terminal page tools replay the same call and reject a new call without duplicating candidates
  ---
  duration_ms: 237.508
  type: 'test'
  ...
# Subtest: a lost response after the committed tool is recovered by a restarted service without another model call
ok 11 - a lost response after the committed tool is recovered by a restarted service without another model call
  ---
  duration_ms: 137.021083
  type: 'test'
  ...
# Subtest: unreadable work preserves the model suggestion but remains pending and cannot be collected automatically
ok 12 - unreadable work preserves the model suggestion but remains pending and cannot be collected automatically
  ---
  duration_ms: 81.618667
  type: 'test'
  ...
# Subtest: crashed expired page runs recover on reload and a new request; old receipt cannot replay a write
ok 13 - crashed expired page runs recover on reload and a new request; old receipt cannot replay a write
  ---
  duration_ms: 99.637625
  type: 'test'
  ...
# Subtest: uncertain, malformed and plain-text model results preserve the page and offer manual selection
ok 14 - uncertain, malformed and plain-text model results preserve the page and offer manual selection
  ---
  duration_ms: 250.336625
  type: 'test'
  ...
1..14
# tests 14
# suites 0
# pass 14
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 51478.594709
TAP version 13
# [Nest] 37153  - 10/26/2026, 7:07:20 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: official photo capability persists independently and fences revoke, reverify and concurrent configuration changes
ok 1 - official photo capability persists independently and fences revoke, reverify and concurrent configuration changes
  ---
  duration_ms: 114.579625
  type: 'test'
  ...
# Real isolated PostgreSQL persisted/reloaded independent photo proof, preserved coach proof, rejected stale in-flight binding and concurrent probe saves; model protocol is synthetic.
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3099.374292
TAP version 13
# [Nest] 37207  - 10/26/2026, 7:07:23 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: real official photo Agent verifies vision/tools then persists the registered page and restores it
ok 1 - real official photo Agent verifies vision/tools then persists the registered page and restores it
  ---
  duration_ms: 13580.860166
  type: 'test'
  ...
# Private real-model evidence: /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/.runtime/photo-agent-real/45a6e01d-9dac-410e-8003-ac183172fada.json
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 17143.347208

````
