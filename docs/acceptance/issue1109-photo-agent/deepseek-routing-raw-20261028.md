# DeepSeek 路由原始回归证据

关联 #1109；本文件补齐独立审查要求的原始结果。日志选段注明原始行号，不替换历史失败。

受测已提交版本 `3671fb02061b05668ffe4cd72fbba8687bfc9f83`。业务源码和所有本次修改测试的完整 SHA-256 如下；其余代码/测试由该 Git 提交绑定。前端没有改动，最后一次五宽浏览器及 HTTP/PG 运行使用相同前端树和业务源码。

```json
{
  "backend/src/student/student-wrong-question-ai-analysis.service.ts": "d1464cf086d8794320750a65f0e02303124e572725eaaf195c72ec2794f2fda4",
  "backend/test/photo-intake-reference.spec.ts": "677a9c605f3ac400f401d98dce7d353abbddf7996ba86d90e9775287350cefae",
  "backend/test/photo-recognition.spec.ts": "49123ae5a41dd8e4bfad107ab30ece933c3115b5b4f02ac2acf34f9b4a60cde8",
  "backend/test/photo-source-first.postgres.integration.spec.ts": "f503f9ab945ec011b6a354d1b2ba4309f25747afca9b256344c264257113f510",
  "backend/test/photo-source-reference-ai.spec.ts": "88d7d1816e18c1222e15461d133ef7cc0f142c4ef564e8ac0029d97432aa3302",
  "backend/test/photo-study-official-routing.spec.ts": "52755138edf025b6a0bb4468889b9402e28aafb08d400d2edc67bfe93b6c33e1",
  "backend/test/wrong-question-latency.spec.ts": "6384c54217908ea74484afb53502d6e0734211dc628fd090ed59d30d4038998f",
  "backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts": "16123a3f20925b2ebd11f5897282b96f331c06d93e5c78d8eed0944aed161b66"
}
```

前端树：`40097b5f05bd0816dc6f9ca162a38f0c884aafef`。

## 同例旧行为（退出 1，目标断言失败）

命令：`node --test --require ts-node/register test/photo-intake-reference.spec.ts`。旧行为：导出固定基线 `54ae8b4610ae4e0c554faf42329614d30c1d0bba` 的 backend/src 和编译配置，复制上述同一份测试文件，在独立临时目录执行；当前行为在 `3671fb02061b05668ffe4cd72fbba8687bfc9f83` 执行。没有替换原工作区源码，也没有改写断言。

