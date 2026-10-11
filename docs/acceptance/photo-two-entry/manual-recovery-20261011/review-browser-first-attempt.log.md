TAP version 13
# [Nest] 34574  - 10/11/2026, 1:23:46 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 34574  - 10/11/2026, 1:23:46 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7b7696eb-eee4-468a-a7a6-4885bd765d49","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 34574  - 10/11/2026, 1:23:46 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"f512c5a6-183b-4372-b72f-cefcefc45339","attempt":1,"modelId":1,"elapsedMs":3,"outcome":"invalid_response"}
# [Nest] 34574  - 10/11/2026, 1:23:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d4923266-dab1-4dcd-aa19-1631aa47b398","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 34574  - 10/11/2026, 1:23:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"74aeb0b0-48ea-4fa8-bc2f-2e21c640dfe2","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 34574  - 10/11/2026, 1:23:50 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e5466bb5-ea78-4bb4-9c64-cde620e84d33","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# Subtest: actual Vue + HTTP + PostgreSQL unsolvable recovery at 390px
not ok 1 - actual Vue + HTTP + PostgreSQL unsolvable recovery at 390px
  ---
  duration_ms: 12187.032459
  type: 'test'
  location: '/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:208:30'
  failureType: 'testCodeFailure'
  error: 'Navigation timeout of 8000 ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new Deferred (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/Deferred.ts:74:28)
    Function.create (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/Deferred.ts:29:12)
    new LifecycleWatcher (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/LifecycleWatcher.ts:149:42)
    CdpFrame.waitForNavigation (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/Frame.ts:237:21)
    CdpFrame.<anonymous> (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/decorators.ts:63:21)
    CdpPage.waitForNavigation (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Page.ts:1840:35)
    CdpPage.reload (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/Page.ts:1009:12)
    TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:212:16)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: actual Vue + HTTP + PostgreSQL connection recovery at 390px
ok 2 - actual Vue + HTTP + PostgreSQL connection recovery at 390px
  ---
  duration_ms: 2719.305291
  type: 'test'
  ...
# Subtest: actual Vue + HTTP + PostgreSQL unsolvable recovery at 1440px
not ok 3 - actual Vue + HTTP + PostgreSQL unsolvable recovery at 1440px
  ---
  duration_ms: 9893.777375
  type: 'test'
  location: '/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:208:30'
  failureType: 'testCodeFailure'
  error: 'Navigation timeout of 8000 ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new Deferred (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/Deferred.ts:74:28)
    Function.create (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/Deferred.ts:29:12)
    new LifecycleWatcher (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/LifecycleWatcher.ts:149:42)
    CdpFrame.waitForNavigation (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/Frame.ts:237:21)
    CdpFrame.<anonymous> (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/decorators.ts:63:21)
    CdpPage.waitForNavigation (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Page.ts:1840:35)
    CdpPage.reload (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/Page.ts:1009:12)
    TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:212:16)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: actual Vue + HTTP + PostgreSQL connection recovery at 1440px
not ok 4 - actual Vue + HTTP + PostgreSQL connection recovery at 1440px
  ---
  duration_ms: 9957.44475
  type: 'test'
  location: '/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:208:30'
  failureType: 'testCodeFailure'
  error: 'Navigation timeout of 8000 ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new Deferred (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/Deferred.ts:74:28)
    Function.create (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/Deferred.ts:29:12)
    new LifecycleWatcher (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/LifecycleWatcher.ts:149:42)
    CdpFrame.waitForNavigation (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/Frame.ts:237:21)
    CdpFrame.<anonymous> (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/util/decorators.ts:63:21)
    CdpPage.waitForNavigation (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/api/Page.ts:1840:35)
    CdpPage.reload (file:///private/tmp/xiangyang-photo-collection-recovery/frontend/node_modules/puppeteer-core/src/cdp/Page.ts:1009:12)
    TestContext.<anonymous> (/private/tmp/xiangyang-photo-collection-recovery/backend/.runtime/photo-recovery-real-browser.spec.ts:212:16)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..4
# tests 4
# suites 0
# pass 1
# fail 3
# cancelled 0
# skipped 0
# todo 0
# duration_ms 37923.356875
