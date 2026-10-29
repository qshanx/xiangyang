# 独立评审缺陷回归证据

对应[完整评审](review-2026-10-29.md)，本记录保留首次业务失败，不以随后的编译错误作为行为红例。原生产行为来自固定c50e38f9；只追加回归测试后执行，未回退真实工作区。

## 固定输入与源码

两个生产文件与测试文件的指纹如下。后续绿色必须沿用同一测试与合成输入；如用例改变，另行写明，不能据此直接消除红例。

```json
{
  "beforeRef": "c50e38f9aaac85bd49218c33fa0a9f0b0b785613",
  "beforeSourceSha256": {
    "backend/src/student/student.service.ts": "3a1d723809daf7f9eb40f42aac732dee23a28c309881c9cbee8b7fbf89c1d7c7",
    "frontend/src/views/student/AiTeacher.vue": "85a6461026708f7d08f52d316e1018de6cd177deb819f5f62f6936251ebc5c79"
  },
  "candidateSourceSha256": {
    "backend/src/student/student.service.ts": "8cb64de5827d931b0df655896ce7efb273b357d0c66a06028f3a7dc9f36a0e56",
    "frontend/src/views/student/AiTeacher.vue": "7ad4ed68096d1b790b508e1bedae07127544da2004f5ba2a9cb4063549eda514"
  },
  "sameTestsSha256": {
    "backend/test/coach-agent.postgres.integration.spec.ts": "2eab09a295709d718e3a9d5bf4fe5fa2ebfdd68d47c67b89664680273fc05551",
    "frontend/test/coach-agent-ui.browser.integration.spec.mjs": "7af92183535355d36d976cbc8e9623df41807147f3381ce69de573c41d2b5c23",
    "frontend/test/coach-agent-owner.browser.integration.spec.mjs": "a86f3d88cafc3d947a73aa1874ea3f15c01f2da0cc832866072dcd7be3b438e7"
  }
}
```

## 后端红例

命令 `CAPTURE_SCREENSHOTS=/tmp/coach-group-cards-review-screenshots bash scripts/local-ci.sh --check coach-agent`，报告`.runtime/local-ci/20261029-080642-89726/`，退出1。两个实际Controller/owner/PG子例均在正文为空与安全GET文字不等的业务断言失败；61项58通过、3失败（两个子例及其父例），0跳过。

