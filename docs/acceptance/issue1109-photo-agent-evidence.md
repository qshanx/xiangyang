# #1109 脱敏验证证据

以下保留较早各轮实际结果与源码摘要；最新修复版的完整原始日志、版本、截图及真实绑定见 [验收记录](issue1109-photo-agent.md#评审缺口复验)。旧轮摘要不能替代最终版本证明。它是验收记录，不是应用或测试配置；未包含凭据、图片或完整学生作答。

```json
{
  "issue": 1109,
  "branch": "codex/photo-agent-1109",
  "base": "92cef113af3dd24d8d10a63873a8a9560f43f4f9",
  "sourceSha256": {
    "src/student/photo-study/photo-page-agent.service.ts": "c7d762cf3a6eda46020b898d5df1b36c8e8433f00ad8e0d64f6bf0366105b2d6",
    "src/student/photo-study/photo-agent-contract.ts": "3a8a91acee2d8a49ba265de482cb321b29b0a0ce6b1cf35d1c2d322ab03b5499",
    "src/student/photo-study/photo-study.service.ts": "7e03f89ba1bc2de0b5ea31f822cdce526b55b329c28d383dae53fabc3c6cef61",
    "src/student/photo-study/photo-reference.service.ts": "5de10a6e454319d303f4fdc25732c10618c837c80b14f8ed2abb3afd3e33a46a",
    "src/student/student-wrong-question-ai-analysis.service.ts": "f10a09c25e4f604bef69cabaf58d7d34d49418e5cff5f40833e7b454e377dea1",
    "src/learning-core/coach-agent/coach-agent-runner.ts": "e2bea4e6c8b3123144a24678618e0e7106ed7d06d3280d3557da13dd065429df",
    "src/learning-core/coach-agent/coach-agent-capability.ts": "f6364b3a7de6cb556ea2875dbcf9b1b357a4e7ff8ad99a381159955c1c739b22",
    "src/ai-models/ai-models.service.ts": "9ffcb0d6fafae592eb32b1a15ddd20f177c4886ff19e1a3638f2207cdd0ed66a",
    "src/ai-models/adapters/photo-official-chat-completion.adapter.ts": "e22fa1b0d75c024f77507dd5e568c079c2d062c96e67fba3ab7f4c77385ee64d"
  },
  "realProvider": {
    "runId": "c09cd1a2-f9fe-4668-9f9d-591046c865ab",
    "startedAt": "2026-10-26T09:17:58.208Z",
    "finishedAt": "2026-10-26T09:18:11.847Z",
    "provider": "deepseek",
    "configuredModel": "deepseek-flash",
    "environment": "isolated-postgresql-real-official-provider",
    "imageSha256": "66ad639eb7f0e7f1f3adbfaf392dbf858ba6346b9e9bbe2cc0c3d9f42bae8369",
    "imageBytes": 1054251,
    "probeElapsedMs": 6636,
    "transcribeElapsedMs": 6756,
    "cleanupSucceeded": true,
    "protocolStatus": "passed",
    "candidateCount": 10,
    "restoredEqual": true,
    "officialPageCalls": [
      {
        "elapsedMs": 6665,
        "models": [
          "deepseek-flash"
        ],
        "finishReasons": [
          "tool_calls"
        ],
        "done": true,
        "toolDiagnostics": [
          {
            "name": "propose_page_questions",
            "argumentCharacters": 3918,
            "argumentsJsonValid": true,
            "knownPhotoTool": true,
            "acceptedByPhotoDecoder": true
          }
        ]
      }
    ]
  },
  "browserPostgres": {
    "run": "20261026-173423-73191",
    "provider": "synthetic HTTP response only; real controllers, services and PostgreSQL",
    "logSha256": "2a735b43418ae8f1eb0df36e98d42a7f4dc4762cf71f850ad52eb1abe99d16b7",
    "resultLines": [
      "ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries",
      "ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload",
      "# tests 2",
      "# pass 2",
      "# fail 0",
      "# skipped 0",
      "ok 1 - whole-page intake on five widths: real browser upload, verified model tools, correction, reload, review, collect and original image",
      "# 320px: real upload/Agent tool/keyboard correction/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 390px: real upload/Agent tool/keyboard correction/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 430px: real upload/Agent tool/keyboard correction/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 1024px: real upload/Agent tool/keyboard correction/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 1440px: real upload/Agent tool/keyboard correction/review/collection/reload/detail and coaching source-image restoration passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# mixed ready/failed pages: real manual rectangle, recognition, collection, final correct/excluded review, completion and refresh passed",
      "# real Controller collection guards: unreviewed and edited-after-review commands rejected with no formal wrong-question writes",
      "# tests 1",
      "# pass 1",
      "# fail 0",
      "# skipped 0",
      "Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning"
    ]
  },
  "backendStudentLearning": {
    "run": "20261026-171658-20472",
    "passed": 909,
    "failed": 1,
    "skipped": 39,
    "databaseCasesExecutedSeparately": true,
    "remainingFailure": "Knowledge-tag fixture reused a complete question already owned by the same learner; fixture now uses a distinct title. Final CI rerun pending."
  },
  "limits": [
    "Registered sample first-verdict agreement: 9/10 including blank/partial pending. Question 3 student answer 12 was transcribed as -12 and incorrectly marked wrong. AC-02 remains unmet.",
    "Other layouts, large images, physical-device keyboard/touch and production were not tested. Coaching route check covers source-image access and reload; it does not prove live speech or provider tutoring quality."
  ],
  "photoPostgres": {
    "run": "20261026-171658-20472",
    "logSha256": "afb69f2d1e9047841cb2580083011489dcfbdf48c43e5b88729bfeab6b38fc89",
    "resultLines": [
      "ok 1 - whole-page Agent persists all questions atomically, requires review, and retains source through collect and reload",
      "ok 3 - whole-page choice review and collection enforce answer labels and single-choice cardinality",
      "ok 4 - exact questions are deduplicated across a learner notebooks without replacing records or losing candidate review",
      "ok 5 - concurrent collection from distinct batches creates only one exact question per learner",
      "ok 6 - cancel and model binding changes fence delayed tools without inserting candidates",
      "ok 7 - an active page aborts at the remaining batch budget and fences late model output",
      "ok 8 - terminal page tools replay the same call and reject a new call without duplicating candidates",
      "ok 9 - a lost response after the committed tool is recovered by a restarted service without another model call",
      "ok 10 - unreadable work preserves the model suggestion but remains pending and cannot be collected automatically",
      "ok 11 - crashed expired page runs recover on reload and a new request; old receipt cannot replay a write",
      "ok 12 - uncertain, malformed and plain-text model results preserve the page and offer manual selection",
      "ok 1 - official photo capability persists independently and fences revoke, reverify and concurrent configuration changes",
      "ok 1 - real official photo Agent verifies vision/tools then persists the registered page and restores it"
    ]
  }
}
```

## 既有路径的实际专项结果

下面保留本次任务早期验证的原始 TAP 结果行，不用907项汇总代替受保护行为。浏览器来自 `20261026-143654-82108` 的 `artifacts/core-learning/browser.log`（整组另有一项旧错题本弹框失败，不能称整组通过）；真实数据库来自 `20261026-155457-91742/photo-study-migration.log`。后续修订由最终提交 CI 再次覆盖。

浏览器原日志 SHA256：`f37ec4234cb3fc5b706da93c08568acb003ec963b2b69011d96f361a3956470b`。

```text
ok 126 - 真实浏览器图片策略：11MiB、大像素、方向、清晰符号、失败与稳定重试
ok 127 - 真实拍题页面选择大图后优化，上传失败保留并以相同图片和请求重试
ok 130 - boxed review to original study, draft isolation and scrolling 320 garden
ok 131 - boxed review to original study, draft isolation and scrolling 390 garden
ok 132 - boxed review to original study, draft isolation and scrolling 430 garden
ok 133 - boxed review to original study, draft isolation and scrolling 1024 garden
ok 134 - boxed review to original study, draft isolation and scrolling 1440 garden
ok 135 - boxed review to original study, draft isolation and scrolling 320 smart-blue
ok 136 - boxed review to original study, draft isolation and scrolling 390 smart-blue
ok 137 - boxed review to original study, draft isolation and scrolling 430 smart-blue
ok 138 - boxed review to original study, draft isolation and scrolling 1024 smart-blue
ok 139 - boxed review to original study, draft isolation and scrolling 1440 smart-blue
ok 140 - single intake card reaches existing review and three-step route without repeat recognition 320
ok 141 - single intake card reaches existing review and three-step route without repeat recognition 390
ok 142 - single intake card reaches existing review and three-step route without repeat recognition 430
ok 143 - single intake card reaches existing review and three-step route without repeat recognition 1024
ok 144 - single intake card reaches existing review and three-step route without repeat recognition 1440
```

真实数据库原日志 SHA256：`25eb585e455572fe6908590c5135f237f906274151d2163e33c29a801065f053`。

```text
ok 1 - recognized crop handoff saves the corrected question for the existing four-step learning screen
ok 1 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
ok 1 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
ok 1 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
ok 2 - historical verified choice cards cannot bypass option validation through cached references or solutions
ok 3 - historical source-ready choice cards cannot enroll using a matching ready reference with repeated options
ok 4 - manual source edits survive reference and provider failures through retry and collection
ok 5 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
```

保护路径与断言映射：

- `photo-inline-study.browser.integration.spec.mjs` 的十个宽度/主题场景实际执行 teacher 框题进入原辅导、换题与返回、草稿隔离、复用已保存地图；390px garden 场景另以假麦克风、真实 MediaRecorder 和 HTTP 接收端执行按住录音→取消返回不上传→切题草稿不污染→重新录音上传→转写回填草稿→点击发送后才发聊天。ASR及业务API受控，不能据此声称真实语音供应商验收。
- `photo-study-manual-real-http.postgres.integration.spec.ts` 实际经 Controller 上传、裁剪、识别、修订和收录 `manual_single`，并核对服务端图像/数据库；模型输出受控。`photo-direct-map.postgres.integration.spec.ts` 实际保存修订后的旧裁图并交接现有四步学习。
- `photo-coaching.postgres.integration.spec.ts` 实际保存旧 teacher 会话、并发/编辑、附件及已关联错题恢复；新命令经实际 HTTP Controller。
- 图片策略浏览器实际构造大文件/方向样图，检查压缩与失败重试身份；这是上传保护，不是大尺寸原图模型识别质量验收。
