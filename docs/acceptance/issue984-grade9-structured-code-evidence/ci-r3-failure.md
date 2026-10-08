# 7cb5b850 backend/frontend 部分 CI（失败，未签发证明）

实际报告 `20261008-211330-35431`。后端2811通过/66环境跳过、独立PG38/38；前端664通过/352环境跳过；构建与RAG检查通过。浏览器311例中301通过、10失败，全部同一图片选择路径错误。

```text
PASS repository-safety
PASS install-backend
PASS install-frontend
PASS install-services-pi-report
PASS pi-report
PASS prisma
PASS photo-study-migration
PASS backend
PASS test-center-postgres
PASS rag-tests
PASS rag-cases
PASS backend-build
PASS install-frontend
PASS frontend
PASS frontend-build
FAIL browser
```

失败原输出摘录（工作区路径替换）：

```text
ok 133 - 登录失效清除持久化会话并取消地图，不接受旧账号流结果
  ---
  duration_ms: 742.087625
  type: 'test'
  ...
# Subtest: 拍题操作区位置统一 1440 garden
not ok 134 - 拍题操作区位置统一 1440 garden
  ---
  duration_ms: 8766.472041
  type: 'test'
  location: '<integration-worktree>/frontend/test/photo-session-math.browser.integration.spec.mjs:344:2'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 8000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file://<integration-worktree>/frontend/node_modules/puppeteer-core/lib/puppeteer/common/WaitTask.js:46:34)
    IsolatedWorld.waitForFunction (file://<integration-worktree>/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Realm.js:49:26)
    CdpFrame.waitForFunction (file://<integration-worktree>/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:580:43)
    CdpFrame.<anonymous> (file://<integration-worktree>/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForFunction (file://<integration-worktree>/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1447:37)
    file://<integration-worktree>/frontend/test/photo-session-math.browser.integration.spec.mjs:373:15
    async mapBrowser (file://<integration-worktree>/frontend/test/photo-session-math.browser.integration.spec.mjs:176:8)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: 拍题操作区位置统一 1024 garden
not ok 135 - 拍题操作区位置统一 1024 garden
  ---
```

失败浏览器原件SHA256：`de0d67f2834292b3b558f4b8a68aa421365e9843cd0b8054fa89be0c9d8ffafe`。对应页面、会话模块、测试均与当时origin/main相同；没有跳过失败项，修正测试fileURLToPath后仅重跑这10例，10/10通过。最终部分CI另按新提交签发。