```text
    # Subtest: v1 HTTP SSE retry of a v2 pure-UI continuation keeps the original v1 submission and returns one safe readable projection
    not ok 1 - v1 HTTP SSE retry of a v2 pure-UI continuation keeps the original v1 submission and returns one safe readable projection
      ---
      duration_ms: 114.7195
      type: 'test'
      location: '/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/backend/test/coach-agent.postgres.integration.spec.ts:178:17'
      failureType: 'testCodeFailure'
      error: |-
        v1 SSE must return the same readable projection as the saved GET, including pure UI
        + actual - expected

        + ''
        - '\n' +
        -   '卡在哪一步？\n' +
        -   '• 读题\n' +
        -   '• 条件\n' +
        -   '• 公式\n' +
        -   '• 计算\n' +
        -   '• 检查\n' +
        -   '\n' +
        -   '恢复流程唯一标题\n' +
        -   '读取原始条件；检查对应关系\n' +
        -   '读取原始条件 → 检查对应关系\n' +
        -   '\n' +
        -   '恢复步骤唯一标题\n' +
        -   '1. 观察已知：保留这一步的解释。\n' +
        -   '\n' +
        -   '恢复图形唯一标题（图形请使用新版页面查看）\n'

      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: |-

        卡在哪一步？
        • 读题
        • 条件
        • 公式
        • 计算
        • 检查

        恢复流程唯一标题
        读取原始条件；检查对应关系
        读取原始条件 → 检查对应关系

        恢复步骤唯一标题
        1. 观察已知：保留这一步的解释。

        恢复图形唯一标题（图形请使用新版页面查看）

      actual: ''
      operator: 'strictEqual'
      stack: |-
        TestContext.<anonymous> (/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/backend/test/coach-agent.postgres.integration.spec.ts:210:14)
        async Test.run (node:internal/test_runner/test:1054:7)
        async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/backend/test/coach-agent.postgres.integration.spec.ts:159:5)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
    # Subtest: v1 non-streaming first recovery of a v2 pure-UI continuation returns a safe public projection without altering the saved body
    not ok 2 - v1 non-streaming first recovery of a v2 pure-UI continuation returns a safe public projection without altering the saved body
      ---
      duration_ms: 57.274125
      type: 'test'
      location: '/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/backend/test/coach-agent.postgres.integration.spec.ts:246:17'
      failureType: 'testCodeFailure'
      error: |-
        non-streaming first recovery must return the same safe text as GET
        + actual - expected

        + ''
        - '\n' +
        -   '卡在哪一步？\n' +
        -   '• 读题\n' +
        -   '• 条件\n' +
        -   '• 公式\n' +
        -   '• 计算\n' +
        -   '• 检查\n' +
        -   '\n' +
        -   '非流式恢复流程唯一标题\n' +
        -   '读取原始条件；检查对应关系\n' +
        -   '读取原始条件 → 检查对应关系\n' +
        -   '\n' +
        -   '非流式恢复步骤唯一标题\n' +
        -   '1. 观察已知：保留这一步的解释。\n' +
        -   '\n' +
        -   '非流式恢复图形唯一标题（图形请使用新版页面查看）\n'

      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: |-

        卡在哪一步？
        • 读题
        • 条件
        • 公式
        • 计算
        • 检查

        非流式恢复流程唯一标题
        读取原始条件；检查对应关系
        读取原始条件 → 检查对应关系

        非流式恢复步骤唯一标题
        1. 观察已知：保留这一步的解释。

        非流式恢复图形唯一标题（图形请使用新版页面查看）

      actual: ''
      operator: 'strictEqual'
      stack: |-
        TestContext.<anonymous> (/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/backend/test/coach-agent.postgres.integration.spec.ts:251:14)
        async Test.run (node:internal/test_runner/test:1054:7)
        async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/backend/test/coach-agent.postgres.integration.spec.ts:215:5)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_complete elapsedMs=1 chars=32 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_complete elapsedMs=1 chars=56 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_complete elapsedMs=1 chars=311 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_complete elapsedMs=1 chars=311 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:15 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_complete elapsedMs=0 chars=311 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_complete elapsedMs=1 chars=32 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_complete elapsedMs=1 chars=56 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=model_complete elapsedMs=1 chars=32 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=model_complete elapsedMs=1 chars=56 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=model_complete elapsedMs=0 chars=412 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=27 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=27 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=27 mode=stream stage=model_complete elapsedMs=0 chars=412 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=28 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=28 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=28 mode=stream stage=model_complete elapsedMs=1 chars=412 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=29 messageCount=3 totalChars=658
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=30 messageCount=3 totalChars=658
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=31 messageCount=3 totalChars=658
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=32 messageCount=3 totalChars=658
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=33 messageCount=3 totalChars=658
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=34 messageCount=3 totalChars=772
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=35 messageCount=3 totalChars=772
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=36 messageCount=3 totalChars=772
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=37 messageCount=3 totalChars=772
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=38 messageCount=3 totalChars=772
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=39 messageCount=3 totalChars=861
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=40 messageCount=3 totalChars=860
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=3 totalChars=861
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=42 messageCount=3 totalChars=861
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=43 messageCount=3 totalChars=861
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=4 totalChars=1115
# [Nest] 1447  - 10/29/2026, 8:07:16 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=4 totalChars=1115
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=48 messageCount=4 totalChars=1122
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=48 messageCount=4 totalChars=1122
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=4 totalChars=977
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=4 totalChars=977
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=0 totalChars=0
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=2 totalChars=1505
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=4 totalChars=1517
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=6 totalChars=1529
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=8 totalChars=1541
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=10 totalChars=1553
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=1565
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=72
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=72
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=72
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=13 totalChars=14015
# [Nest] 1447  - 10/29/2026, 8:07:17 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=13 totalChars=14015
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=53 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=53 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=53 mode=stream stage=model_complete elapsedMs=1 chars=7 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=0 totalChars=0
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=2 totalChars=1505
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=4 totalChars=1519
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=6 totalChars=1533
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=8 totalChars=1547
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=10 totalChars=1561
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=1575
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=84
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=84
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=84
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=13 totalChars=15784
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=0 totalChars=0
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=61 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=61 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=61 mode=stream stage=model_complete elapsedMs=0 chars=12 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:18 AM     LOG [StudentService] [sendMessageStream] 完成: 12 字符
# [Nest] 1447  - 10/29/2026, 8:07:29 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=6 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:29 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 1447  - 10/29/2026, 8:07:29 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=6 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:29 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=6 mode=stream stage=model_complete elapsedMs=2 chars=7 route=gateway
# [Nest] 1447  - 10/29/2026, 8:07:29 AM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
    1..2
not ok 46 - Agent owners: real PostgreSQL receipts, Controller compatibility, recovery, replacement, capability revoke, replay and cancellation
  ---
  duration_ms: 14713.155375
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/backend/test/coach-agent.postgres.integration.spec.ts:100:22'
  failureType: 'subtestsFailed'
  error: '2 subtests failed'
  code: 'ERR_TEST_FAILURE'
  ...
# verified: request-key and evidence replay project pure UI to legacy text without model calls, duplicate messages or lost answerRef
# A0 verified: ordinary PG recovery rejects reverified config/proof and missing legacy binding without model calls or history loss
# verified: saved receipt recovery, partial prefix, concurrent claim, stable message IDs and one active answer identity
# verified: tool/UI receipt survives final transaction failure and restores without duplicate calls or cards
# verified: stopped continuation resumes same rows; later discussion blocks stale continuation
# verified: Agent native-text multi-choice/judgment generation, original answer submission and continuation
# verified: Agent-enabled ordinary/configured native single answers retain independent solving, deterministic comparison and pending fallback without conversational/tool calls
# verified: ordinary/configured diagnostic notes preserve valid, missing and malformed legacy answer markers as data through failure and same-message recovery, without solver calls
# verified: ordinary two simultaneously active cards submit independently with exact PG receipts, refresh and same-key replay retain original active answerRef without model calls
# verified: ordinary/configured old cards retain complete tool pairs, options, flow, steps and raw receipts past 12 messages, including same-message recovery and no-call replay
# verified: ordinary/configured revoked-Agent submissions retain full saved UI over 12000 characters and raw notes without native parsing, solver calls or replay calls
# verified: configured=false real PG initial S1 and independent searches S2/S3, full metadata and initial context survive failure with unavailable initial retrieval, replayed tool call and conflicting identity cause no initial/tool searches, revoked and unidentified legacy sources rejected
# verified: configured=true real PG initial S1 and independent searches S2/S3, full metadata and initial context survive failure with unavailable initial retrieval, replayed tool call and conflicting identity cause no initial/tool searches, revoked and unidentified legacy sources rejected
# verified: ordinary image Agent requests require vision evidence, text-only proofs retain non-Agent compatibility, configured teaching rejects attachments without model calls
# verified: deleting the real PG session or expiring the tool deadline before a blocked search returns prevents late receipts/UI
# verified: Agent=true native card repaired persisted through fresh PG owner read, no formal practice facts
# verified: Agent=true native card fallback persisted through fresh PG owner read, no formal practice facts
# verified: Agent=true native card valid persisted through fresh PG owner read, no formal practice facts
# verified: Agent=true native card cancelled persisted through fresh PG owner read, no formal practice facts
# verified: Agent=false native card repaired persisted through fresh PG owner read, no formal practice facts
# verified: Agent=false native card fallback persisted through fresh PG owner read, no formal practice facts
# verified: Agent=false native card valid persisted through fresh PG owner read, no formal practice facts
# verified: Agent=false native card cancelled persisted through fresh PG owner read, no formal practice facts
# verified: wrong-question two simultaneously active cards retain independent original PG receipts across submission, fresh owner read and no-call replay without formal practice facts
# verified: wrong-question old card context survives over 14 messages with full tool pairs, UI and raw submission through recovery and replay
# verified: wrong-question revoked-Agent text continuation retains the complete old UI and raw receipt past 14 messages without parsing diagnostic notes as exercise commands
# A0 verified: wrong-question PG recovery rejects reverified config/proof and missing legacy binding without model calls or history loss
# verified: wrong-question saved-answer resume retains message IDs/prefix/receipts, revocation fails closed, final UI is not regenerated, and stopped old runs cannot overwrite concurrent recovery
# [Nest] 1447  - 10/29/2026, 8:07:29 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters

```

