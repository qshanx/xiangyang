psql:prisma/migrations/20261002220000_lesson_animation_progress/migration.sql:22: NOTICE:  identifier "lesson_animation_progress_learner_id_lesson_id_catalog_version_key" will be truncated to "lesson_animation_progress_learner_id_lesson_id_catalog_version_"
TAP version 13
# Subtest: private persisted photo batches, idempotency and revision
ok 1 - private persisted photo batches, idempotency and revision
  ---
  duration_ms: 1825.496916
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
# duration_ms 4773.820416
TAP version 13
# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen
ok 1 - recognized crop handoff saves the corrected question for the existing four-step learning screen
  ---
  duration_ms: 110.701083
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
# duration_ms 4811.446167
TAP version 13
# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
  ---
  duration_ms: 202.6715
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
# duration_ms 3791.731
TAP version 13
# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
ok 1 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
  ---
  duration_ms: 94.50575
  type: 'test'
  ...
# Subtest: partial failure, edited titles, target races, authorization and collection before teaching
    # Subtest: item 2 failure preserves item 1 and same-request retry only retries the failure
    ok 1 - item 2 failure preserves item 1 and same-request retry only retries the failure
      ---
      duration_ms: 44.154375
      type: 'test'
      ...
    # Subtest: manual collection stays open for a second crop and completes only after pending work is cleared
    ok 2 - manual collection stays open for a second crop and completes only after pending work is cleared
      ---
      duration_ms: 46.374542
      type: 'test'
      ...
    # Subtest: foreign candidates and missing targets fail before model or content work
    ok 3 - foreign candidates and missing targets fail before model or content work
      ---
      duration_ms: 15.782042
      type: 'test'
      ...
    # Subtest: an edited invalid title cannot persist an old answer
    ok 4 - an edited invalid title cannot persist an old answer
      ---
      duration_ms: 18.445917
      type: 'test'
      ...
    # Subtest: solve then teacher seeds and reads the same reviewed private answer
    ok 5 - solve then teacher seeds and reads the same reviewed private answer
      ---
      duration_ms: 28.75
      type: 'test'
      ...
    # Subtest: concurrent solves at one revision share the first persisted review and fence teaching once
    ok 6 - concurrent solves at one revision share the first persisted review and fence teaching once
      ---
      duration_ms: 22.033292
      type: 'test'
      ...
    # Subtest: solve changes private context without resetting history and fences an in-flight coaching reply
    ok 7 - solve changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 17.5625
      type: 'test'
      ...
    # Subtest: collect changes private context without resetting history and fences an in-flight coaching reply
    ok 8 - collect changes private context without resetting history and fences an in-flight coaching reply
      ---
      duration_ms: 19.418584
      type: 'test'
      ...
    # Subtest: private answer changes roll back an in-flight coaching image together with its reply
    ok 9 - private answer changes roll back an in-flight coaching image together with its reply
      ---
      duration_ms: 13.576
      type: 'test'
      ...
    # Subtest: target changes during model review roll back content and placement, then requires a fresh confirmation
    ok 10 - target changes during model review roll back content and placement, then requires a fresh confirmation
      ---
      duration_ms: 32.70775
      type: 'test'
      ...
    # Subtest: collection rejects the reviewed target and candidate versions after another device changes them
    ok 11 - collection rejects the reviewed target and candidate versions after another device changes them
      ---
      duration_ms: 20.28675
      type: 'test'
      ...
    # Subtest: a confirmed request cannot replay a different request that collected the candidate first
    ok 12 - a confirmed request cannot replay a different request that collected the candidate first
      ---
      duration_ms: 25.34425
      type: 'test'
      ...
    # Subtest: every selected card revision is validated before accepting a mixed snapshot manifest
    ok 13 - every selected card revision is validated before accepting a mixed snapshot manifest
      ---
      duration_ms: 10.922542
      type: 'test'
      ...
    # Subtest: collection without teaching retains the image and cannot create a competing photo session later
    ok 14 - collection without teaching retains the image and cannot create a competing photo session later
      ---
      duration_ms: 45.507791
      type: 'test'
      ...
    # Subtest: unprocessed pages prevent completion after all selected candidates are collected
    ok 15 - unprocessed pages prevent completion after all selected candidates are collected
      ---
      duration_ms: 17.182625
      type: 'test'
      ...
    # Subtest: owner failure rolls back both content and correction rows and remains retryable
    ok 16 - owner failure rolls back both content and correction rows and remains retryable
      ---
      duration_ms: 16.604834
      type: 'test'
      ...
    # Subtest: an edit while solve is in flight cannot persist or return the superseded answer
    ok 17 - an edit while solve is in flight cannot persist or return the superseded answer
      ---
      duration_ms: 11.623875
      type: 'test'
      ...
    # Subtest: authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
    ok 18 - authenticated HTTP solve and collect keep private headers, ownership and both teaching entry rules
      ---
      duration_ms: 127.648875
      type: 'test'
      ...
    1..18