```text
TAP version 13
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"67145668-6659-4937-b1b5-79eb4abe1585","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"77846318-ae40-4a98-8e90-e5391b6fb05f","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# Subtest: V2 intake uses Flash twice and supplies only source facts to independent calculation
ok 1 - V2 intake uses Flash twice and supplies only source facts to independent calculation
  ---
  duration_ms: 1.769042
  type: 'test'
  ...
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0535049e-2605-4c8c-bf33-c52ff79fd539","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"d0b4aeb2-634c-461d-9378-09521ba48148","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d1174cf4-a32b-4179-ad61-a486f555c4b7","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e47b6c1b-3d25-4bab-b571-96209192650b","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"a5591290-6036-462c-b373-458b4568bbe3","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8fd7e025-0759-4fe6-9007-e0c611546bcb","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"87bdf237-dd3d-420b-b705-5e7633ec6b5e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"eb3ee789-f813-4198-881f-b82d4512b885","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"123f711b-6140-463c-9944-3722f6e07e2f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"625e0aa8-6eab-411c-9154-f6561bb9790e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"76c593df-a0de-4a9b-99cf-802b77d65154","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2bd232cd-6991-4d5e-a089-6a45707864d5","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"06a355f8-e5d2-4808-ad9b-94ffb1e5cbc9","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"23ae2be6-3bcf-4ba2-83c4-878e03424507","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"a02cb8d5-058d-4b76-ae4a-e158baf76989","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9fb59443-eb2b-4383-a7d7-4ff6a84eabf5","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4312ef24-74c2-4693-a088-b2a7bf1c0f0e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"bcf151bd-2ac9-4ab4-bb53-a1eeab9e5f7f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c83908f7-47db-4cce-b881-215659e5a87c","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"76b34457-3a6e-4221-b0cc-cc0e41c5fee7","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"02b5714a-49c3-4544-aeee-39c99dc43346","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"72c87d9f-8d0c-4435-8287-18709df1bbee","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b99c7e8d-9cdc-47f7-b607-3ce2908aa4e8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6dcafa3e-bc18-4b34-9e78-bc1b3312534d","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5dfb474a-4345-4ce9-996f-9aa233ae35c3","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"f924b442-623f-4334-ad16-a40da197b587","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e98d806a-731b-4653-9b9a-c3ccef010dee","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e3949bfa-c854-4552-a563-94ee3ad81f1a","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"024ca668-049d-40f0-8da8-97af7d8815b6","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e052d8d8-a5c6-4872-b333-22e3d5e7fc2f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3f81e81c-bceb-4fa1-be59-1683b93fa9d3","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e0a8a4cc-4288-437f-aff7-83815672b096","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6a82197f-ab1b-46b2-b713-18c44c64c62d","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"c5973253-e8eb-4ff7-850f-bf516f57b2a6","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9bcd7bfa-2ab8-4d0b-88f1-260f03b0b361","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1121a394-0073-4f1a-b268-feb6df8e7fb8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9fb24fac-af3f-4061-bd1b-98dc8993b41e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a23a6275-dc8e-4968-b42b-062aa95927d0","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5ce229af-646e-4ad7-aa82-55c7336b0767","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"19da4ef0-00e8-47bb-87ec-d1df1fc0ac89","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"7762caf8-0f70-4c7a-a5a1-f34c9dd690f2","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"ce37dbe9-c713-49b6-bc6e-6c6e68f2fff6","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"365bb6f9-dc0c-461e-bcd7-743a6a35567d","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"af426ad9-b4bd-4c86-b160-3fc31b69d4f6","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3454a95e-2d89-4ffa-b675-80d935550b39","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"10dc5b27-f4be-4e18-b8d9-59e091ade6c0","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74173  - 10/28/2026, 10:45:44 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"519f3eda-fe99-441d-9474-82fe8192edeb","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# Subtest: single full-page V2 path waits for independent reference before returning its card
ok 2 - single full-page V2 path waits for independent reference before returning its card
  ---
  duration_ms: 7.645542
  type: 'test'
  ...
# Subtest: legacy recognition and edited-card review use the same DeepSeek route as intake
not ok 3 - legacy recognition and edited-card review use the same DeepSeek route as intake
  ---
  duration_ms: 2.107417
  type: 'test'
  location: '/private/tmp/photo-routing-red.vjO27V/backend/test/photo-intake-reference.spec.ts:55:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected
    
      [
    +   1,
    +   1
    -   2,
    -   2
      ]
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    0: 2
    1: 2
  actual:
    0: 1
    1: 1
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (/private/tmp/photo-routing-red.vjO27V/backend/test/photo-intake-reference.spec.ts:59:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: photo recognition does not silently switch to GLM when Flash is absent or inactive
not ok 4 - photo recognition does not silently switch to GLM when Flash is absent or inactive
  ---
  duration_ms: 0.297917
  type: 'test'
  location: '/private/tmp/photo-routing-red.vjO27V/backend/test/photo-intake-reference.spec.ts:63:22'
  failureType: 'testCodeFailure'
  error: 'Missing expected rejection.'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  operator: 'rejects'
  stack: |-
    async TestContext.<anonymous> (/private/tmp/photo-routing-red.vjO27V/backend/test/photo-intake-reference.spec.ts:67:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: an unapproved Flash destination is rejected before source dispatch
ok 5 - an unapproved Flash destination is rejected before source dispatch
  ---
  duration_ms: 0.228125
  type: 'test'
  ...
# Subtest: V2 keeps source and reference on the official channel while the coach gateway is enabled
ok 6 - V2 keeps source and reference on the official channel while the coach gateway is enabled
  ---
  duration_ms: 0.286834
  type: 'test'
  ...
# Subtest: incomplete source keeps its evidence and cannot carry hallucinated references
ok 7 - incomplete source keeps its evidence and cannot carry hallucinated references
  ---
  duration_ms: 0.16575
  type: 'test'
  ...
# Subtest: unsolvable independent calculation returns review evidence with source preserved
ok 8 - unsolvable independent calculation returns review evidence with source preserved
  ---
  duration_ms: 0.170375
  type: 'test'
  ...
# Subtest: aborting after transcription prevents independent dispatch
ok 9 - aborting after transcription prevents independent dispatch
  ---
  duration_ms: 0.308167
  type: 'test'
  ...
# Subtest: independent malformed, missing-field, control-character and network responses fail without retry
ok 10 - independent malformed, missing-field, control-character and network responses fail without retry
  ---
  duration_ms: 1.093625
  type: 'test'
  ...
# Subtest: independent choice labels must belong to the source options
ok 11 - independent choice labels must belong to the source options
  ---
  duration_ms: 0.210625
  type: 'test'
  ...
# Subtest: independent reference preserves ordinary newlines
ok 12 - independent reference preserves ordinary newlines
  ---
  duration_ms: 0.126083
  type: 'test'
  ...
# Subtest: verified intake delimits complete bare cases without changing the source sent for calculation
ok 13 - verified intake delimits complete bare cases without changing the source sent for calculation
  ---
  duration_ms: 0.105458
  type: 'test'
  ...
# Subtest: verified intake leaves explicit math, code, nested and incomplete cases unchanged
ok 14 - verified intake leaves explicit math, code, nested and incomplete cases unchanged
  ---
  duration_ms: 0.291375
  type: 'test'
  ...
1..14
# tests 14
# suites 0
# pass 12
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2259.41375

```

## 同例当前行为（退出 0）

命令：`node --test --require ts-node/register test/photo-intake-reference.spec.ts`。旧行为：导出固定基线 `54ae8b4610ae4e0c554faf42329614d30c1d0bba` 的 backend/src 和编译配置，复制上述同一份测试文件，在独立临时目录执行；当前行为在 `3671fb02061b05668ffe4cd72fbba8687bfc9f83` 执行。没有替换原工作区源码，也没有改写断言。

