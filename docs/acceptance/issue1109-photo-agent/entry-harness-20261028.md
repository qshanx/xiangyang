# #1109 新录入入口回归原始证据（2026-10-28）

日志摘录仅清除行尾空白以符合仓库格式检查；完整原文件哈希保留。

范围：入口修正；真实模型质量、线上及真实 ASR 验收未完成。

## 旧入口目标失败，基线 82d7902d 加同一新入口测试

原始文件 `.runtime/local-ci/20261028-175628-77540/student-learning-browser.log`；SHA256 `5fdcbdbcf99fb7a810eeb7b3f21709eb7f0c37ff25a33f4727ff0d41407f0a16`。

```text
# Subtest: harness diagnosis: direct-collect reaches the page Agent
ok 12 - harness diagnosis: direct-collect reaches the page Agent
  ---
  duration_ms: 1320.595541
  type: 'test'
  ...
# Subtest: harness diagnosis: wrongbook-button reaches the page Agent
not ok 13 - harness diagnosis: wrongbook-button reaches the page Agent
  ---
  duration_ms: 1142.484792
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/photo-harness-entry.browser.integration.spec.mjs:12:61'
  failureType: 'testCodeFailure'
  error: |-
    {"entry":"wrongbook-button","url":"http://127.0.0.1:64658/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book?notebook=7%26status=pending&collectionStyle=manual_single&batch=harness-batch","collectionStyle":"manual_single","recognitionRequests":["/api/student/photo-study/candidates/harness-candidate/recognize"],"writes":[{"path":"/api/product-analytics/events","body":{"eventId":"d38b291a-cdd6-401d-8a39-59b644708787","module":"wrong_book","action":"module_viewed"}},{"path":"/api/student/photo-study/batches","body":{"mode":"collect","targetNotebookId":7,"collectionStyle":"manual_single","requestId":"f1975ff8-05b6-49a1-ab99-bfbeb656741f"}},{"path":"/api/student/photo-study/batches/harness-batch/pages","body":{}},{"path":"/api/student/photo-study/batches/harness-batch/candidates","body":{"regions":[{"pageId":"harness-page","rect":{"x":0,"y":0,"width":1024,"height":1536}}],"expectedRevision":2,"requestId":"2f189cea-e72a-4bdc-adf9-d79937acca53"}},{"path":"/api/student/photo-study/candidates/harness-candidate/recognize","body":{"expectedRevision":1}}],"errors":[],"scope":"Actual frontend request routing only; API storage is synthetic; no model called."}
    + actual - expected

      [
    +   '/api/student/photo-study/candidates/harness-candidate/recognize'
    -   '/api/student/photo-study/pages/harness-page/transcribe'
      ]

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    0: '/api/student/photo-study/pages/harness-page/transcribe'
  actual:
    0: '/api/student/photo-study/candidates/harness-candidate/recognize'
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/photo-harness-entry.browser.integration.spec.mjs:67:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# PHOTO_CARD_CONTRAST {"width":320,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":320,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":390,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":430,"theme":"smart-blue","border":"color(srgb 0.483922 0.578824 0.655686)","background":"rgb(255, 255, 255)","ratio":3.164482249220966}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1024,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"garden","border":"color(srgb 0.37098 0.462745 0.366275)","background":"rgb(255, 255, 255)","ratio":4.957489211754736}
# PHOTO_CARD_CONTRAST {"width":1440,"theme":"smart-blue","border":"color(srgb 0.472157 0.569412 0.670588)","background":"rgb(255, 255, 255)","ratio":3.262476297853533}

```

## 初次修复浏览器原始记录（含失败）

原始文件 `/private/tmp/xiangyang-pi-harness-inspection/entry-fix-first-browser.log`；SHA256 `82b991e634a9901a76d9937aff46d37315887a0cc3cec83bcb3d0f59f70c44e3`。