ok 2 - partial failure, edited titles, target races, authorization and collection before teaching
  ---
  duration_ms: 560.482916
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
# duration_ms 3643.380958
TAP version 13
# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
ok 1 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
  ---
  duration_ms: 395.575375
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
# duration_ms 3115.266709
TAP version 13
# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
ok 1 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
  ---
  duration_ms: 724.41775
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
# duration_ms 3543.850041
TAP version 13
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c9113101-9c2e-4a92-bf0b-8ca66c648e2b","attempt":1,"modelId":1,"elapsedMs":3,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1759a872-acd7-4cb8-b457-544e3fbea82c","attempt":1,"modelId":1,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4d3cab6a-9c92-4130-91e9-80ac97447b97","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"35963c74-a91b-44e7-bb0c-4ed814a7ba5e","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b3df089f-8575-424c-8ef9-5d1083c711ec","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c76c348e-9d12-4ec4-9417-1625463b2fda","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3dbf7ecd-0b4b-4ff9-87e1-b360c7b0c8e5","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b6aabe90-7ea4-4f40-a949-d2245fcf957a","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# Subtest: manual source edits survive reference and provider failures through retry and collection
    # Subtest: question-unsolvable
    ok 1 - question-unsolvable
      ---
      duration_ms: 216.901583
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"67e065fe-b834-44bf-8109-2d5388a5a3b8","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"729c3b12-72a6-4fec-9f83-d656f076b7db","attempt":1,"modelId":2,"elapsedMs":10,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b42a93ba-6bbb-4e4c-b57a-2cc901b4e707","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8654b285-11af-46cf-941e-81936e173f81","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3d68309b-7690-4be8-91e7-a8312201cf05","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"943610a1-181a-4039-a454-59c4cec49636","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
    # Subtest: question-connection
    ok 2 - question-connection
      ---
      duration_ms: 162.190541
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1da7fd71-8346-4ab9-9539-325329e77210","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"03aa831d-6c95-4129-94ce-bc1411f6c0d0","attempt":1,"modelId":3,"elapsedMs":6,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"5f461cf7-9119-435d-af48-c84e6432a779","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ab7d0564-0481-4c1f-99c3-484f79c4b48a","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:24 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8757b9c7-9fa6-4742-9872-4957c3cabe5e","attempt":1,"modelId":3,"elapsedMs":5,"outcome":"request_failed"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e7ab55c6-8051-4efe-91a1-7e55cb71bc7e","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"739f04da-f92f-4b47-aa44-c55c1771813e","attempt":1,"modelId":3,"elapsedMs":0,"outcome":"success"}
    # Subtest: answer-unsolvable
    ok 3 - answer-unsolvable
      ---
      duration_ms: 145.689416
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"25080807-f7a8-43b1-8a64-77913d24227d","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8532345a-f6c8-4959-b79f-671b45c58b12","attempt":1,"modelId":4,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d7bfd4d0-7237-4cfa-afcf-5fbd928d4c87","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a95603df-8eda-4552-aebc-968d1d884e00","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9e62a87c-ae10-4a42-884e-5997034708fc","attempt":1,"modelId":4,"elapsedMs":0,"outcome":"success"}
    # Subtest: answer-connection
    ok 4 - answer-connection
      ---
      duration_ms: 136.98975
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"692e6872-d15c-41ea-bda7-7142ba935e10","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"73a273d5-a9bd-4cb2-ac53-0a3f175a8b09","attempt":1,"modelId":5,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ee036337-9261-482d-8d4c-540e8c878e67","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"99495602-d801-4c15-851b-1376f9d92390","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1436daec-7c97-476b-982f-73629a8e943e","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"14ac1097-6fbe-49d1-9517-2945d6ab3dcf","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"11aa13e8-7559-40d8-9da7-af2c8c91e255","attempt":1,"modelId":5,"elapsedMs":0,"outcome":"success"}
    # Subtest: subject-unsolvable
    ok 5 - subject-unsolvable
      ---
      duration_ms: 175.068708
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0dbe2c39-4c9f-4786-aa83-19231f0bfcb7","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9822d2b2-4db8-4534-97d3-083a750d4ed4","attempt":1,"modelId":6,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"00a33ec3-3e0f-4cb7-b407-0d0345a4dcb6","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"05926678-05bf-459a-930b-c16d19a38380","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f299a566-a5af-42c0-9246-f6f001951aaf","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"success"}
    # Subtest: subject-connection
    ok 6 - subject-connection
      ---
      duration_ms: 247.742083
      type: 'test'
      ...
    1..6