## 前端红例

命令 `CAPTURE_SCREENSHOTS=/tmp/coach-group-cards-review-screenshots bash scripts/local-ci.sh --check frontend-question-card`，报告`.runtime/local-ci/20261029-075918-64174/`，退出1。两条受控GET交错均在实际业务断言失败：新用户消息消失、迟到预读额外发送第二个提交。

该轮另有两条未改动的#1101用例超时取消，保留如下，不用它们作为本次业务缺陷的红例，也不声称它们由本次补丁修复。最终门禁仍须核对其实际结果；未通过时不可推送。

```text
# Subtest: stale group history cannot erase a newer completed free chat or its pending group identity
not ok 64 - stale group history cannot erase a newer completed free chat or its pending group identity
  ---
  duration_ms: 1002.025417
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/frontend/test/coach-agent-ui.browser.integration.spec.mjs:423:1'
  failureType: 'testCodeFailure'
  error: 'a delayed card history response cannot erase the newer user message'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/frontend/test/coach-agent-ui.browser.integration.spec.mjs:445:14)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: parallel card pre-reads returning in reverse order cannot erase the newer saved card
not ok 65 - parallel card pre-reads returning in reverse order cannot erase the newer saved card
  ---
  duration_ms: 1299.616625
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/frontend/test/coach-agent-ui.browser.integration.spec.mjs:464:1'
  failureType: 'testCodeFailure'
  error: |-
    only the later card has submitted so far

    2 !== 1

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 1
  actual: 2
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/frontend/test/coach-agent-ui.browser.integration.spec.mjs:490:14)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
not ok 132 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 45002.693875
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:124:1'
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 45000ms'
  code: 'ERR_TEST_FAILURE'
  ...
# Subtest: \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
not ok 133 - \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
  ---
  duration_ms: 45012.098375
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/coach-group-cards/xiangyang/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:186:1'
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 45000ms'
  code: 'ERR_TEST_FAILURE'
  ...

```

