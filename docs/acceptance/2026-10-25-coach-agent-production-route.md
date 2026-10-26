# Issue 1082: domestic Agent route verification

Scope: AC-10 configuration and rollback only. Production capability probes and real UI generation/submission/reload remain pending until release; this record cannot close the Issue.

Business source is dba04ce14eaedcac19e43635053186b84ef62015. The subsequent patch changes release configuration, tests and documentation only; backend/src and backend/test remain identical, so the 41 media/Port/GLM tests and backend build are reused for that unchanged scope.

Commands: bash scripts/local-ci.sh --check config; bash scripts/local-ci.sh --check read-aloud. Both are component diagnostics and issue no complete local-ci release certificate. No full CI, production DB restore or 52382 restart was performed. The final configuration test ran with the following source bytes before commit:

```text
d5af416346d163581ae7adb84a791bda1cd738160bde0a703c776a7f92bc36d0  deploy/scripts/configure-domestic-coach-agent.cjs
0681a4b0bee032e80a8964550f76375dde92d63eea737e82d376f1be8d869808  deploy/scripts/configure-domestic-coach-agent.spec.mjs
8ffdbeb93e702dd1dbea600cb1178dd0cbe0cfafa6a79dcc45fff502e4fd0710  deploy/scripts/deploy-domestic.sh
bf9d355819b240dd03e92a2b903c86ae58e1f317a5d8f8fd60fb507dd5bf1c23  prototypes/ai-gateway-prototype/runtime.domestic.env
```

The formal dual review of dba04ce failed on explicit-exit rollback and endpoint drift. Both findings were corrected; two independent Agents rechecked the final increment and found no further blockers. No new formal dual-review certificate is claimed. Release uses the existing user-authorized direct-release exception, without issuing a false CI status or changing lasting gates.

## Reproduction and limits

Production session 1024 showed the previous symptom: default-model capability probe failed, and the assistant said it could not call present_learning_ui. The old complete production release was not replayed because that would access real configuration and mutate production. This is not a claim of a full old-version regression run.

The same synthetic fixture now extracts the actual rollback function and entry trap, then exits with status 9. With the previous ERR-only trap, both configurations remain new; with ERR+EXIT, both restore to old, including the gateway pointer and startup target. A failing startup must not be hidden by a succeeding health check. This is a minimal old-trap behavior replay, not a full historical deployment. Other protections use explicit SQL scope checks and actual CLI write/readback, permissions and idempotency checks rather than claiming an unexecuted full baseline comparison.

## Raw configuration fixture output

Source: .runtime/local-ci/20261025-222128-9950/configuration.log (first complete TAP batch).

```text
TAP version 13
# Subtest: the deployed DeepSeek route, non-thinking mode and both business entrances agree
ok 1 - the deployed DeepSeek route, non-thinking mode and both business entrances agree
  ---
  duration_ms: 0.473875
  type: 'test'
  ...
# Subtest: reject identity drift, new fallback, unapproved endpoint, bad key and route conflicts before writing
ok 2 - reject identity drift, new fallback, unapproved endpoint, bad key and route conflicts before writing
  ---
  duration_ms: 0.192666
  type: 'test'
  ...
# Subtest: actual provision CLI writes private config only, preserves unrelated settings and skips subsequent key access
ok 3 - actual provision CLI writes private config only, preserves unrelated settings and skips subsequent key access
  ---
  duration_ms: 52.585333
  type: 'test'
  ...
# Subtest: a changed default aborts without mutation and without printing provider errors or secrets
ok 4 - a changed default aborts without mutation and without printing provider errors or secrets
  ---
  duration_ms: 26.601834
  type: 'test'
  ...
# Subtest: actual release rollback restores both private configurations and the old gateway even before app switch
ok 5 - actual release rollback restores both private configurations and the old gateway even before app switch
  ---
  duration_ms: 75.590917
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 5
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 191.409584
```