```text
# Subtest: 手机错题本进入单题收录，独立多图拍题保持原图和刷新恢复可用
not ok 81 - 手机错题本进入单题收录，独立多图拍题保持原图和刷新恢复可用
  ---
  duration_ms: 1446.618417
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/mobile-release.browser.integration.spec.mjs:292:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected

    + null
    - 'manual_single'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 'manual_single'
  actual: ~
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/mobile-release.browser.integration.spec.mjs:415:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 320px
ok 82 - wrongbook upload, whole-page review, explicit collection and refresh at 320px
  ---
  duration_ms: 3546.306708
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 390px
ok 83 - wrongbook upload, whole-page review, explicit collection and refresh at 390px
  ---
  duration_ms: 3544.96325
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 430px
ok 84 - wrongbook upload, whole-page review, explicit collection and refresh at 430px
  ---
  duration_ms: 3530.151791
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1024px
ok 85 - wrongbook upload, whole-page review, explicit collection and refresh at 1024px
  ---
  duration_ms: 2140.044541
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1440px
ok 86 - wrongbook upload, whole-page review, explicit collection and refresh at 1440px
  ---
  duration_ms: 2275.819791
  type: 'test'
  ...
# Subtest: failed whole-page recognition stays manual until the user explicitly adds a frame
ok 87 - failed whole-page recognition stays manual until the user explicitly adds a frame
  ---
  duration_ms: 2234.477583
  type: 'test'
  ...
# Subtest: editing a whole-page source clears its old answer and retains the original model judgment after review
ok 88 - editing a whole-page source clears its old answer and retains the original model judgment after review
  ---
  duration_ms: 2343.397959
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
ok 89 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
  ---
  duration_ms: 1250.160166
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
ok 90 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
  ---
  duration_ms: 1390.866583
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
ok 91 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
  ---
  duration_ms: 1422.928875
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
ok 92 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
  ---
  duration_ms: 1532.655667
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
ok 93 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
  ---
  duration_ms: 1084.868709
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
ok 94 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
  ---
  duration_ms: 1384.167542
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
ok 95 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
  ---
  duration_ms: 1437.561834
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: direct-collect 1440px
ok 97 - photo entry preserves recognition routing: direct-collect 1440px
  ---
  duration_ms: 1580.651958
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: legacy-manual 1440px
ok 98 - photo entry preserves recognition routing: legacy-manual 1440px
  ---
  duration_ms: 1526.277375
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 320px
ok 99 - photo entry preserves recognition routing: wrongbook-button 320px
  ---
  duration_ms: 2322.785125
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 390px
ok 100 - photo entry preserves recognition routing: wrongbook-button 390px
  ---
  duration_ms: 1189.05775
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 430px
ok 101 - photo entry preserves recognition routing: wrongbook-button 430px
  ---
  duration_ms: 1292.371542
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1024px
ok 102 - photo entry preserves recognition routing: wrongbook-button 1024px
  ---
  duration_ms: 1408.481708
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1440px
ok 103 - photo entry preserves recognition routing: wrongbook-button 1440px
  ---
  duration_ms: 1098.254125
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Subtest: protected merge and explicit whole-page supplement retain successor review workspace
ok 146 - protected merge and explicit whole-page supplement retain successor review workspace
  ---
  duration_ms: 4257.286167
  type: 'test'
  ...
# Subtest: photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
ok 287 - photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
  ---
  duration_ms: 1288.616958
  type: 'test'
  ...

```

## 精确 d0899e49 门禁失败（不得算通过）

原始文件 `.runtime/local-ci/20261028-190108-4484/student-learning-browser.log`；SHA256 `39f2bafd737f631bf6b1c67579fdb2582c1da82f15666c28cd7049ac80d44260`。

```text
# Subtest: photo entry preserves recognition routing: wrongbook-button 1024px
not ok 102 - photo entry preserves recognition routing: wrongbook-button 1024px
  ---
  duration_ms: 9490.250917
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/photo-harness-entry.browser.integration.spec.mjs:13:43'
  failureType: 'testCodeFailure'
  error: 'Timed out after waiting 8000ms'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/common/util.js:232:19
    file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/third_party/rxjs/rxjs.js:1944:31
    OperatorSubscriber2._this._next (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/third_party/rxjs/rxjs.js:1001:9)
    Subscriber2.next (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/third_party/rxjs/rxjs.js:704:12)
    AsyncAction2.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/third_party/rxjs/rxjs.js:2288:20)
    AsyncAction2._execute (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/third_party/rxjs/rxjs.js:1368:12)
    AsyncAction2.execute (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/third_party/rxjs/rxjs.js:1357:22)
    AsyncScheduler2.flush (file:///Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/puppeteer-core/lib/third_party/rxjs/rxjs.js:1435:26)
    listOnTimeout (node:internal/timers:585:17)
    process.processTimers (node:internal/timers:521:7)
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
not ok 327 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 45001.932084
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:124:1'
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 45000ms'
  code: 'ERR_TEST_FAILURE'
  ...

```