## 纠正过程与当前状态

第一轮候选验证`.runtime/local-ci/20261029-081217-11441/`因`resumeUi`的TypeScript推断报TS2322而停止（58项57通过、1编译文件失败）；此为新增实现的编译问题，已显式声明`CoachAgentUi | undefined`，不冒充业务回归证据。当前源码静态diff检查通过，绿色验证正在排队，尚不能称问题已通过复验。

部分已答v1多块卡的两真实页面继续作答与刷新测试为补充正向兼容证据，不是已证明旧行为失败的缺陷；实际运行后另记结果。真实模型VC-01仍未获本次凭据使用确认，未执行官方接口调用。

### 非流式公开回执断言纠正

报告`.runtime/local-ci/20261029-082321-55647/`退出1：61项59通过、2失败（非流式子例及父例）。SSE恢复已通过；非流式的正文与GET一致、仅投影一次、原始正文和私有账本保持、v2 UI不向v1暴露等业务断言也已通过。末尾对整个JSON禁止`afterTextOffset`的断言错误地覆盖了合法且必须保留的源v1卡公开更新。该字段属于既有公共协议，不能删除或隐藏以迁就断言。

将该否定检查限制到回复本体，并对源卡更新新增正向严格检查：恰有一条、消息ID和持久化UI完全一致、版本1且通过共享解码器；更新仍禁止原始图形源码及私有账本。原有正文严格相等、唯一性和私有持久化断言均保留。当前后端测试SHA256为`a05008e059ed2fbf755d7e4f74d895934f5115d6a374eaf2f2c502fbe44a8517`，与上述首次红例的测试指纹不同，因此另在`/tmp/coach-group-review-old-c50`固定旧c50副本重跑当前同一测试，再与修复版本对照；真实工作区不回退。

### 同一修正测试的隔离旧行为复验

原任务目录与runtime被外部清理后，恢复到coach-group-cards-recovery工作区；分支c50和stash备份保持。先前排队的检查没有可用结果，不视为通过。本次重新经标准入口在`/tmp/coach-group-review-old-c50`固定c50副本执行`--check coach-agent`，报告`20261029-223751-75311`，退出1：61项58通过、3失败、0跳过。两个子例仍在原严格正文相等断言失败（actual为空），父例随之失败；依赖安装、Prisma和其他58项通过。这次后端测试与修复工作区完全相同，SHA256为`a05008e059ed2fbf755d7e4f74d895934f5115d6a374eaf2f2c502fbe44a8517`，旧生产文件指纹仍为上文3a1d7238。