## Raw media and route test output

```text
TAP version 13
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-1","outcome":"success","status":200,"durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"upstream_timeout","status":504,"durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"upstream_rate_limited","status":429,"durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"speech_not_configured","status":401,"durationMs":1}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"speech_not_configured","status":503,"durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"unsupported_audio_format","status":502,"durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-3","outcome":"upstream_timeout","durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-audio-validation","outcome":"unsupported_audio_format","status":200,"durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-audio-validation","outcome":"invalid_gateway_response","status":200,"durationMs":0}
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-audio-validation","outcome":"invalid_gateway_response","status":200,"durationMs":0}
# Subtest: HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway
ok 1 - HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway
  ---
  duration_ms: 2.552708
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter sends only a visible English block and a gateway model alias
ok 2 - HTTP Speech Adapter sends only a visible English block and a gateway model alias
  ---
  duration_ms: 0.921292
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures
ok 3 - HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures
  ---
  duration_ms: 1.37625
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter classifies its own deadline as a timeout
ok 4 - HTTP Speech Adapter classifies its own deadline as a timeout
  ---
  duration_ms: 0.169792
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter rejects unsupported and corrupted audio before returning success
ok 5 - HTTP Speech Adapter rejects unsupported and corrupted audio before returning success
  ---
  duration_ms: 1.380666
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter maps Gateway timeout and model errors to stable codes
ok 6 - HTTP Chat Adapter maps Gateway timeout and model errors to stable codes
  ---
  duration_ms: 0.285958
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter streams Gateway deltas using only the business alias
ok 7 - HTTP Chat Adapter streams Gateway deltas using only the business alias
  ---
  duration_ms: 3.665458
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter maps a Gateway stream failure to a stable code
ok 8 - HTTP Chat Adapter maps a Gateway stream failure to a stable code
  ---
  duration_ms: 0.617083
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending
ok 9 - HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending
  ---
  duration_ms: 6.456834
  type: 'test'
  ...
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=25 sourceFiles=["数学七年级下册.pdf"]
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=0 responseLength=36
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=1 responseLength=3
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 79612  - 10/25/2026, 10:08:32 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary
# [Nest] 79612  - 10/25/2026, 10:08:32 PM    WARN [LlmService] [AI_GATEWAY_CALL_FAILED] modelAlias=teacher-primary latencyMs=0 code=invalid_gateway_response
# Subtest: HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer
ok 10 - HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer
  ---
  duration_ms: 5.685291
  type: 'test'
  ...
# Subtest: in-memory Chat Adapter is deterministic and records only Port requests
ok 11 - in-memory Chat Adapter is deterministic and records only Port requests
  ---
  duration_ms: 0.178042
  type: 'test'
  ...
# Subtest: RAG LLM calls ChatCompletionPort with the alias and preserves answer sources
ok 12 - RAG LLM calls ChatCompletionPort with the alias and preserves answer sources
  ---
  duration_ms: 0.57325
  type: 'test'
  ...
# Subtest: RAG LLM accepts short replies and rejects only empty Gateway answers
ok 13 - RAG LLM accepts short replies and rejects only empty Gateway answers
  ---
  duration_ms: 0.167875
  type: 'test'
  ...
# Subtest: V2 Gateway routing is default-off and resolves configured provider:modelCode aliases
ok 14 - V2 Gateway routing is default-off and resolves configured provider:modelCode aliases
  ---
  duration_ms: 0.077167
  type: 'test'
  ...
# Subtest: wrong-question coaching inherits the enabled student stream route unless explicitly disabled
ok 15 - wrong-question coaching inherits the enabled student stream route unless explicitly disabled
  ---
  duration_ms: 0.079334
  type: 'test'
  ...
# Subtest: GLM 按顺序接收全部原图，只识别不解题
ok 16 - GLM 按顺序接收全部原图，只识别不解题
  ---
  duration_ms: 0.798584
  type: 'test'
  ...
# Subtest: 直连识图沿用适配器及独立 60 秒总超时
ok 17 - 直连识图沿用适配器及独立 60 秒总超时
  ---
  duration_ms: 22.285708
  type: 'test'
  ...
# Subtest: text-only Agent rollout keeps the actual GLM recognition path independent and Nest injects its dedicated route
ok 18 - text-only Agent rollout keeps the actual GLM recognition path independent and Nest injects its dedicated route
  ---
  duration_ms: 0.239959
  type: 'test'
  ...
# Subtest: explicit image gateway requires its own alias and never falls back after configuration or provider failure
ok 19 - explicit image gateway requires its own alias and never falls back after configuration or provider failure
  ---
  duration_ms: 0.353875
  type: 'test'
  ...
# Subtest: 识图失败安全提示，取消独立统计
ok 20 - 识图失败安全提示，取消独立统计
  ---
  duration_ms: 0.444042
  type: 'test'
  ...
# Subtest: 只读取 chat 原图，拒绝路径穿越、伪图和软链接
ok 21 - 只读取 chat 原图，拒绝路径穿越、伪图和软链接
  ---
  duration_ms: 1.286209
  type: 'test'
  ...
# Subtest: 识图异常向上传递，已停止请求不再发起识图
ok 22 - 识图异常向上传递，已停止请求不再发起识图
  ---
  duration_ms: 0.163375
  type: 'test'
  ...
# Subtest: durable read-aloud reuses completed audio across instances and rejects expired or corrupt files
ok 23 - durable read-aloud reuses completed audio across instances and rejects expired or corrupt files
  ---
  duration_ms: 4.166625
  type: 'test'
  ...
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"a75ecaed-8dd4-4836-ada5-3b64fec6cc40","cacheStatus":"miss"}
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"a75ecaed-8dd4-4836-ada5-3b64fec6cc40","cacheStatus":"miss","outcome":"success","durationMs":1}
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"6a33e10f-04ac-4871-8e2b-68bae77305bb","cacheStatus":"miss"}
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"6a33e10f-04ac-4871-8e2b-68bae77305bb","cacheStatus":"miss","outcome":"success","durationMs":0}
# Subtest: service restart reuses persisted audio while rechecking message ownership
ok 24 - service restart reuses persisted audio while rechecking message ownership
  ---
  duration_ms: 82.298583
  type: 'test'
  ...
# Subtest: failed metadata write leaves no audio behind and private object keys cannot escape storage
ok 25 - failed metadata write leaves no audio behind and private object keys cannot escape storage
  ---
  duration_ms: 1.666833
  type: 'test'
  ...
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"ec59fc36-5896-4507-b7c7-9b45c287cfd0","cacheStatus":"miss"}
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"ec59fc36-5896-4507-b7c7-9b45c287cfd0","cacheStatus":"miss","outcome":"success","durationMs":2}
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"0789f0ce-c984-481c-9911-23b09566d0c9","cacheStatus":"miss"}
# [Nest] 79650  - 10/25/2026, 10:08:35 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"0789f0ce-c984-481c-9911-23b09566d0c9","cacheStatus":"miss","outcome":"success","durationMs":0}
# Subtest: British voice ignores legacy durable audio for both chat and wrongbook, then reuses the new audio
ok 26 - British voice ignores legacy durable audio for both chat and wrongbook, then reuses the new audio
  ---
  duration_ms: 5.127625
  type: 'test'
  ...
# Subtest: student read-aloud HTTP contract preserves stable timeout, rate-limit, configuration, and availability codes
ok 27 - student read-aloud HTTP contract preserves stable timeout, rate-limit, configuration, and availability codes
  ---
  duration_ms: 1.26
  type: 'test'
  ...
# Subtest: student read-aloud replaces an invalid request correlation id
ok 28 - student read-aloud replaces an invalid request correlation id
  ---
  duration_ms: 0.168333
  type: 'test'
  ...
# Subtest: wrongbook HTTP uses the logged-in owner and cancels only its waiter on disconnect
ok 29 - wrongbook HTTP uses the logged-in owner and cancels only its waiter on disconnect
  ---
  duration_ms: 0.337583
  type: 'test'
  ...
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"a9118631-c1e6-4138-93f3-1139e18d1df3","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"a9118631-c1e6-4138-93f3-1139e18d1df3","cacheStatus":"miss","outcome":"success","durationMs":1}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"74f4b301-7e29-48bc-8526-33aec0b90f9e","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"74f4b301-7e29-48bc-8526-33aec0b90f9e","cacheStatus":"shared_wait"}
# Subtest: student read-aloud resolves only the owned assistant English paragraph
ok 30 - student read-aloud resolves only the owned assistant English paragraph
  ---
  duration_ms: 2.212792
  type: 'test'
  ...
# Subtest: student read-aloud rejects a stale content version before it calls speech
ok 31 - student read-aloud rejects a stale content version before it calls speech
  ---
  duration_ms: 0.259875
  type: 'test'
  ...
# Subtest: student read-aloud exposes visible English blocks without sending links, code, formulas, or hidden answers to speech
ok 32 - student read-aloud exposes visible English blocks without sending links, code, formulas, or hidden answers to speech
  ---
  duration_ms: 0.2975
  type: 'test'
  ...
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"74f4b301-7e29-48bc-8526-33aec0b90f9e","cacheStatus":"miss","outcome":"success","durationMs":2}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"74f4b301-7e29-48bc-8526-33aec0b90f9e","cacheStatus":"shared_wait","outcome":"success","durationMs":2}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"74f4b301-7e29-48bc-8526-33aec0b90f9e","cacheStatus":"hit"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"74f4b301-7e29-48bc-8526-33aec0b90f9e","cacheStatus":"hit","outcome":"success","durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"6bfd6b9f-5de6-4f97-85d1-646a1a638a1f","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"6bfd6b9f-5de6-4f97-85d1-646a1a638a1f","cacheStatus":"miss","outcome":"failed","durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"3b1f7237-01b3-452b-b66b-7964ddc34422","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"3b1f7237-01b3-452b-b66b-7964ddc34422","cacheStatus":"miss","outcome":"success","durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"8ef40d38-eb15-4a91-b9ab-547d11063d56","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"8ef40d38-eb15-4a91-b9ab-547d11063d56","outcome":"invalid_gateway_response","status":200,"durationMs":1}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"8ef40d38-eb15-4a91-b9ab-547d11063d56","cacheStatus":"miss","outcome":"failed","durationMs":1}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"01d7dfaa-9c92-4f72-9654-091787a83db4","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"01d7dfaa-9c92-4f72-9654-091787a83db4","outcome":"success","status":200,"durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"01d7dfaa-9c92-4f72-9654-091787a83db4","cacheStatus":"miss","outcome":"success","durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"01d7dfaa-9c92-4f72-9654-091787a83db4","cacheStatus":"hit"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"01d7dfaa-9c92-4f72-9654-091787a83db4","cacheStatus":"hit","outcome":"success","durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"e277008b-def3-4fc9-97b7-ce6c7773a93a","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"e277008b-def3-4fc9-97b7-ce6c7773a93a","cacheStatus":"shared_wait"}
# (node:79693) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: student read-aloud reuses one authorized synthesis for sequential and concurrent requests
ok 33 - student read-aloud reuses one authorized synthesis for sequential and concurrent requests
  ---
  duration_ms: 1.739458
  type: 'test'
  ...
# Subtest: student read-aloud lets one waiter cancel without cancelling the shared synthesis
ok 34 - student read-aloud lets one waiter cancel without cancelling the shared synthesis
  ---
  duration_ms: 0.337708
  type: 'test'
  ...
# Subtest: student read-aloud removes failed shared tasks so a retry starts a fresh synthesis
ok 35 - student read-aloud removes failed shared tasks so a retry starts a fresh synthesis
  ---
  duration_ms: 0.395791
  type: 'test'
  ...
# Subtest: student read-aloud never caches corrupted WAV returned by its HTTP speech adapter
ok 36 - student read-aloud never caches corrupted WAV returned by its HTTP speech adapter
  ---
  duration_ms: 1.597083
  type: 'test'
  ...
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"e277008b-def3-4fc9-97b7-ce6c7773a93a","cacheStatus":"miss","outcome":"cancelled","durationMs":1}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"e277008b-def3-4fc9-97b7-ce6c7773a93a","cacheStatus":"shared_wait","outcome":"failed","durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"962550be-c8f5-41a8-97a3-3c5541b8a0b3","cacheStatus":"miss"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"962550be-c8f5-41a8-97a3-3c5541b8a0b3","cacheStatus":"miss","outcome":"success","durationMs":0}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"962550be-c8f5-41a8-97a3-3c5541b8a0b3","cacheStatus":"hit"}
# [Nest] 79693  - 10/25/2026, 10:08:40 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"962550be-c8f5-41a8-97a3-3c5541b8a0b3","cacheStatus":"hit","outcome":"success","durationMs":0}
# Subtest: shared synthesis deadline aborts upstream and evicts a hung task independently of its waiters
ok 37 - shared synthesis deadline aborts upstream and evicts a hung task independently of its waiters
  ---
  duration_ms: 1.65125
  type: 'test'
  ...
# [Nest] 79705  - 10/25/2026, 10:08:41 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"33bdc3c6-8643-4da8-92c5-1f7be61f5b9d","cacheStatus":"miss"}
# [Nest] 79705  - 10/25/2026, 10:08:41 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"33bdc3c6-8643-4da8-92c5-1f7be61f5b9d","cacheStatus":"miss","outcome":"success","durationMs":1}
# [Nest] 79705  - 10/25/2026, 10:08:41 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"33bdc3c6-8643-4da8-92c5-1f7be61f5b9d","cacheStatus":"hit"}
# [Nest] 79705  - 10/25/2026, 10:08:41 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"33bdc3c6-8643-4da8-92c5-1f7be61f5b9d","cacheStatus":"hit","outcome":"success","durationMs":0}
# [Nest] 79705  - 10/25/2026, 10:08:41 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"1b0b5f43-7e77-4952-a4ba-a3e2768bc883","cacheStatus":"miss"}
# [Nest] 79705  - 10/25/2026, 10:08:41 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"1b0b5f43-7e77-4952-a4ba-a3e2768bc883","cacheStatus":"miss","outcome":"success","durationMs":0}
# Subtest: wrongbook map and complete coach prose resolve saved English and share the synthesis cache
ok 38 - wrongbook map and complete coach prose resolve saved English and share the synthesis cache
  ---
  duration_ms: 3.118125
  type: 'test'
  ...
# Subtest: wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS
ok 39 - wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS
  ---
  duration_ms: 0.421125
  type: 'test'
  ...
# Subtest: wrongbook rejects changed content and invalid block/source types before synthesis
ok 40 - wrongbook rejects changed content and invalid block/source types before synthesis
  ---
  duration_ms: 0.249584
  type: 'test'
  ...
# Subtest: photo learning reads only the linked owned saved assistant and validates changed content
ok 41 - photo learning reads only the linked owned saved assistant and validates changed content
  ---
  duration_ms: 0.543834
  type: 'test'
  ...
1..41
# tests 41
# suites 0
# pass 41
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10755.096083
```