```text
TAP version 13
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9719f90a-7f8d-4ca5-ae11-b22e8c39a405","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"908ce2ea-8068-4b44-b4aa-c17a94b163f4","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# Subtest: V2 intake uses Flash twice and supplies only source facts to independent calculation
ok 1 - V2 intake uses Flash twice and supplies only source facts to independent calculation
  ---
  duration_ms: 1.884958
  type: 'test'
  ...
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8b168c44-23be-455e-ad5d-7b077d011672","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"ec0c05c2-6335-49d5-978d-372bcca28400","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2052a780-5e20-41d2-be07-92f5bd5150c1","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8a2814a2-bc7d-426f-85ea-62d848f7b32f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2a6b69b8-55b6-4572-afdc-b0eb5d97018a","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"217f099e-8965-42e9-9101-870b261e4a46","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1f613a1f-3c09-4fc2-bcc1-bb40176990c4","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b415139c-796e-43da-a7a1-4f8ba403b15c","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"867aa397-7d4d-44de-bda6-1893c679f149","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"04c3a692-03a9-4686-9c70-52741429dd0e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"bdea39ec-f083-428e-8992-6bfb874d7bf5","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c250c58d-e01f-4cbd-b378-33d51420dfb6","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"69aa07c0-d1f2-4bbe-a675-5e0e6dbbc57a","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"cc139920-a093-4a7b-b408-cd7e4e9b7683","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b055ff59-5726-46d9-90ee-31f3b5a7d092","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2dd50f90-1453-43aa-b2b0-d22f7ee180f4","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"92caba90-0845-4e35-b292-dd0f665fcdcc","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"af1e6ed1-6a3a-4d3f-9ead-e16fcc41bf2e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"cb511417-668e-476a-9f62-bc2aa4d6c539","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f717c461-02c0-4813-b36c-d2edccd3150e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"cb29b52a-7edf-4efd-9528-866e2e98ecac","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6db0241a-524b-428c-a855-0fd6c216d281","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"168c624e-eba3-47f3-8747-97cc2d085166","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3bad7b0f-d49c-49ff-8ea4-2f5710004573","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"cea4f9b9-ca5a-44d6-8bb1-c8df5e48b9fb","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2fb5b284-741b-4fd5-94b5-a5fd53b9e250","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b471eaca-74e5-41a2-a768-d94b6ef6c9e9","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"96d297b7-788f-4f06-bd80-2d9f495a83df","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0c7a8912-4e6e-4a04-b91f-cfb8b94509a5","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1fb102ae-a17f-410d-addf-da3084559be8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"1457930c-242a-4b2e-9b22-5a0f5a372860","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"86f567d3-0077-4d08-ab21-f4f8ffbfe843","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"78acbf31-195c-444d-85aa-f429e5b0a77d","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d47f535d-0eea-40db-b5cc-82ba49246635","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b5485528-58e3-4b78-8c9d-281c2f80d1a4","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"45ade5f3-3e7b-4bde-90c7-36ffe73fb4ee","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"84b2e447-6719-4092-9c40-1ceaa3e1435e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"50317f8f-dd92-4735-8e3f-c82b72a51a77","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"675310ed-70ef-47bb-986b-9df6ad25567f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"63267f89-c828-4309-8047-d2bf9b609364","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9713994b-346a-48e6-8856-71934a9c8e5e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"dd9c758c-1d0a-4c33-aa57-32150813c976","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"f679d5e6-7746-4e72-83d4-145ef0c89882","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"8d88b5b7-6bee-446b-b47d-898bcffbac4d","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"cb3c284c-77f6-474a-a882-74e722d05f52","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 74353  - 10/28/2026, 10:46:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"fa13d5f8-0ba8-455d-b725-16ad20ee006f","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# Subtest: single full-page V2 path waits for independent reference before returning its card
ok 2 - single full-page V2 path waits for independent reference before returning its card
  ---
  duration_ms: 4.681917
  type: 'test'
  ...
# Subtest: legacy recognition and edited-card review use the same DeepSeek route as intake
ok 3 - legacy recognition and edited-card review use the same DeepSeek route as intake
  ---
  duration_ms: 0.222625
  type: 'test'
  ...
# Subtest: photo recognition does not silently switch to GLM when Flash is absent or inactive
ok 4 - photo recognition does not silently switch to GLM when Flash is absent or inactive
  ---
  duration_ms: 0.638292
  type: 'test'
  ...
# Subtest: an unapproved Flash destination is rejected before source dispatch
ok 5 - an unapproved Flash destination is rejected before source dispatch
  ---
  duration_ms: 0.136
  type: 'test'
  ...
# Subtest: V2 keeps source and reference on the official channel while the coach gateway is enabled
ok 6 - V2 keeps source and reference on the official channel while the coach gateway is enabled
  ---
  duration_ms: 0.201541
  type: 'test'
  ...
# Subtest: incomplete source keeps its evidence and cannot carry hallucinated references
ok 7 - incomplete source keeps its evidence and cannot carry hallucinated references
  ---
  duration_ms: 0.250875
  type: 'test'
  ...
# Subtest: unsolvable independent calculation returns review evidence with source preserved
ok 8 - unsolvable independent calculation returns review evidence with source preserved
  ---
  duration_ms: 0.1635
  type: 'test'
  ...
# Subtest: aborting after transcription prevents independent dispatch
ok 9 - aborting after transcription prevents independent dispatch
  ---
  duration_ms: 0.307792
  type: 'test'
  ...
# Subtest: independent malformed, missing-field, control-character and network responses fail without retry
ok 10 - independent malformed, missing-field, control-character and network responses fail without retry
  ---
  duration_ms: 1.070333
  type: 'test'
  ...
# Subtest: independent choice labels must belong to the source options
ok 11 - independent choice labels must belong to the source options
  ---
  duration_ms: 0.274083
  type: 'test'
  ...
# Subtest: independent reference preserves ordinary newlines
ok 12 - independent reference preserves ordinary newlines
  ---
  duration_ms: 0.089917
  type: 'test'
  ...
# Subtest: verified intake delimits complete bare cases without changing the source sent for calculation
ok 13 - verified intake delimits complete bare cases without changing the source sent for calculation
  ---
  duration_ms: 0.117458
  type: 'test'
  ...
# Subtest: verified intake leaves explicit math, code, nested and incomplete cases unchanged
ok 14 - verified intake leaves explicit math, code, nested and incomplete cases unchanged
  ---
  duration_ms: 0.306542
  type: 'test'
  ...
1..14
# tests 14
# suites 0
# pass 14
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2212.451417

```