```text
    # Subtest: v1 HTTP SSE retry of a v2 pure-UI continuation keeps the original v1 submission and returns one safe readable projection
    not ok 1 - v1 HTTP SSE retry of a v2 pure-UI continuation keeps the original v1 submission and returns one safe readable projection
      ---
      duration_ms: 133.817625
      type: 'test'
      location: '/private/tmp/coach-group-review-old-c50/backend/test/coach-agent.postgres.integration.spec.ts:179:17'
      failureType: 'testCodeFailure'
      error: |-
        v1 SSE must return the same readable projection as the saved GET, including pure UI
        + actual - expected

        + ''
        - '\n' +
        -   '卡在哪一步？\n' +
        -   '• 读题\n' +
        -   '• 条件\n' +
        -   '• 公式\n' +
        -   '• 计算\n' +
        -   '• 检查\n' +
        -   '\n' +
        -   '恢复流程唯一标题\n' +
        -   '读取原始条件；检查对应关系\n' +
        -   '读取原始条件 → 检查对应关系\n' +
        -   '\n' +
        -   '恢复步骤唯一标题\n' +
        -   '1. 观察已知：保留这一步的解释。\n' +
        -   '\n' +
        -   '恢复图形唯一标题（图形请使用新版页面查看）\n'

      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: |-

        卡在哪一步？
        • 读题
        • 条件
        • 公式
        • 计算
        • 检查

        恢复流程唯一标题
        读取原始条件；检查对应关系
        读取原始条件 → 检查对应关系

        恢复步骤唯一标题
        1. 观察已知：保留这一步的解释。

        恢复图形唯一标题（图形请使用新版页面查看）

      actual: ''
      operator: 'strictEqual'
      stack: |-
        TestContext.<anonymous> (/private/tmp/coach-group-review-old-c50/backend/test/coach-agent.postgres.integration.spec.ts:210:14)
        async Test.run (node:internal/test_runner/test:1054:7)
        async TestContext.<anonymous> (/private/tmp/coach-group-review-old-c50/backend/test/coach-agent.postgres.integration.spec.ts:159:5)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
    # Subtest: v1 non-streaming first recovery of a v2 pure-UI continuation returns a safe public projection without altering the saved body
    not ok 2 - v1 non-streaming first recovery of a v2 pure-UI continuation returns a safe public projection without altering the saved body
      ---
      duration_ms: 82.71225
      type: 'test'
      location: '/private/tmp/coach-group-review-old-c50/backend/test/coach-agent.postgres.integration.spec.ts:247:17'
      failureType: 'testCodeFailure'
      error: |-
        non-streaming first recovery must return the same safe text as GET
        + actual - expected

        + ''
        - '\n' +
        -   '卡在哪一步？\n' +
        -   '• 读题\n' +
        -   '• 条件\n' +
        -   '• 公式\n' +
        -   '• 计算\n' +
        -   '• 检查\n' +
        -   '\n' +
        -   '非流式恢复流程唯一标题\n' +
        -   '读取原始条件；检查对应关系\n' +
        -   '读取原始条件 → 检查对应关系\n' +
        -   '\n' +
        -   '非流式恢复步骤唯一标题\n' +
        -   '1. 观察已知：保留这一步的解释。\n' +
        -   '\n' +
        -   '非流式恢复图形唯一标题（图形请使用新版页面查看）\n'

      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: |-

        卡在哪一步？
        • 读题
        • 条件
        • 公式
        • 计算
        • 检查

        非流式恢复流程唯一标题
        读取原始条件；检查对应关系
        读取原始条件 → 检查对应关系

        非流式恢复步骤唯一标题
        1. 观察已知：保留这一步的解释。

        非流式恢复图形唯一标题（图形请使用新版页面查看）

      actual: ''
      operator: 'strictEqual'
      stack: |-
        TestContext.<anonymous> (/private/tmp/coach-group-review-old-c50/backend/test/coach-agent.postgres.integration.spec.ts:251:14)
        async Test.run (node:internal/test_runner/test:1054:7)
        async TestContext.<anonymous> (/private/tmp/coach-group-review-old-c50/backend/test/coach-agent.postgres.integration.spec.ts:215:5)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_complete elapsedMs=2 chars=32 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_complete elapsedMs=2 chars=56 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_complete elapsedMs=0 chars=311 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_complete elapsedMs=1 chars=311 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_complete elapsedMs=2 chars=311 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_complete elapsedMs=2 chars=32 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_complete elapsedMs=0 chars=56 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=model_complete elapsedMs=1 chars=32 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=model_complete elapsedMs=0 chars=56 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=model_complete elapsedMs=2 chars=412 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:30 PM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=27 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=27 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=27 mode=stream stage=model_complete elapsedMs=1 chars=412 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=28 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=28 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=28 mode=stream stage=model_complete elapsedMs=0 chars=412 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=29 messageCount=3 totalChars=658
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=30 messageCount=3 totalChars=658
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=31 messageCount=3 totalChars=658
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=32 messageCount=3 totalChars=658
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=33 messageCount=3 totalChars=658
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=34 messageCount=3 totalChars=772
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=35 messageCount=3 totalChars=772
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=36 messageCount=3 totalChars=772
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=37 messageCount=3 totalChars=772
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=38 messageCount=3 totalChars=772
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=39 messageCount=3 totalChars=861
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=40 messageCount=3 totalChars=860
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=3 totalChars=861
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=42 messageCount=3 totalChars=861
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=43 messageCount=3 totalChars=861
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=4 totalChars=1115
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=4 totalChars=1115
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=48 messageCount=4 totalChars=1122
# [Nest] 86395  - 10/29/2026, 10:38:31 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=48 messageCount=4 totalChars=1122
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=4 totalChars=977
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=4 totalChars=977
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=0 totalChars=0
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=2 totalChars=1505
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=4 totalChars=1517
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=6 totalChars=1529
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=8 totalChars=1541
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=10 totalChars=1553
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=1565
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=72
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=72
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=72
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=13 totalChars=14015
# [Nest] 86395  - 10/29/2026, 10:38:32 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=13 totalChars=14015
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=53 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=53 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=53 mode=stream stage=model_complete elapsedMs=3 chars=7 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=0 totalChars=0
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=2 totalChars=1505
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=4 totalChars=1519
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=6 totalChars=1533
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=8 totalChars=1547
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=10 totalChars=1561
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=1575
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=84
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=84
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=12 totalChars=84
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=54 messageCount=13 totalChars=15784
# [Nest] 86395  - 10/29/2026, 10:38:33 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=0 totalChars=0
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=60 messageCount=2 totalChars=746
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=61 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=61 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=61 mode=stream stage=model_complete elapsedMs=2 chars=12 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:34 PM     LOG [StudentService] [sendMessageStream] 完成: 12 字符
# [Nest] 86395  - 10/29/2026, 10:38:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=6 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:47 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 86395  - 10/29/2026, 10:38:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=6 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=6 mode=stream stage=model_complete elapsedMs=3 chars=7 route=gateway
# [Nest] 86395  - 10/29/2026, 10:38:47 PM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
    1..2
```