## Raw backend build output

```text
构建 backend：输入变化、首次构建或缓存损坏
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
完成 backend 构建（14233 ms）
```

## Final configuration entry result

```text
PASS configuration (109s)
PASS repository-safety (16s)
PASS install-backend (0s)
PASS configuration (109s)
组件诊断通过：config；未签发发布证明。报告：.runtime/local-ci/20261025-222128-9950
```


## 2026-10-25 原生错题对话 Agent 呈现修复（后续补丁）

基线为已部署 main `0af1ca08b46e5992e285346cc49dbe0de2801a52`。生产272实际复现：诊断变为不可提交的旧练习卡，流程报受控几何错误，步骤变普通表格。历史结果保留，不重写。

修复只针对 `WrongQuestionConversationSession`：其 owned 已拒绝现代拍题 session；旧已收录、无 session 的拍题来源改为限制官方候选/主备端点，而非整段禁用 Agent。含图仍要求独立 vision 证明；拍题专属阶段、识别/参考及正式判分保持原路径。Agent 提示去掉旧代码块/JSON要求，诊断、流程、步骤使用对应工具块；流程图和流程示意图不误触发附原图，明确混合原图请求仍保留原图。

定向反例：`bash scripts/local-ci.sh --check coach-prompts`，报告 `20261025-233420-39887`。运行时两份业务源码与基线 HEAD 无差异，只有新增回归；34 pass / 2 fail。失败分别为官方候选断言 actual undefined / expected deepseek，以及真实 owner 退到旧兼容路径而非工具 Runner。随后恢复两份修复源码。

