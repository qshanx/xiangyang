TAP version 13
# Subtest: Grade 9 reviewable textbook entry and ordinary body warning stay usable at release widths
not ok 1 - Grade 9 reviewable textbook entry and ordinary body warning stay usable at release widths
  ---
  duration_ms: 12475.86625
  type: 'test'
  location: '<integration-worktree>/frontend/test/grade9-textbook-review.browser.integration.spec.mjs:40:1'
  failureType: 'testCodeFailure'
  error: 'KB70 页面未进入知识库：{"url":"chrome-error://chromewebdata/","text":"找不到 127.0.0.1 的网页\\n\\n找不到与以下网址对应的网页：http://127.0.0.1:5173/teacher/knowledge-base\\n\\nHTTP ERROR 404\\n重新加载"}'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/grade9-release-20261008/frontend/test/grade9-textbook-review.browser.integration.spec.mjs:191:15
    async openKnowledgeBase (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/grade9-release-20261008/frontend/test/grade9-textbook-review.browser.integration.spec.mjs:189:7)
    async TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/grade9-release-20261008/frontend/test/grade9-textbook-review.browser.integration.spec.mjs:241:7)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 12605.003959