### 恢复工作区首轮绿色验证的测试API错误

`20261029-224028-99139`的coach-agent后端61项全部通过、前端共享契约和双构建通过。真实owner浏览器组1/2失败：新增旧卡兼容用例误用Playwright的`postDataJSON()`，实际采用Puppeteer，仅提供`postData()`。已改为JSON.parse读取同一请求体，所有业务断言保留；这是测试API错误，不称产品缺陷，也不当作修复行为红例。

```text
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
not ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 14566.43975
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/coach-group-cards-recovery/xiangyang/frontend/test/coach-agent-owner.browser.integration.spec.mjs:13:1'
  failureType: 'testCodeFailure'
  error: 'submitted.request(...).postDataJSON is not a function'
  code: 'ERR_TEST_FAILURE'
  name: 'TypeError'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/coach-group-cards-recovery/xiangyang/frontend/test/coach-agent-owner.browser.integration.spec.mjs:332:43)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 4880.369125
  type: 'test'
  ...
1..2
# tests 2
# suites 0
# pass 1
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 19653.165542
Core learning browser-postgres: FAIL — {"name":"browser-postgres","status":1,"signal":null,"tests":2,"passed":1,"failed":1,"skipped":0,"cancelled":0,"todo":0,"success":false}

```


## 当前主干集成后的前端评审回归

基于main `1fc043c0` 的当前集成源码，`--check frontend` 报告 `20261030-000842-44893`：前端1263项772通过、491条件跳过、0失败；浏览器480项中新增历史预读竞态两个用例均通过（stale group history / parallel card pre-reads）。该轮总计479通过、1个无产品代码变化的拍题补拍布局超时，因此不称整轮通过。拍题后续两个测试同步失败、改动和原始记录见[图片回归记录](../issue1109-photo-agent/image-recovery-20261029.md)，最终拍题细组335/335通过、0跳过。当前提交正式部分CI及实际owner浏览器仍由正式入口再核验，不能拼接诊断结果伪造通过证明。


## 修正postData后的实际owner/PG原始通过结果

正式评审指出此前只声明通过，没有归档修正后的原始结果。本节补齐已有原始文件，不重写之前postDataJSON失败，也不伪造正式凭据。标准 `--check browser-postgres` 报告20261029-225730-37358，退出0；当时恢复worktree的HEAD为c50e38f9、工作树含已整合main1fc及未提交的修复，属于诊断。下面列出的实际测试及关键生产文件，在该恢复worktree和已提交27ca65dd当前分支逐字节一致；本次新增photo-only源码不在此组回执/续聊分支。正式当前提交的完整部分CI/owner浏览器仍须独立通过。

