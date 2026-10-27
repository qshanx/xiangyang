# 实际模型证明、绑定与工具持久回执

来自私有真实调用证据的明确白名单：保留模型/路由指纹、证明版本、运行绑定、工具参数哈希和数据库回执关联；不提交凭据、原图、题干或学生原作答。与受测源码的对应见 sourceSha256 和 tested-version.md。配置指纹属于配置身份摘要，不是可用凭据。

```json
{
  "runId": "45a6e01d-9dac-410e-8003-ac183172fada",
  "startedAt": "2026-10-26T11:07:23.743Z",
  "finishedAt": "2026-10-26T11:07:37.323Z",
  "provider": "deepseek",
  "configuredModel": "deepseek-flash",
  "environment": "isolated-postgresql-real-official-provider",
  "imageSha256": "66ad639eb7f0e7f1f3adbfaf392dbf858ba6346b9e9bbe2cc0c3d9f42bae8369",
  "imageBytes": 1054251,
  "probeElapsedMs": 2507,
  "transcribeElapsedMs": 10641,
  "status": "passed",
  "cleanupSucceeded": true,
  "sourceSha256": {
    "src/student/photo-study/photo-page-agent.service.ts": "c7d762cf3a6eda46020b898d5df1b36c8e8433f00ad8e0d64f6bf0366105b2d6",
    "src/student/photo-study/photo-agent-contract.ts": "3a8a91acee2d8a49ba265de482cb321b29b0a0ce6b1cf35d1c2d322ab03b5499",
    "src/student/photo-study/photo-study.service.ts": "d522dfc53037a7d2f14c33bdb8e2970a5b46f023d81f82557a826e0212f91be3",
    "src/student/photo-study/photo-reference.service.ts": "5de10a6e454319d303f4fdc25732c10618c837c80b14f8ed2abb3afd3e33a46a",
    "src/student/student-wrong-question-ai-analysis.service.ts": "f10a09c25e4f604bef69cabaf58d7d34d49418e5cff5f40833e7b454e377dea1",
    "src/learning-core/coach-agent/coach-agent-runner.ts": "e2bea4e6c8b3123144a24678618e0e7106ed7d06d3280d3557da13dd065429df",
    "src/learning-core/coach-agent/coach-agent-capability.ts": "f6364b3a7de6cb556ea2875dbcf9b1b357a4e7ff8ad99a381159955c1c739b22",
    "src/ai-models/ai-models.service.ts": "9ffcb0d6fafae592eb32b1a15ddd20f177c4886ff19e1a3638f2207cdd0ed66a",
    "src/ai-models/adapters/photo-official-chat-completion.adapter.ts": "e22fa1b0d75c024f77507dd5e568c079c2d062c96e67fba3ab7f4c77385ee64d"
  },
  "capability": {
    "success": true,
    "message": "拍题官方通道的合成图片、工具往返与流式协议已通过；试卷识别效果仍需专项验收。",
    "tools": true,
    "streaming": true,
    "vision": true,
    "actualModel": "deepseek-flash",
    "verifiedAt": "2026-10-26T11:07:26.297Z",
    "environment": "configured-photo-official",
    "evidenceId": "55f2a6ce-714c-4ce8-abfa-e630dee8e156",
    "routeRevision": "4c96846d178da8fca78b5121388cf84ad2511054fc7cdc5b7391e8bde858b541"
  },
  "persistedProtocol": {
    "capturedAt": "2026-10-26T11:07:37.083Z",
    "modelId": 42,
    "capability": {
      "protocolVersion": 1,
      "alias": "photo-official:42",
      "configFingerprint": "c2b1b327b61236935666fd7bc130aeb9fa7edd347c920d129a99b4e2aed3a0d8",
      "routePolicyFingerprint": "4c96846d178da8fca78b5121388cf84ad2511054fc7cdc5b7391e8bde858b541",
      "verifiedAt": "2026-10-26T11:07:26.297Z",
      "tools": true,
      "streaming": true,
      "vision": true,
      "actualModel": "deepseek-flash",
      "evidence": {
        "version": 2,
        "id": "55f2a6ce-714c-4ce8-abfa-e630dee8e156",
        "probeVersion": "stream-tool-roundtrip-v2",
        "sampleVersion": "nonce-echo-red-square-v1",
        "environment": "configured-photo-official",
        "configuredModel": "deepseek-flash",
        "modelVersion": {
          "source": "response.model",
          "assurance": "reported-identifier-only",
          "value": "deepseek-flash"
        }
      }
    },
    "pages": [
      {
        "pageId": "7b24a28d-db03-4c55-abb4-b061de2c9610",
        "runId": "4c717a5e-f4e6-438b-a779-c56dfcbbacec",
        "requestId": "4280becc-f9ea-4b21-aa45-9a43aab644b3",
        "status": "ready",
        "batchRevision": 5,
        "deadlineAt": "2026-10-26T11:08:11.438Z",
        "binding": {
          "version": 1,
          "modelId": 42,
          "capability": {
            "protocolVersion": 1,
            "alias": "photo-official:42",
            "configFingerprint": "c2b1b327b61236935666fd7bc130aeb9fa7edd347c920d129a99b4e2aed3a0d8",
            "routePolicyFingerprint": "4c96846d178da8fca78b5121388cf84ad2511054fc7cdc5b7391e8bde858b541",
            "verifiedAt": "2026-10-26T11:07:26.297Z",
            "tools": true,
            "streaming": true,
            "vision": true,
            "actualModel": "deepseek-flash",
            "evidence": {
              "version": 2,
              "id": "55f2a6ce-714c-4ce8-abfa-e630dee8e156",
              "probeVersion": "stream-tool-roundtrip-v2",
              "sampleVersion": "nonce-echo-red-square-v1",
              "environment": "configured-photo-official",
              "configuredModel": "deepseek-flash",
              "modelVersion": {
                "source": "response.model",
                "assurance": "reported-identifier-only",
                "value": "deepseek-flash"
              }
            }
          }
        },
        "receipts": [
          {
            "id": "4a4c8d9b-95fb-4d90-9f0f-33d7acf984bf",
            "operation": "page:tool:7b24a28d-db03-4c55-abb4-b061de2c9610",
            "requestId": "cf9b674ee7e5720007c0a39c9816e7a76ffd76b7b80f8f5a345a2c85162eac1b",
            "fingerprint": "747cb69de58728704aed7243d7872858f6c521bb24b84a8b4879497bd03a228e",
            "result": {
              "status": "ready",
              "candidateCount": 10
            }
          },
          {
            "id": "de7b8d70-d9bc-4b46-bad5-1ac1133a6d06",
            "operation": "page:transcribe:7b24a28d-db03-4c55-abb4-b061de2c9610",
            "requestId": "4280becc-f9ea-4b21-aa45-9a43aab644b3",
            "fingerprint": "b4608eadf11d2d64671802298c2d1d246663baa6e82d3c49d0c7da756794ce47",
            "result": {
              "runId": "4c717a5e-f4e6-438b-a779-c56dfcbbacec",
              "status": "ready",
              "candidateCount": 10
            }
          }
        ],
        "calls": [
          {
            "responseNumber": 3,
            "name": "propose_page_questions",
            "callId": "call_00_stFUurvJCQks6hdwst4x0690",
            "argsFingerprint": "747cb69de58728704aed7243d7872858f6c521bb24b84a8b4879497bd03a228e",
            "requestId": "cf9b674ee7e5720007c0a39c9816e7a76ffd76b7b80f8f5a345a2c85162eac1b",
            "persistedReceiptId": "4a4c8d9b-95fb-4d90-9f0f-33d7acf984bf",
            "matchesPersistedReceipt": true
          }
        ]
      }
    ]
  },
  "candidateCount": 10,
  "restoredEqual": true,
  "upstreamProtocol": [
    {
      "responseNumber": 1,
      "status": 200,
      "elapsedMs": 1282,
      "models": [
        "deepseek-flash"
      ],
      "finishReasons": [
        "tool_calls"
      ],
      "done": true,
      "toolDiagnostics": [
        {
          "name": "agent_probe_echo",
          "argumentCharacters": 65,
          "argumentsJsonValid": true,
          "knownPhotoTool": false,
          "acceptedByPhotoDecoder": false
        }
      ]
    },
    {
      "responseNumber": 2,
      "status": 200,
      "elapsedMs": 1217,
      "models": [
        "deepseek-flash"
      ],
      "finishReasons": [
        "stop"
      ],
      "done": true,
      "toolDiagnostics": []
    },
    {
      "responseNumber": 3,
      "status": 200,
      "elapsedMs": 10216,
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
          "argumentCharacters": 4051,
          "argumentsJsonValid": true,
          "knownPhotoTool": true,
          "acceptedByPhotoDecoder": true
        }
      ]
    }
  ]
}
```