## 9a02449b 相同受测文件：真实按钮→业务 HTTP/PostgreSQL（受控模型）

原始文件 `.runtime/local-ci/20261028-191425-36048/core-learning-browser-postgres.log`；SHA256 `b7c107bff54f6e099cb6b1248df79041f081a346a5f770ea9f0fcf12009e6053`。

```text
The files belonging to this database system will be owned by user "daoer".
This user must also own the server process.

The database cluster will be initialized with locale "C.UTF-8".
The default database encoding has accordingly been set to "UTF8".
The default text search configuration will be set to "english".

Data page checksums are disabled.

fixing permissions on existing directory /tmp/xiangyang-core-ci.JX3fAg ... ok
creating subdirectories ... ok
selecting dynamic shared memory implementation ... posix
selecting default max_connections ... 100
selecting default shared_buffers ... 128MB
selecting default time zone ... Asia/Shanghai
creating configuration files ... ok
running bootstrap script ... ok
performing post-bootstrap initialization ... ok
syncing data to disk ... ok

Success. You can now start the database server using:

    pg_ctl -D /tmp/xiangyang-core-ci.JX3fAg -l logfile start

waiting for server to start.... done
server started
npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "natural_conversation", schemas "public, rag, telemetry" at "127.0.0.1:51910"

🚀  Your database is now in sync with your Prisma schema. Done in 599ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "learning_projects_test", schemas "public, rag, telemetry" at "127.0.0.1:51910"

🚀  Your database is now in sync with your Prisma schema. Done in 556ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "coach_agent_browser", schemas "public, rag, telemetry" at "127.0.0.1:51910"

🚀  Your database is now in sync with your Prisma schema. Done in 555ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "photo_agent_browser_test", schemas "public, rag, telemetry" at "127.0.0.1:51910"

🚀  Your database is now in sync with your Prisma schema. Done in 504ms

TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 9021.842333
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 4904.617917
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 14142.712
Core learning browser-postgres: PASS — {"name":"browser-postgres","status":0,"signal":null,"tests":2,"passed":2,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
TAP version 13
# [Nest] 47731  - 10/28/2026, 7:15:32 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 21062.431375
  type: 'test'
  ...
# garden 320px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 430px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1024px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# mixed ready/failed pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
# {"boundary":"real-http-duplicate","status":200,"batchId":"f7c543b3-6c3a-4276-bc69-4a077f96586b","targetNotebookId":4,"result":[{"candidateId":"a60a893f-a020-4ea2-a39f-df44ff1b7806","wrongQuestionId":9,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"72bab4f2-6fac-4f9b-8c1d-6448e7d86e99","targetNotebookId":5,"result":[{"candidateId":"2a8507a6-ffd2-4b14-8a5d-cc0858d7334f","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"1f94d83c-efc1-483c-aafd-9c69014c6352","targetNotebookId":5,"result":[{"candidateId":"489740c7-cb37-4d36-bc08-03a9789a814a","wrongQuestionId":10,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"05a36fd7-0595-4c5a-a1f1-7a2f29aa42a7","targetNotebookId":5,"result":[{"candidateId":"719b5a12-a4a8-43b1-81f0-f04327508913","wrongQuestionId":11,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"ed22cb9b-ae8a-4cef-9834-64649deb9ac6","targetNotebookId":4,"result":[{"candidateId":"82f1543e-8f80-4284-ae58-8508c4b9bf6b","wrongQuestionId":12,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"f8764eda-ee43-4bf9-b9f3-19590a4e5c38","targetNotebookId":5,"result":[{"candidateId":"c0376b7c-0867-4f77-9aee-61e58df2a079","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 33261.285583
Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning

```

受测文件内容指纹：
```text
abe92af3720c02f8e03ffbf6cf2e2fed49e3496d25b21ac3d82697b29ff1f07d  frontend/src/views/student/WrongBook.vue
72ba33eb9778dbf33bfaa0edfddb0241e85c497590dcc4325e5232c51a981efe  frontend/test/photo-harness-entry.browser.integration.spec.mjs
d7e3d0b5fd0fe34ec361898f2f20975a3d4e7d4cdb4e4941fbdf46058f594874  backend/test/photo-page-agent.browser.postgres.integration.spec.ts
```