```text
frontend/test/coach-agent-owner.browser.integration.spec.mjs 864800128a884f1fffa39c464800ed302d7c535c40c70f72d9aa0e8d8f942059
frontend/src/views/student/AiTeacher.vue 7ad4ed68096d1b790b508e1bedae07127544da2004f5ba2a9cb4063549eda514
frontend/src/views/student/WrongQuestionCoach.vue b9e761c194e4371b099505469b8e6ff3e30bc5648c5119b482d229aeefa947f1
frontend/src/components/student/CoachAgentCard.vue 06ff8b7a5b23efa668a820d37ffa06f550dc4dfa8df747f073ff969c2f74c17f
backend/src/student/student.service.ts 8cb64de5827d931b0df655896ce7efb273b357d0c66a06028f3a7dc9f36a0e56
backend/src/student/wrong-question-conversation.ts 895f795b4028ed3f94f56f54f569927f57fa8b5b21c8e6b31f538f26a09945d2
backend/test/fixtures/coach-agent-ui-server.ts 8365633d5f22650331b1f7ba0cf73a10ff01ca0354976e6fd95040428362225f
```

原始实际Vue/Controller/owner/PostgreSQL结果（含两入口部分旧v1卡提交剩余项及再次刷新回读）：

```text
TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 27663.56425
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: ordinary real owner v1 partial receipt reloads on v2 page, remaining block submits version1, and both original per-block receipts survive another reload
# verified: wrong real owner v1 partial receipt reloads on v2 page, remaining block submits version1, and both original per-block receipts survive another reload
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 6274.542125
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
# duration_ms 34336.833916
Core learning browser-postgres: PASS — {"name":"browser-postgres","status":0,"signal":null,"tests":2,"passed":2,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
```


## 541b正式CI后的测试接入修正

正式入口报告20261030-012720-30533在541b04c9的干净树执行backend/config/frontend部分范围：后端、数据库、配置、前端1263项（772通过/491条件跳过）及构建通过；浏览器480项479通过、1个组合矩阵选中数量断言失败。真实普通/原生错题owner/PG浏览器2/2通过；随后拍题浏览器在显式单题阶段失败，因为受控提供商没有响应新注册的propose_question_source工具。整轮退出1、无CI证明，没有将任何已通过阶段拼接签证。

矩阵原始失败：

```text
# Subtest: v2 two independent questions use one form and request across five widths and both themes
not ok 67 - v2 two independent questions use one form and request across five widths and both themes
  ---
  duration_ms: 13812.713541
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/frontend/test/coach-agent-ui.browser.integration.spec.mjs:298:1'
  failureType: 'testCodeFailure'
  error: |-
    radio groups select independently

    1 !== 2

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 2
  actual: 1
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///private/tmp/coach-group-cards-release/frontend/test/coach-agent-ui.browser.integration.spec.mjs:311:14)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
```

矩阵测试此前用page.click，未确认第一个选项选中，也未等待上方图形/字体就绪。沿同文件既有v1测试使用Puppeteer Locator，补图形/字体就绪、两组原生name独立及每次点击后的具体checked状态，仍实际点击、键盘提交并刷新回读；原答案数量/完整请求/一次提交等断言不删、超时不增、产品源码未改。新增逐入口/主题/宽度诊断，避免失败位置不明。不能将本次称为产品radio缺陷的已证实修复。

定向标准入口20261030-021531-38892中，本组合矩阵20个场景全部通过。该细组217项216通过、另1项在Chrome启动11ms时退出、未进入页面（拍题语音用例），0跳过；整体仍失败，不称217项通过。未发现本任务目录的孤立headless浏览器，未停止其他浏览器；该语音用例在前述正式480项中实际通过，最终新提交仍再次执行。原始启动失败保留如下：

```text
# Subtest: 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
not ok 209 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
  ---
  duration_ms: 10.65175
  type: 'test'
  location: '/private/tmp/coach-group-cards-release/frontend/test/wrong-question-coach-entry.browser.integration.spec.mjs:1019:1'
  failureType: 'testCodeFailure'
  error: |-
    Failed to launch the browser process:  Code: null

    stderr:


    TROUBLESHOOTING: https://pptr.dev/troubleshooting

  code: 'ERR_TEST_FAILURE'
  stack: |-
    ChildProcess.onClose (file:///private/tmp/coach-group-cards-release/frontend/node_modules/@puppeteer/browsers/lib/launch.js:339:24)
    ChildProcess.emit (node:events:531:35)
    ChildProcess._handle.onexit (node:internal/child_process:293:12)
  ...
```

当前矩阵测试SHA256：`3ea045887430d00e76bcad06cebc6fc617b22b686eac17fd984372df2c1adebf`。上述为测试场景同步修正与执行记录，不是新的产品行为变更或当前提交CI证明。


## 4380正式CI与手机补拍坐标点击诊断