绿灯：`bash scripts/local-ci.sh --check backend-student-learning`，报告 `20261025-233926-36477`，退出0；894 pass / 24 skip / 0 fail，拍题迁移/持久回读检查及后端构建通过。原始相关片段：

```text
# Subtest: 原生错题对话的拍题来源保留官方模型限制，并使用已验证的 Agent 呈现协议
ok 819 - 原生错题对话的拍题来源保留官方模型限制，并使用已验证的 Agent 呈现协议
  ---
  duration_ms: 1.599833
  type: 'test'
  ...
# Subtest: 拍题来源原生 owner 的诊断提交接续、画流程图与步骤卡可保存恢复，不重附原图或改完成事实
ok 820 - 拍题来源原生 owner 的诊断提交接续、画流程图与步骤卡可保存恢复，不重附原图或改完成事实
  ---
  duration_ms: 7.118458
  type: 'test'
  ...
# Subtest: after a learning map, drawing the original parallelogram reattaches the source image
ok 628 - after a learning map, drawing the original parallelogram reattaches the source image
  ---
  duration_ms: 0.823958
  type: 'test'
  ...
  ...
1..918
# tests 918
# suites 0
# pass 894
# fail 0
# cancelled 0
# skipped 24
# todo 0
# duration_ms 130092.391417
```