## 9a02449b 浏览器实际请求轨迹

本轮合成 API 分流诊断，故意在首个模型请求返回 400；不能代替真实数据库链路。

### direct-collect-1440.json
```json
{
  "entry": "direct-collect",
  "width": 1440,
  "url": "http://127.0.0.1:54832/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book&batch=harness-batch",
  "collectionStyle": "batch",
  "recognitionRequests": [
    "/api/student/photo-study/pages/harness-page/transcribe"
  ],
  "writes": [
    {
      "path": "/api/student/photo-study/batches",
      "body": {
        "mode": "collect",
        "targetNotebookId": 7,
        "requestId": "9f41dcf2-33c3-4056-983f-c49df8a71a96"
      }
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/pages",
      "body": {}
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/acquisition",
      "body": {
        "action": "end",
        "expectedRevision": 2,
        "requestId": "ffcf0d0c-278a-4444-afa8-b2a4782ad545"
      }
    },
    {
      "path": "/api/student/photo-study/pages/harness-page/transcribe",
      "body": {
        "expectedBatchRevision": 3,
        "requestId": "82ada68a-e93a-4a09-a088-f2daf6bf4703"
      }
    }
  ],
  "errors": [],
  "scope": "Actual frontend request routing only; API storage is synthetic; no model called."
}
```

### legacy-manual-1440.json
```json
{
  "entry": "legacy-manual",
  "width": 1440,
  "url": "http://127.0.0.1:54832/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book&collectionStyle=manual_single&batch=harness-batch",
  "collectionStyle": "manual_single",
  "recognitionRequests": [
    "/api/student/photo-study/candidates/harness-candidate/recognize"
  ],
  "writes": [
    {
      "path": "/api/student/photo-study/batches",
      "body": {
        "mode": "collect",
        "targetNotebookId": 7,
        "collectionStyle": "manual_single",
        "requestId": "106b4d53-9662-4a12-9884-a375f2ba60fc"
      }
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/pages",
      "body": {}
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/candidates",
      "body": {
        "regions": [
          {
            "pageId": "harness-page",
            "rect": {
              "x": 0,
              "y": 0,
              "width": 1024,
              "height": 1536
            }
          }
        ],
        "expectedRevision": 2,
        "requestId": "a05fa0b3-de8e-4947-9ab2-f5befbcbf69d"
      }
    },
    {
      "path": "/api/student/photo-study/candidates/harness-candidate/recognize",
      "body": {
        "expectedRevision": 1
      }
    }
  ],
  "errors": [],
  "scope": "Actual frontend request routing only; API storage is synthetic; no model called."
}
```

### wrongbook-button-1024.json
```json
{
  "entry": "wrongbook-button",
  "width": 1024,
  "url": "http://127.0.0.1:54832/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book?notebook=7%26status=pending&batch=harness-batch",
  "collectionStyle": "batch",
  "recognitionRequests": [
    "/api/student/photo-study/pages/harness-page/transcribe"
  ],
  "writes": [
    {
      "path": "/api/product-analytics/events",
      "body": {
        "eventId": "b4524030-c352-4d18-8634-f816aa77f9dc",
        "module": "wrong_book",
        "action": "module_viewed"
      }
    },
    {
      "path": "/api/student/photo-study/batches",
      "body": {
        "mode": "collect",
        "targetNotebookId": 7,
        "requestId": "bffd9af1-6786-4278-84b2-ebdd6b834bf9"
      }
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/pages",
      "body": {}
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/acquisition",
      "body": {
        "action": "end",
        "expectedRevision": 2,
        "requestId": "e6c224f0-5441-4201-9faa-c751c22d8c23"
      }
    },
    {
      "path": "/api/student/photo-study/pages/harness-page/transcribe",
      "body": {
        "expectedBatchRevision": 3,
        "requestId": "ab7a31a2-c3a2-45ef-9d12-a577f5be068b"
      }
    }
  ],
  "errors": [],
  "scope": "Actual frontend request routing only; API storage is synthetic; no model called."
}
```

