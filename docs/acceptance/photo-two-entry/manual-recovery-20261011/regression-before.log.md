TAP version 13
# [Nest] 17960  - 10/11/2026, 10:16:19 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 17960  - 10/11/2026, 10:16:19 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"539470d1-96d9-4b79-9954-dd04955ed73a","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 17960  - 10/11/2026, 10:16:19 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6aa73bf6-258b-4aa5-9641-095f8f19c6dd","attempt":1,"modelId":1,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 17960  - 10/11/2026, 10:16:19 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4d73d1d7-c950-4c16-91f7-96dda2dbafd7","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 17960  - 10/11/2026, 10:16:19 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"df7f05a4-fe28-4fb7-a6ed-8063b5f06c5b","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 17960  - 10/11/2026, 10:16:19 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d53f06a8-a42e-4413-9aec-f2e4a4d7d761","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# Subtest: manual source edits survive reference and provider failures through retry and collection
    # Subtest: unsolvable
    not ok 1 - unsolvable
      ---
      duration_ms: 174.791208
      type: 'test'
      location: '/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:166:13'
      failureType: 'testCodeFailure'
      error: |-
        Expected values to be strictly deep-equal:
        + actual - expected
        
          {
            options: [],
            subject: '数学',
        +   title: 'source-1：解方程组 \\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}',
        -   title: '补录完整条件：解方程组 2x+y=7，x-y=2。',
            type: 'short_answer',
        +   userAnswer: '原作答'
        -   userAnswer: '人工补录原作答：x=1，y=3'
          }
        
      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected:
        title: '补录完整条件：解方程组 2x+y=7，x-y=2。'
        type: 'short_answer'
        subject: '数学'
        options:
        userAnswer: '人工补录原作答：x=1，y=3'
      actual:
        title: 'source-1：解方程组 \\begin{cases}2x+y=7,\\\\x-y=2。\\end{cases}'
        type: 'short_answer'
        subject: '数学'
        options:
        userAnswer: '原作答'
      operator: 'deepStrictEqual'
      stack: |-
        /private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:172:12
        async TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:151:77)
        async Test.run (node:internal/test_runner/test:1054:7)
        async scenario (/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:151:3)
        async TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:155:64)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
# [Nest] 17960  - 10/11/2026, 10:16:19 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 17960  - 10/11/2026, 10:16:20 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f532608e-6f41-458d-9bb3-c2f3d043a172","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 17960  - 10/11/2026, 10:16:20 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"63ed704e-d9a1-4280-ab60-275a620befc2","attempt":1,"modelId":2,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 17960  - 10/11/2026, 10:16:20 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"00013963-3207-493a-9d31-cc5064b69843","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"request_failed"}
# [Nest] 17960  - 10/11/2026, 10:16:20 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"12f8dd43-7625-44a3-909a-29e623786f31","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
    # Subtest: connection
    not ok 2 - connection
      ---
      duration_ms: 123.124959
      type: 'test'
      location: '/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:166:13'
      failureType: 'testCodeFailure'
      error: |-
        Expected values to be strictly equal:
        + actual - expected
        
        + 'source_ready'
        - 'ready'
        
      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: 'ready'
      actual: 'source_ready'
      operator: 'strictEqual'
      stack: |-
        /private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:182:12
        async TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:151:77)
        async Test.run (node:internal/test_runner/test:1054:7)
        async scenario (/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:151:3)
        async TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:155:64)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
    1..2
not ok 1 - manual source edits survive reference and provider failures through retry and collection
  ---
  duration_ms: 298.713292
  type: 'test'
  location: '/private/tmp/xiangyang-photo-collection-recovery/backend/test/photo-source-first.postgres.integration.spec.ts:173:22'
  failureType: 'subtestsFailed'
  error: '2 subtests failed'
  code: 'ERR_TEST_FAILURE'
  ...
1..1
# tests 3
# suites 0
# pass 0
# fail 3
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3020.512958
