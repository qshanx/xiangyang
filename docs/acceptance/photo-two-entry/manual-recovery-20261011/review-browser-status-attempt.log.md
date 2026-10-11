TAP version 13
# [Nest] 35917  - 10/11/2026, 1:25:00 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 35917  - 10/11/2026, 1:25:00 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"858dc1e3-7de8-4fb1-b005-1d4f63507031","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 35917  - 10/11/2026, 1:25:00 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4b8bdecf-f235-453b-a3c7-0400bc710af9","attempt":1,"modelId":1,"elapsedMs":5,"outcome":"invalid_response"}
# [Nest] 35917  - 10/11/2026, 1:25:02 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"31f96d0a-54d3-429d-b223-2efe285adeeb","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 35917  - 10/11/2026, 1:25:02 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ebea06e7-b614-425c-87d2-ef1f9d0f4f36","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 35917  - 10/11/2026, 1:25:02 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"eaaeaba1-f0d0-480b-8651-835287afc4f7","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# Subtest: actual Vue + HTTP + PostgreSQL unsolvable recovery at 390px
not ok 1 - actual Vue + HTTP + PostgreSQL unsolvable recovery at 390px
  ---
  duration_ms: 17684.625458
  type: 'test'
  location: '/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:208:30'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 15000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/common/WaitTask.ts:77:28)
    IsolatedWorld.waitForFunction (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Realm.ts:170:22)
    CdpFrame.waitForFunction (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Frame.ts:806:36)
    CdpFrame.<anonymous> (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/decorators.ts:63:21)
    CdpPage.waitForFunction (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Page.ts:3187:29)
    TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:212:16)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: actual Vue + HTTP + PostgreSQL connection recovery at 390px
ok 2 - actual Vue + HTTP + PostgreSQL connection recovery at 390px
  ---
  duration_ms: 2919.933
  type: 'test'
  ...
# Subtest: actual Vue + HTTP + PostgreSQL unsolvable recovery at 1440px
not ok 3 - actual Vue + HTTP + PostgreSQL unsolvable recovery at 1440px
  ---
  duration_ms: 16601.107959
  type: 'test'
  location: '/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:208:30'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 15000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/common/WaitTask.ts:77:28)
    IsolatedWorld.waitForFunction (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Realm.ts:170:22)
    CdpFrame.waitForFunction (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Frame.ts:806:36)
    CdpFrame.<anonymous> (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/decorators.ts:63:21)
    CdpPage.waitForFunction (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Page.ts:3187:29)
    TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:212:16)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: actual Vue + HTTP + PostgreSQL connection recovery at 1440px
ok 4 - actual Vue + HTTP + PostgreSQL connection recovery at 1440px
  ---
  duration_ms: 2650.880666
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 2
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 42867.590208
