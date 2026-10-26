# #1109 脱敏验证证据

以下为本轮实际结果与源码摘要。它是验收记录，不是应用或测试配置；未包含凭据、图片或完整学生作答。

```json
{
  "issue": 1109,
  "branch": "codex/photo-agent-1109",
  "base": "ab58c4d99d6e89bce7c25036a0fd74de36ebf230",
  "sourceSha256": {
    "src/student/photo-study/photo-page-agent.service.ts": "1b501a88fccf1b68f6e694ded64e851fdbebb47e897a3858dc6bc4eb6b4c9c71",
    "src/student/photo-study/photo-agent-contract.ts": "3a8a91acee2d8a49ba265de482cb321b29b0a0ce6b1cf35d1c2d322ab03b5499",
    "src/student/photo-study/photo-study.service.ts": "7e03f89ba1bc2de0b5ea31f822cdce526b55b329c28d383dae53fabc3c6cef61",
    "src/student/student-wrong-question-ai-analysis.service.ts": "f10a09c25e4f604bef69cabaf58d7d34d49418e5cff5f40833e7b454e377dea1",
    "src/learning-core/coach-agent/coach-agent-runner.ts": "e2bea4e6c8b3123144a24678618e0e7106ed7d06d3280d3557da13dd065429df",
    "src/learning-core/coach-agent/coach-agent-capability.ts": "f6364b3a7de6cb556ea2875dbcf9b1b357a4e7ff8ad99a381159955c1c739b22",
    "src/ai-models/ai-models.service.ts": "9ffcb0d6fafae592eb32b1a15ddd20f177c4886ff19e1a3638f2207cdd0ed66a",
    "src/ai-models/adapters/photo-official-chat-completion.adapter.ts": "e22fa1b0d75c024f77507dd5e568c079c2d062c96e67fba3ab7f4c77385ee64d"
  },
  "realProvider": {
    "runId": "2be29ec7-bc3f-4fc4-b8d0-5ab28611ee42",
    "startedAt": "2026-10-26T07:55:55.122Z",
    "finishedAt": "2026-10-26T07:56:05.288Z",
    "provider": "deepseek",
    "configuredModel": "deepseek-flash",
    "environment": "isolated-postgresql-real-official-provider",
    "imageSha256": "66ad639eb7f0e7f1f3adbfaf392dbf858ba6346b9e9bbe2cc0c3d9f42bae8369",
    "imageBytes": 1054251,
    "probeElapsedMs": 2398,
    "transcribeElapsedMs": 7528,
    "cleanupSucceeded": true,
    "protocolStatus": "passed",
    "candidateCount": 10,
    "restoredEqual": true,
    "officialPageCalls": [
      {
        "elapsedMs": 7452,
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
            "argumentCharacters": 4022,
            "argumentsJsonValid": true,
            "knownPhotoTool": true,
            "acceptedByPhotoDecoder": true
          }
        ]
      }
    ]
  },
  "browserPostgres": {
    "run": "20261026-155952-8645",
    "provider": "synthetic HTTP response only; real controllers, services and PostgreSQL",
    "logSha256": "dc7313d866fb11750e6c4c531342f3faaa61f6fb02dfced3030c5730a4a5c67e",
    "resultLines": [
      "ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries",
      "ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload",
      "# tests 2",
      "# pass 2",
      "# fail 0",
      "# skipped 0",
      "ok 1 - whole-page intake on five widths: real browser upload, verified model tools, correction, reload, review, collect and original image",
      "# 320px: real upload/Agent tool/review/collection/reload/detail source-image passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 390px: real upload/Agent tool/review/collection/reload/detail source-image passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 430px: real upload/Agent tool/review/collection/reload/detail source-image passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 1024px: real upload/Agent tool/review/collection/reload/detail source-image passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# 1440px: real upload/Agent tool/review/collection/reload/detail source-image passed; provider response synthetic; evidence /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning/photo-page-agent",
      "# tests 1",
      "# pass 1",
      "# fail 0",
      "# skipped 0",
      "Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-agent-1109/xiangyang/artifacts/core-learning"
    ]
  },
  "backendStudentLearning": {
    "run": "20261026-155457-91742",
    "passed": 907,
    "failed": 0,
    "skipped": 33,
    "databaseCasesExecutedSeparately": true
  },
  "limits": [
    "Registered sample first-verdict agreement: 9/10 including blank/partial pending. Question 3 student answer 12 was transcribed as -12 and incorrectly marked wrong. AC-02 remains unmet.",
    "Other layouts, large images, physical-device keyboard/touch and production were not tested. Coaching route check covers source-image access and reload; it does not prove live speech or provider tutoring quality."
  ]
}
```