### wrongbook-button-1440.json
```json
{
  "entry": "wrongbook-button",
  "width": 1440,
  "url": "http://127.0.0.1:54832/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book?notebook=7%26status=pending&batch=harness-batch",
  "collectionStyle": "batch",
  "recognitionRequests": [
    "/api/student/photo-study/pages/harness-page/transcribe"
  ],
  "writes": [
    {
      "path": "/api/product-analytics/events",
      "body": {
        "eventId": "86788777-b436-4291-a1b7-76ab19abeb27",
        "module": "wrong_book",
        "action": "module_viewed"
      }
    },
    {
      "path": "/api/student/photo-study/batches",
      "body": {
        "mode": "collect",
        "targetNotebookId": 7,
        "requestId": "2dd8a9d4-fa3f-4a44-bb8e-065e37713817"
      }
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/pages",
      "body": {}
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/acquisition",
      "body": {
        "action": "end",
        "expectedRevision": 2,
        "requestId": "f46c1205-0ef8-424a-8322-f103b06981ca"
      }
    },
    {
      "path": "/api/student/photo-study/pages/harness-page/transcribe",
      "body": {
        "expectedBatchRevision": 3,
        "requestId": "38c36c94-5551-4242-a3eb-063e134d0d42"
      }
    }
  ],
  "errors": [],
  "scope": "Actual frontend request routing only; API storage is synthetic; no model called."
}
```

### wrongbook-button-320.json
```json
{
  "entry": "wrongbook-button",
  "width": 320,
  "url": "http://127.0.0.1:54832/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book?notebook=7%26status=pending&batch=harness-batch",
  "collectionStyle": "batch",
  "recognitionRequests": [
    "/api/student/photo-study/pages/harness-page/transcribe"
  ],
  "writes": [
    {
      "path": "/api/product-analytics/events",
      "body": {
        "eventId": "20e8f2d8-1778-4b36-af50-d18d1529d939",
        "module": "wrong_book",
        "action": "module_viewed"
      }
    },
    {
      "path": "/api/student/photo-study/batches",
      "body": {
        "mode": "collect",
        "targetNotebookId": 7,
        "requestId": "f90e8cd1-905a-4c12-8237-01c4da65edf8"
      }
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/pages",
      "body": {}
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/acquisition",
      "body": {
        "action": "end",
        "expectedRevision": 2,
        "requestId": "d6df04c9-c12f-4eb7-96d9-51913345638e"
      }
    },
    {
      "path": "/api/student/photo-study/pages/harness-page/transcribe",
      "body": {
        "expectedBatchRevision": 3,
        "requestId": "1c0fe0c9-cc82-4120-ad8b-634723fc0cff"
      }
    }
  ],
  "errors": [],
  "scope": "Actual frontend request routing only; API storage is synthetic; no model called."
}
```

### wrongbook-button-390.json
```json
{
  "entry": "wrongbook-button",
  "width": 390,
  "url": "http://127.0.0.1:54832/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book?notebook=7%26status=pending&batch=harness-batch",
  "collectionStyle": "batch",
  "recognitionRequests": [
    "/api/student/photo-study/pages/harness-page/transcribe"
  ],
  "writes": [
    {
      "path": "/api/product-analytics/events",
      "body": {
        "eventId": "ae8b426d-4e39-4da2-82a2-24d442f0c8cc",
        "module": "wrong_book",
        "action": "module_viewed"
      }
    },
    {
      "path": "/api/student/photo-study/batches",
      "body": {
        "mode": "collect",
        "targetNotebookId": 7,
        "requestId": "a330fb4d-5339-4052-9538-d7bf05507e88"
      }
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/pages",
      "body": {}
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/acquisition",
      "body": {
        "action": "end",
        "expectedRevision": 2,
        "requestId": "290f6212-dd75-490a-9be9-749801cced73"
      }
    },
    {
      "path": "/api/student/photo-study/pages/harness-page/transcribe",
      "body": {
        "expectedBatchRevision": 3,
        "requestId": "de573cdc-b554-483c-bbe0-8d232a2c3086"
      }
    }
  ],
  "errors": [],
  "scope": "Actual frontend request routing only; API storage is synthetic; no model called."
}
```