## 已提交版本后端：路由、错误与旧绑定

原始日志 `/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/.runtime/local-ci/20261028-223721-56612/backend-student-learning.log`，以下为目标用例连续选段；不是全部测试正文。
原始行 2469–2474
```text
# Subtest: legacy recognition and edited-card review use the same DeepSeek route as intake
ok 326 - legacy recognition and edited-card review use the same DeepSeek route as intake
  ---
  duration_ms: 0.248709
  type: 'test'
  ...
```
原始行 2475–2480
```text
# Subtest: photo recognition does not silently switch to GLM when Flash is absent or inactive
ok 327 - photo recognition does not silently switch to GLM when Flash is absent or inactive
  ---
  duration_ms: 0.732
  type: 'test'
  ...
```
原始行 2690–2698
```text
# Subtest: photo location uses official DeepSeek and rejects a GLM-only configuration
ok 362 - photo location uses official DeepSeek and rejects a GLM-only configuration
  ---
  duration_ms: 34.265875
  type: 'test'
  ...
# [Nest] 70577  - 10/28/2026, 10:40:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"58b0120c-a443-4f11-956a-9ce2f607f852","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 70577  - 10/28/2026, 10:40:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3dbb2fc0-8874-4d3f-a0a9-00a746d2221f","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 70577  - 10/28/2026, 10:40:14 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e724d4c5-b2b7-4656-ae56-21a5046e7461","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
```
原始行 3219–3224
```text
# Subtest: an existing reference keeps its saved GLM binding after new recognition moves to DeepSeek
ok 433 - an existing reference keeps its saved GLM binding after new recognition moves to DeepSeek
  ---
  duration_ms: 0.076834
  type: 'test'
  ...
```
原始行 3358–3363
```text
# Subtest: photo source recognition keeps the official transport while the coach gateway is enabled
ok 454 - photo source recognition keeps the official transport while the coach gateway is enabled
  ---
  duration_ms: 26.974584
  type: 'test'
  ...
```
原始行 3364–3369
```text
# Subtest: photo reference and photo-only streaming keep the checked official model snapshot
ok 455 - photo reference and photo-only streaming keep the checked official model snapshot
  ---
  duration_ms: 6.649458
  type: 'test'
  ...
```
原始行 3382–3387
```text
# Subtest: an official photo failure does not fall back to the coach gateway
ok 458 - an official photo failure does not fall back to the coach gateway
  ---
  duration_ms: 0.629584
  type: 'test'
  ...
```
原始行 6647–6652
```text
# Subtest: photo recognition returns its validated card without waiting for model metrics
ok 850 - photo recognition returns its validated card without waiting for model metrics
  ---
  duration_ms: 0.651541
  type: 'test'
  ...
```
原始行 6665–6670
```text
# Subtest: failed photo recognition propagates the original model error despite stalled metrics
ok 853 - failed photo recognition propagates the original model error despite stalled metrics
  ---
  duration_ms: 0.132667
  type: 'test'
  ...
```
原始行 6671–6714
```text
# Subtest: rejected model metric insertion cannot replace a validated photo card
ok 854 - rejected model metric insertion cannot replace a validated photo card
  ---
  duration_ms: 2.362125
  type: 'test'
  ...
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"4b3656b9-6a3b-4be7-9ac7-8d6ea88dab23","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"4b3656b9-6a3b-4be7-9ac7-8d6ea88dab23","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"7a2b73bd-5804-459a-b5ac-b8e63d37f90c","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"7a2b73bd-5804-459a-b5ac-b8e63d37f90c","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"ee4f4a2c-dfef-4599-b129-a360a6276191","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"ee4f4a2c-dfef-4599-b129-a360a6276191","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"21876271-e5ac-4313-96e4-845e8197acdf","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71351  - 10/28/2026, 10:41:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"21876271-e5ac-4313-96e4-845e8197acdf","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 71351  - 10/28/2026, 10:41:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
```
原始行 7355–7360
```text
# Subtest: student edits private knowledge tags and refreshes without changing another owner of the same question
ok 953 - student edits private knowledge tags and refreshes without changing another owner of the same question
  ---
  duration_ms: 702.947084
  type: 'test'
  ...
```