ok 1 - manual source edits survive reference and provider failures through retry and collection
  ---
  duration_ms: 1085.878458
  type: 'test'
  ...
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2aceb8e4-9607-425f-affd-146cfd476eca","attempt":1,"modelId":7,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"58377ea3-1edd-4791-8f9f-3d678baa5eef","attempt":1,"modelId":7,"elapsedMs":8,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"30619353-0aee-4f75-aff5-0adacb2c9377","attempt":1,"modelId":7,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"79e4a5a7-c92a-48b3-b72e-1cd63c017897","attempt":1,"modelId":7,"elapsedMs":5,"outcome":"success"}
# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands
    # Subtest: non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
    ok 1 - non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
      ---
      duration_ms: 296.579834
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4c227846-08ef-4855-aafa-c0133a96e551","attempt":1,"modelId":8,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:25 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d07851fb-1982-4cc4-add4-47dfe627b627","attempt":1,"modelId":8,"elapsedMs":11,"outcome":"success"}
    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
    ok 2 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
      ---
      duration_ms: 175.323584
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"363dc195-4655-4745-945d-7fdf8195a518","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"27160156-e9c6-45d5-a654-90f0d8c475ad","attempt":1,"modelId":9,"elapsedMs":1,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"d42b5837-a7f2-46ac-826b-78ebc45f75b1","attempt":1,"modelId":9,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2a3725b4-d99c-4f3e-922d-e909ff9d38b6","attempt":1,"modelId":9,"elapsedMs":9,"outcome":"success"}
    # Subtest: full-page source supports pending solve and pending collection without duplicate provider calls
    ok 3 - full-page source supports pending solve and pending collection without duplicate provider calls
      ---
      duration_ms: 191.939708
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"77d7e2ba-1144-4ca3-8a1e-39d1bbae7b2d","attempt":1,"modelId":10,"elapsedMs":1,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0deba92e-636d-475f-9177-c719b9263adb","attempt":1,"modelId":10,"elapsedMs":23,"outcome":"success"}
    # Subtest: subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
    ok 4 - subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions
      ---
      duration_ms: 172.253709
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f959599d-cb7d-40b4-a86d-770955dacbd7","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"27f553cd-272a-4818-8456-52e2e69c9d52","attempt":1,"modelId":11,"elapsedMs":14,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"578e0157-329e-4006-9c18-933c18be15c7","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"feaf3270-2fac-4ce8-a9b8-a8f0633b9dbb","attempt":1,"modelId":11,"elapsedMs":13,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"82090033-a72a-4ad2-a21a-6b8f12233dc6","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"873847ae-4247-4fcd-a1b7-16610437c5e6","attempt":1,"modelId":11,"elapsedMs":13,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"421679a0-3bba-4f66-9cab-739083a6b340","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d4d5848e-f724-4771-bf32-f576c197d4bb","attempt":1,"modelId":11,"elapsedMs":11,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"8ec9cdd9-0062-4ae1-8133-6f445b8fa196","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"5c4e8b81-8bc1-4997-bd9c-cbab4fc1fc97","attempt":1,"modelId":11,"elapsedMs":14,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3e3984c5-635c-4374-adec-233c565841ae","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"bb61bd65-b7eb-4d38-bf8d-339688119ae5","attempt":1,"modelId":11,"elapsedMs":18,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"32f63c1f-819c-4dad-bb6d-87882604ce35","attempt":1,"modelId":11,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6179e596-2408-450e-977b-3c0c4a4cbc3b","attempt":1,"modelId":11,"elapsedMs":10,"outcome":"success"}
    # Subtest: title, option content/order, regions, split, merge and abandonment reject late reference commits
    ok 5 - title, option content/order, regions, split, merge and abandonment reject late reference commits
      ---
      duration_ms: 469.165791
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"874890f6-ae30-4d96-ba7e-16544a41c7a0","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:26 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0396bfe0-dc98-4ebe-a918-7e4c1f81b181","attempt":1,"modelId":12,"elapsedMs":9,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"821cc76d-722b-47c4-8a39-8b88f8e86256","attempt":1,"modelId":12,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b0a92524-6b07-4db7-ab7f-978b4222bc91","attempt":1,"modelId":12,"elapsedMs":4,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"41ad82dc-1478-4bf9-84fd-e054a420fe2a","attempt":1,"modelId":12,"elapsedMs":1,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"fc2fb660-db38-4fb9-97d6-43dbca933e84","attempt":1,"modelId":12,"elapsedMs":4,"outcome":"success"}
    # Subtest: candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
    ok 6 - candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit
      ---
      duration_ms: 395.350709
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"27059eaf-2f6f-494f-8310-f500fad43fa7","attempt":1,"modelId":13,"elapsedMs":15,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"adf9e534-b5ba-4502-a182-3daa557939a7","attempt":1,"modelId":13,"elapsedMs":20,"outcome":"success"}
    # Subtest: source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
    ok 7 - source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders
      ---
      duration_ms: 182.533333
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"bff2fc1a-5908-4e77-9654-941ede62f196","attempt":1,"modelId":14,"elapsedMs":15,"outcome":"success"}
    # Subtest: expired operation recovery cannot gain another 45 seconds or release a later budget token
    ok 8 - expired operation recovery cannot gain another 45 seconds or release a later budget token
      ---
      duration_ms: 111.227791
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6a8164aa-e83f-4924-ab7d-35ef0d803e08","attempt":1,"modelId":15,"elapsedMs":15,"outcome":"success"}
    # Subtest: foreign and stale commands reject before waking a durable task
    ok 9 - foreign and stale commands reject before waking a durable task
      ---
      duration_ms: 83.1615
      type: 'test'
      ...
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"388765b8-6c25-4d46-a75f-f43d5c5db7a1","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e94cf1d7-93ca-4327-b4ce-43e3d2dfc454","attempt":1,"modelId":16,"elapsedMs":8,"outcome":"invalid_response"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"61ebee4d-75e4-470d-8aca-23a268b4b364","attempt":1,"modelId":16,"elapsedMs":0,"outcome":"success"}
# [Nest] 88902  - 10/11/2026, 1:29:27 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b1b28bb3-64dd-4819-a78d-e10c085cbd31","attempt":1,"modelId":16,"elapsedMs":4,"outcome":"invalid_response"}
    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback
    ok 10 - strict reference failures preserve complete source and block teaching and enrollment without fallback
      ---
      duration_ms: 147.01925
      type: 'test'
      ...
    1..10
ok 2 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
  ---
  duration_ms: 2226.453333
  type: 'test'
  ...
1..2
# tests 18
# suites 0
# pass 18
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5839.98075