### wrongbook-button-430.json
```json
{
  "entry": "wrongbook-button",
  "width": 430,
  "url": "http://127.0.0.1:54832/student/photo-study?mode=collect&notebook=7&returnTo=/student/wrong-book?notebook=7%26status=pending&batch=harness-batch",
  "collectionStyle": "batch",
  "recognitionRequests": [
    "/api/student/photo-study/pages/harness-page/transcribe"
  ],
  "writes": [
    {
      "path": "/api/product-analytics/events",
      "body": {
        "eventId": "ff9bfcf6-ab5c-46b6-b4a2-611f742825bd",
        "module": "wrong_book",
        "action": "module_viewed"
      }
    },
    {
      "path": "/api/student/photo-study/batches",
      "body": {
        "mode": "collect",
        "targetNotebookId": 7,
        "requestId": "b80514ce-b99a-4817-b21f-c3413ccc190b"
      }
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/pages",
      "body": {}
    },
    {
      "path": "/api/student/photo-study/batches/harness-batch/acquisition",
      "body": {
        "action": "end",
        "expectedRevision": 2,
        "requestId": "a0e7b454-efa1-48c4-b50b-b779062a2e59"
      }
    },
    {
      "path": "/api/student/photo-study/pages/harness-page/transcribe",
      "body": {
        "expectedBatchRevision": 3,
        "requestId": "708cc7bd-f9c1-443f-9eb6-8004671f2604"
      }
    }
  ],
  "errors": [],
  "scope": "Actual frontend request routing only; API storage is synthetic; no model called."
}
```

## 精确提交 9a02449bcd945266fe3d994dd86acc319ac043ea：默认部分 CI 全绿

受测提交含入口、稳定点击及真实数据库按钮路径。后续仅添加本证据文档和截图，代码文件指纹未改变。范围 backend-student-learning、frontend-student-learning；未运行全仓 full。

### .runtime/local-ci/20261028-191706-49829/summary.txt
```text
PASS repository-safety (18s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS prisma (3s)
PASS photo-study-migration (94s)
PASS backend-student-learning (194s)
PASS backend-build (11s)
PASS install-frontend (0s)
PASS frontend-student-learning (4s)
PASS frontend-build (0s)
PASS student-learning-browser (476s)
PASS core-learning-browser-postgres (55s)

```

### artifacts/core-learning/browser.json
```text
{
  "name": "browser",
  "status": 0,
  "signal": null,
  "tests": 427,
  "passed": 427,
  "failed": 0,
  "skipped": 0,
  "cancelled": 0,
  "todo": 0,
  "success": true
}

```

### .runtime/local-ci/20261028-191706-49829/core-learning-browser-postgres.log
```text
The files belonging to this database system will be owned by user "daoer".
This user must also own the server process.

The database cluster will be initialized with locale "C.UTF-8".
The default database encoding has accordingly been set to "UTF8".
The default text search configuration will be set to "english".

Data page checksums are disabled.

fixing permissions on existing directory /tmp/xiangyang-core-ci.9PEt1O ... ok
creating subdirectories ... ok
selecting dynamic shared memory implementation ... posix
selecting default max_connections ... 100
selecting default shared_buffers ... 128MB
selecting default time zone ... Asia/Shanghai
creating configuration files ... ok
running bootstrap script ... ok
performing post-bootstrap initialization ... ok
syncing data to disk ... ok

Success. You can now start the database server using:

    pg_ctl -D /tmp/xiangyang-core-ci.9PEt1O -l logfile start

waiting for server to start.... done
server started
npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "natural_conversation", schemas "public, rag, telemetry" at "127.0.0.1:57170"

🚀  Your database is now in sync with your Prisma schema. Done in 483ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "learning_projects_test", schemas "public, rag, telemetry" at "127.0.0.1:57170"

🚀  Your database is now in sync with your Prisma schema. Done in 539ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "coach_agent_browser", schemas "public, rag, telemetry" at "127.0.0.1:57170"

🚀  Your database is now in sync with your Prisma schema. Done in 470ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "photo_agent_browser_test", schemas "public, rag, telemetry" at "127.0.0.1:57170"

🚀  Your database is now in sync with your Prisma schema. Done in 637ms

TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 7506.254334
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 4583.935834
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 12292.458959
Core learning browser-postgres: PASS — {"name":"browser-postgres","status":0,"signal":null,"tests":2,"passed":2,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
TAP version 13
# [Nest] 77713  - 10/28/2026, 7:30:50 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 22457.92825
  type: 'test'
  ...
# garden 320px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 430px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1024px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning/photo-page-agent
# mixed ready/failed pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
# {"boundary":"real-http-duplicate","status":200,"batchId":"d4f8ddc3-3b9f-4e81-851f-ba896208cb78","targetNotebookId":4,"result":[{"candidateId":"ffcf785e-cbe0-43b4-b0f4-52c06c4b2a67","wrongQuestionId":9,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"8c96f9a1-bad1-4107-8c91-7415a772fabb","targetNotebookId":5,"result":[{"candidateId":"637a4334-8bf0-4f7d-bd3b-9f72c286364b","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"47f03678-4ee7-4744-a6e9-a192f87510c8","targetNotebookId":5,"result":[{"candidateId":"06e4c512-4dc8-4db2-8edf-62c4a2c81697","wrongQuestionId":10,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"ed3964ca-a0b6-4b8b-a352-b6d919c78664","targetNotebookId":5,"result":[{"candidateId":"5ec01aaa-83c3-47e6-b172-49d9af2e3244","wrongQuestionId":11,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"b250352f-327f-4b6c-bb51-be8e1a1b6e9a","targetNotebookId":4,"result":[{"candidateId":"b406b202-e185-4264-b7ae-da4b5d3bf7d0","wrongQuestionId":12,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"8bcae92b-5aff-4cf0-a4a8-7623df5aef60","targetNotebookId":5,"result":[{"candidateId":"6f4adc62-1915-4782-b18a-3eef8fedfb02","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 32967.9325
Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning

```