正式入口20261030-022651-59426在干净4380d330执行backend/config/frontend部分范围；后端、配置、前端1263项及构建通过，浏览器480项479通过、手机补拍1项失败。普通/原生错题owner/PG浏览器2/2及拍题HTTP/PG浏览器1/1通过；整轮失败，不生成发布证明。原增加的上传响应检查通过，但不足以消除这次点击竞争，保留该事实。

使用同一构建、同一真实Vue页面、同一合成夹具建立临时单用例诊断，只按名称选中`saved region crop layout mobile 1 images`；诊断不生成CI证明、不接模型或生产。命令形态：`TEST_BASE_URL=<任务随机静态端口> CHROME_EXECUTABLE_PATH=<已安装Chrome> node --experimental-strip-types --test --test-name-pattern='^saved region crop layout mobile 1 images$' /tmp/photo-crop-diagnostic.mjs`。复制测试的相对资源仍锚定原文件，仅加入被动click事件记录与失败快照。串行第2轮实际失败：

```text
TAP version 13
# [DEBUG-photo] {"calls":["resume","upload"],"batch":{"id":"layout-batch","revision":8,"contractVersion":2,"acquisitionStatus":"collecting","decisionRevision":1,"mode":"collect","collectionStyle":"batch","targetNotebookId":null,"status":"draft","pages":[{"id":"p1","order":0,"width":1024,"height":1536},{"id":"p2","order":1,"width":1024,"height":1536}],"candidates":[{"id":"p1-q1","revision":4,"regions":[{"pageId":"p1","rect":{"x":153,"y":209,"width":766,"height":477}}],"selected":true,"status":"located","card":{"title":"试卷题 p1-1","type":"short_answer","subject":"数学","options":[],"userAnswer":""},"recognitionEvidence":null,"wrongQuestionId":null,"error":null,"verification":null},{"id":"p1-q2","revision":1,"regions":[{"pageId":"p1","rect":{"x":60,"y":650,"width":720,"height":400}}],"selected":true,"status":"ready","card":{"title":"试卷题 p1-2","type":"short_answer","subject":"数学","options":[],"userAnswer":""},"recognitionEvidence":{"complete":true,"missing":[],"answerStatus":"blank","source":"image"},"wrongQuestionId":null,"error":null}],"viewState":{"selectedCandidateId":"p1-q1","pageId":"p1","filter":"all","scrollTop":0}},"dom":{"clicks":[{"tag":"BUTTON","cls":"region-box active","text":""},{"tag":"BUTTON","cls":"collection-capture","text":"继续补拍"},{"tag":"svg","cls":{},"text":""},{"tag":"INPUT","cls":"","text":""},{"tag":"IMG","cls":"","text":""}],"camera":false,"body":"← 返回\\n拍题\\n2 页\\n解题\\n识别题目\\n1\\n2\\n继续拍\\n1\\n2\\n＋ 手动加框\\n拆成两题\\n\\n模型框不对时：先拆分或加框，再拖动边框微调；不需要的题取消收录即可。\\n\\n识别全部题目","button":"<button data-v-9fb227f1=\\"\\" type=\\"button\\" class=\\"capture-recognize\\">识别全部题目</button>","switches":0}}
# Subtest: saved region crop layout mobile 1 images
not ok 1 - saved region crop layout mobile 1 images
  ---
  duration_ms: 9378.458708
  type: 'test'
  location: '/private/tmp/photo-crop-diagnostic.mjs:673:72'
  failureType: 'testCodeFailure'
  error: 'Waiting failed: 8000ms exceeded'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    new WaitTask (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/common/WaitTask.js:46:34)
    IsolatedWorld.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Realm.js:49:26)
    CdpFrame.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:580:43)
    CdpFrame.<anonymous> (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/util/decorators.js:101:27)
    CdpPage.waitForFunction (file:///private/tmp/coach-group-cards-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1447:37)
    TestContext.<anonymous> (file:///private/tmp/photo-crop-diagnostic.mjs:775:15)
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
# duration_ms 9487.747333
```

证据区分：calls仅resume/upload、没有end，最后一次实际点击落在IMG；相机已关闭，按钮最终存在且未禁用。故本次8秒等待是原page.click在页面布局变化中按旧坐标点到图片，不能据此宣称后端识别或Agent失败。只将本例点击改为项目既有Puppeteer Locator，等待按钮位置稳定后真实鼠标点击；没有增加延时/超时、删断言、DOM代点或改产品源码。相同临时诊断仅换这一行，15轮均退出0，实际完成识别、回旧缩略图及原裁区保持断言。正式新提交仍须经标准入口，不把重复诊断拼为发布证明。
