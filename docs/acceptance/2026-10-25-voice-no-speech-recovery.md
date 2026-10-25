# #877 无语音恢复与CI来源修复证据

最小对照基线：44c018da6e9bdf7a0e4ea9cba2f313cb0233b21a；提交前已继续集成174dbf859866db91814254cfe542da59346aa7c9的独立CI缓存修复，未改变这些语音运行源码与反例。本文件记录本地候选的最小回归与规范化真实诊断；最终提交、自动部分CI、独立审查及发布回执统一见 [Issue #877](https://github.com/qshanx/xiangyang/issues/877)。本记录不是发布许可或真人麦克风验收。

## 边界与首次失败

上轮部分CI在67198122加未提交语音候选上失败，完整原始记录保留于忽略目录 .runtime/local-ci/20261025-114612-58753；不得静默改写为通过。严格浏览器预览日志实际是Port 4173 already in use，却因启动竞态探测了另一应用。故没有按外部应用的agentUiVersion或图像差异更改产品、历史查询断言或手机原图断言。#1101三项在自身源码的原时限下复核通过。

语音首轮定向14通过/1取消，20秒时限不变的单项复核通过，最终整组15/15、0跳过/取消。首轮完整证据仍在 .runtime/asr-browser-targeted-first；未以一次复跑覆盖首次失败。15项所用前端运行源码、相关测试与HTTP夹具在对齐本基线后字节保持一致；后续正式CI仍须执行当前提交所需检查，不能借此签发证明。

## 真实提供商诊断（既有生产版本，非候选已上线）

四次仅使用非学生合成音频，无重试；正常WAV及WebM可通，静音明确返回20000003。原照片没有保存该次上游码/音频，未还原唯一根因，不能据此认定欠费或余额正常。未修改生产配置。

```json
{
  "date": "2026-10-25",
  "probes": [
    {
      "sample": "synthetic-spoken-wav",
      "route": "existing-provider",
      "requestId": "dcfbef06-334c-411e-b259-53b943ce2618",
      "httpStatus": 200,
      "businessCode": "20000000",
      "hasTranscript": true,
      "elapsedMs": 813
    },
    {
      "sample": "synthetic-spoken-webm",
      "route": "existing-gateway",
      "requestId": "1034c79f-93f4-4d05-bf1c-60b9304f99d8",
      "httpStatus": 200,
      "hasTranscript": true,
      "elapsedMs": 592
    },
    {
      "sample": "synthetic-silence-webm-1.2s",
      "route": "existing-gateway",
      "requestId": "e8a78f01-cb40-4f87-9f42-5e69c10a0f04",
      "httpStatus": 502,
      "errorCode": "upstream_rejected",
      "hasTranscript": false,
      "elapsedMs": 396
    },
    {
      "sample": "synthetic-silence-webm-1.2s",
      "route": "existing-provider",
      "requestId": "64c48f96-87b4-4957-9980-12619a154d00",
      "httpStatus": 200,
      "businessCode": "20000003",
      "hasTranscript": false,
      "elapsedMs": 269
    }
  ],
  "conclusion": "Current spoken recognition works; silence is reproducibly misclassified as service unavailable. The specific photographed failure remains unattributed."
}
```

## 当前候选运行源码和测试SHA256

此表用于当前候选定位；历史输出仍归属于各节所记版本与原始日志，不能因表更新而冒称旧轮已运行当前源码。

```json
{
  "backend/src/learning-core/adapters/ai-gateway/http-voice-transcription.adapter.ts": "e78934932261ab2e6f3f634beedaef46d4761c1dfd5321896108c4e66201bb9e",
  "backend/src/learning-core/ports/voice-transcription.port.ts": "40275e4fa0093a52d86b1c17a411523f86181a6dcccb1f8711a30f3c75d165fc",
  "backend/src/student/student-voice-input.service.ts": "26117389f45df19010f887b96731093f44b14ec66ff23944d8df6e39d6a8efb5",
  "backend/test/http-voice-transcription.adapter.spec.ts": "f4a623f535b2b48b388f002964c5625fafad4e5cdbc044913b30fb9cf9127b53",
  "backend/test/student-voice-input.controller.spec.ts": "579ec4f4e0dd760384f23ee361cceb526f563adbda01887b2f7b6114bc174293",
  "backend/test/student-voice-input.service.spec.ts": "a7e1748d7d5d691da8718093cae13278d9fc613815b7e458e2712ec45e7139d4",
  "frontend/test/ai-coach-flow.browser.integration.spec.mjs": "475c1dfc6943fe924356253aa44a86f9740968d6d3091d7cb15a482ff197a315",
  "frontend/test/helpers/voice-input-browser.mjs": "732549de42f34b1405fd31e2c62fdc5a7b208b4b6199afb208c7c9a3435e7f55",
  "frontend/test/wrong-question-coach-entry.browser.integration.spec.mjs": "eebb1d06f038af2fceaa6fa9ff0e28a6457551a28a221470cf6762866a8b1bc4",
  "prototypes/ai-gateway-prototype/server.mjs": "0a3d155265f3427638541280fe63a81db78d2f52981ef17a4edf8ddce7f557c5",
  "prototypes/ai-gateway-prototype/transcription.spec.mjs": "a53a9db7d5a99fe0e9c653500b7faa9a21a5e0647348990bde0804b8b730efc0",
  "scripts/local-ci-plan.mjs": "38abe3f4a5ad4988c3bd390cfd4abb7428fc7f54d26de78e756bd3dff8b7943f",
  "scripts/pr-agent-review.mjs": "34886994961a88e695378f76425b6e7fb4307a12f7e5b1a74167fc2a7ca54961",
  "scripts/run-core-learning-tests.mjs": "daaffa6c6cb935de6f334c0d502a23f589ccbeabb3f41a26b3bc411e9e7b99b3",
  "scripts/run-core-learning-browser.sh": "74eda9c76341fce4bd21df244a038d5d49d09f62d3f5addc03adb5fd29b6922a",
  "scripts/test/core-learning-runner.spec.mjs": "1c541c47d6de40913d33338f694b774365280b4e34cfe7d68c14ec9bfa16ed83",
  "scripts/test/local-ci-plan.spec.mjs": "02b107087763b6e224b4be092618d7e79260ce10fe8370b06f2ab9d043965694",
  "scripts/test/local-ci-serial.spec.mjs": "0cecf9b6959fa781a3a52ae3ee6a0a434b38eeea5e338330458ab6b0819e8ffe",
  "scripts/test/pr-agent-review-runtime.spec.mjs": "c22b2e5a420b8d4c7d5909e4efb7f4b1bacef004481ce2f6c4a66a278bee2342"
}
```

## 最小回归原始输出

以下每段完整展示对应探针输出，仅去除行尾空格以满足仓库格式检查；来源SHA256仍对应未改动的原始日志文件，原始文件保留在所列路径。公开HTTP、浏览器与上下文/提供商受控响应不等于生产账号、真实JWT、业务数据库或麦克风验收。临时快照和测试资源均隔离，不回退真实工作树。正式CI入口仍是bash scripts/local-ci.sh；18分钟整组与原单例时限未放宽。

### 公开HTTP同例旧红（503≠400）

来源：.runtime/asr-public-http-red.tap；SHA256：cadd8269b25c6e7b8179c96a1668b59889849f74ca28ecbb271fa06b2cd27af9。

```text
TAP version 13
# === FULL ERROR STACK === ServiceUnavailableException: 语音识别暂时不可用，请稍后重试
#     at StudentVoiceInputService.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-public-http-baseline/backend/src/student/student-voice-input.service.ts:84:59)
#     at processTicksAndRejections (node:internal/process/task_queues:103:5)
#     at async StudentVoiceInputController.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-public-http-baseline/backend/src/student/student-voice-input.controller.ts:35:14)
# Subtest: public multipart voice input serializes no-speech safely and accepts a new recording on all surfaces
not ok 1 - public multipart voice input serializes no-speech safely and accepts a new recording on all surfaces
  ---
  duration_ms: 31.648625
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-public-http-baseline/backend/test/student-voice-input.controller.spec.ts:12:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    503 !== 400

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 400
  actual: 503
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-public-http-baseline/backend/test/student-voice-input.controller.spec.ts:40:14)
    processTicksAndRejections (node:internal/process/task_queues:103:5)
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
# duration_ms 1089.219542
```

### 公开HTTP三宿主新绿

来源：.runtime/asr-public-http-green.tap；SHA256：8e31e3d0b4b017a0797db9f5fee0fea348f97eef29e0213857e63b183e60034e。

```text
TAP version 13
# === FULL ERROR STACK === BadRequestException: 没有识别到人声，请检查麦克风，按住说话后再松开重试。
#     at StudentVoiceInputService.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.service.ts:85:15)
#     at processTicksAndRejections (node:internal/process/task_queues:103:5)
#     at async StudentVoiceInputController.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.controller.ts:35:14)
# === FULL ERROR STACK === BadRequestException: 没有识别到人声，请检查麦克风，按住说话后再松开重试。
#     at StudentVoiceInputService.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.service.ts:85:15)
#     at processTicksAndRejections (node:internal/process/task_queues:103:5)
#     at async StudentVoiceInputController.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.controller.ts:35:14)
# === FULL ERROR STACK === BadRequestException: 没有识别到人声，请检查麦克风，按住说话后再松开重试。
#     at StudentVoiceInputService.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.service.ts:85:15)
#     at processTicksAndRejections (node:internal/process/task_queues:103:5)
#     at async StudentVoiceInputController.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.controller.ts:35:14)
# Subtest: public multipart voice input serializes no-speech safely and accepts a new recording on all surfaces
ok 1 - public multipart voice input serializes no-speech safely and accepts a new recording on all surfaces
  ---
  duration_ms: 82.666833
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1475.185542
```

### 语音后端完整相关19项

来源：.runtime/asr-related-backend-final.tap；SHA256：6e083bff5ebf92f2a83d76ba0c1753d71116ad902a8d6a6b49de62d1423994ef。

```text
TAP version 13
# Subtest: explicit no-speech input failures are actionable without exposing gateway messages
ok 1 - explicit no-speech input failures are actionable without exposing gateway messages
  ---
  duration_ms: 2.235042
  type: 'test'
  ...
# Subtest: gateway health only accepts configured transcription aliases
ok 2 - gateway health only accepts configured transcription aliases
  ---
  duration_ms: 0.2665
  type: 'test'
  ...
# Subtest: unavailable gateway health hides the transcription entry point
ok 3 - unavailable gateway health hides the transcription entry point
  ---
  duration_ms: 0.098583
  type: 'test'
  ...
# === FULL ERROR STACK === BadRequestException: 没有识别到人声，请检查麦克风，按住说话后再松开重试。
#     at StudentVoiceInputService.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.service.ts:85:15)
#     at processTicksAndRejections (node:internal/process/task_queues:103:5)
#     at async StudentVoiceInputController.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.controller.ts:35:14)
# === FULL ERROR STACK === BadRequestException: 没有识别到人声，请检查麦克风，按住说话后再松开重试。
#     at StudentVoiceInputService.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.service.ts:85:15)
#     at processTicksAndRejections (node:internal/process/task_queues:103:5)
#     at async StudentVoiceInputController.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.controller.ts:35:14)
# === FULL ERROR STACK === BadRequestException: 没有识别到人声，请检查麦克风，按住说话后再松开重试。
#     at StudentVoiceInputService.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.service.ts:85:15)
#     at processTicksAndRejections (node:internal/process/task_queues:103:5)
#     at async StudentVoiceInputController.transcribe (/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/backend/src/student/student-voice-input.controller.ts:35:14)
# Subtest: public multipart voice input serializes no-speech safely and accepts a new recording on all surfaces
ok 4 - public multipart voice input serializes no-speech safely and accepts a new recording on all surfaces
  ---
  duration_ms: 52.591666
  type: 'test'
  ...
# Subtest: closing the HTTP response after upload aborts the upstream transcription signal
ok 5 - closing the HTTP response after upload aborts the upstream transcription signal
  ---
  duration_ms: 0.197041
  type: 'test'
  ...
# Subtest: no speech is a retryable input failure and releases the active recording on every surface
ok 6 - no speech is a retryable input failure and releases the active recording on every surface
  ---
  duration_ms: 1.997583
  type: 'test'
  ...
# Subtest: student voice input transcribes only an owned coach session and does not persist the audio
ok 7 - student voice input transcribes only an owned coach session and does not persist the audio
  ---
  duration_ms: 0.337125
  type: 'test'
  ...
# Subtest: student voice input blocks a user outside the temporary test list before checking any learning record
ok 8 - student voice input blocks a user outside the temporary test list before checking any learning record
  ---
  duration_ms: 0.250125
  type: 'test'
  ...
# Subtest: student voice input refuses an unowned wrong question
ok 9 - student voice input refuses an unowned wrong question
  ---
  duration_ms: 0.29275
  type: 'test'
  ...
# Subtest: student voice input remains closed when the temporary test list is missing or empty
ok 10 - student voice input remains closed when the temporary test list is missing or empty
  ---
  duration_ms: 0.749041
  type: 'test'
  ...
# Subtest: an active database model remains unavailable until its gateway alias is healthy
ok 11 - an active database model remains unavailable until its gateway alias is healthy
  ---
  duration_ms: 0.591
  type: 'test'
  ...
# Subtest: explicit all-student rollout retains the shutdown, model, quota and ownership gates
ok 12 - explicit all-student rollout retains the shutdown, model, quota and ownership gates
  ---
  duration_ms: 0.487833
  type: 'test'
  ...
# Subtest: client cancellation is forwarded to the active upstream transcription request
ok 13 - client cancellation is forwarded to the active upstream transcription request
  ---
  duration_ms: 0.593333
  type: 'test'
  ...
# Subtest: a student cannot run two transcription requests at the same time
ok 14 - a student cannot run two transcription requests at the same time
  ---
  duration_ms: 0.323208
  type: 'test'
  ...
# Subtest: daily limit is reserved atomically before sending audio upstream
ok 15 - daily limit is reserved atomically before sending audio upstream
  ---
  duration_ms: 0.255459
  type: 'test'
  ...
# Subtest: shared active-task storage blocks a second server instance for the same student
ok 16 - shared active-task storage blocks a second server instance for the same student
  ---
  duration_ms: 0.204042
  type: 'test'
  ...
# Subtest: disabling the active transcription model aborts an in-flight upstream request
ok 17 - disabling the active transcription model aborts an in-flight upstream request
  ---
  duration_ms: 651.753375
  type: 'test'
  ...
# Subtest: cancellation while the gateway health check waits never reserves capacity or starts transcription
ok 18 - cancellation while the gateway health check waits never reserves capacity or starts transcription
  ---
  duration_ms: 1.251833
  type: 'test'
  ...
# Subtest: photo voice uses the owned active session before collection and rejects unowned history
ok 19 - photo voice uses the owned active session before collection and rejects unowned history
  ---
  duration_ms: 0.521292
  type: 'test'
  ...
1..19
# tests 19
# suites 0
# pass 19
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2001.720834
```

### 最终端口占用/旧日志反例对照旧启动脚本

来源：.runtime/asr-ci-preview-owner-final-red.tap；SHA256：e42242cd861f1633962d2d387f3af00dbf10f38389c6bb7fe03c7bcd9059ddcd。

```text
TAP version 13
# Subtest: browser refuses an occupied foreign server before running tests
not ok 1 - browser refuses an occupied foreign server before running tests
  ---
  duration_ms: 1244.81725
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-preview-baseline/scripts/test/core-learning-runner.spec.mjs:12:54'
  failureType: 'testCodeFailure'
  error: 'an unrelated application cannot satisfy server readiness: '
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 0
  actual: 0
  operator: 'notStrictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-preview-baseline/scripts/test/core-learning-runner.spec.mjs:32:10)
    process.processTicksAndRejections (node:internal/process/task_queues:103:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: browser-postgres refuses an occupied foreign server before running tests
not ok 2 - browser-postgres refuses an occupied foreign server before running tests
  ---
  duration_ms: 374.53475
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-preview-baseline/scripts/test/core-learning-runner.spec.mjs:12:54'
  failureType: 'testCodeFailure'
  error: 'an unrelated application cannot satisfy server readiness: '
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 0
  actual: 0
  operator: 'notStrictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/.runtime/asr-preview-baseline/scripts/test/core-learning-runner.spec.mjs:32:10)
    process.processTicksAndRejections (node:internal/process/task_queues:103:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..2
# tests 2
# suites 0
# pass 0
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1689.177042
```

### 端口来源三项新绿

来源：.runtime/asr-ci-preview-owner-final-green.tap；SHA256：c4a872020ae7616dbdfb170870757ec8e8aa20983af6c4c6d6f2cea97c3191e7。

```text
TAP version 13
# Subtest: browser refuses an occupied foreign server before running tests
ok 1 - browser refuses an occupied foreign server before running tests
  ---
  duration_ms: 2038.144375
  type: 'test'
  ...
# Subtest: browser-postgres refuses an occupied foreign server before running tests
ok 2 - browser-postgres refuses an occupied foreign server before running tests
  ---
  duration_ms: 2050.024
  type: 'test'
  ...
# Subtest: preview defaults to an independent port and passes its own ready URL to tests
ok 3 - preview defaults to an independent port and passes its own ready URL to tests
  ---
  duration_ms: 1056.0885
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5206.7105
```

### 已回收评审组EPERM旧红

来源：.runtime/asr-ci-review-reaped-red.tap；SHA256：18aa5c53f1d114663d8c7fbd0e549e7235bbbe954aade2e26aa36eb251989884。

```text
TAP version 13
# Subtest: reaped review groups may report EPERM without discarding the completed result
not ok 1 - reaped review groups may report EPERM without discarding the completed result
  ---
  duration_ms: 503.514333
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/pr-agent-review-runtime.spec.mjs:9:1'
  failureType: 'uncaughtException'
  error: 'reaped group'
  code: 'EPERM'
  stack: |-
    process.kill (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/pr-agent-review-runtime.spec.mjs:16:64)
    signalGroup (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/pr-agent-review.mjs:174:34)
    ChildProcess.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/pr-agent-review.mjs:193:7)
    ChildProcess.emit (node:events:519:28)
    maybeClose (node:internal/child_process:1101:16)
    ChildProcess._handle.onexit (node:internal/child_process:304:5)
  ...
# Error: Test "reaped review groups may report EPERM without discarding the completed result" at scripts/test/pr-agent-review-runtime.spec.mjs:9:1 generated asynchronous activity after the test ended. This activity created the error "Error: reaped group" and would have caused the test to fail, but instead triggered an uncaughtException event.
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4045.015
```

### EPERM及仍存活超时清理新绿

来源：.runtime/asr-ci-review-reaped-green.tap；SHA256：3c9cd9f71d7f3018e41da7e8781b216e36182fa8c0f7f196e0dbc197bfc811d9。

```text
TAP version 13
# Subtest: reaped review groups may report EPERM without discarding the completed result
ok 1 - reaped review groups may report EPERM without discarding the completed result
  ---
  duration_ms: 372.148417
  type: 'test'
  ...
# Subtest: timeout kills a reviewer that ignores SIGTERM and waits for it to exit
ok 2 - timeout kills a reviewer that ignores SIGTERM and waits for it to exit
  ---
  duration_ms: 2005.492291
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
# duration_ms 2416.009625
```

### 串行后代清理和锁交接新绿

来源：.runtime/asr-ci-serial-green.tap；SHA256：c1d0b6d93a941b2b3a9a93981f0c65f21a889ea5c129e98bb60c6f008ba36500。

```text
TAP version 13
# Subtest: cancellation reaps a descendant that ignores TERM before releasing the lock
ok 1 - cancellation reaps a descendant that ignores TERM before releasing the lock
  ---
  duration_ms: 2421.461583
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2456.431875
```

### 旧#1101三个用例原断言复核

来源：.runtime/asr-ci-repair-1101-red.tap；SHA256：eaea0d42d7c2d3880d30c433a0216b190af9158bcc13ee62f167955d1283a383。

```text
TAP version 13
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
ok 1 - \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
  ---
  duration_ms: 5216.378125
  type: 'test'
  ...
# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
ok 2 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 21354.7445
  type: 'test'
  ...
# Subtest: \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
ok 3 - \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
  ---
  duration_ms: 21789.788333
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 52029.490833
```

### 当前构建的历史/手机原图原断言复核

来源：.runtime/asr-ci-repair-browser/tests.tap；SHA256：6c137fc3c7fabaca815a1b57ec2cc1463934bbdd0af29a9f9678fad908d7c8e5。

```text
TAP version 13
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
ok 1 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 1513.704334
  type: 'test'
  ...
# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
ok 2 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 3110.8035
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
# duration_ms 4899.986875
```

### 三宿主五宽语音恢复最终15项

来源：.runtime/asr-browser-targeted/tests.tap；SHA256：fc9dc0cde0db3782577783368f2aabac147de10d1788f1f4eb5cf490cf4d767d。

```text
TAP version 13
# Subtest: AI 教练无语音提示保留草稿并可重录 320
ok 1 - AI 教练无语音提示保留草稿并可重录 320
  ---
  duration_ms: 3092.225834
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 390
ok 2 - AI 教练无语音提示保留草稿并可重录 390
  ---
  duration_ms: 2529.735917
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 430
ok 3 - AI 教练无语音提示保留草稿并可重录 430
  ---
  duration_ms: 2395.745333
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1024
ok 4 - AI 教练无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 2401.356208
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1440
ok 5 - AI 教练无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 2635.45975
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 320
ok 6 - 错题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 2591.26425
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 390
ok 7 - 错题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 2530.892541
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 430
ok 8 - 错题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 2430.02525
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1024
ok 9 - 错题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 2285.244542
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1440
ok 10 - 错题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 2250.129042
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 11 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 2463.672167
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 12 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 2286.516708
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 13 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 2410.955375
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 14 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 2223.044708
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 15 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 2709.256917
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 15
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 37595.212541
```

### 真实Vite CLI自身独立端口启动（非业务验收）

来源：.runtime/asr-real-preview-startup.log；SHA256：baf8a185a54bc43c0f8bf5558f34c912d1beda9611d8443efded9fe33d9c9f72。

```text
  ➜  Local:   http://127.0.0.1:54873/
```

### CI精确文件分流旧红

来源：.runtime/asr-ci-browser-plan-red.tap；SHA256：3064f05337b7148b8021f585a9c54cd0d53a25602f6387d03e98624add761c34。

```text
TAP version 13
# Subtest: the browser server runner covers config and both consumers without accepting unknown neighbors
not ok 1 - the browser server runner covers config and both consumers without accepting unknown neighbors
  ---
  duration_ms: 2.122917
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/local-ci-plan.spec.mjs:287:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    'full' !== 'partial'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 'partial'
  actual: 'full'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/local-ci-plan.spec.mjs:288:10)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.start (node:internal/test_runner/test:944:17)
    startSubtestAfterBootstrap (node:internal/test_runner/harness:296:17)
  ...
1..1
# tests 1
# suites 0
# pass 0
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 53.613083
```

### CI精确文件分流新绿

来源：.runtime/asr-ci-browser-plan-green.tap；SHA256：b15b4a9755a932316c5c77fe46f52179f848b52926a52368c623e904a1e98031。

```text
TAP version 13
# Subtest: the transcription contract already executed by gateway npm test belongs to gateway
ok 1 - the transcription contract already executed by gateway npm test belongs to gateway
  ---
  duration_ms: 2.233834
  type: 'test'
  ...
# Subtest: the browser server runner covers config and both consumers without accepting unknown neighbors
ok 2 - the browser server runner covers config and both consumers without accepting unknown neighbors
  ---
  duration_ms: 0.196167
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
# duration_ms 43.087792
```

## 待执行 / 不适用

- 正式部分CI、独立Standards/Spec审查、main精确SHA发布及健康回执以Issue最新记录为准，本文件不预记通过。
- 真实麦克风由阿磊部署后验收；不代写/accept，不关闭Issue。
- 没有Schema、数据迁移或前端产品源码变更；真实数据库恢复不属于这次无语音错误映射。服务角色/所有权/配额/取消保护沿用相关回归，不把合成身份HTTP测试写成真实账号鉴权验收。

## 独立审查补充证据

首轮审查未验证通过：缺少网关原始日志和正式CI结果。下列原始证据补齐；正式CI仍待当前提交运行，不以最小检查代替。新加权限反例首次50ms夹具未稳定启动而未触发目标分支，首次结果为2通过/1失败（夹具未触发、非代码反例），未计为通过；最终夹具500ms触发清理，真实存活组EPERM必须阻断，与已回收组允许结束分别验证，未修改产品或浏览器时限。

### 网关同例旧红

来源：.runtime/asr-no-speech-gateway-red.tap；SHA256：c0393370a54450bb76d5de5cdf301d3db0f19128ddd078ff431f3554bbf3242b。完整输出。

```text
TAP version 13
# Subtest: Volcengine transcription protocol, business failure and legacy compatibility
not ok 1 - Volcengine transcription protocol, business failure and legacy compatibility
  ---
  duration_ms: 137.424583
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/prototypes/ai-gateway-prototype/transcription.spec.mjs:7:1'
  failureType: 'testCodeFailure'
  error: |-
    silence and empty audio are input failures, not an unavailable service

    502 !== 422

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 422
  actual: 502
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/prototypes/ai-gateway-prototype/transcription.spec.mjs:62:12)
    process.processTicksAndRejections (node:internal/process/task_queues:103:5)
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
# duration_ms 279.994666
```

### 网关同例新绿

来源：.runtime/asr-no-speech-gateway-green.tap；SHA256：ebdfd6a4987a7c61696f02246d7721757dd057c33b25c3a0734366fd7334facf。完整输出。

```text
TAP version 13
# Subtest: Volcengine transcription protocol, business failure and legacy compatibility
ok 1 - Volcengine transcription protocol, business failure and legacy compatibility
  ---
  duration_ms: 456.80125
  type: 'test'
  ...
1..1
# tests 1
# suites 0
# pass 1
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 535.139875
```

### 评审进程权限边界三项新绿

来源：.runtime/asr-ci-review-final-green.tap；SHA256：5ba85935b64919e6681fbd1d808da8d78a60dca81bf48b4ed35c32b843364838。完整输出。

```text
TAP version 13
# Subtest: reaped review groups may report EPERM without discarding the completed result
ok 1 - reaped review groups may report EPERM without discarding the completed result
  ---
  duration_ms: 422.483791
  type: 'test'
  ...
# Subtest: EPERM for a live review process group still blocks instead of accepting a result
ok 2 - EPERM for a live review process group still blocks instead of accepting a result
  ---
  duration_ms: 1672.071292
  type: 'test'
  ...
# Subtest: timeout kills a reviewer that ignores SIGTERM and waits for it to exit
ok 3 - timeout kills a reviewer that ignores SIGTERM and waits for it to exit
  ---
  duration_ms: 2008.992209
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4146.133583
```

### 首次自动部分CI汇总（失败保留）

来源：.runtime/local-ci/20261025-114612-58753/summary.txt；SHA256：b6b4f6fa2d3e04031d26046422a6212dc6f5dfd85cbdadabd0d6cbc815daf876。完整输出。

```text
PASS repository-safety (14s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (2s)
PASS pi-report (1s)
PASS prisma (3s)
PASS photo-study-migration (51s)
PASS backend (772s)
PASS test-center-postgres (16s)
PASS rag-tests (5s)
PASS rag-cases (0s)
PASS backend-build (34s)
PASS install-backend (0s)
FAIL configuration (71s)
PASS install-frontend (0s)
FAIL frontend (568s)
PASS frontend-build (2s)
FAIL browser (1082s)
PASS gateway (3s)
```

### 首次严格浏览器预览实际绑定失败

来源：artifacts/core-learning/preview.log；SHA256：66badf6cafd87b4fef3fdf948f3af1209eb72142080993c93f1ac90aafadce4d。完整输出。

```text
error when starting preview server:
Error: Port 4173 is already in use
    at Server.onError (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/node_modules/vite/dist/node/chunks/dep-BK3b2jBa.js:45596:18)
    at Server.emit (node:events:519:28)
    at emitErrorNT (node:net:1976:8)
    at process.processTicksAndRejections (node:internal/process/task_queues:89:21)
```

### 首次CI configuration失败证据

来源：.runtime/local-ci/20261025-114612-58753/configuration.log；SHA256：327fafca09b4bcec37c4fed0c008db1b46479c0ab14de3f06f03985c2ec118d6。以下为失败段节选，非完整日志。

```text
# Subtest: cancellation reaps a descendant that ignores TERM before releasing the lock
not ok 97 - cancellation reaps a descendant that ignores TERM before releasing the lock
  ---
  duration_ms: 2459.307
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/local-ci-serial.spec.mjs:66:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    true !== false

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: false
  actual: true
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/local-ci-serial.spec.mjs:91:12)
    process.processTicksAndRejections (node:internal/process/task_queues:103:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

  duration_ms: 0.549667
  type: 'test'
  ...
# Subtest: staging builds before stopping the running service and fails early for empty dependency directories
ok 146 - staging builds before stopping the running service and fails early for empty dependency directories
  ---
  duration_ms: 26888.759584
  type: 'test'
  ...
1..146
# tests 146
# suites 0
# pass 145
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 70820.803917
```

### 首次CI frontend失败证据

来源：.runtime/local-ci/20261025-114612-58753/frontend.log；SHA256：68ac025e325e5bf38737ac27555eaddd2af5054f458a19975c7f2730cde9532c。以下为失败段节选，非完整日志。

```text
# Subtest: \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
not ok 1010 - \#1101 补交失败后改回已判错答案仍禁止重复，恢复补交内容才复用原请求
  ---
  duration_ms: 17069.396291
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:49:1'
  failureType: 'testCodeFailure'
  error: 'Waiting for selector `.incomplete` failed'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CSSQueryHandler.waitFor (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/node_modules/puppeteer-core/lib/puppeteer/common/QueryHandler.js:211:46)
    async CdpFrame.waitForSelector (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:541:21)
    async CdpPage.waitForSelector (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1387:20)
    async file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:75:33
    async withPage (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:40:9)
    async TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:57:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...

# Subtest: \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
not ok 1012 - \#1101 答案字符正确但理由未通过时明确整体结果，补正后才可完成
  ---
  duration_ms: 45002.313625
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:122:1'
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 45000ms'
  code: 'ERR_TEST_FAILURE'
  ...

# Subtest: \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
not ok 1013 - \#1101 同题卡ID的旧收据不锁新题，完成资格未确认时不在前端伪造通过
  ---
  duration_ms: 45006.363334
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/wrong-question-acceptance-fixes.browser.integration.spec.mjs:184:1'
  failureType: 'testTimeoutFailure'
  error: 'test timed out after 45000ms'
  code: 'ERR_TEST_FAILURE'
  ...

  duration_ms: 0.094833
  type: 'test'
  ...
# Subtest: 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属
ok 1193 - 同一选择器可按固定学科和未分类查看，详情新建本只移动当前题，两端刷新保持归属 # SKIP
  ---
  duration_ms: 0.0925
  type: 'test'
  ...
1..1193
# tests 1193
# suites 0
# pass 743
# fail 1
# cancelled 2
# skipped 447
# todo 0
# duration_ms 564278.869583
```

### 首次CI browser失败证据

来源：.runtime/local-ci/20261025-114612-58753/browser.log；SHA256：8361218d203d6e6e5ecb67858c21fea6b185279d9fcbb5ddfd756bb4e95df6a1。以下为失败段节选，非完整日志。

```text
# Subtest: 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
not ok 31 - 历史模块按最近页打开，更早页失败可重试且不重复消息或跳动阅读位置
  ---
  duration_ms: 3906.645208
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/ai-coach-flow.browser.integration.spec.mjs:612:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected

      {
    +   agentUiVersion: '1',
        direction: 'older',
        limit: '30'
      }

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    limit: '30'
    direction: 'older'
  actual:
    limit: '30'
    direction: 'older'
    agentUiVersion: '1'
  operator: 'deepStrictEqual'
  stack: |-
    file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/ai-coach-flow.browser.integration.spec.mjs:627:12
    async withMockedCoach (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/ai-coach-flow.browser.integration.spec.mjs:378:5)
    async TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/ai-coach-flow.browser.integration.spec.mjs:615:3)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
not ok 105 - 手机错题首屏拍照、状态、学科分本，进入列表后点题学习
  ---
  duration_ms: 9966.635458
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/mobile-release.browser.integration.spec.mjs:54:1'
  failureType: 'testCodeFailure'
  error: 'Waiting for selector `[aria-label="查看错题原图"][open]` failed'
  code: 'ERR_TEST_FAILURE'
  stack: |-
    CSSQueryHandler.waitFor (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/node_modules/puppeteer-core/lib/puppeteer/common/QueryHandler.js:211:46)
    async CdpFrame.waitForSelector (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Frame.js:541:21)
    async CdpPage.waitForSelector (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/node_modules/puppeteer-core/lib/puppeteer/api/Page.js:1387:20)
    async TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/frontend/test/mobile-release.browser.integration.spec.mjs:145:5)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

ok 220 - five independent choice questions keep their own option cards 430 garden
  ---
  duration_ms: 5065.131583
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1024 garden
ok 221 - five independent choice questions keep their own option cards 1024 garden
  ---
  duration_ms: 5571.863208
  type: 'test'
  ...
# Subtest: five independent choice questions keep their own option cards 1440 garden
ok 222 - five independent choice questions keep their own option cards 1440 garden
  ---
  duration_ms: 5000.79425
  type: 'test'
  ...
Core learning browser: FAIL — {"name":"browser","status":1,"signal":null,"error":"spawnSync /Users/daoer/.hermes/node/bin/node ETIMEDOUT","tests":null,"passed":null,"failed":null,"skipped":null,"cancelled":null,"todo":null,"success":false}
```

## e2fb31be正式CI与夹具修正

自动部分backend/config/frontend/gateway；.runtime/local-ci/20261025-135205-42273。后端2997通过/103原有条件跳过，附加38/38；前端746通过/447原有条件跳过；严格Chrome浏览器438/438、0跳过/取消，使用本轮预览51821，960秒。网关通过。整轮因configuration夹具失败而FAIL，未签发成功。下列失败保留，产品与浏览器用例时限未改。原500ms启动时机夹具在整组未稳定触发；改为合法JSON评审器退出、同组受控子进程仍存活，清理被拒绝必须阻断，避免等待启动的竞态。新夹具仍只清理本次进程组；候选正式CI需重新核对。

### 自动部分CI失败汇总

来源：.runtime/local-ci/20261025-135205-42273/summary.txt；SHA256：7de343b0f2588093db46bf0aed71a8fc2c4fe5187486e8cba7d645bc99814828。完整输出。

```text
PASS repository-safety (10s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (0s)
PASS pi-report (1s)
PASS prisma (3s)
PASS photo-study-migration (39s)
PASS backend (511s)
PASS test-center-postgres (6s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (13s)
PASS install-backend (0s)
FAIL configuration (73s)
PASS install-frontend (0s)
PASS frontend (313s)
PASS frontend-build (0s)
PASS browser (960s)
PASS gateway (3s)
```

### 原启动时机夹具整组失败

来源：.runtime/local-ci/20261025-135205-42273/configuration.log；SHA256：cb3349b43872b7ddcd021a9229accd8986beb4446fedbdd024e5a787f03b8db9。节选。

```text
# Subtest: EPERM for a live review process group still blocks instead of accepting a result
not ok 28 - EPERM for a live review process group still blocks instead of accepting a result
  ---
  duration_ms: 2526.230959
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/pr-agent-review-runtime.spec.mjs:24:1'
  failureType: 'testCodeFailure'
  error: |-
    an alive process group must not be treated as already reaped:

    undefined !== 7

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 7
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/pr-agent-review-runtime.spec.mjs:39:12)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.processPendingSubtests (node:internal/test_runner/test:744:18)
    Test.postRun (node:internal/test_runner/test:1173:19)
    Test.run (node:internal/test_runner/test:1101:12)
    process.processTicksAndRejections (node:internal/process/task_queues:103:5)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
```

### 确定性进程清理新夹具3项

来源：.runtime/asr-ci-review-stable-green.tap；SHA256：aa2134b6a04210434e69cc11d47d0a476e05229ad261c4297d5d5279fda51039。完整输出。

```text
TAP version 13
# Subtest: reaped review groups may report EPERM without discarding the completed result
ok 1 - reaped review groups may report EPERM without discarding the completed result
  ---
  duration_ms: 397.601375
  type: 'test'
  ...
# Subtest: EPERM for a live review process group still blocks instead of accepting a result
ok 2 - EPERM for a live review process group still blocks instead of accepting a result
  ---
  duration_ms: 539.826959
  type: 'test'
  ...
# Subtest: timeout kills a reviewer that ignores SIGTERM and waits for it to exit
ok 3 - timeout kills a reviewer that ignores SIGTERM and waits for it to exit
  ---
  duration_ms: 2007.138416
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2995.304375
```

### 严格浏览器438项成功汇总

来源：artifacts/core-learning/browser.json；SHA256：92ea1529ba512c9141cd8ef724d844a1a734dc566d5502bb5f3189577017a13a。完整输出。

```text
{
  "name": "browser",
  "status": 0,
  "signal": null,
  "tests": 438,
  "passed": 438,
  "failed": 0,
  "skipped": 0,
  "cancelled": 0,
  "todo": 0,
  "success": true
}
```

## 受控浏览器有界调度（#877）

先前完整438项在960秒通过，但后续串行轮仅428项就达到1072秒并触发18分钟门禁；未完成末尾10项独立补测全部通过。最新4262f670轮属于SIGTERM/143取消而非新的浏览器失败结果；旧artifacts不能复用。失败和取消均保留，未签发成功。

本修正仅把受控HTTP文件调度固定为最多2个独立Node/Chrome任务；数据库浏览器仍1，组件阶段仍串行，测试清单、所有具名用例必须通过、单例时限与18分钟整组上限保持。独立子进程/临时HTTP证明各自响应与目录隔离、实际最大2以及任一失败阻断；数据库调度用排他资源并在临时副本故意改为错误并发，必须EEXIST失败。这是调度合同验证，未模拟或替代真实Chrome/数据库业务验收，完整默认CI仍须执行当前版本。

### 同一调度合同旧串行红例

来源：.runtime/asr-browser-concurrency-red.tap；SHA256：2361a9cad157cf162ce8c7c1350ed6f09c8b70c2983fc6f70db9b0618f0f79c2。完整输出，仅去除行尾空格。

```text
TAP version 13
# Subtest: controlled browser files overlap with a maximum of two isolated workers and still block failure
not ok 1 - controlled browser files overlap with a maximum of two isolated workers and still block failure
  ---
  duration_ms: 3492.537458
  type: 'test'
  location: '/Users/daoer/D 盘/PythonProject/电商/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/core-learning-runner.spec.mjs:158:1'
  failureType: 'testCodeFailure'
  error: |-
    TAP version 13
    # Subtest: isolated HTTP worker 0
    not ok 1 - isolated HTTP worker 0
      ---
      duration_ms: 3015.036375
      type: 'test'
      location: '/private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/core-module-browser-SmaevZ/frontend/test/ai-coach-parallel-a.browser.integration.spec.mjs:5:1'
      failureType: 'testCodeFailure'
      error: 'two independent browser files must be scheduled together'
      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: true
      actual: false
      operator: '=='
      stack: |-
        TestContext.<anonymous> (file:///private/var/folders/lm/sf5wbsqs0sbg59stsmx0f5180000gn/T/core-module-browser-SmaevZ/frontend/test/ai-coach-parallel-a.browser.integration.spec.mjs:14:11)
        async Test.run (node:internal/test_runner/test:1054:7)
        async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
      ...
    # Subtest: isolated HTTP worker 1
    ok 2 - isolated HTTP worker 1
      ---
      duration_ms: 98.424292
      type: 'test'
      ...
    # Subtest: isolated HTTP worker 2
    ok 3 - isolated HTTP worker 2
      ---
      duration_ms: 96.667458
      type: 'test'
      ...
    # Subtest: mobile-release.browser.integration.spec.mjs
    ok 4 - mobile-release.browser.integration.spec.mjs
      ---
      duration_ms: 0.850584
      type: 'test'
      ...
    1..4
    # tests 4
    # suites 0
    # pass 3
    # fail 1
    # cancelled 0
    # skipped 0
    # todo 0
    # duration_ms 3416.556083
    Core learning browser: FAIL — {"name":"browser","status":1,"signal":null,"tests":4,"passed":3,"failed":1,"skipped":0,"cancelled":0,"todo":0,"success":false}


    1 !== 0

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 0
  actual: 1
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/D%20%E7%9B%98/PythonProject/%E7%94%B5%E5%95%86/xiangyang/.local-worktrees/issue1066-acceptance-release/scripts/test/core-learning-runner.spec.mjs:182:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: database browser files remain serialized
ok 2 - database browser files remain serialized
  ---
  duration_ms: 1803.09375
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
# duration_ms 5364.921083
```

### 有界调度与数据库排他绿例

来源：.runtime/asr-browser-concurrency-green.tap；SHA256：85a852a464e10214e01d4bef27cb6df4d691ca7b5d4e06cb37cd7fac0b7dc97e。完整输出，仅去除行尾空格。

```text
TAP version 13
# Subtest: controlled browser files overlap with a maximum of two isolated workers and still block failure
ok 1 - controlled browser files overlap with a maximum of two isolated workers and still block failure
  ---
  duration_ms: 694.909667
  type: 'test'
  ...
# Subtest: database browser files remain serialized
ok 2 - database browser files remain serialized
  ---
  duration_ms: 1795.834792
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
# duration_ms 2562.398833
```

### 完整运行器回归18项

来源：.runtime/asr-browser-runner-complete-green.tap；SHA256：0112deaf7e2d17b52c9aa1c95f025e351a84852d0c0d267b78181c604c48314f。完整输出，仅去除行尾空格。

```text
TAP version 13
# Subtest: browser refuses an occupied foreign server before running tests
ok 1 - browser refuses an occupied foreign server before running tests
  ---
  duration_ms: 2039.106708
  type: 'test'
  ...
# Subtest: browser-postgres refuses an occupied foreign server before running tests
ok 2 - browser-postgres refuses an occupied foreign server before running tests
  ---
  duration_ms: 2032.585458
  type: 'test'
  ...
# Subtest: preview defaults to an independent port and passes its own ready URL to tests
ok 3 - preview defaults to an independent port and passes its own ready URL to tests
  ---
  duration_ms: 1041.814916
  type: 'test'
  ...
# Subtest: browser has an 18-minute whole-suite watchdog without changing other suites or explicit deadlines
ok 4 - browser has an 18-minute whole-suite watchdog without changing other suites or explicit deadlines
  ---
  duration_ms: 1.949083
  type: 'test'
  ...
# Subtest: whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
ok 5 - whole-suite watchdog still rejects unfinished runs and cannot waive a per-test timeout
  ---
  duration_ms: 790.911209
  type: 'test'
  ...
# Subtest: browser core gate includes vocabulary and lesson animation learner journeys
ok 6 - browser core gate includes vocabulary and lesson animation learner journeys
  ---
  duration_ms: 3.216708
  type: 'test'
  ...
# Subtest: a child that exits without TAP cannot report success
ok 7 - a child that exits without TAP cannot report success
  ---
  duration_ms: 45.824083
  type: 'test'
  ...
# Subtest: strict core gate: passing behavior
ok 8 - strict core gate: passing behavior
  ---
  duration_ms: 69.75125
  type: 'test'
  ...
# Subtest: strict core gate: broken behavior
ok 9 - strict core gate: broken behavior
  ---
  duration_ms: 89.072791
  type: 'test'
  ...
# Subtest: strict core gate: skipped environment
ok 10 - strict core gate: skipped environment
  ---
  duration_ms: 99.374041
  type: 'test'
  ...
# Subtest: strict core gate: empty suite
ok 11 - strict core gate: empty suite
  ---
  duration_ms: 72.646958
  type: 'test'
  ...
# Subtest: strict core gate: syntax error
ok 12 - strict core gate: syntax error
  ---
  duration_ms: 64.968333
  type: 'test'
  ...
# Subtest: strict core gate: exit without TAP
ok 13 - strict core gate: exit without TAP
  ---
  duration_ms: 67.012
  type: 'test'
  ...
# Subtest: strict core gate: todo
ok 14 - strict core gate: todo
  ---
  duration_ms: 72.050417
  type: 'test'
  ...
# Subtest: controlled browser files overlap with a maximum of two isolated workers and still block failure
ok 15 - controlled browser files overlap with a maximum of two isolated workers and still block failure
  ---
  duration_ms: 585.835625
  type: 'test'
  ...
# Subtest: database browser files remain serialized
ok 16 - database browser files remain serialized
  ---
  duration_ms: 1760.39875
  type: 'test'
  ...
# Subtest: parent and whole frontend discover browser cases while standalone environments stay excluded
ok 17 - parent and whole frontend discover browser cases while standalone environments stay excluded
  ---
  duration_ms: 387.352625
  type: 'test'
  ...
# Subtest: focused browser groups run their union with protected and newly discovered cases
ok 18 - focused browser groups run their union with protected and newly discovered cases
  ---
  duration_ms: 721.734125
  type: 'test'
  ...
1..18
# tests 18
# suites 0
# pass 18
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 9997.797416
```