### 浏览器实际执行记录（原始相关用例输出）

完整原始日志 SHA256 `bb635800234f0326e5a02651d90664cba228a18781c0dd66eea55fb19d04fa1c`。
```text
# Subtest: AI 教练无语音提示保留草稿并可重录 320
ok 45 - AI 教练无语音提示保留草稿并可重录 320
  ---
  duration_ms: 2257.84525
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 390
ok 46 - AI 教练无语音提示保留草稿并可重录 390
  ---
  duration_ms: 2369.947708
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 430
ok 47 - AI 教练无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1946.651125
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1024
ok 48 - AI 教练无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1989.340125
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1440
ok 49 - AI 教练无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 2053.268084
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 320px
ok 82 - wrongbook upload, whole-page review, explicit collection and refresh at 320px
  ---
  duration_ms: 2890.052708
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 390px
ok 83 - wrongbook upload, whole-page review, explicit collection and refresh at 390px
  ---
  duration_ms: 2410.656208
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 430px
ok 84 - wrongbook upload, whole-page review, explicit collection and refresh at 430px
  ---
  duration_ms: 2641.044125
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1024px
ok 85 - wrongbook upload, whole-page review, explicit collection and refresh at 1024px
  ---
  duration_ms: 2030.694042
  type: 'test'
  ...
# Subtest: wrongbook upload, whole-page review, explicit collection and refresh at 1440px
ok 86 - wrongbook upload, whole-page review, explicit collection and refresh at 1440px
  ---
  duration_ms: 2113.222625
  type: 'test'
  ...
# Subtest: failed whole-page recognition stays manual until the user explicitly adds a frame
ok 87 - failed whole-page recognition stays manual until the user explicitly adds a frame
  ---
  duration_ms: 1373.321917
  type: 'test'
  ...
# Subtest: editing a whole-page source clears its old answer and retains the original model judgment after review
ok 88 - editing a whole-page source clears its old answer and retains the original model judgment after review
  ---
  duration_ms: 2481.871
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
ok 89 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 320px
  ---
  duration_ms: 1218.73375
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
ok 90 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 390px
  ---
  duration_ms: 1419.184041
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
ok 91 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 430px
  ---
  duration_ms: 1312.77
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
ok 92 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
  ---
  duration_ms: 1336.648625
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
ok 93 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1440px
  ---
  duration_ms: 1540.2525
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
ok 94 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
  ---
  duration_ms: 1698.370834
  type: 'test'
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
ok 95 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
  ---
  duration_ms: 1590.245709
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: direct-collect 1440px
ok 97 - photo entry preserves recognition routing: direct-collect 1440px
  ---
  duration_ms: 1481.960625
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: legacy-manual 1440px
ok 98 - photo entry preserves recognition routing: legacy-manual 1440px
  ---
  duration_ms: 1445.583875
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 320px
ok 99 - photo entry preserves recognition routing: wrongbook-button 320px
  ---
  duration_ms: 1772.941125
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 390px
ok 100 - photo entry preserves recognition routing: wrongbook-button 390px
  ---
  duration_ms: 1603.658875
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 430px
ok 101 - photo entry preserves recognition routing: wrongbook-button 430px
  ---
  duration_ms: 1730.2085
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1024px
ok 102 - photo entry preserves recognition routing: wrongbook-button 1024px
  ---
  duration_ms: 1365.667375
  type: 'test'
  ...
# Subtest: photo entry preserves recognition routing: wrongbook-button 1440px
ok 103 - photo entry preserves recognition routing: wrongbook-button 1440px
  ---
  duration_ms: 1452.643
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Subtest: protected merge and explicit whole-page supplement retain successor review workspace
ok 146 - protected merge and explicit whole-page supplement retain successor review workspace
  ---
  duration_ms: 4165.278875
  type: 'test'
  ...
# Subtest: 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 176 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
  ---
  duration_ms: 1870.732583
  type: 'test'
  ...
# Subtest: photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
ok 287 - photo wait state: delayed whole-page recognition keeps the uploaded original and exposes cancel
  ---
  duration_ms: 1175.124
  type: 'test'
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
ok 327 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 22863.662208
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 368 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1294.640208
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 320
ok 369 - 错题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1599.344917
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 390
ok 370 - 错题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1751.976542
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 430
ok 371 - 错题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1772.436
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1024
ok 372 - 错题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1799.890958
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1440
ok 373 - 错题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1798.642542
  type: 'test'
  ...
# Subtest: 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
ok 375 - 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
  ---
  duration_ms: 1535.562834
  type: 'test'
  ...
# Subtest: 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 397 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
  ---
  duration_ms: 1472.965541
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 398 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1591.229
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 399 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1689.861208
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 400 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1559.018625
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 401 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1645.161583
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 402 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1600.89425
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 403 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 4042.678041
  type: 'test'
  ...
# Subtest: 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 407 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
  ---
  duration_ms: 7849.482375
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 409 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1103.039583
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 411 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 644.613875
  type: 'test'
  ...

```