新增 owner 用例使用真实 prepare/Runner/CAS 和确定性合成模型流，覆盖诊断/补充提交接续、流程与步骤、独立 owner 回读及原 completion 不变。它不是实际供应商或生产浏览器验收。两个独立只读审查者复核最终增量无剩余阻断；没有生成新的正式双轴凭据。

源文件 SHA256：

```text
a5589c6de28776a125cb42cd3a6c1b9e9f62f1a14e3d7fb9bf09dc5554c80cfb  backend/src/student/student-wrong-question-ai-analysis.service.ts
75c31edfca888e1f2bf1ac7e5eddd57f6e46812b87e664c88b878b4dfb479697  backend/src/student/wrong-question-conversation.ts
```

继续使用本任务明确“不以CI为前提直发”的例外；上述为组件诊断，未签发完整发布证明，未运行全量。52382未重建或重启；实际生产新请求及刷新结果待发布后登记 Issue #1082，不能据本段关闭Issue。


## 2026-10-26 Agent 旧格式指令冲突修复

基线 main/生产为 `e1af83302c5b918577e84867cae68a76f50bfa59`。生产自然请求仍返回旧诊断卡、错误几何图和步骤表格；同一错题同一阶段明确点名工具后，真实生成可操作Agent卡。公开前端和生产dist已只读核对，不能继续把故障笼统归为准入禁用。

