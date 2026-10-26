# 最终评审补充：真实 HTTP 拒重

运行 `20261026-211439-92410`；通过实际认证 Controller、PostgreSQL 与 Chromium，只有远程模型响应合成。保留完整日志，仅移除行尾空格。运行前版本和修复文件摘要如下；本轮未提交修复以文件摘要绑定，不能单独用旧 HEAD 表示受测版本。

```json
{
  "head": "887e832a7b3d3c0487f9f5176e3e9b0a5ea6c1fb",
  "sources": {
    "backend/test/photo-page-agent.browser.postgres.integration.spec.ts": "8046cf7389bdfd6635790aa2eafde16a9408ce8df6987a86833aa9b5fd119e28",
    "frontend/src/views/student/PhotoStudy.vue": "5f166cbb5d9db4213c82cea52c39d25ed14762ee612cffa988cde5b5f2a9e13c",
    "frontend/test/photo-agent.browser.integration.spec.mjs": "63264fdde05e2e81b40116f385092bb9161ba8fed5d3dfa3d5b2c737ebe169d9"
  }
}
```

## summary.txt

原日志 SHA256 `d2ecea307b52df7bfa05982fcc073459dcb17ab77fe1e4452686383b8aded087`。

````text
PASS repository-safety (8s)
PASS install-backend (0s)
PASS install-frontend (1s)
PASS prisma (1s)
PASS backend-build (10s)
PASS frontend-build (10s)
PASS core-learning-browser-postgres (52s)
````
## plan.json

原日志 SHA256 `4e299f40f74833ef98291691f8b7c793ea7435aa720dfc3a664ce92b43c08582`。

````text
{"scope":"browser-postgres","components":["browser-postgres"],"base":"HEAD","reason":"组件诊断，不签发发布证明"}
````
## core-learning-browser-postgres.log

原日志 SHA256 `a99def0ddbc7c2de4dd4e289462eee5f60a2515d3e84bf9fd6b2d03888820d8e`。

````text
The files belonging to this database system will be owned by user "daoer".
This user must also own the server process.

The database cluster will be initialized with locale "C.UTF-8".
The default database encoding has accordingly been set to "UTF8".
The default text search configuration will be set to "english".

Data page checksums are disabled.

fixing permissions on existing directory /tmp/xiangyang-core-ci.kCynPk ... ok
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

    pg_ctl -D /tmp/xiangyang-core-ci.kCynPk -l logfile start

waiting for server to start.... done
server started
npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "natural_conversation", schemas "public, rag, telemetry" at "127.0.0.1:55387"

🚀  Your database is now in sync with your Prisma schema. Done in 441ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "learning_projects_test", schemas "public, rag, telemetry" at "127.0.0.1:55387"

🚀  Your database is now in sync with your Prisma schema. Done in 422ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "coach_agent_browser", schemas "public, rag, telemetry" at "127.0.0.1:55387"

🚀  Your database is now in sync with your Prisma schema. Done in 435ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "photo_agent_browser_test", schemas "public, rag, telemetry" at "127.0.0.1:55387"

🚀  Your database is now in sync with your Prisma schema. Done in 417ms

TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 6647.718
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 4070.513333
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
# duration_ms 10913.4675
Core learning browser-postgres: PASS — {"name":"browser-postgres","status":0,"signal":null,"tests":2,"passed":2,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
TAP version 13
# [Nest] 3949  - 10/26/2026, 9:15:32 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 19963.025625
  type: 'test'
  ...
# garden 320px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 430px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1024px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# garden 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 390px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# smart-blue 1440px: real upload/Agent tool/keyboard correction/focus outline/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent
# mixed ready/failed pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed
# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes
# {"boundary":"real-http-duplicate","status":200,"batchId":"8828a0ef-9cac-41a3-be2f-dd455aabc340","targetNotebookId":4,"result":[{"candidateId":"f63585a4-a8cd-4823-a42b-063261269430","wrongQuestionId":9,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"bfdd88af-6c3d-4360-a7bf-8c03afcdb882","targetNotebookId":5,"result":[{"candidateId":"5fd98567-f8f1-466c-8cb9-3005154c7f7c","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"57fb2ccf-0747-4ab1-8e5e-81fe8116264b","targetNotebookId":5,"result":[{"candidateId":"2c494840-95b3-4b04-a0b3-12292b96ed5e","wrongQuestionId":10,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"31960977-a39a-452c-9094-d037fed76d6b","targetNotebookId":5,"result":[{"candidateId":"555f363f-453f-489a-89de-fc02e5050275","wrongQuestionId":11,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"8c6f5dc9-3182-4173-a830-37eaea0d5c63","targetNotebookId":4,"result":[{"candidateId":"a44a85a6-5849-495b-83ba-177e812bbbe1","wrongQuestionId":12,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"e89645a3-c35b-4f1c-9201-89ae5449a566","targetNotebookId":5,"result":[{"candidateId":"3ff546df-4c27-4409-9ae9-254797849a83","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 32599.695291
Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning
````

## 后续提交门禁失败记录

90029406 的默认部分 CI 20261026-211808-5712：后端/前端检查、构建及真实HTTP/PG浏览器通过；受控浏览器 310通过/3失败，新增取消场景刷新后未等布局挂载便读取主题。补等待实际识别进度按钮出现，不调整超时、主题或键盘断言。以下为三个完整单例失败段；原日志 SHA256 `3f24f77378d7ff78f12c54cf2de36ca714558b5564b55c8d1a484c09fb8e0469`。

````text
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
not ok 26 - refresh restores an in-flight whole-page run and cancel binds its existing request garden 1024px
  ---
  duration_ms: 957.063625
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:162:172'
  failureType: 'testCodeFailure'
  error: 'Error: failed to find element matching selector ".app-main-layout"'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CdpElementHandle.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/ElementHandle.js:495:27)
    async CdpFrame.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:464:20)
    async CdpPage.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:456:20)
    async TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:170:18)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
not ok 28 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 390px
  ---
  duration_ms: 976.052292
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:162:172'
  failureType: 'testCodeFailure'
  error: 'Error: failed to find element matching selector ".app-main-layout"'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CdpElementHandle.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/ElementHandle.js:495:27)
    async CdpFrame.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:464:20)
    async CdpPage.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:456:20)
    async TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:170:18)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
not ok 29 - refresh restores an in-flight whole-page run and cancel binds its existing request smart-blue 1440px
  ---
  duration_ms: 873.466625
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:162:172'
  failureType: 'testCodeFailure'
  error: 'Error: failed to find element matching selector ".app-main-layout"'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CdpElementHandle.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/ElementHandle.js:495:27)
    async CdpFrame.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:464:20)
    async CdpPage.$eval (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:456:20)
    async TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/frontend/test/photo-agent.browser.integration.spec.mjs:170:18)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
````