截图保留在本地 artifacts/core-learning/photo-harness-entry/，以下为内容指纹，未作为版本内图片发布：

- `artifacts/core-learning/photo-harness-entry/whole-page-review-390.png` SHA256 `58d56c901b78f59acde7cdd15361a14f533d42e2a8aa1c0c3c5b2153ba2e66b3`

- `artifacts/core-learning/photo-harness-entry/whole-page-review-1440.png` SHA256 `6a161802fe97b79faf0baf2242b4b020e08900ad9ef65bb43da94af2fa45a6ba`

## 9a02449b 本轮真实 HTTP/PostgreSQL 截图

以下更新既有验收图片为本轮实际错题本按钮路径截图；历史版本仍可在 Git 历史查看。模型响应与数据为合成，仅验证本地业务链路。

![review-garden-1024](review-garden-1024.png)

SHA256 `029399af7b5d8415249ca810e037fc5c9fb2fde13fbe549f86786a14dc13acba`

![review-garden-1440](review-garden-1440.png)

SHA256 `16299fec5950bf53bfe640e33b8847e94fa5ce25dd45e0e939a17056676d8bd0`

![review-garden-320](review-garden-320.png)

SHA256 `7092d1881c62f3b8e8f1e9bfd6162587f0afee00cf8e7c6bae6540dbdd32291d`

![review-garden-390](review-garden-390.png)

SHA256 `955575f1d4c43f00b4706af5fe6609e844cecac8271fb61da6a173699769ccdf`

![review-garden-430](review-garden-430.png)

SHA256 `211e0bd3dab6c5a8eb3f6ed458061553435fa03ab2496980c24ca4b3a7f972f1`

![review-smart-blue-1440](review-smart-blue-1440.png)

SHA256 `f9d59b491b8dc30cf0a72fed91ff59015c8c6daa885a2552422e395c4f57500a`

![review-smart-blue-390](review-smart-blue-390.png)

SHA256 `6ce0ff1486b49bf1957b97c9a2c3ba5536ec01cfb5bec4e0074a8542539a3366`