prepare 原先在全部阶段拼接旧题卡协议，要求单选等输出旧标记、数学图形用围栏，与Agent工具说明冲突。本补丁仅practice保留原题卡协议，并将Agent配图要求限定为math.source；guide/explain/review不注入旧协议。保留受控DSL说明与合法三角形source示例。共享文字回退、原生判分、历史、准入和owner持久化不改。

### 2026-10-26：生产协议修复结果与点旁文字兼容

- PR #1118 生产版本 `94e544e55c3d03e6d35e75bf95fa599989e9bcb0`：自然提问生成五项诊断卡；选项及补充刷新恢复，提交回执和依选择续聊通过；自然提问生成六节点/五连线流程及六项步骤卡，刷新恢复通过。只验证本人授权辅导页，不变更原有结束事实；旧错误历史未重写。
- 随后合成三角形失败，正式 coaching 响应的 math.source 保存了三点、三边和裸 `text(A,"A")` 等标注。vendor 只接受赋值语句（mark 除外）及坐标形式 text。应用层仅将完整单行的点名文字转成原坐标形式，继续由原 DSL 校验；不改 vendor、公开 Schema、持久化原文、评分或完成事实。Prompt 同步说明点名自动显示、额外文字采用赋值坐标形式。
- `bash scripts/local-ci.sh --check frontend`，记录 `20261026-101228-24655`：专项实际三角形、文字可见性、名称冲突、非点/未定义引用、长度边界与代码拒绝均通过，原几何回归通过。整组结果为 766 passed / 453 skipped / 2 failed；失败是未改动的教材浏览器：Grade 9 候选状态等待超时，以及 V18 截图路径将空格编码为 `%20` 后 ENOENT。此结果不是整组通过或发布证明；不能据此宣称教材验收或手机全宽度完成。
- 点旁文字补丁的构建、发布 SHA、恢复点及真实页面重放结果继续记录于 #1082；本段不提前宣称生产图形通过。沿用阿磊已明确授权的生产直发例外，不伪造完整 local-ci 证明，不关闭需求。