汇总原文：
```text
# tests 954
# suites 0
# pass 913
# fail 0
# cancelled 0
# skipped 41
# todo 0
# duration_ms 162965.547666
```

## 已提交版本数据库：来源与参考保护

原始日志 `/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/.runtime/local-ci/20261028-223721-56612/photo-study-migration.log`，以下为目标用例连续选段；不是全部测试正文。
原始行 422–430
```text
    # Subtest: DeepSeek empty-analysis crop and page sources wait for one durable reference before teaching and collection
    ok 1 - DeepSeek empty-analysis crop and page sources wait for one durable reference before teaching and collection
      ---
      duration_ms: 273.353959
      type: 'test'
      ...
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"a8ab9828-7130-44f6-a020-ebfb2b0e04e0","attempt":1,"modelId":18,"elapsedMs":0,"outcome":"success"}
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"a511c4e4-36ad-4055-b2ae-fbdedfda06e5","attempt":1,"modelId":18,"elapsedMs":11,"outcome":"success"}
```
原始行 431–441
```text
    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
    ok 2 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection
      ---
      duration_ms: 170.273
      type: 'test'
      ...
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"bdce2987-63f5-4b2a-aa32-0d1b8a495d42","attempt":1,"modelId":19,"elapsedMs":0,"outcome":"success"}
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e337f6dc-812e-480f-a5b9-60875f4701d0","attempt":1,"modelId":19,"elapsedMs":6,"outcome":"success"}
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"d29a98fe-b55d-4af2-bbcd-1fa9aaf4fb3e","attempt":1,"modelId":19,"elapsedMs":0,"outcome":"success"}
# [Nest] 68264  - 10/28/2026, 10:38:04 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"94de3d5d-51e5-472c-b89c-bf26b2c7861f","attempt":1,"modelId":19,"elapsedMs":6,"outcome":"success"}
```
原始行 595–600
```text
# Subtest: cancel and model binding changes fence delayed tools without inserting candidates
ok 7 - cancel and model binding changes fence delayed tools without inserting candidates
  ---
  duration_ms: 118.544625
  type: 'test'
  ...
```
原始行 654–670
```text
# Subtest: official photo capability persists independently and fences revoke, reverify and concurrent configuration changes
ok 1 - official photo capability persists independently and fences revoke, reverify and concurrent configuration changes
  ---
  duration_ms: 137.69275
  type: 'test'
  ...
# Real isolated PostgreSQL persisted/reloaded independent photo proof, preserved coach proof, rejected stale in-flight binding and concurrent probe saves; model protocol is synthetic.
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3109.602708
TAP version 13
```

汇总原文：
```text
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4841.936
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2673.42275
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4049.578541
# tests 20
# suites 0
# pass 20
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3797.514209
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3313.38975
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3912.617167
# tests 29
# suites 0
# pass 29
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7115.151625
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2909.144917
# tests 14
# suites 0
# pass 14
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 50250.290125
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3109.602708
# tests 1
# suites 0
# pass 0
# fail 0
# cancelled 0
# skipped 1
# todo 0
# duration_ms 3109.116666
```

## 五宽与语音浏览器（相同业务及前端树）

原始日志 `/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/.runtime/local-ci/20261028-221454-10507/student-learning-browser.log`，以下为目标用例连续选段；不是全部测试正文。
原始行 725–730
```text
# Subtest: 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 110 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
  ---
  duration_ms: 1822.609208
  type: 'test'
  ...
```
原始行 1872–1877
```text
# Subtest: 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 300 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
  ---
  duration_ms: 1249.358083
  type: 'test'
  ...
```
原始行 1878–1883
```text
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 301 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1601.993625
  type: 'test'
  ...
```
原始行 1884–1889
```text
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 302 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1595.336375
  type: 'test'
  ...
```
原始行 1890–1895
```text
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 303 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1482.220666
  type: 'test'
  ...
```
原始行 1896–1901
```text
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 304 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1621.291709
  type: 'test'
  ...
```
原始行 1902–1907
```text
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 305 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1556.080083
  type: 'test'
  ...
```
原始行 1908–1913
```text
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 306 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 3808.352458
  type: 'test'
  ...
```
原始行 1914–1919
```text
# Subtest: 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
ok 307 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
  ---
  duration_ms: 6533.000375
  type: 'test'
  ...
```
原始行 1920–1925
```text
# Subtest: 拍题空格录音结束后转写期间失焦仍保留回填
ok 308 - 拍题空格录音结束后转写期间失焦仍保留回填
  ---
  duration_ms: 1111.094542
  type: 'test'
  ...
```
原始行 1926–1931
```text
# Subtest: 拍题手机输入框取消、切阶段和离页均不上传旧录音
ok 309 - 拍题手机输入框取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2251.932
  type: 'test'
  ...
```
原始行 1932–1937
```text
# Subtest: 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 310 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
  ---
  duration_ms: 7948.132791
  type: 'test'
  ...
```
原始行 1938–1943
```text
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 311 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1630.738083
  type: 'test'
  ...
```
原始行 1944–1949
```text
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 312 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1034.345083
  type: 'test'
  ...
```
原始行 1956–1970
```text
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 314 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 664.019875
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/index.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/escape.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/encode.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/encode-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/decode_codepoint.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-html.js" points to missing source files
# Sourcemap for "/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/frontend/node_modules/entities/lib/esm/generated/decode-data-xml.js" points to missing source files
```

