TAP version 13
# [Nest] 21003  - 10/11/2026, 10:18:55 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 21003  - 10/11/2026, 10:18:55 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7da50e7d-5e1b-4e3e-a712-50ed52bc4a2f","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 21003  - 10/11/2026, 10:18:55 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"5dc1cada-96b4-4880-b1d5-8c3c10ae30c1","attempt":1,"modelId":1,"elapsedMs":4,"outcome":"invalid_response"}
# [Nest] 21003  - 10/11/2026, 10:18:59 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"afe2651d-9dc2-416f-9739-0e408e6b229d","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 21003  - 10/11/2026, 10:18:59 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"11eb340c-45ee-4ad3-95c2-6446d3b1d641","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 21003  - 10/11/2026, 10:18:59 AM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d73f53f4-2ff7-43f3-87e7-f600e20957b1","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# Subtest: actual Vue + HTTP + PostgreSQL unsolvable recovery at 390px
not ok 1 - actual Vue + HTTP + PostgreSQL unsolvable recovery at 390px
  ---
  duration_ms: 12759.017875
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
not ok 2 - actual Vue + HTTP + PostgreSQL connection recovery at 390px
  ---
  duration_ms: 9979.622042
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
# Subtest: actual Vue + HTTP + PostgreSQL unsolvable recovery at 1440px
not ok 3 - actual Vue + HTTP + PostgreSQL unsolvable recovery at 1440px
  ---
  duration_ms: 9858.987875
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
ok 4 - actual Vue + HTTP + PostgreSQL connection recovery at 1440px
  ---
  duration_ms: 2582.3195
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 1
# fail 3
# cancelled 0
# skipped 0
# todo 0
# duration_ms 38703.359375