原版四阶段新增断言实际红灯：`--check coach-prompts` 报告 `20261026-091946-57769`，35 pass / 1 fail，失败为 `guide 不应要求生成不可提交的旧练习卡`。修复后的 `--check backend-student-learning` 报告 `20261026-092115-69343` 退出0，拍题持久回归与后端构建通过。相关原始输出：

```text
# Subtest: 原生错题对话的拍题来源保留官方模型限制，并使用已验证的 Agent 呈现协议
ok 819 - 原生错题对话的拍题来源保留官方模型限制，并使用已验证的 Agent 呈现协议
  ---
  duration_ms: 2.298959
  type: 'test'
  ...
  ...
1..918
# tests 918
# suites 0
# pass 894
# fail 0
# cancelled 0
# skipped 24
# todo 0
# duration_ms 183959.845917
```

两位独立Agent最终定向复核无剩余阻断；不是新的正式双轴凭据。生产必须使用不含工具名或JSON的自然请求，验证选择/补充提交续聊、流程、步骤和刷新；明确工具名的对照不能证明自主性。当前仅完成源码与合成合同验证，生产自然请求复验待发布后记录Issue #1082。仍采用既有明确直发例外，不运行全量、不伪造完整发布证明；52382未重建或重启。

源文件SHA256：

```text
b7e2030d53460e81c2ee27d3df237e94d9038889edadc3085beda7002532cc6b  backend/src/student/student-wrong-question-ai-analysis.service.ts
ac276841a91ca3af3bbc454b2de0403ee59b3b2582778e2664c81bdf99d9af6d  backend/src/student/wrong-question-coach-instructions.ts
```