汇总原文：
```text
# tests 320
# suites 0
# pass 320
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 417082.415084
```

## 真实 HTTP/PostgreSQL 浏览器原始结果

来自相同业务源码/前端树的最后完整部分 CI。以下为完整阶段日志。
```text
The files belonging to this database system will be owned by user "daoer".
This user must also own the server process.

The database cluster will be initialized with locale "C.UTF-8".
The default database encoding has accordingly been set to "UTF8".
The default text search configuration will be set to "english".

Data page checksums are disabled.

fixing permissions on existing directory /tmp/xiangyang-core-ci.Sohg2U ... ok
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

    pg_ctl -D /tmp/xiangyang-core-ci.Sohg2U -l logfile start

waiting for server to start.... done
server started
npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "natural_conversation", schemas "public, rag, telemetry" at "127.0.0.1:60099"

🚀  Your database is now in sync with your Prisma schema. Done in 645ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "learning_projects_test", schemas "public, rag, telemetry" at "127.0.0.1:60099"

🚀  Your database is now in sync with your Prisma schema. Done in 476ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "coach_agent_browser", schemas "public, rag, telemetry" at "127.0.0.1:60099"

🚀  Your database is now in sync with your Prisma schema. Done in 399ms

npm notice run xiangyang-backend@1.0.0 npx
npm notice run 'prisma' db push --skip-generate
Prisma schema loaded from prisma/schema.prisma
Datasource "db": PostgreSQL database "photo_agent_browser_test", schemas "public, rag, telemetry" at "127.0.0.1:60099"

🚀  Your database is now in sync with your Prisma schema. Done in 462ms

TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 8076.877417
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 4692.579166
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
# duration_ms 12986.456917
Core learning browser-postgres: PASS — {"name":"browser-postgres","status":0,"signal":null,"tests":2,"passed":2,"failed":0,"skipped":0,"cancelled":0,"todo":0,"success":true}
TAP version 13
# [Nest] 37038  - 10/28/2026, 10:27:19 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
ok 1 - whole-page intake on five widths and two themes: real browser upload, verified model tools, correction, reload, review, collect and original image
  ---
  duration_ms: 20678.798833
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
# {"boundary":"real-http-duplicate","status":200,"batchId":"4a8f816c-5832-4550-babb-78e638ff7adb","targetNotebookId":4,"result":[{"candidateId":"c5fdefae-e134-459e-9c32-027b56339f76","wrongQuestionId":9,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"2a46c32d-bf44-4203-b883-e43a1885dd3a","targetNotebookId":5,"result":[{"candidateId":"828e741b-5f25-4c45-9c64-718c10e0ea97","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"b37a11b8-0b2e-4d5f-8da8-0f9dc26dd08b","targetNotebookId":5,"result":[{"candidateId":"b4d031b6-e52d-41e9-b93c-580a67b393a0","wrongQuestionId":10,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"48e10a2d-9a80-419c-a062-236f01ef1e99","targetNotebookId":5,"result":[{"candidateId":"1a74ba93-4208-4a15-98cd-04102ffd9f58","wrongQuestionId":11,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"831e4e32-1a61-4f39-9787-d352925021b8","targetNotebookId":4,"result":[{"candidateId":"2c3e9b7f-1bec-4e7d-b21e-9ae951ac541f","wrongQuestionId":12,"error":null}]}
# {"boundary":"real-http-duplicate","status":200,"batchId":"4c80b5f4-2ee1-42fd-8be2-9a0acdd74d17","targetNotebookId":5,"result":[{"candidateId":"e1c29279-45e5-4381-bbeb-790e0bddcbb6","wrongQuestionId":null,"error":"已有相同题目，请保留原记录并排除此候选"}]}
# real HTTP duplicate verification: cross-batch/book and changed answers rejected; original/candidate unchanged; explicit exclusion completes; changed symbols/options remain distinct; concurrent requests create exactly one record; PostgreSQL and GET projections read back
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 32914.60225
Local core-learning PostgreSQL browser gate passed. Logs: /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/artifacts/core-learning

```

## 最后完整部分 CI

```text
{"scope":"partial","components":["backend-student-learning","frontend-photo-study"],"base":"200b8c922a1257238c16402cf50da1f3a054f9be","source":"local","files":["ARCHITECTURE.md","PROJECT_LOG.md","backend/src/student/student-wrong-question-ai-analysis.service.ts","backend/test/photo-intake-reference.spec.ts","backend/test/photo-recognition.spec.ts","backend/test/photo-source-first.postgres.integration.spec.ts","backend/test/photo-source-reference-ai.spec.ts","backend/test/photo-study-official-routing.spec.ts","backend/test/wrong-question-latency.spec.ts","backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts","docs/specs/2026-10-26-photo-page-agent.md","docs/acceptance/issue1109-photo-agent/deepseek-routing-20261028.md"]}

PASS repository-safety (10s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS prisma (3s)
PASS photo-study-migration (95s)
PASS backend-student-learning (183s)
PASS backend-build (1s)
PASS install-frontend (0s)
PASS frontend-student-learning (9s)
PASS frontend-build (0s)
PASS student-learning-browser (420s)
PASS core-learning-browser-postgres (55s)

```

## 已提交版本 CI

```text
{"scope":"partial","components":["backend-student-learning"],"base":"200b8c922a1257238c16402cf50da1f3a054f9be","source":"local","files":["ARCHITECTURE.md","PROJECT_LOG.md","backend/src/student/student-wrong-question-ai-analysis.service.ts","backend/test/photo-intake-reference.spec.ts","backend/test/photo-recognition.spec.ts","backend/test/photo-source-first.postgres.integration.spec.ts","backend/test/photo-source-reference-ai.spec.ts","backend/test/photo-study-official-routing.spec.ts","backend/test/wrong-question-latency.spec.ts","backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts","docs/acceptance/issue1109-photo-agent/deepseek-routing-20261028.md","docs/specs/2026-10-26-photo-page-agent.md"]}

PASS repository-safety (10s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS prisma (2s)
PASS photo-study-migration (93s)
PASS backend-student-learning (167s)
PASS backend-build (0s)

```

## 失败闭环原始选段

下列保留早期失败，不作为通过证据。原错误分别是旧路由预期、旧模型选择桩和旧智谱目标断言；上方同名最终目标用例给出修复后真实结果。

`.runtime/local-ci/20261028-214847-54872/photo-study-migration.log` 原始行 418–449
```text
    # Subtest: non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
    not ok 1 - non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection
      ---
      duration_ms: 227.382792
      type: 'test'
      location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-source-first.postgres.integration.spec.ts:168:13'
      failureType: 'testCodeFailure'
      error: |-
        Expected values to be strictly equal:
        + actual - expected
        
        + 'failed'
        - 'source_ready'
        
      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: 'source_ready'
      actual: 'failed'
      operator: 'strictEqual'
      stack: |-
        Object.stage (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-source-first.postgres.integration.spec.ts:136:12)
        async /Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-source-first.postgres.integration.spec.ts:379:22
        async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-source-first.postgres.integration.spec.ts:153:77)
        async Test.run (node:internal/test_runner/test:1054:7)
        async scenario (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-source-first.postgres.integration.spec.ts:153:3)
        async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-source-first.postgres.integration.spec.ts:377:3)
        async Test.run (node:internal/test_runner/test:1054:7)
        async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
      ...
# [Nest] 66844  - 10/28/2026, 9:49:59 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 66844  - 10/28/2026, 9:49:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4b726d1d-b231-4426-9109-f12287a0e3f4","attempt":1,"modelId":18,"elapsedMs":1,"outcome":"success"}
# [Nest] 66844  - 10/28/2026, 9:49:59 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"34a142a5-92c1-4a56-aa33-623b902b9489","attempt":1,"modelId":18,"elapsedMs":56,"outcome":"success"}
```

`.runtime/local-ci/20261028-214847-54872/photo-study-migration.log` 原始行 540–564
```text
    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback
    ok 10 - strict reference failures preserve complete source and block teaching and enrollment without fallback
      ---
      duration_ms: 636.716917
      type: 'test'
      ...
    1..10
not ok 5 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands
  ---
  duration_ms: 7411.653709
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-source-first.postgres.integration.spec.ts:395:22'
  failureType: 'subtestsFailed'
  error: '1 subtest failed'
  code: 'ERR_TEST_FAILURE'
  ...
1..5
# tests 29
# suites 0
# pass 27
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 18973.624
```

`.runtime/local-ci/20261028-214847-54872/backend-student-learning.log` 原始行 2690–2709
```text
# Subtest: photo location sends synthetic image only to approved official endpoints
not ok 362 - photo location sends synthetic image only to approved official endpoints
  ---
  duration_ms: 89.498417
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-recognition.spec.ts:95:22'
  failureType: 'testCodeFailure'
  error: '未配置可用的拍题 DeepSeek Flash，请管理员检查模型配置后重试。'
  code: 'ERR_TEST_FAILURE'
  name: 'WrongQuestionAnalysisUnavailableError'
  stack: |-
    StudentWrongQuestionAiAnalysisService.photoStudyRecognitionModel (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:1215:23)
    async StudentWrongQuestionAiAnalysisService.locateUploadedQuestionImage (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:366:19)
    async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/photo-recognition.spec.ts:112:20)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# [Nest] 68659  - 10/28/2026, 9:52:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3fa69e63-aec8-44ff-a7e0-4a8175db220b","attempt":1,"modelId":1,"elapsedMs":2,"outcome":"success"}
# [Nest] 68659  - 10/28/2026, 9:52:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ffce3223-c717-4d61-b503-19c0e9b18653","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 68659  - 10/28/2026, 9:52:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e007e624-fbe4-4d34-a3fd-7b48ae92ea7c","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
```

`.runtime/local-ci/20261028-214847-54872/backend-student-learning.log` 原始行 6657–6678
```text
# Subtest: photo recognition returns its validated card without waiting for model metrics
not ok 850 - photo recognition returns its validated card without waiting for model metrics
  ---
  duration_ms: 0.233333
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrong-question-latency.spec.ts:51:22'
  failureType: 'testCodeFailure'
  error: "Cannot read properties of undefined (reading 'findMany')"
  code: 'ERR_TEST_FAILURE'
  name: 'TypeError'
  stack: |-
    StudentWrongQuestionAiAnalysisService.findUploadedCoachModels (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:1201:23)
    StudentWrongQuestionAiAnalysisService.photoStudyRecognitionModel (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:1213:30)
    StudentWrongQuestionAiAnalysisService.recognizePhotoStudyQuestionImage (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:198:30)
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrong-question-latency.spec.ts:44:46)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.processPendingSubtests (node:internal/test_runner/test:744:18)
    Test.postRun (node:internal/test_runner/test:1173:19)
    Test.run (node:internal/test_runner/test:1101:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
```

`.runtime/local-ci/20261028-214847-54872/backend-student-learning.log` 原始行 6691–6714
```text
# Subtest: failed photo recognition propagates the original model error despite stalled metrics
not ok 853 - failed photo recognition propagates the original model error despite stalled metrics
  ---
  duration_ms: 1.976541
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrong-question-latency.spec.ts:103:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected "actual" to be reference-equal to "expected":
    + actual - expected
    
    + [TypeError: Cannot read properties of undefined (reading 'findMany')]
    - [Error: synthetic model failure]
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  actual:
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrong-question-latency.spec.ts:88:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
```

`.runtime/local-ci/20261028-214847-54872/backend-student-learning.log` 原始行 6715–6774
```text
# Subtest: rejected model metric insertion cannot replace a validated photo card
not ok 854 - rejected model metric insertion cannot replace a validated photo card
  ---
  duration_ms: 0.259875
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrong-question-latency.spec.ts:118:22'
  failureType: 'testCodeFailure'
  error: "Cannot read properties of undefined (reading 'findMany')"
  code: 'ERR_TEST_FAILURE'
  name: 'TypeError'
  stack: |-
    StudentWrongQuestionAiAnalysisService.findUploadedCoachModels (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:1201:23)
    StudentWrongQuestionAiAnalysisService.photoStudyRecognitionModel (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:1213:30)
    StudentWrongQuestionAiAnalysisService.recognizePhotoStudyQuestionImage (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/src/student/student-wrong-question-ai-analysis.service.ts:198:30)
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrong-question-latency.spec.ts:98:30)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.processPendingSubtests (node:internal/test_runner/test:744:18)
    Test.postRun (node:internal/test_runner/test:1173:19)
    Test.run (node:internal/test_runner/test:1101:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"c3639fe2-fa1e-4cbb-bce1-296331b43590","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"c3639fe2-fa1e-4cbb-bce1-296331b43590","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"8c2e519c-63b9-48a8-940b-9b95d491e56d","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"8c2e519c-63b9-48a8-940b-9b95d491e56d","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"6d13ba27-9ff5-4d64-aeab-8e296dd6220b","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"6d13ba27-9ff5-4d64-aeab-8e296dd6220b","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"22f486c6-62d4-4816-bdac-a4981339e84f","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 71202  - 10/28/2026, 9:53:52 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"22f486c6-62d4-4816-bdac-a4981339e84f","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 71202  - 10/28/2026, 9:53:52 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
```

`.runtime/local-ci/20261028-214847-54872/backend-student-learning.log` 原始行 7415–7437
```text
# Subtest: student edits private knowledge tags and refreshes without changing another owner of the same question
not ok 953 - student edits private knowledge tags and refreshes without changing another owner of the same question
  ---
  duration_ms: 362.811417
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts:44:22'
  failureType: 'testCodeFailure'
  error: |-
    {"message":"知识点识别暂未完成，原标签已保留，请稍后重试或手动编辑","error":"Service Unavailable","statusCode":503}
    
    503 !== 201
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 201
  actual: 503
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts:149:12)
    processTicksAndRejections (node:internal/process/task_queues:103:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
```

`.runtime/local-ci/20261028-220511-87307/backend-student-learning.log` 原始行 7355–7377
```text
# Subtest: student edits private knowledge tags and refreshes without changing another owner of the same question
not ok 953 - student edits private knowledge tags and refreshes without changing another owner of the same question
  ---
  duration_ms: 827.758375
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts:44:22'
  failureType: 'testCodeFailure'
  error: |-
    {"message":"知识点识别暂未完成，原标签已保留，请稍后重试或手动编辑","error":"Service Unavailable","statusCode":503}
    
    503 !== 201
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 201
  actual: 503
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/photo-harness-diagnosis/xiangyang/backend/test/wrongbook-knowledge-tags.postgres.integration.spec.ts:149:12)
    processTicksAndRejections (node:internal/process/task_queues:103:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
```
