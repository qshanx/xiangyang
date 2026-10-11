npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 90 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: role controller accepts only the role bound to the current token
ok 1 - role controller accepts only the role bound to the current token
  ---
  duration_ms: 0.49725
  type: 'test'
  ...
# Subtest: role controller fails closed when activeRole is missing even if roles contains the target role
ok 2 - role controller fails closed when activeRole is missing even if roles contains the target role
  ---
  duration_ms: 0.060041
  type: 'test'
  ...
# Subtest: public routes are not forced through active-role authorization
ok 3 - public routes are not forced through active-role authorization
  ---
  duration_ms: 0.03575
  type: 'test'
  ...
# Subtest: every student and parent HTTP controller declares its required active role
ok 4 - every student and parent HTTP controller declares its required active role
  ---
  duration_ms: 2.990125
  type: 'test'
  ...
# Subtest: client report accepts visible frame after response completion and drops arbitrary content
ok 5 - client report accepts visible frame after response completion and drops arbitrary content
  ---
  duration_ms: 1.7005
  type: 'test'
  ...
# Subtest: only owned sessions can report and metric persistence does not hold the response
ok 6 - only owned sessions can report and metric persistence does not hold the response
  ---
  duration_ms: 0.634167
  type: 'test'
  ...
# Subtest: retention deletes only old journey timing rows
ok 7 - retention deletes only old journey timing rows
  ---
  duration_ms: 0.106875
  type: 'test'
  ...
# [Nest] 89212  - 10/11/2026, 1:29:34 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89212  - 10/11/2026, 1:29:34 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89212  - 10/11/2026, 1:29:34 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89212  - 10/11/2026, 1:29:34 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89212  - 10/11/2026, 1:29:34 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=layout
# [Nest] 89212  - 10/11/2026, 1:29:34 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=layout latencyMs=0 responseLength=5
# Subtest: 错题教练 guide 模型请求包含排版规范但不改变答案披露规则
ok 8 - 错题教练 guide 模型请求包含排版规范但不改变答案披露规则
  ---
  duration_ms: 1.330708
  type: 'test'
  ...
# Subtest: 错题教练 explain 模型请求包含排版规范但不改变答案披露规则
ok 9 - 错题教练 explain 模型请求包含排版规范但不改变答案披露规则
  ---
  duration_ms: 0.185666
  type: 'test'
  ...
# Subtest: 错题教练 practice 模型请求包含排版规范但不改变答案披露规则
ok 10 - 错题教练 practice 模型请求包含排版规范但不改变答案披露规则
  ---
  duration_ms: 0.165333
  type: 'test'
  ...
# Subtest: 未选教材但启用富内容的普通教练也收到排版规范
ok 11 - 未选教材但启用富内容的普通教练也收到排版规范
  ---
  duration_ms: 0.409083
  type: 'test'
  ...
# Subtest: 停用的发布验收不能发起注册或其他网络请求
ok 12 - 停用的发布验收不能发起注册或其他网络请求
  ---
  duration_ms: 0.513333
  type: 'test'
  ...
# [Nest] 89262  - 10/11/2026, 1:29:36 PM     LOG [AuthService] ✅ 登录成功: shared-user
# [Nest] 89262  - 10/11/2026, 1:29:36 PM     LOG [AuthService] ✅ 登录成功: shared-user
# [Nest] 89262  - 10/11/2026, 1:29:36 PM     LOG [AuthService] ✅ 登录成功: shared-user
# [Nest] 89262  - 10/11/2026, 1:29:37 PM     LOG [AuthService] ✅ 注册成功: new-student (student)
# Subtest: multi-role login binds both credentials to the server-confirmed requested role
ok 13 - multi-role login binds both credentials to the server-confirmed requested role
  ---
  duration_ms: 3.772834
  type: 'test'
  ...
# Subtest: multi-role login fails closed when the requested role is absent or not owned
ok 14 - multi-role login fails closed when the requested role is absent or not owned
  ---
  duration_ms: 4.184792
  type: 'test'
  ...
# Subtest: switching active role revalidates membership and replaces both credentials
ok 15 - switching active role revalidates membership and replaces both credentials
  ---
  duration_ms: 0.608709
  type: 'test'
  ...
# Subtest: a local three-role demo identity can log in and switch across student, parent, and teacher
ok 16 - a local three-role demo identity can log in and switch across student, parent, and teacher
  ---
  duration_ms: 4.839916
  type: 'test'
  ...
# Subtest: refresh rejects credentials whose bound role is no longer assigned
ok 17 - refresh rejects credentials whose bound role is no longer assigned
  ---
  duration_ms: 0.917792
  type: 'test'
  ...
# Subtest: refresh accepts only role-bound refresh credentials
ok 18 - refresh accepts only role-bound refresh credentials
  ---
  duration_ms: 0.548791
  type: 'test'
  ...
# Subtest: JWT validation accepts only role-bound access credentials
ok 19 - JWT validation accepts only role-bound access credentials
  ---
  duration_ms: 1.224667
  type: 'test'
  ...
# Subtest: password tokenVersion change invalidates both role sessions and a new login restores access
ok 20 - password tokenVersion change invalidates both role sessions and a new login restores access
  ---
  duration_ms: 2.923
  type: 'test'
  ...
# Subtest: student registration creates one shared account with student and parent roles but no guardian binding
ok 21 - student registration creates one shared account with student and parent roles but no guardian binding
  ---
  duration_ms: 109.261541
  type: 'test'
  ...
# Subtest: public registration does not create a new independent parent account
ok 22 - public registration does not create a new independent parent account
  ---
  duration_ms: 0.643292
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter forwards GPT/Kimi-compatible image blocks through the existing chat endpoint
ok 23 - HTTP Chat Adapter forwards GPT/Kimi-compatible image blocks through the existing chat endpoint
  ---
  duration_ms: 2.455625
  type: 'test'
  ...
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-1","outcome":"success","status":200,"durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"upstream_timeout","status":504,"durationMs":1}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"upstream_rate_limited","status":429,"durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"speech_not_configured","status":401,"durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"speech_not_configured","status":503,"durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-2","outcome":"unsupported_audio_format","status":502,"durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-3","outcome":"upstream_timeout","durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-audio-validation","outcome":"unsupported_audio_format","status":200,"durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-audio-validation","outcome":"invalid_gateway_response","status":200,"durationMs":0}
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [HttpSpeechSynthesisAdapter] {"event":"speech_gateway_request_finished","requestId":"speech-task-audio-validation","outcome":"invalid_gateway_response","status":200,"durationMs":0}
# Subtest: HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway
ok 24 - HTTP Chat Adapter sends only a business alias and generation inputs to AI Gateway
  ---
  duration_ms: 4.773958
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter sends only a visible English block and a gateway model alias
ok 25 - HTTP Speech Adapter sends only a visible English block and a gateway model alias
  ---
  duration_ms: 1.719666
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures
ok 26 - HTTP Speech Adapter preserves timeout, rate-limit, and configuration failures
  ---
  duration_ms: 2.010375
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter classifies its own deadline as a timeout
ok 27 - HTTP Speech Adapter classifies its own deadline as a timeout
  ---
  duration_ms: 0.180334
  type: 'test'
  ...
# Subtest: HTTP Speech Adapter rejects unsupported and corrupted audio before returning success
ok 28 - HTTP Speech Adapter rejects unsupported and corrupted audio before returning success
  ---
  duration_ms: 1.69525
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter maps Gateway timeout and model errors to stable codes
ok 29 - HTTP Chat Adapter maps Gateway timeout and model errors to stable codes
  ---
  duration_ms: 1.206583
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter streams Gateway deltas using only the business alias
ok 30 - HTTP Chat Adapter streams Gateway deltas using only the business alias
  ---
  duration_ms: 1.175625
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter maps a Gateway stream failure to a stable code
ok 31 - HTTP Chat Adapter maps a Gateway stream failure to a stable code
  ---
  duration_ms: 0.839625
  type: 'test'
  ...
# Subtest: HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending
ok 32 - HTTP Chat Adapter fails an idle Gateway stream instead of leaving the tutor pending
  ---
  duration_ms: 8.002542
  type: 'test'
  ...
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=25 sourceFiles=["数学七年级下册.pdf"]
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=0 responseLength=36
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=teacher-primary latencyMs=0 responseLength=3
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89289  - 10/11/2026, 1:29:38 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=teacher-primary
# [Nest] 89289  - 10/11/2026, 1:29:38 PM    WARN [LlmService] [AI_GATEWAY_CALL_FAILED] modelAlias=teacher-primary latencyMs=0 code=invalid_gateway_response
# Subtest: HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer
ok 33 - HTTP Chat Adapter rejects heartbeat-only Gateway streams before the tutor appears to answer
  ---
  duration_ms: 5.964
  type: 'test'
  ...
# Subtest: in-memory Chat Adapter is deterministic and records only Port requests
ok 34 - in-memory Chat Adapter is deterministic and records only Port requests
  ---
  duration_ms: 0.364833
  type: 'test'
  ...
# Subtest: RAG LLM calls ChatCompletionPort with the alias and preserves answer sources
ok 35 - RAG LLM calls ChatCompletionPort with the alias and preserves answer sources
  ---
  duration_ms: 0.66375
  type: 'test'
  ...
# Subtest: RAG LLM accepts short replies and rejects only empty Gateway answers
ok 36 - RAG LLM accepts short replies and rejects only empty Gateway answers
  ---
  duration_ms: 0.188625
  type: 'test'
  ...
# Subtest: V2 Gateway routing is default-off and resolves configured provider:modelCode aliases
ok 37 - V2 Gateway routing is default-off and resolves configured provider:modelCode aliases
  ---
  duration_ms: 0.084167
  type: 'test'
  ...
# Subtest: wrong-question coaching inherits the enabled student stream route unless explicitly disabled
ok 38 - wrong-question coaching inherits the enabled student stream route unless explicitly disabled
  ---
  duration_ms: 0.083416
  type: 'test'
  ...
# Subtest: a native card answer pins its stored source and selected option beyond the ordinary history window
ok 39 - a native card answer pins its stored source and selected option beyond the ordinary history window
  ---
  duration_ms: 2.928584
  type: 'test'
  ...
# Subtest: a native answer cannot select a card from a different session or an unknown option
ok 40 - a native answer cannot select a card from a different session or an unknown option
  ---
  duration_ms: 1.566625
  type: 'test'
  ...
# Subtest: a source card with reused ID but different type cannot be rebound to the submitted type
ok 41 - a source card with reused ID but different type cannot be rebound to the submitted type
  ---
  duration_ms: 0.138166
  type: 'test'
  ...
# Subtest: ordinary conversation does not query a source card
ok 42 - ordinary conversation does not query a source card
  ---
  duration_ms: 0.540209
  type: 'test'
  ...
# Subtest: legacy native answers bind only an unambiguous saved card
ok 43 - legacy native answers bind only an unambiguous saved card
  ---
  duration_ms: 0.3625
  type: 'test'
  ...
# Subtest: fill blank answers preserve the exact saved stem and student expression
ok 44 - fill blank answers preserve the exact saved stem and student expression
  ---
  duration_ms: 0.40525
  type: 'test'
  ...
# Subtest: a future or incomplete assistant message is not a usable source card
ok 45 - a future or incomplete assistant message is not a usable source card
  ---
  duration_ms: 0.433417
  type: 'test'
  ...
# Subtest: legacy duplicate question IDs outside recent history are never guessed
ok 46 - legacy duplicate question IDs outside recent history are never guessed
  ---
  duration_ms: 0.156542
  type: 'test'
  ...
# Subtest: legacy binding rejects 201 queried cards even when only one matches the submitted ID
ok 47 - legacy binding rejects 201 queried cards even when only one matches the submitted ID
  ---
  duration_ms: 0.35975
  type: 'test'
  ...
# Subtest: legacy binding accepts a unique legal card at the end of exactly 200 queried cards
ok 48 - legacy binding accepts a unique legal card at the end of exactly 200 queried cards
  ---
  duration_ms: 3.979
  type: 'test'
  ...
# Subtest: an explicit source message ID binds directly even when over 200 saved cards exist
ok 49 - an explicit source message ID binds directly even when over 200 saved cards exist
  ---
  duration_ms: 0.450334
  type: 'test'
  ...
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=735b024b-fb43-425a-8b19-ea7b4b9d42a8 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=735b024b-fb43-425a-8b19-ea7b4b9d42a8 mode=chat provider=openai modelCode=fixture-7 stage=response_headers elapsedMs=2 status=503
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=fa685242-3910-4b43-8c8c-267826cd9143 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=["fixture.txt"]
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bfb275c3-5a7b-496e-b034-7952f49a7d66 mode=chat provider=openai modelCode=fixture-7 stage=request_sent elapsedMs=0
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bfb275c3-5a7b-496e-b034-7952f49a7d66 mode=chat provider=openai modelCode=fixture-7 stage=response_headers elapsedMs=1 status=503
# [Nest] 89389  - 10/11/2026, 1:29:41 PM    WARN [LlmService] [LLM] DB model fixture-7 failed
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=["fixture.txt"]
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c52d5478-88cf-4246-8a04-1769bdfdf476 mode=chat provider=openai modelCode=fixture-8 stage=request_sent elapsedMs=0
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c52d5478-88cf-4246-8a04-1769bdfdf476 mode=chat provider=openai modelCode=fixture-8 stage=response_headers elapsedMs=0 status=200
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c52d5478-88cf-4246-8a04-1769bdfdf476 mode=chat provider=openai modelCode=fixture-8 stage=response_body elapsedMs=0
# [Nest] 89389  - 10/11/2026, 1:29:41 PM     LOG [LlmService] [LLM] Using DB-configured model
# Subtest: model compares a saved card only after an independent reference, selection=C
ok 50 - model compares a saved card only after an independent reference, selection=C
  ---
  duration_ms: 3.592375
  type: 'test'
  ...
# Subtest: model compares a saved card only after an independent reference, selection=A
ok 51 - model compares a saved card only after an independent reference, selection=A
  ---
  duration_ms: 0.404375
  type: 'test'
  ...
# Subtest: model-stream compares a saved card only after an independent reference, selection=C
ok 52 - model-stream compares a saved card only after an independent reference, selection=C
  ---
  duration_ms: 0.888417
  type: 'test'
  ...
# Subtest: model-stream compares a saved card only after an independent reference, selection=A
ok 53 - model-stream compares a saved card only after an independent reference, selection=A
  ---
  duration_ms: 0.152917
  type: 'test'
  ...
# Subtest: gateway compares a saved card only after an independent reference, selection=C
ok 54 - gateway compares a saved card only after an independent reference, selection=C
  ---
  duration_ms: 1.756583
  type: 'test'
  ...
# Subtest: gateway compares a saved card only after an independent reference, selection=A
ok 55 - gateway compares a saved card only after an independent reference, selection=A
  ---
  duration_ms: 0.188125
  type: 'test'
  ...
# Subtest: gateway-stream compares a saved card only after an independent reference, selection=C
ok 56 - gateway-stream compares a saved card only after an independent reference, selection=C
  ---
  duration_ms: 0.303125
  type: 'test'
  ...
# Subtest: gateway-stream compares a saved card only after an independent reference, selection=A
ok 57 - gateway-stream compares a saved card only after an independent reference, selection=A
  ---
  duration_ms: 0.160875
  type: 'test'
  ...
# Subtest: default compares a saved card only after an independent reference, selection=C
ok 58 - default compares a saved card only after an independent reference, selection=C
  ---
  duration_ms: 0.431625
  type: 'test'
  ...
# Subtest: default compares a saved card only after an independent reference, selection=A
ok 59 - default compares a saved card only after an independent reference, selection=A
  ---
  duration_ms: 0.75475
  type: 'test'
  ...
# Subtest: uncertain or malformed reference stays pending: {"answer":null}
ok 60 - uncertain or malformed reference stays pending: {"answer":null}
  ---
  duration_ms: 0.424125
  type: 'test'
  ...
# Subtest: uncertain or malformed reference stays pending: {"answer":"Z"}
ok 61 - uncertain or malformed reference stays pending: {"answer":"Z"}
  ---
  duration_ms: 0.093958
  type: 'test'
  ...
# Subtest: uncertain or malformed reference stays pending: {"answer":"C","reason":"先错后对"}
ok 62 - uncertain or malformed reference stays pending: {"answer":"C","reason":"先错后对"}
  ---
  duration_ms: 0.100875
  type: 'test'
  ...
# Subtest: uncertain or malformed reference stays pending: C
ok 63 - uncertain or malformed reference stays pending: C
  ---
  duration_ms: 0.057084
  type: 'test'
  ...
# Subtest: uncertain or malformed reference stays pending: ```json\\n{"answer":"C"}\\n```
ok 64 - uncertain or malformed reference stays pending: ```json\\n{"answer":"C"}\\n```
  ---
  duration_ms: 0.050167
  type: 'test'
  ...
# Subtest: duplicate reference keys stay pending: {"answer":"C","answer":"C"}
ok 65 - duplicate reference keys stay pending: {"answer":"C","answer":"C"}
  ---
  duration_ms: 0.082375
  type: 'test'
  ...
# Subtest: duplicate reference keys stay pending: {"answer":"A","answer":"C"}
ok 66 - duplicate reference keys stay pending: {"answer":"A","answer":"C"}
  ---
  duration_ms: 0.0835
  type: 'test'
  ...
# Subtest: duplicate reference keys stay pending: {"answer":"A","\\u0061nswer":"C"}
ok 67 - duplicate reference keys stay pending: {"answer":"A","\\u0061nswer":"C"}
  ---
  duration_ms: 0.045833
  type: 'test'
  ...
# Subtest: duplicate reference keys stay pending: {"\\u0061nswer":"C","answer":"C"}
ok 68 - duplicate reference keys stay pending: {"\\u0061nswer":"C","answer":"C"}
  ---
  duration_ms: 0.098167
  type: 'test'
  ...
# Subtest: a valid single escaped reference key and value remain usable
ok 69 - a valid single escaped reference key and value remain usable
  ---
  duration_ms: 0.062542
  type: 'test'
  ...
# Subtest: default native reference failure calls only the first adapter and offers a pending new card
ok 70 - default native reference failure calls only the first adapter and offers a pending new card
  ---
  duration_ms: 44.558208
  type: 'test'
  ...
# Subtest: default native reference cancellation propagates and never calls a fallback adapter
ok 71 - default native reference cancellation propagates and never calls a fallback adapter
  ---
  duration_ms: 1.30075
  type: 'test'
  ...
# Subtest: ordinary default chat retains fallback to the next database model
ok 72 - ordinary default chat retains fallback to the next database model
  ---
  duration_ms: 1.67775
  type: 'test'
  ...
# Subtest: solver failure remains pending and cancellation never becomes feedback
ok 73 - solver failure remains pending and cancellation never becomes feedback
  ---
  duration_ms: 0.246875
  type: 'test'
  ...
# Subtest: cancellation during reference solving or before reading the stream exposes no retry card
ok 74 - cancellation during reference solving or before reading the stream exposes no retry card
  ---
  duration_ms: 0.7435
  type: 'test'
  ...
# Subtest: pending result offers a new attempt that binds its saved source and can be independently checked
ok 75 - pending result offers a new attempt that binds its saved source and can be independently checked
  ---
  duration_ms: 1.295958
  type: 'test'
  ...
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6244 contextChars=0 questionChars=16 historyMessages=0
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=0 contextChars=0 questionChars=1 historyMessages=0
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=1
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["user"]
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=1
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [AI_CALL_START] modelId=1 provider=ollama modelCode=synthetic
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=1 provider=ollama modelCode=synthetic statusCode=200 latencyMs=0 responseLength=2
# [Nest] 89479  - 10/11/2026, 1:29:42 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# Subtest: 普通教练上下文及模型分别统计，正文与学生标识不入观测
ok 76 - 普通教练上下文及模型分别统计，正文与学生标识不入观测
  ---
  duration_ms: 2.962625
  type: 'test'
  ...
# Subtest: 普通模型非流式与网关流式各记录一次
ok 77 - 普通模型非流式与网关流式各记录一次
  ---
  duration_ms: 0.856291
  type: 'test'
  ...
# Subtest: 上下文失败仍抛原错，正式任务不被当成普通对话统计
ok 78 - 上下文失败仍抛原错，正式任务不被当成普通对话统计
  ---
  duration_ms: 0.679542
  type: 'test'
  ...
# Subtest: GLM 按顺序接收全部原图，只识别不解题
ok 79 - GLM 按顺序接收全部原图，只识别不解题
  ---
  duration_ms: 1.791333
  type: 'test'
  ...
# Subtest: 直连识图沿用适配器及独立 60 秒总超时
ok 80 - 直连识图沿用适配器及独立 60 秒总超时
  ---
  duration_ms: 44.567
  type: 'test'
  ...
# Subtest: 识图失败安全提示，取消独立统计
ok 81 - 识图失败安全提示，取消独立统计
  ---
  duration_ms: 1.394333
  type: 'test'
  ...
# Subtest: 只读取 chat 原图，拒绝路径穿越、伪图和软链接
ok 82 - 只读取 chat 原图，拒绝路径穿越、伪图和软链接
  ---
  duration_ms: 1.673708
  type: 'test'
  ...
# Subtest: 识图异常向上传递，已停止请求不再发起识图
ok 83 - 识图异常向上传递，已停止请求不再发起识图
  ---
  duration_ms: 0.317166
  type: 'test'
  ...
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 89627  - 10/11/2026, 1:29:45 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# Subtest: 项目指令作为受限系统配置传入，不伪装成学生历史消息
ok 84 - 项目指令作为受限系统配置传入，不伪装成学生历史消息
  ---
  duration_ms: 3.202375
  type: 'test'
  ...
# Subtest: 授权选库去重，每轮刷新背景和指令，保留短指令且过滤禁用项
ok 85 - 授权选库去重，每轮刷新背景和指令，保留短指令且过滤禁用项
  ---
  duration_ms: 1.08025
  type: 'test'
  ...
# Subtest: 历史按时间恢复、保留用户原话和模型不确定说明，只清理旧引用尾注
ok 86 - 历史按时间恢复、保留用户原话和模型不确定说明，只清理旧引用尾注
  ---
  duration_ms: 0.852083
  type: 'test'
  ...
# Subtest: 历史有预算，附件空消息保留占位，正式任务不混入普通聊天背景
ok 87 - 历史有预算，附件空消息保留占位，正式任务不混入普通聊天背景
  ---
  duration_ms: 0.874625
  type: 'test'
  ...
# Subtest: 普通聊天提示词包含教师约定、背景和资料，明确闲聊及教材依据边界
ok 88 - 普通聊天提示词包含教师约定、背景和资料，明确闲聊及教材依据边界
  ---
  duration_ms: 0.118958
  type: 'test'
  ...
# Subtest: 识图选择按同会话及当前轮次边界读取，全文有独立预算，过长时不伪装完整题面
ok 89 - 识图选择按同会话及当前轮次边界读取，全文有独立预算，过长时不伪装完整题面
  ---
  duration_ms: 0.775541
  type: 'test'
  ...
# Subtest: 只接受服务端用户消息 sources 的完整识别快照，附件字段与未完成结果不构成识图证据
ok 90 - 只接受服务端用户消息 sources 的完整识别快照，附件字段与未完成结果不构成识图证据
  ---
  duration_ms: 0.062833
  type: 'test'
  ...
# Subtest: 明确首图指向才查询最初图，从最开始讲新题只使用当前图片
ok 91 - 明确首图指向才查询最初图，从最开始讲新题只使用当前图片
  ---
  duration_ms: 0.934834
  type: 'test'
  ...
# [Nest] 89741  - 10/11/2026, 1:29:47 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89741  - 10/11/2026, 1:29:47 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=3 historyMessages=0
# [Nest] 89741  - 10/11/2026, 1:29:47 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bd2dc8fd-553d-4571-ae5d-5afef1143381 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0
# [Nest] 89741  - 10/11/2026, 1:29:47 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bd2dc8fd-553d-4571-ae5d-5afef1143381 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=14 status=200
# [Nest] 89741  - 10/11/2026, 1:29:47 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bd2dc8fd-553d-4571-ae5d-5afef1143381 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=14
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=dd657dae-b739-4efa-acff-3d03a90c52bb mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0
# Subtest: 首段已输出后，回答可以超过首段等待时限继续输出；实际 HTTP 流
ok 92 - 首段已输出后，回答可以超过首段等待时限继续输出；实际 HTTP 流
  ---
  duration_ms: 1223.301333
  type: 'test'
  ...
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=dd657dae-b739-4efa-acff-3d03a90c52bb mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=5 status=200
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=dd657dae-b739-4efa-acff-3d03a90c52bb mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=5
# [Nest] 89741  - 10/11/2026, 1:29:48 PM    WARN [LlmService] {"event":"coach_provider_stream_failed","requestId":"dd657dae-b739-4efa-acff-3d03a90c52bb","provider":"ollama","modelCode":"synthetic","reason":"cancelled","elapsedMs":9}
# Subtest: 直连停止信号关闭实际 HTTP 上游连接
ok 93 - 直连停止信号关闭实际 HTTP 上游连接
  ---
  duration_ms: 10.933916
  type: 'test'
  ...
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b770a771-06db-4058-b3e0-d0d3219004bb mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0
# Subtest: 网关停止信号关闭实际 HTTP 上游连接
ok 94 - 网关停止信号关闭实际 HTTP 上游连接
  ---
  duration_ms: 5.597541
  type: 'test'
  ...
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b770a771-06db-4058-b3e0-d0d3219004bb mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=1 status=200
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b770a771-06db-4058-b3e0-d0d3219004bb mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=1
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=4 historyMessages=0
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1ae2b1c2-4a56-40ab-adca-25f031d95f23 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0
# Subtest: 消费者结束迭代也关闭上游，不等待总超时
ok 95 - 消费者结束迭代也关闭上游，不等待总超时
  ---
  duration_ms: 34.647791
  type: 'test'
  ...
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1ae2b1c2-4a56-40ab-adca-25f031d95f23 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=2 status=200
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1ae2b1c2-4a56-40ab-adca-25f031d95f23 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=2
# [Nest] 89741  - 10/11/2026, 1:29:48 PM    WARN [LlmService] {"event":"coach_provider_stream_failed","requestId":"1ae2b1c2-4a56-40ab-adca-25f031d95f23","provider":"ollama","modelCode":"synthetic","reason":"stream_interrupted","elapsedMs":2}
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=0 contextChars=0 questionChars=2 historyMessages=0
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=420d8900-4eaa-49cb-9124-db95ab0231f6 mode=stream provider=ollama modelCode=synthetic stage=request_sent elapsedMs=0
# Subtest: 上游半段后关闭，不能作为完整回答返回
ok 96 - 上游半段后关闭，不能作为完整回答返回
  ---
  duration_ms: 3.511291
  type: 'test'
  ...
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=420d8900-4eaa-49cb-9124-db95ab0231f6 mode=stream provider=ollama modelCode=synthetic stage=response_headers elapsedMs=153 status=200
# [Nest] 89741  - 10/11/2026, 1:29:48 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=420d8900-4eaa-49cb-9124-db95ab0231f6 mode=stream provider=ollama modelCode=synthetic stage=first_content elapsedMs=154
# Subtest: 配置总期限较长时，首正文不能被适配器默认短期限提前截断
ok 97 - 配置总期限较长时，首正文不能被适配器默认短期限提前截断
  ---
  duration_ms: 154.48025
  type: 'test'
  ...
# Subtest: PostgreSQL: step 4 requires every correction to belong to the current assessment
ok 98 - PostgreSQL: step 4 requires every correction to belong to the current assessment
  ---
  duration_ms: 161.207166
  type: 'test'
  ...
# Subtest: five-step evidence: all correction rows missing
ok 99 - five-step evidence: all correction rows missing
  ---
  duration_ms: 1.49625
  type: 'test'
  ...
# Subtest: five-step evidence: only some correction rows exist
ok 100 - five-step evidence: only some correction rows exist
  ---
  duration_ms: 0.196292
  type: 'test'
  ...
# Subtest: five-step evidence: resolved rows from another assessment do not count
ok 101 - five-step evidence: resolved rows from another assessment do not count
  ---
  duration_ms: 0.159542
  type: 'test'
  ...
# Subtest: five-step evidence: invalid snapshot entries cannot be silently filtered away
ok 102 - five-step evidence: invalid snapshot entries cannot be silently filtered away
  ---
  duration_ms: 0.099333
  type: 'test'
  ...
# Subtest: five-step evidence: null outcome is not all-correct evidence
ok 103 - five-step evidence: null outcome is not all-correct evidence
  ---
  duration_ms: 0.171333
  type: 'test'
  ...
# Subtest: five-step evidence: empty result items cannot complete a nonempty quiz
ok 104 - five-step evidence: empty result items cannot complete a nonempty quiz
  ---
  duration_ms: 0.092625
  type: 'test'
  ...
# Subtest: five-step evidence: duplicate result items are rejected
ok 105 - five-step evidence: duplicate result items are rejected
  ---
  duration_ms: 0.128417
  type: 'test'
  ...
# Subtest: five-step evidence: invalid question references cannot disappear from the obligation set
ok 106 - five-step evidence: invalid question references cannot disappear from the obligation set
  ---
  duration_ms: 0.087167
  type: 'test'
  ...
# Subtest: five-step evidence: unsafe numeric references are rejected
ok 107 - five-step evidence: unsafe numeric references are rejected
  ---
  duration_ms: 0.487458
  type: 'test'
  ...
# Subtest: five-step evidence: pending written result blocks even if summary flag is false
ok 108 - five-step evidence: pending written result blocks even if summary flag is false
  ---
  duration_ms: 0.425208
  type: 'test'
  ...
# Subtest: five-step evidence: outcome for different questions is rejected
ok 109 - five-step evidence: outcome for different questions is rejected
  ---
  duration_ms: 0.170833
  type: 'test'
  ...
# Subtest: five-step evidence: all correct remains eligible without correction rows
ok 110 - five-step evidence: all correct remains eligible without correction rows
  ---
  duration_ms: 0.231584
  type: 'test'
  ...
# Subtest: five-step evidence: every same-assessment correction resolved unlocks reflection
ok 111 - five-step evidence: every same-assessment correction resolved unlocks reflection
  ---
  duration_ms: 0.114084
  type: 'test'
  ...
# Subtest: five-step evidence: conflicting duplicate corrections remain unresolved
ok 112 - five-step evidence: conflicting duplicate corrections remain unresolved
  ---
  duration_ms: 0.355042
  type: 'test'
  ...
# Subtest: five-step evidence: retry after missing obligations are repaired succeeds
ok 113 - five-step evidence: retry after missing obligations are repaired succeeds
  ---
  duration_ms: 0.190875
  type: 'test'
  ...
# Subtest: five-step evidence: safe projection counts missing corrections
ok 114 - five-step evidence: safe projection counts missing corrections
  ---
  duration_ms: 0.11075
  type: 'test'
  ...
# Subtest: post-class submission retry repairs a partial wrong-question write without duplicates
ok 115 - post-class submission retry repairs a partial wrong-question write without duplicates
  ---
  duration_ms: 1.485584
  type: 'test'
  ...
# Subtest: post-class evidence: CAS loser accepts the initialized current-assessment winner without another revision
ok 116 - post-class evidence: CAS loser accepts the initialized current-assessment winner without another revision
  ---
  duration_ms: 0.230666
  type: 'test'
  ...
# Subtest: PostgreSQL: five-step reflection is atomic, attempt-bound and concurrency safe
ok 117 - PostgreSQL: five-step reflection is atomic, attempt-bound and concurrency safe
  ---
  duration_ms: 117.750958
  type: 'test'
  ...
# Subtest: reflection: both writes succeed, trimmed answers persist and revision is unchanged
ok 118 - reflection: both writes succeed, trimmed answers persist and revision is unchanged
  ---
  duration_ms: 2.187667
  type: 'test'
  ...
# Subtest: reflection: failed answer write rolls back the newly created card and retry can save
ok 119 - reflection: failed answer write rolls back the newly created card and retry can save
  ---
  duration_ms: 0.551
  type: 'test'
  ...
# Subtest: reflection: old empty card is incomplete and retry repairs it
ok 120 - reflection: old empty card is incomplete and retry repairs it
  ---
  duration_ms: 0.261708
  type: 'test'
  ...
# Subtest: reflection: an exact attempt card wins when both unbound title formats exist
ok 121 - reflection: an exact attempt card wins when both unbound title formats exist
  ---
  duration_ms: 0.125625
  type: 'test'
  ...
# Subtest: reflection: a malformed existing answer record is not completion evidence
ok 122 - reflection: a malformed existing answer record is not completion evidence
  ---
  duration_ms: 0.33
  type: 'test'
  ...
# Subtest: reflection: identical retry replays the saved card without a second answer record
ok 123 - reflection: identical retry replays the saved card without a second answer record
  ---
  duration_ms: 0.1405
  type: 'test'
  ...
# Subtest: reflection: different retry is a conflict, not a false success or overwrite
ok 124 - reflection: different retry is a conflict, not a false success or overwrite
  ---
  duration_ms: 0.297625
  type: 'test'
  ...
# Subtest: reflection: concurrent identical requests share one persisted result under serialized transactions
ok 125 - reflection: concurrent identical requests share one persisted result under serialized transactions
  ---
  duration_ms: 0.144209
  type: 'test'
  ...
# Subtest: reflection: stale learning state is rejected inside the write transaction
ok 126 - reflection: stale learning state is rejected inside the write transaction
  ---
  duration_ms: 0.277375
  type: 'test'
  ...
# Subtest: reflection: a different round cannot satisfy this five-step attempt
ok 127 - reflection: a different round cannot satisfy this five-step attempt
  ---
  duration_ms: 0.286875
  type: 'test'
  ...
# Subtest: reflection: a new five-step card does not claim the coach reflection source round
ok 128 - reflection: a new five-step card does not claim the coach reflection source round
  ---
  duration_ms: 0.114375
  type: 'test'
  ...
# Subtest: reflection: a legacy five-step card from this attempt remains valid after upgrade
ok 129 - reflection: a legacy five-step card from this attempt remains valid after upgrade
  ---
  duration_ms: 0.071042
  type: 'test'
  ...
# Subtest: reflection: a legacy five-step card from an earlier attempt cannot complete this attempt
ok 130 - reflection: a legacy five-step card from an earlier attempt cannot complete this attempt
  ---
  duration_ms: 0.069625
  type: 'test'
  ...
# Subtest: isolated acceptance fixture: practice outcome persists and is absent from yesterday
ok 131 - isolated acceptance fixture: practice outcome persists and is absent from yesterday # SKIP
  ---
  duration_ms: 0.304542
  type: 'test'
  ...
# Subtest: real HTTP login, role authorization, date validation and private report response
ok 132 - real HTTP login, role authorization, date validation and private report response # SKIP
  ---
  duration_ms: 0.308084
  type: 'test'
  ...
# Subtest: isolated PostgreSQL: durable progress, cross-day report and learner isolation
ok 133 - isolated PostgreSQL: durable progress, cross-day report and learner isolation # SKIP
  ---
  duration_ms: 0.452542
  type: 'test'
  ...
# Subtest: Shanghai dates: today, exact 90 days, invalid dates, future and incomplete ranges
ok 134 - Shanghai dates: today, exact 90 days, invalid dates, future and incomplete ranges
  ---
  duration_ms: 3.940833
  type: 'test'
  ...
# Subtest: navigation does not advance evidence; practice success alone awaits reflection
ok 135 - navigation does not advance evidence; practice success alone awaits reflection
  ---
  duration_ms: 0.761583
  type: 'test'
  ...
# Subtest: cross-day completion is not backfilled; uploads, handled questions and backlog are separate
ok 136 - cross-day completion is not backfilled; uploads, handled questions and backlog are separate
  ---
  duration_ms: 9.472125
  type: 'test'
  ...
# Subtest: old mutable states cannot fabricate history or zeros; query failures propagate
ok 137 - old mutable states cannot fabricate history or zeros; query failures propagate
  ---
  duration_ms: 1.248167
  type: 'test'
  ...
# Subtest: history and coaching state share CAS; exact stored state can be reused by pending dialogue
ok 138 - history and coaching state share CAS; exact stored state can be reused by pending dialogue
  ---
  duration_ms: 0.606459
  type: 'test'
  ...
# Subtest: practice evidence is independent of completion, chronological and never inferred from navigation
ok 139 - practice evidence is independent of completion, chronological and never inferred from navigation
  ---
  duration_ms: 0.620334
  type: 'test'
  ...
# Subtest: dialogue requires a terminal assessment; a later failed practice can coexist with completed flow
ok 140 - dialogue requires a terminal assessment; a later failed practice can coexist with completed flow
  ---
  duration_ms: 0.521792
  type: 'test'
  ...
# Subtest: legacy snapshots accept explicit success, not false flags or completion alone
ok 141 - legacy snapshots accept explicit success, not false flags or completion alone
  ---
  duration_ms: 0.393041
  type: 'test'
  ...
# Subtest: topic labels prefer curriculum, otherwise use only bounded saved AI labels
ok 142 - topic labels prefer curriculum, otherwise use only bounded saved AI labels
  ---
  duration_ms: 1.384833
  type: 'test'
  ...
# Subtest: legacy terminal assessments remain visible without being backdated or hiding confirmed activity
ok 143 - legacy terminal assessments remain visible without being backdated or hiding confirmed activity
  ---
  duration_ms: 0.692375
  type: 'test'
  ...
# Subtest: submitted five-question sets supply dated practice evidence; navigation and empty assessments do not
ok 144 - submitted five-question sets supply dated practice evidence; navigation and empty assessments do not
  ---
  duration_ms: 0.2265
  type: 'test'
  ...
# Subtest: future submissions cannot leak into dated results, and conflicting undated outcomes stay unverified
ok 145 - future submissions cannot leak into dated results, and conflicting undated outcomes stay unverified
  ---
  duration_ms: 0.0875
  type: 'test'
  ...
# Subtest: guardian wrong summary authorizes before Source and returns unavailable only after an allowed Source failure
ok 146 - guardian wrong summary authorizes before Source and returns unavailable only after an allowed Source failure
  ---
  duration_ms: 2.680583
  type: 'test'
  ...
# Subtest: Prisma Source groups by wrongCount, not isMastered, across overlapping knowledge points without leaking IDs
ok 147 - Prisma Source groups by wrongCount, not isMastered, across overlapping knowledge points without leaking IDs
  ---
  duration_ms: 7.236833
  type: 'test'
  ...
# Subtest: Source fails closed for duplicate wrong-question IDs and unsafe learner refs
ok 148 - Source fails closed for duplicate wrong-question IDs and unsafe learner refs
  ---
  duration_ms: 0.2055
  type: 'test'
  ...
# Subtest: guardian wrong summary asks LearningAccess with its dedicated capability
ok 149 - guardian wrong summary asks LearningAccess with its dedicated capability
  ---
  duration_ms: 0.193166
  type: 'test'
  ...
# Subtest: Handler strips no Source fields: malformed or extra Source output becomes unavailable
ok 150 - Handler strips no Source fields: malformed or extra Source output becomes unavailable
  ---
  duration_ms: 0.103041
  type: 'test'
  ...
# Subtest: Handler fails closed when a same-name Source result belongs to another learner
ok 151 - Handler fails closed when a same-name Source result belongs to another learner
  ---
  duration_ms: 0.078042
  type: 'test'
  ...
# Subtest: Source fail-closes malformed question, subject, point, counter and timestamp variants
ok 152 - Source fail-closes malformed question, subject, point, counter and timestamp variants
  ---
  duration_ms: 0.474417
  type: 'test'
  ...
# Subtest: Source returns current empty set with canonical Clock and does not use isMastered
ok 153 - Source returns current empty set with canonical Clock and does not use isMastered
  ---
  duration_ms: 0.070333
  type: 'test'
  ...
# Subtest: Source uses wrongCount, maximum updatedAt, and zh-Hans-CN names for two distinct subjects
ok 154 - Source uses wrongCount, maximum updatedAt, and zh-Hans-CN names for two distinct subjects
  ---
  duration_ms: 0.579333
  type: 'test'
  ...
# Subtest: Source fail-closes same display names that resolve to different subject or knowledge-point identities
ok 155 - Source fail-closes same display names that resolve to different subject or knowledge-point identities
  ---
  duration_ms: 0.546708
  type: 'test'
  ...
# Subtest: guardian summary rejects unbound, inactive, and unauditable access without calling Source
ok 156 - guardian summary rejects unbound, inactive, and unauditable access without calling Source
  ---
  duration_ms: 0.454625
  type: 'test'
  ...
# Subtest: guardian summary denies pending, rejected, and revoked bindings before Source reads
ok 157 - guardian summary denies pending, rejected, and revoked bindings before Source reads
  ---
  duration_ms: 0.764333
  type: 'test'
  ...
# Subtest: coach action HTTP routes bind only the current student, opaque round/action refs and command context
ok 158 - coach action HTTP routes bind only the current student, opaque round/action refs and command context
  ---
  duration_ms: 1.584083
  type: 'test'
  ...
# Subtest: completed lesson reflection creates one durable action, and today-learning reminds only after three missed scheduled days
ok 159 - completed lesson reflection creates one durable action, and today-learning reminds only after three missed scheduled days
  ---
  duration_ms: 11.7475
  type: 'test'
  ...
# Subtest: a reflection cannot be attached to another learner or an unfinished learning round
ok 160 - a reflection cannot be attached to another learner or an unfinished learning round
  ---
  duration_ms: 0.577958
  type: 'test'
  ...
# Subtest: learning-core 深路径 import 只减不增（\#474 依赖边界棘轮）
ok 161 - learning-core 深路径 import 只减不增（\#474 依赖边界棘轮）
  ---
  duration_ms: 76.181208
  type: 'test'
  ...
# Subtest: a resolved correction records evidence and advances to variant practice through LearningUnit
ok 162 - a resolved correction records evidence and advances to variant practice through LearningUnit
  ---
  duration_ms: 9.920583
  type: 'test'
  ...
# Subtest: an incorrect correction remains unresolved and asks the learner to retry
ok 163 - an incorrect correction remains unresolved and asks the learner to retry
  ---
  duration_ms: 0.271834
  type: 'test'
  ...
# Subtest: a correct variant practice returns the learner to a new three-question assessment
ok 164 - a correct variant practice returns the learner to a new three-question assessment
  ---
  duration_ms: 0.447917
  type: 'test'
  ...
# Subtest: 2/3 assessment flows through wrong question, correction and variant practice via one public Interface
ok 165 - 2/3 assessment flows through wrong question, correction and variant practice via one public Interface
  ---
  duration_ms: 0.735459
  type: 'test'
  ...
# Subtest: LearningUnit atomically updates a correction, review and evidence, then replays it
ok 166 - LearningUnit atomically updates a correction, review and evidence, then replays it
  ---
  duration_ms: 18.815417
  type: 'test'
  ...
# Subtest: a changed lifecycle question source blocks the correction before Review or Evidence is written
ok 167 - a changed lifecycle question source blocks the correction before Review or Evidence is written
  ---
  duration_ms: 0.813708
  type: 'test'
  ...
# Subtest: a correction receipt replay revalidates its lifecycle source before reading the legacy answer
ok 168 - a correction receipt replay revalidates its lifecycle source before reading the legacy answer
  ---
  duration_ms: 0.824375
  type: 'test'
  ...
# Subtest: 首次学习：无历史会话时可标记第一步不适用并进入引导学习
ok 169 - 首次学习：无历史会话时可标记第一步不适用并进入引导学习
  ---
  duration_ms: 1.736583
  type: 'test'
  ...
# Subtest: 存在历史学习会话时不允许标记第一步不适用
ok 170 - 存在历史学习会话时不允许标记第一步不适用
  ---
  duration_ms: 0.28325
  type: 'test'
  ...
# Subtest: 课前小测未完成不能完成第一步；完成后进入第二步
ok 171 - 课前小测未完成不能完成第一步；完成后进入第二步
  ---
  duration_ms: 0.346166
  type: 'test'
  ...
# Subtest: 越步请求被拒绝
ok 172 - 越步请求被拒绝
  ---
  duration_ms: 0.609375
  type: 'test'
  ...
# Subtest: 乐观并发：revision 不匹配时拒绝并提示刷新
ok 173 - 乐观并发：revision 不匹配时拒绝并提示刷新
  ---
  duration_ms: 0.330416
  type: 'test'
  ...
# Subtest: 引导学习需有教学快照且每个知识点完成理解与应用
ok 174 - 引导学习需有教学快照且每个知识点完成理解与应用
  ---
  duration_ms: 0.724875
  type: 'test'
  ...
# Subtest: 课后小测：简答待判定与错题未订正都会阻断第五步
ok 175 - 课后小测：简答待判定与错题未订正都会阻断第五步
  ---
  duration_ms: 0.671917
  type: 'test'
  ...
# Subtest: 反思保存成功后第五步完成并落完成时间
ok 176 - 反思保存成功后第五步完成并落完成时间
  ---
  duration_ms: 0.998917
  type: 'test'
  ...
# Subtest: 刷新/重登录后 read 恢复同一轮进度，不重复建轮
ok 177 - 刷新/重登录后 read 恢复同一轮进度，不重复建轮
  ---
  duration_ms: 0.977875
  type: 'test'
  ...
# Subtest: 安全投影只暴露步骤与摘要，不含私有对话或原始作答
ok 178 - 安全投影只暴露步骤与摘要，不含私有对话或原始作答
  ---
  duration_ms: 0.779917
  type: 'test'
  ...
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=1 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=8
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6244 contextChars=0 questionChars=11 historyMessages=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=4
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user","system","user"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=11
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=ollama modelCode=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [LlmService] [AI_CALL_FAILED] modelId=7 provider=ollama modelCode=fixture statusCode=0 latencyMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6244 contextChars=0 questionChars=11 historyMessages=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6374 contextChars=0 questionChars=14 historyMessages=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=4
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user","system","user"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=14
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b6f546f2-db26-490a-b1e5-b6aeba190fde mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b6f546f2-db26-490a-b1e5-b6aeba190fde mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=5 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b6f546f2-db26-490a-b1e5-b6aeba190fde mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=6
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=6 responseLength=4
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6374 contextChars=0 questionChars=14 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user","assistant","user","system","user"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=14
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=ab3e6ae7-3ae8-48af-9ec2-47d9869d0d1c mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=ab3e6ae7-3ae8-48af-9ec2-47d9869d0d1c mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=ab3e6ae7-3ae8-48af-9ec2-47d9869d0d1c mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=4
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6374 contextChars=0 questionChars=14 historyMessages=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c8f288ca-7e4f-43d3-bff5-238dc3a99d62 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c8f288ca-7e4f-43d3-bff5-238dc3a99d62 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=c8f288ca-7e4f-43d3-bff5-238dc3a99d62 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6374 contextChars=0 questionChars=14 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=894205c7-0273-46e2-a137-9b382bcd32b6 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=894205c7-0273-46e2-a137-9b382bcd32b6 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=894205c7-0273-46e2-a137-9b382bcd32b6 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=2
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6459 contextChars=0 questionChars=25 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user","assistant","user","system","user"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=25
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=777b84d5-3dad-4b74-aabb-4c97bffbd6a9 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=777b84d5-3dad-4b74-aabb-4c97bffbd6a9 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=777b84d5-3dad-4b74-aabb-4c97bffbd6a9 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=2
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=2 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full systemChars=6487 contextChars=0 questionChars=25 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user","assistant","user","system","user"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=25
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d450810b-da62-464b-b70c-cd0e0288e52e mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d450810b-da62-464b-b70c-cd0e0288e52e mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=d450810b-da62-464b-b70c-cd0e0288e52e mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6459 contextChars=0 questionChars=25 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1db6b556-baed-4b4b-90a1-36ce9817bfae mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1db6b556-baed-4b4b-90a1-36ce9817bfae mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=1db6b556-baed-4b4b-90a1-36ce9817bfae mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=6487 contextChars=0 questionChars=25 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=667e1e3b-228c-4ba9-a8c1-fa31ccce0598 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=667e1e3b-228c-4ba9-a8c1-fa31ccce0598 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=667e1e3b-228c-4ba9-a8c1-fa31ccce0598 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation systemChars=6398 contextChars=0 questionChars=32 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user","assistant","user","system","user"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=32
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=4d323e23-92c2-4c97-b154-0582dabd7de4 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=4d323e23-92c2-4c97-b154-0582dabd7de4 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=4d323e23-92c2-4c97-b154-0582dabd7de4 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [answerWithModel] chunks为空，将使用LLM自身知识回答（无RAG上下文）
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full systemChars=6426 contextChars=0 questionChars=32 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldStrictRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsOldNotFoundRule=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [FINAL_PROMPT_DEBUG] containsBoundInstruction=false
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesCount=6
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] messagesRoles=["system","user","assistant","user","system","user"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_MESSAGES_DEBUG] questionChars=32
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_START] modelId=7 provider=anthropic modelCode=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=67a7e582-4c57-4c6e-a9a9-3292cd741b57 mode=chat provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=67a7e582-4c57-4c6e-a9a9-3292cd741b57 mode=chat provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=67a7e582-4c57-4c6e-a9a9-3292cd741b57 mode=chat provider=anthropic modelCode=fixture stage=response_body elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_CALL_SUCCESS] modelId=7 provider=anthropic modelCode=fixture statusCode=200 latencyMs=1 responseLength=7
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=raw-conversation-stream systemChars=6398 contextChars=0 questionChars=32 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0605fb39-70ed-4ba9-aa75-51ce4f924353 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0605fb39-70ed-4ba9-aa75-51ce4f924353 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=1 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=0605fb39-70ed-4ba9-aa75-51ce4f924353 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=1
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=6426 contextChars=0 questionChars=32 historyMessages=3
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=db321688-985a-4f1b-a5a6-2098abe57263 mode=stream provider=anthropic modelCode=fixture stage=request_sent elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=db321688-985a-4f1b-a5a6-2098abe57263 mode=stream provider=anthropic modelCode=fixture stage=response_headers elapsedMs=0 status=200
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=db321688-985a-4f1b-a5a6-2098abe57263 mode=stream provider=anthropic modelCode=fixture stage=first_content elapsedMs=0
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=4
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=17
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=16
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=fixture
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=fixture latencyMs=0 responseLength=4
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=["fixture.txt"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [LlmService] [LLM] deepseek env key failed
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=["fixture.txt"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [LlmService] [LLM] DB model fixture failed
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM] No API key available, using synthesized chunk answer
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=11 sourceFiles=["fixture.txt"]
# [Nest] 91269  - 10/11/2026, 1:30:03 PM    WARN [LlmService] [LLM] DB model fixture failed
# [Nest] 91269  - 10/11/2026, 1:30:03 PM     LOG [LlmService] [LLM] No API key available, using synthesized chunk answer
# Subtest: plain 教练非流式请求保留可交互题卡协议
ok 179 - plain 教练非流式请求保留可交互题卡协议
  ---
  duration_ms: 7.46125
  type: 'test'
  ...
# Subtest: material 教练非流式请求保留可交互题卡协议
ok 180 - material 教练非流式请求保留可交互题卡协议
  ---
  duration_ms: 0.56525
  type: 'test'
  ...
# Subtest: configured 教练非流式请求保留可交互题卡协议
ok 181 - configured 教练非流式请求保留可交互题卡协议
  ---
  duration_ms: 1.24375
  type: 'test'
  ...
# Subtest: builtin 教练非流式请求保留可交互题卡协议
ok 182 - builtin 教练非流式请求保留可交互题卡协议
  ---
  duration_ms: 0.402042
  type: 'test'
  ...
# Subtest: configured-builtin 教练非流式请求保留可交互题卡协议
ok 183 - configured-builtin 教练非流式请求保留可交互题卡协议
  ---
  duration_ms: 0.412958
  type: 'test'
  ...
# Subtest: plain 教练流式请求保留可交互题卡协议
ok 184 - plain 教练流式请求保留可交互题卡协议
  ---
  duration_ms: 0.928916
  type: 'test'
  ...
# Subtest: material 教练流式请求保留可交互题卡协议
ok 185 - material 教练流式请求保留可交互题卡协议
  ---
  duration_ms: 0.370292
  type: 'test'
  ...
# Subtest: configured 教练流式请求保留可交互题卡协议
ok 186 - configured 教练流式请求保留可交互题卡协议
  ---
  duration_ms: 0.283875
  type: 'test'
  ...
# Subtest: builtin 教练流式请求保留可交互题卡协议
ok 187 - builtin 教练流式请求保留可交互题卡协议
  ---
  duration_ms: 1.0655
  type: 'test'
  ...
# Subtest: configured-builtin 教练流式请求保留可交互题卡协议
ok 188 - configured-builtin 教练流式请求保留可交互题卡协议
  ---
  duration_ms: 1.415625
  type: 'test'
  ...
# Subtest: first-image 普通实际请求每轮保留核验提醒与原始历史
ok 189 - first-image 普通实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 1.690333
  type: 'test'
  ...
# Subtest: first-empty 普通实际请求每轮保留核验提醒与原始历史
ok 190 - first-empty 普通实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 0.398
  type: 'test'
  ...
# Subtest: follow-up 普通实际请求每轮保留核验提醒与原始历史
ok 191 - follow-up 普通实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 0.440333
  type: 'test'
  ...
# Subtest: non-coach 普通实际请求每轮保留核验提醒与原始历史
ok 192 - non-coach 普通实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 0.32475
  type: 'test'
  ...
# Subtest: first-image 流式实际请求每轮保留核验提醒与原始历史
ok 193 - first-image 流式实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 0.230958
  type: 'test'
  ...
# Subtest: first-empty 流式实际请求每轮保留核验提醒与原始历史
ok 194 - first-empty 流式实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 0.266792
  type: 'test'
  ...
# Subtest: follow-up 流式实际请求每轮保留核验提醒与原始历史
ok 195 - follow-up 流式实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 0.480833
  type: 'test'
  ...
# Subtest: non-coach 流式实际请求每轮保留核验提醒与原始历史
ok 196 - non-coach 流式实际请求每轮保留核验提醒与原始历史
  ---
  duration_ms: 0.692834
  type: 'test'
  ...
# Subtest: 首张题图普通直连适配器收到末尾核验提醒
ok 197 - 首张题图普通直连适配器收到末尾核验提醒
  ---
  duration_ms: 2.157875
  type: 'test'
  ...
# Subtest: 首张题图流式直连适配器收到末尾核验提醒
ok 198 - 首张题图流式直连适配器收到末尾核验提醒
  ---
  duration_ms: 0.366583
  type: 'test'
  ...
# Subtest: Anthropic最终正文普通首次题图保留全部系统规则
ok 199 - Anthropic最终正文普通首次题图保留全部系统规则
  ---
  duration_ms: 7.6055
  type: 'test'
  ...
# Subtest: Anthropic最终正文普通后续保留全部系统规则
ok 200 - Anthropic最终正文普通后续保留全部系统规则
  ---
  duration_ms: 1.104167
  type: 'test'
  ...
# Subtest: Anthropic最终正文流式首次题图保留全部系统规则
ok 201 - Anthropic最终正文流式首次题图保留全部系统规则
  ---
  duration_ms: 7.1745
  type: 'test'
  ...
# Subtest: Anthropic最终正文流式后续保留全部系统规则
ok 202 - Anthropic最终正文流式后续保留全部系统规则
  ---
  duration_ms: 2.970958
  type: 'test'
  ...
# Subtest: 普通教练非流式完整请求的证据限制优先于诱导教学指令
ok 203 - 普通教练非流式完整请求的证据限制优先于诱导教学指令
  ---
  duration_ms: 3.040958
  type: 'test'
  ...
# Subtest: 配置教练非流式完整请求的证据限制优先于诱导教学指令
ok 204 - 配置教练非流式完整请求的证据限制优先于诱导教学指令
  ---
  duration_ms: 1.926334
  type: 'test'
  ...
# Subtest: 普通教练流式完整请求的证据限制优先于诱导教学指令
ok 205 - 普通教练流式完整请求的证据限制优先于诱导教学指令
  ---
  duration_ms: 1.764458
  type: 'test'
  ...
# Subtest: 配置教练流式完整请求的证据限制优先于诱导教学指令
ok 206 - 配置教练流式完整请求的证据限制优先于诱导教学指令
  ---
  duration_ms: 0.914166
  type: 'test'
  ...
# Subtest: 普通教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
ok 207 - 普通教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
  ---
  duration_ms: 2.443166
  type: 'test'
  ...
# Subtest: 配置教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
ok 208 - 配置教练非流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
  ---
  duration_ms: 1.29175
  type: 'test'
  ...
# Subtest: 普通教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
ok 209 - 普通教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
  ---
  duration_ms: 1.743375
  type: 'test'
  ...
# Subtest: 配置教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
ok 210 - 配置教练流式答案请求优先与题卡介绍一致性传入Anthropic最终正文
  ---
  duration_ms: 0.761083
  type: 'test'
  ...
# Subtest: 非教练文本含协议标签时不启用题卡提醒（false）
ok 211 - 非教练文本含协议标签时不启用题卡提醒（false）
  ---
  duration_ms: 0.552625
  type: 'test'
  ...
# Subtest: 非教练文本含协议标签时不启用题卡提醒（true）
ok 212 - 非教练文本含协议标签时不启用题卡提醒（true）
  ---
  duration_ms: 0.070583
  type: 'test'
  ...
# Subtest: 历史猜测不能在本轮核验中冒充学生过程（false）
ok 213 - 历史猜测不能在本轮核验中冒充学生过程（false）
  ---
  duration_ms: 0.206625
  type: 'test'
  ...
# Subtest: 历史猜测不能在本轮核验中冒充学生过程（true）
ok 214 - 历史猜测不能在本轮核验中冒充学生过程（true）
  ---
  duration_ms: 0.1305
  type: 'test'
  ...
# Subtest: 平台答错策略不评价学生未展示的思路或猜测偏差（false）
ok 215 - 平台答错策略不评价学生未展示的思路或猜测偏差（false）
  ---
  duration_ms: 0.483042
  type: 'test'
  ...
# Subtest: 平台答错策略不评价学生未展示的思路或猜测偏差（true）
ok 216 - 平台答错策略不评价学生未展示的思路或猜测偏差（true）
  ---
  duration_ms: 0.461458
  type: 'test'
  ...
# Subtest: 模型实际请求保留完整已核对题目上下文（false）
ok 217 - 模型实际请求保留完整已核对题目上下文（false）
  ---
  duration_ms: 0.381208
  type: 'test'
  ...
# Subtest: 模型实际请求保留完整已核对题目上下文（true）
ok 218 - 模型实际请求保留完整已核对题目上下文（true）
  ---
  duration_ms: 0.144583
  type: 'test'
  ...
# Subtest: 默认env模型保留题面与题卡提醒
ok 219 - 默认env模型保留题面与题卡提醒
  ---
  duration_ms: 35.360833
  type: 'test'
  ...
# Subtest: 默认db模型保留题面与题卡提醒
ok 220 - 默认db模型保留题面与题卡提醒
  ---
  duration_ms: 0.189333
  type: 'test'
  ...
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=4 sourceFiles=["鲁教版七年级上册.pdf"]
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=student-coach
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=student-coach latencyMs=0 responseLength=17
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=5 sourceFiles=["教材.pdf"]
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=configured-coach
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=configured-coach latencyMs=0 responseLength=14
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [AI_GATEWAY_CALL_START] modelAlias=plain-chat
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [AI_GATEWAY_CALL_SUCCESS] modelAlias=plain-chat latencyMs=0 responseLength=21
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=1 chars=7 sourceFiles=["鲁教版数学.pdf"]
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [LLM_PROMPT_SUMMARY] mode=full-stream systemChars=9182 contextChars=28 questionChars=13 historyMessages=0
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b1d713c6-497b-4887-81a1-6ceeaf9c3303 mode=stream provider=ollama modelCode=test-model stage=request_sent elapsedMs=0
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b1d713c6-497b-4887-81a1-6ceeaf9c3303 mode=stream provider=ollama modelCode=test-model stage=response_headers elapsedMs=2 status=200
# [Nest] 91294  - 10/11/2026, 1:30:04 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=b1d713c6-497b-4887-81a1-6ceeaf9c3303 mode=stream provider=ollama modelCode=test-model stage=first_content elapsedMs=2
# Subtest: AI 学习教练通过独立系统提示词驱动选择题和填空题
ok 221 - AI 学习教练通过独立系统提示词驱动选择题和填空题
  ---
  duration_ms: 4.219458
  type: 'test'
  ...
# Subtest: 已发布的可编辑教练指令会带着当前学科和年级进入模型
ok 222 - 已发布的可编辑教练指令会带着当前学科和年级进入模型
  ---
  duration_ms: 0.238667
  type: 'test'
  ...
# Subtest: 未选择教材的普通对话不携带系统提示词或教材资料
ok 223 - 未选择教材的普通对话不携带系统提示词或教材资料
  ---
  duration_ms: 0.967917
  type: 'test'
  ...
# Subtest: 未选择教材的流式普通对话同样不携带系统提示词
ok 224 - 未选择教材的流式普通对话同样不携带系统提示词
  ---
  duration_ms: 0.35775
  type: 'test'
  ...
# Subtest: 学生端直连流式模型实际收到完整 AI 学习教练提示词
ok 225 - 学生端直连流式模型实际收到完整 AI 学习教练提示词
  ---
  duration_ms: 6.16725
  type: 'test'
  ...
# Subtest: desktop resumes existing partially collected candidates without reuploading their page
ok 226 - desktop resumes existing partially collected candidates without reuploading their page # SKIP
  ---
  duration_ms: 0.775167
  type: 'test'
  ...
# Subtest: collected photo session opens from the actual notebook and keeps its existing transcript
ok 227 - collected photo session opens from the actual notebook and keeps its existing transcript # SKIP
  ---
  duration_ms: 0.325208
  type: 'test'
  ...
# Subtest: photo four-step private state, concurrent start/edit, attachments and linked legacy refresh
ok 228 - photo four-step private state, concurrent start/edit, attachments and linked legacy refresh # SKIP
  ---
  duration_ms: 0.318458
  type: 'test'
  ...
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"6e517dbd-ddb2-4e36-ac4c-fde5ffd04db9","attempt":1,"modelId":9,"modelCode":"deepseek-flash","elapsedMs":0}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"6e517dbd-ddb2-4e36-ac4c-fde5ffd04db9","attempt":1,"modelId":9,"modelCode":"deepseek-flash","firstContentMs":0,"elapsedMs":1,"outcome":"incomplete_stream"}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"03ba9c11-bfeb-453f-8fca-1a919e705a13","attempt":1,"modelId":9,"modelCode":"deepseek-flash","elapsedMs":0}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"03ba9c11-bfeb-453f-8fca-1a919e705a13","attempt":1,"modelId":9,"modelCode":"deepseek-flash","firstContentMs":0,"elapsedMs":1,"outcome":"success"}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"c45ab8d6-c2c7-409c-8db5-a4cf58a7d0e8","attempt":1,"modelId":9,"modelCode":"deepseek-flash","elapsedMs":2}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"c45ab8d6-c2c7-409c-8db5-a4cf58a7d0e8","attempt":1,"modelId":9,"modelCode":"deepseek-flash","firstContentMs":2,"elapsedMs":2,"outcome":"incomplete_stream"}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"9103f21d-b5d9-417b-b3ac-36dac5b0564e","attempt":1,"modelId":9,"modelCode":"deepseek-flash","elapsedMs":0}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"9103f21d-b5d9-417b-b3ac-36dac5b0564e","attempt":1,"modelId":9,"modelCode":"deepseek-flash","firstContentMs":0,"elapsedMs":1,"outcome":"success"}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"ce8e1423-b1ee-4fb0-9fb2-52dc6c9b28ed","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","elapsedMs":0}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"ce8e1423-b1ee-4fb0-9fb2-52dc6c9b28ed","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","firstContentMs":0,"elapsedMs":0,"outcome":"incomplete_stream"}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"4fcb7162-fd9a-43af-ae9e-f7bdd3c7d83b","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","elapsedMs":0}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"4fcb7162-fd9a-43af-ae9e-f7bdd3c7d83b","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","firstContentMs":0,"elapsedMs":1,"outcome":"success"}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"abdb4868-64a3-4f4a-b8de-c0e04cf38606","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","elapsedMs":0}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"abdb4868-64a3-4f4a-b8de-c0e04cf38606","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","firstContentMs":0,"elapsedMs":0,"outcome":"incomplete_stream"}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"a6489682-feb1-4147-93d7-82235f6e1cfa","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","elapsedMs":0}
# [Nest] 91706  - 10/11/2026, 1:30:13 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"a6489682-feb1-4147-93d7-82235f6e1cfa","attempt":1,"modelId":9,"modelCode":"glm-5.3-flash","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# Subtest: 同一四步规则适用于错题及独立拍题：阶段提示、消息、两道独立正确停止和反思一致
ok 229 - 同一四步规则适用于错题及独立拍题：阶段提示、消息、两道独立正确停止和反思一致
  ---
  duration_ms: 5.656583
  type: 'test'
  ...
# Subtest: 先收录的拍题从旧错题入口继续时图文、地图、练习、流均拒绝非官方模型
ok 230 - 先收录的拍题从旧错题入口继续时图文、地图、练习、流均拒绝非官方模型
  ---
  duration_ms: 28.887875
  type: 'test'
  ...
# Subtest: 独立会话保留原校验、请求重放和取消重试规则
ok 231 - 独立会话保留原校验、请求重放和取消重试规则
  ---
  duration_ms: 1.271833
  type: 'test'
  ...
# Subtest: 复核后旧版讲解的转义换行也不能残留为当前模型上下文，历史只在本人history中可见
ok 232 - 复核后旧版讲解的转义换行也不能残留为当前模型上下文，历史只在本人history中可见
  ---
  duration_ms: 0.377042
  type: 'test'
  ...
# Subtest: 地图流取消不落库，同请求上下文可重新生成
ok 233 - 地图流取消不落库，同请求上下文可重新生成
  ---
  duration_ms: 0.445209
  type: 'test'
  ...
# Subtest: 每条拍题教学模型入口拒绝非官方地址和网关；修复也使用已核验快照
ok 234 - 每条拍题教学模型入口拒绝非官方地址和网关；修复也使用已核验快照
  ---
  duration_ms: 3.618917
  type: 'test'
  ...
# Subtest: deepseek 拍题chat流缺结束标记不保存，原请求可重试完整回复
ok 235 - deepseek 拍题chat流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 12.757084
  type: 'test'
  ...
# Subtest: deepseek 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复
ok 236 - deepseek 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 0.791792
  type: 'test'
  ...
# Subtest: deepseek 拍题map流缺结束标记不保存，原请求可重试完整回复
ok 237 - deepseek 拍题map流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 1.600375
  type: 'test'
  ...
# Subtest: deepseek 先收录拍题map流缺结束标记不保存，原请求可重试完整回复
ok 238 - deepseek 先收录拍题map流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 3.880208
  type: 'test'
  ...
# Subtest: zhipu 拍题chat流缺结束标记不保存，原请求可重试完整回复
ok 239 - zhipu 拍题chat流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 2.107208
  type: 'test'
  ...
# Subtest: zhipu 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复
ok 240 - zhipu 先收录拍题chat流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 1.231167
  type: 'test'
  ...
# Subtest: zhipu 拍题map流缺结束标记不保存，原请求可重试完整回复
ok 241 - zhipu 拍题map流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 1.768833
  type: 'test'
  ...
# Subtest: zhipu 先收录拍题map流缺结束标记不保存，原请求可重试完整回复
ok 242 - zhipu 先收录拍题map流缺结束标记不保存，原请求可重试完整回复
  ---
  duration_ms: 1.043791
  type: 'test'
  ...
# Subtest: recognized crop handoff saves the corrected question for the existing four-step learning screen
ok 243 - recognized crop handoff saves the corrected question for the existing four-step learning screen # SKIP
  ---
  duration_ms: 0.957709
  type: 'test'
  ...
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"e03ba355-b756-4f93-a739-dd02febc0bb8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"39e2dbf0-50dd-4a08-8b65-10f3cf192adc","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# Subtest: V2 intake uses Flash twice and supplies only source facts to independent calculation
ok 244 - V2 intake uses Flash twice and supplies only source facts to independent calculation
  ---
  duration_ms: 3.149125
  type: 'test'
  ...
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"df2f7a6b-ebf2-48ee-abf3-3371fe9615b6","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"753ba8dd-b7f3-407d-bb06-a64a41c8f8fa","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"67b6e92d-17c8-4a4e-ac0a-2b2eb8db59fd","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"0511ddb4-e826-4264-8c53-0f1c8ce32100","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"98dc57e4-db36-41c8-81f6-4f9be59b2878","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"93752c58-e045-4f7a-abf6-f008654a5871","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5460e112-3783-4e82-a05e-d83cb5d64b84","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"5882baaf-011c-4b90-a1ee-4fbd2d180a3b","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d709b4f1-aae2-4e38-8278-2a3df07a4992","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"de8113b9-e036-490c-9259-f05bee4f49e4","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6d9ef22c-f2a1-40ae-afd5-abd4eb4c21d8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"2aa5e1f4-7ee1-4d17-93d3-000c9ff7f5c8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b61db897-d536-4b2b-adfe-1d6ac1b84951","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4858f256-90b9-43f6-b15c-5164e064a8e8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"9de088ee-f3d6-4012-a32b-e602874662df","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"01bc7f25-6ee9-4981-acd7-196f1b9194e9","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b2546980-51db-4b52-bbcd-31a939f8bc33","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6f9179f8-3dca-486b-9374-d0b0f247ef2b","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"2b00c67e-6f8d-49f7-b4e9-aacd7356bbfd","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0f3a92ce-5646-4927-aa6f-e8c410c375cd","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"98fde47d-3b07-423a-b172-49a39df1dcb8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"404ea66c-3fa3-48c0-bed2-0e2f7feece3e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"7742e416-78d8-4181-a165-ceec68f081be","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"f21dab2a-dad3-430f-ae71-7b385bdd775a","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"eb100bd6-0e25-4fb5-8882-08318dcd0398","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"21f7fa19-05d3-4d5c-8ee6-9af63c7b3c38","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"79259d57-5d09-4884-8a6f-9e49feeb8648","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"05364267-0862-4241-b5e1-c0b802c58c01","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"08bd2f0c-740c-4e48-a895-ab90a516deaa","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"1ff6ba10-6bc4-44e5-b4f6-86528db6b76e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"20d04758-7250-4645-b39a-39cf28b21fea","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"6efb36a8-cf22-4af6-b5ae-deb43715c2d0","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"b291e47e-7bbe-451e-ba4d-0bb3f2028929","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"dd4d7465-890d-406b-96d4-e4d21a691e27","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"166d9c09-1a61-4f89-bed6-a589575348b1","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0c133e11-872c-41da-8d0c-65041fe155b4","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"01294800-7282-4961-b7fe-cb393552f004","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"209c4728-f608-40c8-b472-b7fa07e692cf","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"45486125-631e-4b9e-91a3-a362d4a0e4a8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"eccdc3c2-4e98-4d2e-a586-6f17c964ec7b","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8428ec0e-f1d4-4d4c-b90d-c85e36b22980","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c4caffed-1154-47f8-810e-0ee55f5c3554","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"4e41e2c8-88cf-42ce-b4ba-c77efdcd71d6","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"e0873c78-05eb-482b-bb9e-00f08d26c9bb","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"6735fa01-d044-4ff8-9b5f-6051a478d7c5","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 91976  - 10/11/2026, 1:30:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"780f0e87-581d-4f13-a078-18c0cac59ef2","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# Subtest: single full-page V2 path waits for independent reference before returning its card
ok 245 - single full-page V2 path waits for independent reference before returning its card
  ---
  duration_ms: 5.197042
  type: 'test'
  ...
# Subtest: legacy recognition and subsequent edited-card review retain their original model
ok 246 - legacy recognition and subsequent edited-card review retain their original model
  ---
  duration_ms: 0.82325
  type: 'test'
  ...
# Subtest: V2 intake preserves original protocol when Flash is absent or inactive
ok 247 - V2 intake preserves original protocol when Flash is absent or inactive
  ---
  duration_ms: 0.766041
  type: 'test'
  ...
# Subtest: an unapproved Flash destination is rejected before source dispatch
ok 248 - an unapproved Flash destination is rejected before source dispatch
  ---
  duration_ms: 0.7585
  type: 'test'
  ...
# Subtest: V2 does not bypass an enabled gateway destination restriction
ok 249 - V2 does not bypass an enabled gateway destination restriction
  ---
  duration_ms: 0.234833
  type: 'test'
  ...
# Subtest: incomplete source keeps its evidence and cannot carry hallucinated references
ok 250 - incomplete source keeps its evidence and cannot carry hallucinated references
  ---
  duration_ms: 0.699834
  type: 'test'
  ...
# Subtest: unsolvable independent calculation returns review evidence with source preserved
ok 251 - unsolvable independent calculation returns review evidence with source preserved
  ---
  duration_ms: 0.576167
  type: 'test'
  ...
# Subtest: aborting after transcription prevents independent dispatch
ok 252 - aborting after transcription prevents independent dispatch
  ---
  duration_ms: 0.533167
  type: 'test'
  ...
# Subtest: independent malformed, missing-field, control-character and network responses fail without retry
ok 253 - independent malformed, missing-field, control-character and network responses fail without retry
  ---
  duration_ms: 1.765334
  type: 'test'
  ...
# Subtest: independent choice labels must belong to the source options
ok 254 - independent choice labels must belong to the source options
  ---
  duration_ms: 0.674375
  type: 'test'
  ...
# Subtest: independent reference preserves ordinary newlines
ok 255 - independent reference preserves ordinary newlines
  ---
  duration_ms: 0.233833
  type: 'test'
  ...
# Subtest: verified intake delimits complete bare cases without changing the source sent for calculation
ok 256 - verified intake delimits complete bare cases without changing the source sent for calculation
  ---
  duration_ms: 0.194791
  type: 'test'
  ...
# Subtest: verified intake leaves explicit math, code, nested and incomplete cases unchanged
ok 257 - verified intake leaves explicit math, code, nested and incomplete cases unchanged
  ---
  duration_ms: 0.825625
  type: 'test'
  ...
# Subtest: manual candidate preserves ordered material from owned pages
ok 258 - manual candidate preserves ordered material from owned pages
  ---
  duration_ms: 2.057458
  type: 'test'
  ...
# Subtest: manual candidate endpoint forwards caller identity and revision
ok 259 - manual candidate endpoint forwards caller identity and revision
  ---
  duration_ms: 0.409166
  type: 'test'
  ...
# Subtest: manual candidate creation checks owned pages and batch revision before persistence
ok 260 - manual candidate creation checks owned pages and batch revision before persistence
  ---
  duration_ms: 1.577625
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_locate","traceId":"ab172091-5286-4ed3-be05-afd5c2ef2607","attempt":1,"modelId":1,"elapsedMs":3,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_locate","traceId":"2ccedb6d-94ed-4cfe-aa8a-9775a406eebf","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_locate","traceId":"4cc42f06-853a-4816-a18c-9f2cb6591663","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_locate","traceId":"03774492-dec1-4a55-b003-c8966b093fa6","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_locate","traceId":"76d2e101-c5c8-4ed2-8d86-b29a26969fbc","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_locate","traceId":"23efa76b-d23f-47ea-a3ea-6c44886cd82c","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# Subtest: photo location sends synthetic image only to approved official endpoints
ok 261 - photo location sends synthetic image only to approved official endpoints
  ---
  duration_ms: 53.618375
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"955bac7d-ec90-4442-85a9-74be3d94351d","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# Subtest: photo location rejects an unapproved gateway before any image dispatch
ok 262 - photo location rejects an unapproved gateway before any image dispatch
  ---
  duration_ms: 1.381583
  type: 'test'
  ...
# Subtest: photo edited-card review dispatches with the checked official model snapshot
ok 263 - photo edited-card review dispatches with the checked official model snapshot
  ---
  duration_ms: 0.773958
  type: 'test'
  ...
# Subtest: photo recognition uses one complete card protocol with evidence in the dispatched example
ok 264 - photo recognition uses one complete card protocol with evidence in the dispatched example
  ---
  duration_ms: 0.655958
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"48733f1d-6ef5-430c-a3cc-8e02b24406d7","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"b934dbc3-a835-411f-bee8-d34ea12d1f88","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"8280b720-f7a8-47eb-8b2c-57f761810b16","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"3f3b9c2d-89e0-4653-bc6f-795da02bf3c0","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# Subtest: page intake recognizes a confirmed single question in one official model call with the whole image
ok 265 - page intake recognizes a confirmed single question in one official model call with the whole image
  ---
  duration_ms: 3.928084
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"5395bb8b-34c6-462c-a522-1aae53b60c8c","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"e10741e9-267b-417f-a418-f465c8a82675","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"8af7076a-4f71-4e4e-8e5b-deccc5834120","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"45a68da6-92c4-4e6d-b10d-28cfbcf18016","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c91e1c93-6874-44c6-8093-9ecd70d39c37","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"0fa94b3c-447e-4ea5-9759-fc9dd7baab07","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9ef8fe77-c323-4f4f-b891-fb575781e0fa","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b18d8eb7-c5a9-4c54-b805-78b0a647b65b","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"43e133ba-36c8-4f40-a664-1e760f8b16a9","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"ea63182a-b3f3-4a85-9d29-c45aa56a4b0e","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"b3f283f9-1978-4192-bb55-27f4755d9332","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"343a4b9b-4cb6-41b0-9bd1-425fd4054977","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"166d27d7-a76e-4201-9af8-79679fc59788","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# Subtest: page intake returns multiple regions without inventing a single card or another model call
ok 266 - page intake returns multiple regions without inventing a single card or another model call
  ---
  duration_ms: 4.443041
  type: 'test'
  ...
# Subtest: photo recognition root JSON preserves the evidence gate without a model retry
ok 267 - photo recognition root JSON preserves the evidence gate without a model retry
  ---
  duration_ms: 0.424167
  type: 'test'
  ...
# Subtest: photo recognition fenced JSON preserves the evidence gate without a model retry
ok 268 - photo recognition fenced JSON preserves the evidence gate without a model retry
  ---
  duration_ms: 0.290292
  type: 'test'
  ...
# Subtest: photo recognition missing evidence preserves the evidence gate without a model retry
ok 269 - photo recognition missing evidence preserves the evidence gate without a model retry
  ---
  duration_ms: 0.394
  type: 'test'
  ...
# Subtest: photo recognition malformed evidence preserves the evidence gate without a model retry
ok 270 - photo recognition malformed evidence preserves the evidence gate without a model retry
  ---
  duration_ms: 0.11475
  type: 'test'
  ...
# Subtest: photo recognition split card and evidence preserves the evidence gate without a model retry
ok 271 - photo recognition split card and evidence preserves the evidence gate without a model retry
  ---
  duration_ms: 0.194167
  type: 'test'
  ...
# Subtest: photo cards reject persisted control characters instead of corrupting math or failing at PostgreSQL
ok 272 - photo cards reject persisted control characters instead of corrupting math or failing at PostgreSQL
  ---
  duration_ms: 0.382667
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"f2c65911-f3c4-4d5b-85ee-e097d96d2130","attempt":1,"modelId":17,"elapsedMs":13,"outcome":"success"}
# Subtest: large opaque PNG intake sends a smaller same-size JPEG while retaining source bytes and region coordinates
ok 273 - large opaque PNG intake sends a smaller same-size JPEG while retaining source bytes and region coordinates
  ---
  duration_ms: 43.732833
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"fa364273-4b33-4cb7-aa9b-c3be5d386a5f","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"5420906c-082f-415e-bbc7-0882e1223402","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"3a3c6659-c029-4634-a3a8-6676bfa5e81f","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# Subtest: intake preserves small PNG, transparent PNG and existing JPEG bytes
ok 274 - intake preserves small PNG, transparent PNG and existing JPEG bytes
  ---
  duration_ms: 114.099625
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"08e918b3-4ae7-4e27-8081-ec02f45078e4","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"success"}
# Subtest: optional JPEG encoding failure retains original intake payload
ok 275 - optional JPEG encoding failure retains original intake payload
  ---
  duration_ms: 26.977958
  type: 'test'
  ...
# [Nest] 92234  - 10/11/2026, 1:30:22 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"b2126cb4-9df0-4846-b095-6d7c4a3bcedc","attempt":1,"modelId":17,"elapsedMs":0,"outcome":"gateway_or_internal_failure"}
# Subtest: cancelled page intake does not encode or dispatch another image
ok 276 - cancelled page intake does not encode or dispatch another image
  ---
  duration_ms: 26.911333
  type: 'test'
  ...
# Subtest: source commits and returns while reference owns original budget; next source waits and revisions remain untouched
ok 277 - source commits and returns while reference owns original budget; next source waits and revisions remain untouched
  ---
  duration_ms: 108.169542
  type: 'test'
  ...
# Subtest: concurrent source HTTP requests reject before a reference is committed
ok 278 - concurrent source HTTP requests reject before a reference is committed
  ---
  duration_ms: 1.096458
  type: 'test'
  ...
# Subtest: two recovery owners submit once; an expired old lease cannot overwrite its replacement
ok 279 - two recovery owners submit once; an expired old lease cannot overwrite its replacement
  ---
  duration_ms: 79.362
  type: 'test'
  ...
# Subtest: shutdown aborts provider and leaves the same pending source and deadline for restart
ok 280 - shutdown aborts provider and leaves the same pending source and deadline for restart
  ---
  duration_ms: 79.17875
  type: 'test'
  ...
# Subtest: cancel rolled back with an edit leaves valid work alive; committed cancellation rejects its late result
ok 281 - cancel rolled back with an edit leaves valid work alive; committed cancellation rejects its late result
  ---
  duration_ms: 2.783041
  type: 'test'
  ...
# Subtest: recovery beyond the original deadline performs no request and keeps ten-minute admission start
ok 282 - recovery beyond the original deadline performs no request and keeps ten-minute admission start
  ---
  duration_ms: 1.798416
  type: 'test'
  ...
# Subtest: unsolvable is a reference failure and leaves complete source evidence unchanged
ok 283 - unsolvable is a reference failure and leaves complete source evidence unchanged
  ---
  duration_ms: 1.5525
  type: 'test'
  ...
# Subtest: source changes or changed protocol reject binding; learner answer and selection do not
ok 284 - source changes or changed protocol reject binding; learner answer and selection do not
  ---
  duration_ms: 77.718917
  type: 'test'
  ...
# Subtest: incomplete source cannot stage and stale terminal cleanup cannot release a successor budget
ok 285 - incomplete source cannot stage and stale terminal cleanup cannot release a successor budget
  ---
  duration_ms: 0.611041
  type: 'test'
  ...
# Subtest: synchronous replacement retires only cancelled tasks with fully saved new card and released budget
ok 286 - synchronous replacement retires only cancelled tasks with fully saved new card and released budget
  ---
  duration_ms: 0.758083
  type: 'test'
  ...
# Subtest: persisted JSON object key order does not change the reference fingerprint
ok 287 - persisted JSON object key order does not change the reference fingerprint
  ---
  duration_ms: 76.685958
  type: 'test'
  ...
# Subtest: rectangle validation keeps normalized pixel boundaries exact
ok 288 - rectangle validation keeps normalized pixel boundaries exact
  ---
  duration_ms: 0.79975
  type: 'test'
  ...
# Subtest: location validates the entire result before yielding ordered material
ok 289 - location validates the entire result before yielding ordered material
  ---
  duration_ms: 0.240291
  type: 'test'
  ...
# Subtest: explicit thousandth coordinates map deterministically into natural pixels
ok 290 - explicit thousandth coordinates map deterministically into natural pixels
  ---
  duration_ms: 0.091958
  type: 'test'
  ...
# Subtest: crop keeps ordered material and question pixels from two normalized pages
ok 291 - crop keeps ordered material and question pixels from two normalized pages
  ---
  duration_ms: 8.040958
  type: 'test'
  ...
# Subtest: crop preserves a synthetic geometry diagram and both dimension labels before its cross-page question
ok 292 - crop preserves a synthetic geometry diagram and both dimension labels before its cross-page question
  ---
  duration_ms: 184.662459
  type: 'test'
  ...
# Subtest: crop preserves a synthetic bar chart and all numeric labels before its cross-page question
ok 293 - crop preserves a synthetic bar chart and all numeric labels before its cross-page question
  ---
  duration_ms: 79.7345
  type: 'test'
  ...
# Subtest: V2 cropped recognition without Flash retains compact multiple-choice answer normalization
ok 294 - V2 cropped recognition without Flash retains compact multiple-choice answer normalization
  ---
  duration_ms: 5.112083
  type: 'test'
  ...
# Subtest: V2 edited subject and student answer still require reference analysis when source facts match
ok 295 - V2 edited subject and student answer still require reference analysis when source facts match
  ---
  duration_ms: 3.650125
  type: 'test'
  ...
# Subtest: V1 edited subject and student answer retain answer-only recognition compatibility
ok 296 - V1 edited subject and student answer retain answer-only recognition compatibility
  ---
  duration_ms: 2.274666
  type: 'test'
  ...
# Subtest: V2 teaching rejects a verified ready card with an answer but no analysis
ok 297 - V2 teaching rejects a verified ready card with an answer but no analysis
  ---
  duration_ms: 0.752333
  type: 'test'
  ...
# Subtest: V1 teaching retains its existing answer-only card compatibility
ok 298 - V1 teaching retains its existing answer-only card compatibility
  ---
  duration_ms: 0.268209
  type: 'test'
  ...
# Subtest: manual source edits survive reference and provider failures through retry and collection
ok 299 - manual source edits survive reference and provider failures through retry and collection # SKIP
  ---
  duration_ms: 0.759625
  type: 'test'
  ...
# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands
ok 300 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands # SKIP
  ---
  duration_ms: 0.082
  type: 'test'
  ...
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"56aee253-074c-440a-9969-4ac894965ea3","attempt":1,"modelId":2,"elapsedMs":1,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"cf892812-6802-46f5-8a21-d1fd3b7bd185","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# Subtest: source returns after one call and persists raw cases separately from rendered cases
ok 301 - source returns after one call and persists raw cases separately from rendered cases
  ---
  duration_ms: 2.375333
  type: 'test'
  ...
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"b1f8d182-e044-4a8a-bc34-883d14e86539","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"cdd28d13-3253-4a4c-9523-e52e11a34210","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"faa71fca-b0be-47a6-950e-887e8fdd5520","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4387d81a-a682-495a-880f-46e84ffa46a0","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"17c839c3-3580-472b-905b-4fefece24fd8","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"d96833e0-bf46-4a2d-9813-837eabb07b3a","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"492700c5-7356-4b60-b0cd-788a2681aa80","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"9550fbf8-62bd-482e-a7a6-8b5288c57f64","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"eefa7e86-49ed-4614-b5c0-65c6c2637085","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"dec73cdd-91c5-4f42-b701-a8b482e3fbac","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"52380502-1363-46fa-903b-565f08dab690","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"134ec3fc-106c-46ba-af29-e9ecee02cebf","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"c0eced7b-19a7-4338-af82-b0a34d688ae1","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"de5760c9-a748-4e00-a20b-eaa35fe06781","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"5ba685bf-ab02-45ce-91d6-39f0e77ba9e2","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"d0a144ab-275e-44c1-950c-68e6c9d23b1e","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"fdce93d6-ebc4-4f32-b2df-31bc64514cec","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"3a6ccfcd-f12d-497e-a0e7-24aff9f88c7d","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# Subtest: whole-page single returns source without reference; regions do not create source
ok 302 - whole-page single returns source without reference; regions do not create source
  ---
  duration_ms: 6.640584
  type: 'test'
  ...
# Subtest: model version, endpoint, activity and model identity changes fail before dispatch
ok 303 - model version, endpoint, activity and model identity changes fail before dispatch
  ---
  duration_ms: 2.480333
  type: 'test'
  ...
# Subtest: source evidence and strict independent protocol retain separate failure meanings
ok 304 - source evidence and strict independent protocol retain separate failure meanings
  ---
  duration_ms: 1.418917
  type: 'test'
  ...
# Subtest: absence of Flash preserves single-call complete-card fallback
ok 305 - absence of Flash preserves single-call complete-card fallback
  ---
  duration_ms: 0.288333
  type: 'test'
  ...
# Subtest: missing cropped title cannot be disguised by the readable recovery placeholder
ok 306 - missing cropped title cannot be disguised by the readable recovery placeholder
  ---
  duration_ms: 0.106625
  type: 'test'
  ...
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_question_recognize","traceId":"4169ae9d-95dc-4226-a01c-3baf4c431951","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"8f4f3c29-4339-4880-a2e4-939afd2dccc0","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"photo_page_intake","traceId":"c16334b2-51e9-4c5c-addd-6dc605cdaff4","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 92960  - 10/11/2026, 1:30:28 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition_review","traceId":"335c92ff-18d6-4ef9-83a9-a766c3c19eaf","attempt":1,"modelId":2,"elapsedMs":0,"outcome":"success"}
# Subtest: non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths
ok 307 - non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths
  ---
  duration_ms: 2.136916
  type: 'test'
  ...
# Subtest: private persisted photo batches, idempotency and revision
ok 308 - private persisted photo batches, idempotency and revision # SKIP
  ---
  duration_ms: 0.296125
  type: 'test'
  ...
# Subtest: explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates
ok 309 - explicit collection preserves one teaching session, assigns notebook atomically and replays without duplicates # SKIP
  ---
  duration_ms: 0.290583
  type: 'test'
  ...
# Subtest: partial failure, edited titles, target races, authorization and collection before teaching
ok 310 - partial failure, edited titles, target races, authorization and collection before teaching # SKIP
  ---
  duration_ms: 0.040083
  type: 'test'
  ...
# Subtest: 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=true）
ok 311 - 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=true）
  ---
  duration_ms: 39.718125
  type: 'test'
  ...
# Subtest: 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=false）
ok 312 - 普通追问忽略模型擅自评估和改写引文，保留讲解（closed=false）
  ---
  duration_ms: 0.512458
  type: 'test'
  ...
# Subtest: 普通追问附带评估和 ask 不替换题目或宣布结束
ok 313 - 普通追问附带评估和 ask 不替换题目或宣布结束
  ---
  duration_ms: 0.35
  type: 'test'
  ...
# Subtest: 普通追问附带评估和 finish 不替换题目或宣布结束
ok 314 - 普通追问附带评估和 finish 不替换题目或宣布结束
  ---
  duration_ms: 0.296375
  type: 'test'
  ...
# Subtest: 正式提交仍拒绝模型改写本次原话作为评估证据
ok 315 - 正式提交仍拒绝模型改写本次原话作为评估证据
  ---
  duration_ms: 0.934667
  type: 'test'
  ...
# Subtest: 已评估题补充步骤经真实服务边界保存讲解，不新增作答、不替换题目且可继续追问
ok 316 - 已评估题补充步骤经真实服务边界保存讲解，不新增作答、不替换题目且可继续追问
  ---
  duration_ms: 1.846209
  type: 'test'
  ...
# Subtest: 普通追问的无效讲解字段仍拒绝，不能用去掉评估绕过协议
ok 317 - 普通追问的无效讲解字段仍拒绝，不能用去掉评估绕过协议
  ---
  duration_ms: 1.081458
  type: 'test'
  ...
# Subtest: 已结束题显式 dialogue_chat 仍以 start_practice 开始新题
ok 318 - 已结束题显式 dialogue_chat 仍以 start_practice 开始新题
  ---
  duration_ms: 0.282917
  type: 'test'
  ...
# Subtest: 已结束题显式 dialogue_start 仍以 start_practice 开始新题
ok 319 - 已结束题显式 dialogue_start 仍以 start_practice 开始新题
  ---
  duration_ms: 0.164584
  type: 'test'
  ...
# Subtest: 普通追问即使模型未给评估但擅自出新题，也不替换当前题
ok 320 - 普通追问即使模型未给评估但擅自出新题，也不替换当前题
  ---
  duration_ms: 1.63325
  type: 'test'
  ...
# Subtest: photo latency accepts only an owned session and a valid bounded report
ok 321 - photo latency accepts only an owned session and a valid bounded report
  ---
  duration_ms: 2.948
  type: 'test'
  ...
# Subtest: photo map and chat forward one trace into model attempts
ok 322 - photo map and chat forward one trace into model attempts
  ---
  duration_ms: 1.130416
  type: 'test'
  ...
# Subtest: cancelled photo map records a cancelled model attempt with the same trace
ok 323 - cancelled photo map records a cancelled model attempt with the same trace
  ---
  duration_ms: 0.282292
  type: 'test'
  ...
# Subtest: closing a completed map response keeps the server outcome successful
ok 324 - closing a completed map response keeps the server outcome successful
  ---
  duration_ms: 6.33425
  type: 'test'
  ...
# Subtest: manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute
ok 325 - manual crop: actual HTTP, image cropping and isolated PostgreSQL with deterministic AI substitute # SKIP
  ---
  duration_ms: 0.62725
  type: 'test'
  ...
# Subtest: public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries
ok 326 - public enrollment revision replaces two effective mistakes with one while retaining history and fencing old entries # SKIP
  ---
  duration_ms: 1.11925
  type: 'test'
  ...
# Subtest: explicit solve returns a complete private solution without enrolling and rejects a stale revision
ok 327 - explicit solve returns a complete private solution without enrolling and rejects a stale revision
  ---
  duration_ms: 1.432166
  type: 'test'
  ...
# Subtest: Student chat session provider resolves the Prisma token
ok 328 - Student chat session provider resolves the Prisma token
  ---
  duration_ms: 4.3215
  type: 'test'
  ...
# Subtest: 配置教练指令选择透传取消信号，且不写入会话状态
ok 329 - 配置教练指令选择透传取消信号，且不写入会话状态
  ---
  duration_ms: 0.148709
  type: 'test'
  ...
# Subtest: 配置教练在选择指令前已经取消时不调用模型
ok 330 - 配置教练在选择指令前已经取消时不调用模型
  ---
  duration_ms: 0.427875
  type: 'test'
  ...
# Subtest: Student wrong-question analysis starts without a custom fetcher provider
ok 331 - Student wrong-question analysis starts without a custom fetcher provider
  ---
  duration_ms: 2.093
  type: 'test'
  ...
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6352
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=9648
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=8 totalChars=9664
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6069
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6068
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6053
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=17865
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6062
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6352
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=9648
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=8 totalChars=9664
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6069
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6068
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6053
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=17865
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6062
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=7 totalChars=6067
# [Nest] 93910  - 10/11/2026, 1:30:43 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=6 totalChars=6000
# Subtest: 配置教练非流式入口绑定超出最近12条的服务端题卡
ok 332 - 配置教练非流式入口绑定超出最近12条的服务端题卡
  ---
  duration_ms: 2.833333
  type: 'test'
  ...
# Subtest: 配置教练非流式入口在历史裁剪后保留完整长题面和选项
ok 333 - 配置教练非流式入口在历史裁剪后保留完整长题面和选项
  ---
  duration_ms: 0.509708
  type: 'test'
  ...
# Subtest: 配置教练非流式入口拒绝另一会话的同ID题卡且不调用模型
ok 334 - 配置教练非流式入口拒绝另一会话的同ID题卡且不调用模型
  ---
  duration_ms: 0.349542
  type: 'test'
  ...
# Subtest: 配置教练非流式模型请求保留超12条历史之外的完整图片和题卡
ok 335 - 配置教练非流式模型请求保留超12条历史之外的完整图片和题卡
  ---
  duration_ms: 0.348375
  type: 'test'
  ...
# Subtest: 配置教练非流式图片选择区分最初和最近且不读另一会话
ok 336 - 配置教练非流式图片选择区分最初和最近且不读另一会话
  ---
  duration_ms: 0.484042
  type: 'test'
  ...
# Subtest: 配置教练非流式最近图片未完成时不退回旧图
ok 337 - 配置教练非流式最近图片未完成时不退回旧图
  ---
  duration_ms: 0.323708
  type: 'test'
  ...
# Subtest: 配置教练非流式图片12000预算以内完整保留，超预算不用节选冒充完整题面
ok 338 - 配置教练非流式图片12000预算以内完整保留，超预算不用节选冒充完整题面
  ---
  duration_ms: 0.631875
  type: 'test'
  ...
# Subtest: 配置教练流式入口绑定超出最近12条的服务端题卡
ok 339 - 配置教练流式入口绑定超出最近12条的服务端题卡
  ---
  duration_ms: 1.602541
  type: 'test'
  ...
# Subtest: 配置教练流式入口在历史裁剪后保留完整长题面和选项
ok 340 - 配置教练流式入口在历史裁剪后保留完整长题面和选项
  ---
  duration_ms: 0.510458
  type: 'test'
  ...
# Subtest: 配置教练流式入口拒绝另一会话的同ID题卡且不调用模型
ok 341 - 配置教练流式入口拒绝另一会话的同ID题卡且不调用模型
  ---
  duration_ms: 0.443417
  type: 'test'
  ...
# Subtest: 配置教练流式模型请求保留超12条历史之外的完整图片和题卡
ok 342 - 配置教练流式模型请求保留超12条历史之外的完整图片和题卡
  ---
  duration_ms: 0.339958
  type: 'test'
  ...
# Subtest: 配置教练流式图片选择区分最初和最近且不读另一会话
ok 343 - 配置教练流式图片选择区分最初和最近且不读另一会话
  ---
  duration_ms: 0.377416
  type: 'test'
  ...
# Subtest: 配置教练流式最近图片未完成时不退回旧图
ok 344 - 配置教练流式最近图片未完成时不退回旧图
  ---
  duration_ms: 0.27325
  type: 'test'
  ...
# Subtest: 配置教练流式图片12000预算以内完整保留，超预算不用节选冒充完整题面
ok 345 - 配置教练流式图片12000预算以内完整保留，超预算不用节选冒充完整题面
  ---
  duration_ms: 0.707875
  type: 'test'
  ...
# Subtest: 配置教练流式图片快照排除当前轮和之后的消息
ok 346 - 配置教练流式图片快照排除当前轮和之后的消息
  ---
  duration_ms: 0.245334
  type: 'test'
  ...
# Subtest: 配置教练普通聊天不查题卡，保留原有历史预算
ok 347 - 配置教练普通聊天不查题卡，保留原有历史预算
  ---
  duration_ms: 0.228625
  type: 'test'
  ...
# Subtest: published lesson without knowledge points uses the configured textbook, not unrelated materials
ok 348 - published lesson without knowledge points uses the configured textbook, not unrelated materials
  ---
  duration_ms: 0.875791
  type: 'test'
  ...
# Subtest: assigned course without a default textbook uses only its project bindings
ok 349 - assigned course without a default textbook uses only its project bindings
  ---
  duration_ms: 0.279958
  type: 'test'
  ...
# Subtest: inaccessible or unavailable textbooks cannot leak through the course binding
ok 350 - inaccessible or unavailable textbooks cannot leak through the course binding
  ---
  duration_ms: 0.080458
  type: 'test'
  ...
# Subtest: unassigned unbound lessons, archived lessons and non-student actors are rejected
ok 351 - unassigned unbound lessons, archived lessons and non-student actors are rejected
  ---
  duration_ms: 0.312083
  type: 'test'
  ...
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [StudentService] [sendMessage] 选库对话模型调用失败
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [StudentService] [sendMessage] 模型 7 调用失败，已切换备用模型 19
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=14
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=1 totalChars=26
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=1 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=1 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:46 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=1 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[11] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 selectedKnowledgeBaseCount=1
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[11]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [StudentService] [sendMessage] ordinary_chat_model_failed
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=stream_failed elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=9 route=direct
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessageStream] 完成: 9 字符
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=语文 grade=七年级
# [Nest] 94157  - 10/11/2026, 1:30:47 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedModelName=普通模型
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] provider=openai
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] responseLength=9
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 94157  - 10/11/2026, 1:30:47 PM     LOG [StudentService] [sendMessage] ========================
# Subtest: 未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词
ok 352 - 未选教材的普通消息直接调用模型，不检索教材也不附加教练提示词
  ---
  duration_ms: 2.930083
  type: 'test'
  ...
# Subtest: 未选教材的问候也交给普通模型，而不是本地教练话术
ok 353 - 未选教材的问候也交给普通模型，而不是本地教练话术
  ---
  duration_ms: 0.509875
  type: 'test'
  ...
# Subtest: 未选教材的流式消息直接调用模型，不检索教材也不附加教练提示词
ok 354 - 未选教材的流式消息直接调用模型，不检索教材也不附加教练提示词
  ---
  duration_ms: 0.945625
  type: 'test'
  ...
# Subtest: 选库空检索仍调用模型：你好
ok 355 - 选库空检索仍调用模型：你好
  ---
  duration_ms: 0.45375
  type: 'test'
  ...
# Subtest: 流式选库空检索仍调用模型：你好
ok 356 - 流式选库空检索仍调用模型：你好
  ---
  duration_ms: 0.6355
  type: 'test'
  ...
# Subtest: 选库空检索仍调用模型：这么快
ok 357 - 选库空检索仍调用模型：这么快
  ---
  duration_ms: 0.3325
  type: 'test'
  ...
# Subtest: 流式选库空检索仍调用模型：这么快
ok 358 - 流式选库空检索仍调用模型：这么快
  ---
  duration_ms: 0.319292
  type: 'test'
  ...
# Subtest: 选库空检索仍调用模型：上一句是什么意思？
ok 359 - 选库空检索仍调用模型：上一句是什么意思？
  ---
  duration_ms: 0.221625
  type: 'test'
  ...
# Subtest: 流式选库空检索仍调用模型：上一句是什么意思？
ok 360 - 流式选库空检索仍调用模型：上一句是什么意思？
  ---
  duration_ms: 1.252959
  type: 'test'
  ...
# Subtest: 选库空检索仍调用模型：讲一个教材外的科学例子
ok 361 - 选库空检索仍调用模型：讲一个教材外的科学例子
  ---
  duration_ms: 0.525625
  type: 'test'
  ...
# Subtest: 流式选库空检索仍调用模型：讲一个教材外的科学例子
ok 362 - 流式选库空检索仍调用模型：讲一个教材外的科学例子
  ---
  duration_ms: 0.351166
  type: 'test'
  ...
# Subtest: 选库对话模型失败返回可重试提示，不冒充教材无内容
ok 363 - 选库对话模型失败返回可重试提示，不冒充教材无内容
  ---
  duration_ms: 0.460041
  type: 'test'
  ...
# Subtest: 普通对话主模型过载时切换到下一位可用老师，并保存新的选择
ok 364 - 普通对话主模型过载时切换到下一位可用老师，并保存新的选择
  ---
  duration_ms: 0.221083
  type: 'test'
  ...
# Subtest: 选库普通聊天不会因后台配置而隐式转入配置教练
ok 365 - 选库普通聊天不会因后台配置而隐式转入配置教练
  ---
  duration_ms: 0.54825
  type: 'test'
  ...
# Subtest: 配置教练的历史清理不删除学生提到引用来源的原话
ok 366 - 配置教练的历史清理不删除学生提到引用来源的原话
  ---
  duration_ms: 0.379708
  type: 'test'
  ...
# Subtest: 默认日志和学生成功响应不携带合成敏感标记
ok 367 - 默认日志和学生成功响应不携带合成敏感标记
  ---
  duration_ms: 0.527875
  type: 'test'
  ...
# Subtest: 选库连续对话每轮携带背景和上一轮消息
ok 368 - 选库连续对话每轮携带背景和上一轮消息
  ---
  duration_ms: 0.747125
  type: 'test'
  ...
# Subtest: 教师指令和历史在普通连续对话中一起传给模型
ok 369 - 教师指令和历史在普通连续对话中一起传给模型
  ---
  duration_ms: 0.467625
  type: 'test'
  ...
# Subtest: 教师指令和历史在流式连续对话中一起传给模型
ok 370 - 教师指令和历史在流式连续对话中一起传给模型
  ---
  duration_ms: 1.662208
  type: 'test'
  ...
# Subtest: 普通流中途失败不重调模型、保存半段但不标成功
ok 371 - 普通流中途失败不重调模型、保存半段但不标成功
  ---
  duration_ms: 1.133542
  type: 'test'
  ...
# Subtest: 停止传到模型并阻止完成落库
ok 372 - 停止传到模型并阻止完成落库
  ---
  duration_ms: 0.703375
  type: 'test'
  ...
# Subtest: HTTP 断开经 LearningUnit 路由与兼容适配传到普通聊天模型，响应不再写完成事件
ok 373 - HTTP 断开经 LearningUnit 路由与兼容适配传到普通聊天模型，响应不再写完成事件
  ---
  duration_ms: 613.171209
  type: 'test'
  ...
# Subtest: 只有空白的流式回复保存失败过程，不记成功回答
ok 374 - 只有空白的流式回复保存失败过程，不记成功回答
  ---
  duration_ms: 0.325667
  type: 'test'
  ...
# Subtest: 识图结果交给选择的老师，识图失败不继续无图回答 streaming=false
ok 375 - 识图结果交给选择的老师，识图失败不继续无图回答 streaming=false
  ---
  duration_ms: 0.652208
  type: 'test'
  ...
# Subtest: 识图结果交给选择的老师，识图失败不继续无图回答 streaming=true
ok 376 - 识图结果交给选择的老师，识图失败不继续无图回答 streaming=true
  ---
  duration_ms: 0.259916
  type: 'test'
  ...
# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=false
ok 377 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=false
  ---
  duration_ms: 0.459416
  type: 'test'
  ...
# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=true
ok 378 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=false withKb=true
  ---
  duration_ms: 0.587333
  type: 'test'
  ...
# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=false
ok 379 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=false
  ---
  duration_ms: 1.131625
  type: 'test'
  ...
# Subtest: 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=true
ok 380 - 同会话后续追问重读服务端识图快照，保留用户原话 streaming=true withKb=true
  ---
  duration_ms: 0.293958
  type: 'test'
  ...
# Subtest: 图片识别完成后回答失败仍保存快照，刷新后可追问；识别失败不留成功快照
ok 381 - 图片识别完成后回答失败仍保存快照，刷新后可追问；识别失败不留成功快照
  ---
  duration_ms: 1.367417
  type: 'test'
  ...
# Subtest: 停止发生在识别成功之后仍可刷新读取该图，非流式模型失败也保留快照
ok 382 - 停止发生在识别成功之后仍可刷新读取该图，非流式模型失败也保留快照
  ---
  duration_ms: 1.039375
  type: 'test'
  ...
# Subtest: 超过12条历史后仍可选择最初题图，完整条件不按1500字截断，新图不覆盖首图
ok 383 - 超过12条历史后仍可选择最初题图，完整条件不按1500字截断，新图不覆盖首图
  ---
  duration_ms: 1.66175
  type: 'test'
  ...
# Subtest: 客户端伪造的识别快照不能变成已读题图
ok 384 - 客户端伪造的识别快照不能变成已读题图
  ---
  duration_ms: 0.353584
  type: 'test'
  ...
# Subtest: 讲新题要求从最开始一步讲不绑定旧首图 streaming=false
ok 385 - 讲新题要求从最开始一步讲不绑定旧首图 streaming=false
  ---
  duration_ms: 0.486334
  type: 'test'
  ...
# Subtest: 讲新题要求从最开始一步讲不绑定旧首图 streaming=true
ok 386 - 讲新题要求从最开始一步讲不绑定旧首图 streaming=true
  ---
  duration_ms: 0.360875
  type: 'test'
  ...
# Subtest: 报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径
ok 387 - 报告工具判断为普通聊天后，非流式入口仍使用原普通模型路径
  ---
  duration_ms: 0.241666
  type: 'test'
  ...
# Subtest: upload recognition reads the original picture into the GPT/Kimi coach without calling OCR
ok 388 - upload recognition reads the original picture into the GPT/Kimi coach without calling OCR
  ---
  duration_ms: 6.328334
  type: 'test'
  ...
# Subtest: streamed upload persists a private draft only after the recognized card is complete
ok 389 - streamed upload persists a private draft only after the recognized card is complete
  ---
  duration_ms: 1.8245
  type: 'test'
  ...
# Subtest: stream endpoint forwards display previews before the final card without raw model deltas
ok 390 - stream endpoint forwards display previews before the final card without raw model deltas
  ---
  duration_ms: 1.270041
  type: 'test'
  ...
# Subtest: an interrupted preview never creates a draft or source image
ok 391 - an interrupted preview never creates a draft or source image
  ---
  duration_ms: 1.011958
  type: 'test'
  ...
# Subtest: 学习地图流在展示片段后才发送已保存的最终快照
ok 392 - 学习地图流在展示片段后才发送已保存的最终快照
  ---
  duration_ms: 0.374334
  type: 'test'
  ...
# Subtest: 精简识别卡必须由教练生成完整讲解，不能把短提示当解析
ok 393 - 精简识别卡必须由教练生成完整讲解，不能把短提示当解析
  ---
  duration_ms: 1.386791
  type: 'test'
  ...
# Subtest: confirmation accepts 0 prepared variants without creating an empty training set
ok 394 - confirmation accepts 0 prepared variants without creating an empty training set
  ---
  duration_ms: 0.8585
  type: 'test'
  ...
# Subtest: confirmation accepts 5 prepared variants without creating an empty training set
ok 395 - confirmation accepts 5 prepared variants without creating an empty training set
  ---
  duration_ms: 0.374292
  type: 'test'
  ...
# Subtest: only a complete five-question submission can mark the uploaded wrong question mastered
ok 396 - only a complete five-question submission can mark the uploaded wrong question mastered
  ---
  duration_ms: 0.53775
  type: 'test'
  ...
# Subtest: a partial five-question submission is rejected before changing training state
ok 397 - a partial five-question submission is rejected before changing training state
  ---
  duration_ms: 0.343417
  type: 'test'
  ...
# Subtest: closing the upload stream aborts its recognition request and removes staging image
ok 398 - closing the upload stream aborts its recognition request and removes staging image
  ---
  duration_ms: 8.809375
  type: 'test'
  ...
# Subtest: 校正的选项、标准答案和原作答一致写入题库及辅导上下文
ok 399 - 校正的选项、标准答案和原作答一致写入题库及辅导上下文
  ---
  duration_ms: 0.837459
  type: 'test'
  ...
# Subtest: 缺选项草稿可补齐，未补齐不能入库；无编辑不调用模型
ok 400 - 缺选项草稿可补齐，未补齐不能入库；无编辑不调用模型
  ---
  duration_ms: 0.490125
  type: 'test'
  ...
# Subtest: 无效核对输入不写库：{"options":[{"label":"A","content":""},{"label":"B","content":"b"}]}
ok 401 - 无效核对输入不写库：{"options":[{"label":"A","content":""},{"label":"B","content":"b"}]}
  ---
  duration_ms: 0.087542
  type: 'test'
  ...
# Subtest: 无效核对输入不写库：{"options":[{"label":"A","content":"a"},{"label":"A","content":"b"}]}
ok 402 - 无效核对输入不写库：{"options":[{"label":"A","content":"a"},{"label":"A","content":"b"}]}
  ---
  duration_ms: 0.053125
  type: 'test'
  ...
# Subtest: 无效核对输入不写库：{"options":[{"label":"A","content":"a"}]}
ok 403 - 无效核对输入不写库：{"options":[{"label":"A","content":"a"}]}
  ---
  duration_ms: 0.100125
  type: 'test'
  ...
# Subtest: 无效核对输入不写库：{"userAnswer":"C"}
ok 404 - 无效核对输入不写库：{"userAnswer":"C"}
  ---
  duration_ms: 0.068042
  type: 'test'
  ...
# Subtest: 无效核对输入不写库：{"userAnswer":"A,B"}
ok 405 - 无效核对输入不写库：{"userAnswer":"A,B"}
  ---
  duration_ms: 0.053
  type: 'test'
  ...
# Subtest: 无效核对输入不写库：{"title":""}
ok 406 - 无效核对输入不写库：{"title":""}
  ---
  duration_ms: 0.102125
  type: 'test'
  ...
# Subtest: 核验失败保留草稿，未抢占或创建题目
ok 407 - 核验失败保留草稿，未抢占或创建题目
  ---
  duration_ms: 0.201792
  type: 'test'
  ...
# Subtest: 多选原作答和正确选项标记不会按单选处理
ok 408 - 多选原作答和正确选项标记不会按单选处理
  ---
  duration_ms: 0.153041
  type: 'test'
  ...
# Subtest: 旧短提示地图重新生成且保留对话与阶段（stream=false）
ok 409 - 旧短提示地图重新生成且保留对话与阶段（stream=false）
  ---
  duration_ms: 0.45175
  type: 'test'
  ...
# Subtest: 旧短提示地图重新生成且保留对话与阶段（stream=true）
ok 410 - 旧短提示地图重新生成且保留对话与阶段（stream=true）
  ---
  duration_ms: 0.676083
  type: 'test'
  ...
# Subtest: 追问流先展示后保存，断流不改变对话（failure=false）
ok 411 - 追问流先展示后保存，断流不改变对话（failure=false）
  ---
  duration_ms: 0.6415
  type: 'test'
  ...
# Subtest: 追问流先展示后保存，断流不改变对话（failure=true）
ok 412 - 追问流先展示后保存，断流不改变对话（failure=true）
  ---
  duration_ms: 0.087958
  type: 'test'
  ...
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"c9b5ec6f-7b9b-4111-a6b2-f788140e0562","attempt":1,"modelId":1,"modelCode":"glm-5.3-flash","elapsedMs":0}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"c9b5ec6f-7b9b-4111-a6b2-f788140e0562","attempt":1,"modelId":1,"modelCode":"glm-5.3-flash","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"56cb06ee-9e1d-44a0-9a5f-77b6fb6acb67","phase":"guide","reason":"invalid_json","modelId":9}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"56cb06ee-9e1d-44a0-9a5f-77b6fb6acb67","attempt":1,"modelId":9,"elapsedMs":1,"outcome":"success_text_fallback"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"098252e0-8649-4aeb-b528-f32c1a32af27","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"upstream_timeout","upstreamStatus":504}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"098252e0-8649-4aeb-b528-f32c1a32af27","attempt":2,"modelId":2,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"b4629445-d2e5-4fa8-9b96-b58473a690f9","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"44b88d89-b64c-4207-8a54-725ecea9c21c","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"ea1582c7-2e7c-4d1d-8fc9-4ad0168c7195","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"upstream_http","upstreamStatus":400}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"5adc9ba8-8a11-49cb-becf-c5a9062e49ee","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"19f1ae6c-6c49-427e-a33f-aa024538379a","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"4430193e-6ec7-42c0-9902-bea3b0f6f4f4","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"f521ba07-634f-4f65-ad29-a149eed47b83","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"c72443fa-1bbe-4e34-93d8-6aab28c5fcbe","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"5d337da5-963f-42a0-a3df-fa135fb51dea","attempt":1,"modelId":null,"elapsedMs":7,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"a918b73e-7acd-4dc9-83b5-dd4ee78bc4a5","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"3f171a68-b6f3-4f27-9e77-ea3e46beb2e1","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"empty_content","upstreamStatus":200}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"ca1e14d8-986d-4998-842e-96ae5ad6fccf","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"1c84e2f2-6e0d-48a8-adf5-e65704811e33","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"5896797e-2742-462e-ba5d-3cadffbd7207","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"31ca88c7-1c84-43a0-9559-e41b5104edff","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"cancelled"}
# [Nest] 94428  - 10/11/2026, 1:30:49 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94428  - 10/11/2026, 1:30:49 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"5955ad02-7d39-4caf-9cd2-1052ae067f99","attempt":1,"modelId":6,"elapsedMs":0,"outcome":"cancelled"}
# Subtest: 简单错题地图只保留必要步骤和具体错因，复杂题仍保留分段
ok 413 - 简单错题地图只保留必要步骤和具体错因，复杂题仍保留分段
  ---
  duration_ms: 1.851875
  type: 'test'
  ...
# Subtest: 简单错题的流式旧标题输出在保存前压缩为两段
ok 414 - 简单错题的流式旧标题输出在保存前压缩为两段
  ---
  duration_ms: 0.870792
  type: 'test'
  ...
# Subtest: 图片识别只记录已选 GLM Flash 的一次尝试，且不记录题目、凭据或上游错误正文
ok 415 - 图片识别只记录已选 GLM Flash 的一次尝试，且不记录题目、凭据或上游错误正文
  ---
  duration_ms: 24.633708
  type: 'test'
  ...
# Subtest: wrong-question analysis uses the configured Gateway alias and scopes the record to its learner
ok 416 - wrong-question analysis uses the configured Gateway alias and scopes the record to its learner
  ---
  duration_ms: 0.93425
  type: 'test'
  ...
# Subtest: wrong-question analysis rejects another learner record before calling AI
ok 417 - wrong-question analysis rejects another learner record before calling AI
  ---
  duration_ms: 0.657166
  type: 'test'
  ...
# Subtest: 互动辅导可使用已启用的 DeepSeek 文本模型，并安全降级可读但非 JSON 的回复
ok 418 - 互动辅导可使用已启用的 DeepSeek 文本模型，并安全降级可读但非 JSON 的回复
  ---
  duration_ms: 1.150666
  type: 'test'
  ...
# Subtest: 互动辅导的网关首选模型失败时，会继续尝试下一个已启用模型
ok 419 - 互动辅导的网关首选模型失败时，会继续尝试下一个已启用模型
  ---
  duration_ms: 0.478708
  type: 'test'
  ...
# Subtest: Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module
ok 420 - Student V1 HTTP adapter delegates wrong-question analysis to the dedicated deep module
  ---
  duration_ms: 0.400209
  type: 'test'
  ...
# Subtest: uploaded image recognition selects a tested GLM Flash model instead of the first unrelated active model
ok 421 - uploaded image recognition selects a tested GLM Flash model instead of the first unrelated active model
  ---
  duration_ms: 0.342625
  type: 'test'
  ...
# Subtest: uploaded image recognition reuses the configured GPT/Kimi model endpoint when no Gateway alias exists
ok 422 - uploaded image recognition reuses the configured GPT/Kimi model endpoint when no Gateway alias exists
  ---
  duration_ms: 0.749209
  type: 'test'
  ...
# Subtest: uploaded coach uses the standard proxy-aware transport used by ordinary student chat
ok 423 - uploaded coach uses the standard proxy-aware transport used by ordinary student chat
  ---
  duration_ms: 0.349292
  type: 'test'
  ...
# Subtest: uploaded image recognition exposes a safe 503 diagnostic when the model endpoint rejects the request
ok 424 - uploaded image recognition exposes a safe 503 diagnostic when the model endpoint rejects the request
  ---
  duration_ms: 0.545709
  type: 'test'
  ...
# Subtest: uploaded image recognition accepts a valid JSON card wrapped in model prose and a code fence
ok 425 - uploaded image recognition accepts a valid JSON card wrapped in model prose and a code fence
  ---
  duration_ms: 0.296
  type: 'test'
  ...
# Subtest: uploaded image recognition retries once with a compact JSON instruction after an incomplete model reply
ok 426 - uploaded image recognition retries once with a compact JSON instruction after an incomplete model reply
  ---
  duration_ms: 0.278458
  type: 'test'
  ...
# Subtest: uploaded image recognition returns the reviewable card without waiting for variant generation
ok 427 - uploaded image recognition returns the reviewable card without waiting for variant generation
  ---
  duration_ms: 0.167833
  type: 'test'
  ...
# Subtest: uploaded image recognition prefers the complete card over an earlier reasoning JSON object
ok 428 - uploaded image recognition prefers the complete card over an earlier reasoning JSON object
  ---
  duration_ms: 0.201625
  type: 'test'
  ...
# Subtest: uploaded image recognition selects GLM Flash directly and leaves enough output for a complete card
ok 429 - uploaded image recognition selects GLM Flash directly and leaves enough output for a complete card
  ---
  duration_ms: 0.2085
  type: 'test'
  ...
# Subtest: uploaded image recognition sends a real first-content signal before the final validated card
ok 430 - uploaded image recognition sends a real first-content signal before the final validated card
  ---
  duration_ms: 7.001125
  type: 'test'
  ...
# Subtest: streaming recognition retries once when the streamed JSON is incomplete
ok 431 - streaming recognition retries once when the streamed JSON is incomplete
  ---
  duration_ms: 0.413584
  type: 'test'
  ...
# Subtest: uploaded image recognition turns empty provider content into a safe 503 instead of a 500
ok 432 - uploaded image recognition turns empty provider content into a safe 503 instead of a 500
  ---
  duration_ms: 0.540542
  type: 'test'
  ...
# Subtest: uploaded choice recognition preserves available options including incomplete editable drafts
ok 433 - uploaded choice recognition preserves available options including incomplete editable drafts
  ---
  duration_ms: 0.390125
  type: 'test'
  ...
# Subtest: 校正题面的标准答案核验：{"solvable":true,"correctAnswer":"A","analysis":"重新求解依据"}
ok 434 - 校正题面的标准答案核验：{"solvable":true,"correctAnswer":"A","analysis":"重新求解依据"}
  ---
  duration_ms: 0.259958
  type: 'test'
  ...
# Subtest: 校正题面的标准答案核验：{"solvable":true,"correctAnswer":"Z","analysis":"无效标签"}
ok 435 - 校正题面的标准答案核验：{"solvable":true,"correctAnswer":"Z","analysis":"无效标签"}
  ---
  duration_ms: 0.116958
  type: 'test'
  ...
# Subtest: 校正题面的标准答案核验：{"solvable":false,"correctAnswer":"A","analysis":"条件不足"}
ok 436 - 校正题面的标准答案核验：{"solvable":false,"correctAnswer":"A","analysis":"条件不足"}
  ---
  duration_ms: 0.12625
  type: 'test'
  ...
# Subtest: 追问兼容流必须正常结束，不能将EOF当作完成（completed=false）
ok 437 - 追问兼容流必须正常结束，不能将EOF当作完成（completed=false）
  ---
  duration_ms: 0.877292
  type: 'test'
  ...
# Subtest: 追问兼容流必须正常结束，不能将EOF当作完成（completed=true）
ok 438 - 追问兼容流必须正常结束，不能将EOF当作完成（completed=true）
  ---
  duration_ms: 0.447834
  type: 'test'
  ...
# Subtest: uploaded recognition cancellation before-content reaches the gateway and never repairs or completes
ok 439 - uploaded recognition cancellation before-content reaches the gateway and never repairs or completes
  ---
  duration_ms: 0.409375
  type: 'test'
  ...
# Subtest: uploaded recognition cancellation after-content reaches the gateway and never repairs or completes
ok 440 - uploaded recognition cancellation after-content reaches the gateway and never repairs or completes
  ---
  duration_ms: 0.293542
  type: 'test'
  ...
# Subtest: uploaded recognition cancellation before-start reaches the gateway and never repairs or completes
ok 441 - uploaded recognition cancellation before-start reaches the gateway and never repairs or completes
  ---
  duration_ms: 0.04775
  type: 'test'
  ...
# Subtest: legacy mastery Adapter owns only the deprecated isMastered field and preserves the HTTP response
ok 442 - legacy mastery Adapter owns only the deprecated isMastered field and preserves the HTTP response
  ---
  duration_ms: 0.774167
  type: 'test'
  ...
# Subtest: legacy mastery Adapter does not write another learner's wrong question
ok 443 - legacy mastery Adapter does not write another learner's wrong question
  ---
  duration_ms: 0.604
  type: 'test'
  ...
# [Nest] 94538  - 10/11/2026, 1:30:49 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"cf756b9a-01f3-497c-8a83-86f1e9f182e0","cacheStatus":"miss"}
# [Nest] 94538  - 10/11/2026, 1:30:49 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"cf756b9a-01f3-497c-8a83-86f1e9f182e0","cacheStatus":"miss","outcome":"success","durationMs":0}
# [Nest] 94538  - 10/11/2026, 1:30:49 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"cf756b9a-01f3-497c-8a83-86f1e9f182e0","cacheStatus":"hit"}
# [Nest] 94538  - 10/11/2026, 1:30:49 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"cf756b9a-01f3-497c-8a83-86f1e9f182e0","cacheStatus":"hit","outcome":"success","durationMs":0}
# [Nest] 94538  - 10/11/2026, 1:30:49 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_started","taskId":"1725c722-07ba-43be-9b66-3f6756c0aed5","cacheStatus":"miss"}
# [Nest] 94538  - 10/11/2026, 1:30:49 PM     LOG [StudentReadAloudService] {"event":"read_aloud_wait_finished","taskId":"1725c722-07ba-43be-9b66-3f6756c0aed5","cacheStatus":"miss","outcome":"success","durationMs":0}
# Subtest: wrongbook map and complete coach prose resolve saved English and share the synthesis cache
ok 444 - wrongbook map and complete coach prose resolve saved English and share the synthesis cache
  ---
  duration_ms: 2.584708
  type: 'test'
  ...
# Subtest: wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS
ok 445 - wrongbook denies other owners, user messages, incomplete replies and arbitrary references before TTS
  ---
  duration_ms: 0.419
  type: 'test'
  ...
# Subtest: wrongbook rejects changed content and invalid block/source types before synthesis
ok 446 - wrongbook rejects changed content and invalid block/source types before synthesis
  ---
  duration_ms: 1.586833
  type: 'test'
  ...
# Subtest: photo learning reads only the linked owned saved assistant and validates changed content
ok 447 - photo learning reads only the linked owned saved assistant and validates changed content
  ---
  duration_ms: 0.575541
  type: 'test'
  ...
# Subtest: uploaded knowledge matching is normalized, subject-scoped, and exact
ok 448 - uploaded knowledge matching is normalized, subject-scoped, and exact
  ---
  duration_ms: 1.375458
  type: 'test'
  ...
# Subtest: uploaded knowledge matching leaves ambiguous and missing labels unbound
ok 449 - uploaded knowledge matching leaves ambiguous and missing labels unbound
  ---
  duration_ms: 0.087917
  type: 'test'
  ...
# Subtest: uploaded knowledge matching does not bind without a subject
ok 450 - uploaded knowledge matching does not bind without a subject
  ---
  duration_ms: 0.045084
  type: 'test'
  ...
# [Nest] 94587  - 10/11/2026, 1:30:51 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94587  - 10/11/2026, 1:30:51 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"914ce07c-e9ca-4ce9-9ac1-34bdcf5273cf","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"unauthorized","upstreamStatus":401}
# [Nest] 94587  - 10/11/2026, 1:30:51 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94587  - 10/11/2026, 1:30:51 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"65fc81d9-e1d9-4a50-9f10-352f4f6d0ef8","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"upstream_timeout","upstreamStatus":504}
# [Nest] 94587  - 10/11/2026, 1:30:51 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94587  - 10/11/2026, 1:30:51 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"65fc81d9-e1d9-4a50-9f10-352f4f6d0ef8","attempt":2,"modelId":2,"elapsedMs":0,"outcome":"upstream_timeout","upstreamStatus":504}
# [Nest] 94587  - 10/11/2026, 1:30:51 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94587  - 10/11/2026, 1:30:51 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"a6ed4eb8-9e48-4e13-b6b2-92de9839c44a","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"upstream_unavailable","upstreamStatus":503}
# [Nest] 94587  - 10/11/2026, 1:30:51 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=3f79eec9-6252-4fb3-9817-ce5f8b0c75c1 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# Subtest: gateway authentication failure cannot fall through to direct credentials or another model
ok 451 - gateway authentication failure cannot fall through to direct credentials or another model
  ---
  duration_ms: 2.418084
  type: 'test'
  ...
# Subtest: transient gateway failures try at most two distinct candidates without direct fallback
ok 452 - transient gateway failures try at most two distinct candidates without direct fallback
  ---
  duration_ms: 0.534875
  type: 'test'
  ...
# Subtest: models routed to one gateway alias are not retried as separate targets
ok 453 - models routed to one gateway alias are not retried as separate targets
  ---
  duration_ms: 0.210167
  type: 'test'
  ...
# Subtest: existing LlmService compatibility call forwards cancellation to its actual fetch
ok 454 - existing LlmService compatibility call forwards cancellation to its actual fetch
  ---
  duration_ms: 3.559583
  type: 'test'
  ...
# Subtest: gateway: cancellation before-content aborts transport and closes the stream
ok 455 - gateway: cancellation before-content aborts transport and closes the stream
  ---
  duration_ms: 2.870875
  type: 'test'
  ...
# Subtest: gateway: cancellation after-content aborts transport and closes the stream
ok 456 - gateway: cancellation after-content aborts transport and closes the stream
  ---
  duration_ms: 0.479333
  type: 'test'
  ...
# (node:94706) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: gateway: successful terminal closes without waiting for remote EOF
ok 457 - gateway: successful terminal closes without waiting for remote EOF
  ---
  duration_ms: 0.487459
  type: 'test'
  ...
# Subtest: gateway: recognition first-content deadline is enforced
ok 458 - gateway: recognition first-content deadline is enforced
  ---
  duration_ms: 0.986667
  type: 'test'
  ...
# Subtest: gateway: guidance accepts a first answer after the former 12-second cutoff
ok 459 - gateway: guidance accepts a first answer after the former 12-second cutoff
  ---
  duration_ms: 0.533167
  type: 'test'
  ...
# Subtest: gateway: silent guidance still aborts at the total deadline
ok 460 - gateway: silent guidance still aborts at the total deadline
  ---
  duration_ms: 0.384125
  type: 'test'
  ...
# Subtest: gateway: total deadline survives receipt of the first content
ok 461 - gateway: total deadline survives receipt of the first content
  ---
  duration_ms: 0.305834
  type: 'test'
  ...
# Subtest: compatibility: cancellation before-content aborts transport and closes the stream
ok 462 - compatibility: cancellation before-content aborts transport and closes the stream
  ---
  duration_ms: 5.685333
  type: 'test'
  ...
# Subtest: compatibility: cancellation after-content aborts transport and closes the stream
ok 463 - compatibility: cancellation after-content aborts transport and closes the stream
  ---
  duration_ms: 0.705125
  type: 'test'
  ...
# Subtest: compatibility: successful terminal closes without waiting for remote EOF
ok 464 - compatibility: successful terminal closes without waiting for remote EOF
  ---
  duration_ms: 0.659
  type: 'test'
  ...
# Subtest: compatibility: recognition first-content deadline is enforced
ok 465 - compatibility: recognition first-content deadline is enforced
  ---
  duration_ms: 0.514
  type: 'test'
  ...
# Subtest: compatibility: guidance accepts a first answer after the former 12-second cutoff
ok 466 - compatibility: guidance accepts a first answer after the former 12-second cutoff
  ---
  duration_ms: 0.632083
  type: 'test'
  ...
# Subtest: compatibility: silent guidance still aborts at the total deadline
ok 467 - compatibility: silent guidance still aborts at the total deadline
  ---
  duration_ms: 0.52225
  type: 'test'
  ...
# Subtest: compatibility: total deadline survives receipt of the first content
ok 468 - compatibility: total deadline survives receipt of the first content
  ---
  duration_ms: 0.626542
  type: 'test'
  ...
# Subtest: guidance legacy completion receives the same cancellation lifecycle
ok 469 - guidance legacy completion receives the same cancellation lifecycle
  ---
  duration_ms: 0.209375
  type: 'test'
  ...
# Subtest: retry classification preserves terminal failures and stops after visible content
ok 470 - retry classification preserves terminal failures and stops after visible content
  ---
  duration_ms: 0.182792
  type: 'test'
  ...
# Subtest: caller break releases an upstream iterator without another read
ok 471 - caller break releases an upstream iterator without another read
  ---
  duration_ms: 0.356167
  type: 'test'
  ...
# Subtest: compatibility stream EOF without its completion frame is not successful
ok 472 - compatibility stream EOF without its completion frame is not successful
  ---
  duration_ms: 0.73825
  type: 'test'
  ...
# Subtest: original recognition stream keeps its existing EOF semantics
ok 473 - original recognition stream keeps its existing EOF semantics
  ---
  duration_ms: 0.517792
  type: 'test'
  ...
# Subtest: empty gateway stream is a terminal empty-content failure
ok 474 - empty gateway stream is a terminal empty-content failure
  ---
  duration_ms: 0.09225
  type: 'test'
  ...
# Subtest: completion deadline aborts an in-flight gateway request
ok 475 - completion deadline aborts an in-flight gateway request
  ---
  duration_ms: 0.180916
  type: 'test'
  ...
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_missing","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":1,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_format","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_format","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_gap_missing","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_ready_evidence","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_quote_source","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"invalid_json","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"invalid_json","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_missing","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"teach_back_assessment_missing"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentUploadedWrongQuestionService] {"event":"wrong_question_coaching_evaluation_failed","wrongQuestionId":7,"requestId":"assessment-001","version":3,"phase":"explain","protocolVersion":"wrong-question-teachback.v2"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"assessment-001","phase":"explain","reason":"assessment_quote_source","modelId":1}
# [Nest] 94784  - 10/11/2026, 1:30:54 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94784  - 10/11/2026, 1:30:54 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"assessment-001","attempt":1,"modelId":1,"elapsedMs":0,"outcome":"success"}
# Subtest: 缺失费曼评估会补评估，复用同轮证据后推进，回复与过关一致
ok 476 - 缺失费曼评估会补评估，复用同轮证据后推进，回复与过关一致
  ---
  duration_ms: 3.693667
  type: 'test'
  ...
# Subtest: 字段格式错误不当作学生不合格，补评估后正常通过
ok 477 - 字段格式错误不当作学生不合格，补评估后正常通过
  ---
  duration_ms: 0.757125
  type: 'test'
  ...
# Subtest: 判定类型错误不当作学生不合格，补评估后正常通过
ok 478 - 判定类型错误不当作学生不合格，补评估后正常通过
  ---
  duration_ms: 0.975625
  type: 'test'
  ...
# Subtest: 缺失具体缺口不当作学生不合格，补评估后正常通过
ok 479 - 缺失具体缺口不当作学生不合格，补评估后正常通过
  ---
  duration_ms: 0.656417
  type: 'test'
  ...
# Subtest: 通过但仍有缺口不当作学生不合格，补评估后正常通过
ok 480 - 通过但仍有缺口不当作学生不合格，补评估后正常通过
  ---
  duration_ms: 0.54375
  type: 'test'
  ...
# Subtest: 引用被改写不当作学生不合格，补评估后正常通过
ok 481 - 引用被改写不当作学生不合格，补评估后正常通过
  ---
  duration_ms: 0.339084
  type: 'test'
  ...
# Subtest: 非结构化回复不当作学生不合格，补评估后正常通过
ok 482 - 非结构化回复不当作学生不合格，补评估后正常通过
  ---
  duration_ms: 1.05725
  type: 'test'
  ...
# Subtest: 空回复不当作学生不合格，补评估后正常通过
ok 483 - 空回复不当作学生不合格，补评估后正常通过
  ---
  duration_ms: 0.458708
  type: 'test'
  ...
# Subtest: 补评估仍失败返回503，保留原状态和同请求重试能力，不写入通用提示
ok 484 - 补评估仍失败返回503，保留原状态和同请求重试能力，不写入通用提示
  ---
  duration_ms: 1.093458
  type: 'test'
  ...
# Subtest: 有效评估不增加调用，ready优先于相反的nextStep和聊天话术
ok 485 - 有效评估不增加调用，ready优先于相反的nextStep和聊天话术
  ---
  duration_ms: 0.41475
  type: 'test'
  ...
# Subtest: incomplete只显示具体缺口，即使话术和nextStep声称通过
ok 486 - incomplete只显示具体缺口，即使话术和nextStep声称通过
  ---
  duration_ms: 0.356791
  type: 'test'
  ...
# Subtest: 后来出现错误时用新的错误判断覆盖早先完整证据
ok 487 - 后来出现错误时用新的错误判断覆盖早先完整证据
  ---
  duration_ms: 0.2025
  type: 'test'
  ...
# Subtest: 保存可复核证据定位与决定，但不把内部评估暴露到页面快照
ok 488 - 保存可复核证据定位与决定，但不把内部评估暴露到页面快照
  ---
  duration_ms: 0.287291
  type: 'test'
  ...
# Subtest: 并发冲突不能单独保存评估或推进
ok 489 - 并发冲突不能单独保存评估或推进
  ---
  duration_ms: 0.187042
  type: 'test'
  ...
# Subtest: 正常评估和协议修复的末尾都重新限定本轮证据，不能从历史或草稿补齐引文
ok 490 - 正常评估和协议修复的末尾都重新限定本轮证据，不能从历史或草稿补齐引文
  ---
  duration_ms: 0.25
  type: 'test'
  ...
# Subtest: the student HTTP Adapter preserves the wrong-question list while calling the reusable book
ok 491 - the student HTTP Adapter preserves the wrong-question list while calling the reusable book
  ---
  duration_ms: 0.796958
  type: 'test'
  ...
# Subtest: the student HTTP Adapter serves the count-only summary without touching answer rows
ok 492 - the student HTTP Adapter serves the count-only summary without touching answer rows
  ---
  duration_ms: 0.1
  type: 'test'
  ...
# Subtest: the student wrong-question Adapter rejects a non-student before reading the book
ok 493 - the student wrong-question Adapter rejects a non-student before reading the book
  ---
  duration_ms: 0.2705
  type: 'test'
  ...
# Subtest: a future Module reads the learner correction book through stable references
ok 494 - a future Module reads the learner correction book through stable references
  ---
  duration_ms: 1.453208
  type: 'test'
  ...
# Subtest: the correction book summary exposes counts and the next pending ref without answer data
ok 495 - the correction book summary exposes counts and the next pending ref without answer data
  ---
  duration_ms: 0.438625
  type: 'test'
  ...
# Subtest: the correction book summary rejects non-student and malformed actor references
ok 496 - the correction book summary rejects non-student and malformed actor references
  ---
  duration_ms: 0.300666
  type: 'test'
  ...
# Subtest: the correction book rejects non-student and malformed actor references
ok 497 - the correction book rejects non-student and malformed actor references
  ---
  duration_ms: 0.107125
  type: 'test'
  ...
# Subtest: the correction book closes dependency failures behind one stable error
ok 498 - the correction book closes dependency failures behind one stable error
  ---
  duration_ms: 0.131125
  type: 'test'
  ...
# Subtest: the correction book rejects malformed dependency output
ok 499 - the correction book rejects malformed dependency output
  ---
  duration_ms: 0.28875
  type: 'test'
  ...
# [Nest] 94977  - 10/11/2026, 1:30:57 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94977  - 10/11/2026, 1:30:57 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"variants","traceId":"1984f786-d789-4dfd-a948-3543a9fcb2d5","attempt":1,"modelId":null,"elapsedMs":1,"outcome":"success"}
# [Nest] 94977  - 10/11/2026, 1:30:57 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94977  - 10/11/2026, 1:30:57 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"3ef2f002-d55f-4ef1-8490-7e7aeafbc900","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94977  - 10/11/2026, 1:30:57 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"01a79b28-36a7-4870-9378-6687893a90c1","phase":"guide","reason":"invalid_json","modelId":null}
# [Nest] 94977  - 10/11/2026, 1:30:57 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94977  - 10/11/2026, 1:30:57 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"01a79b28-36a7-4870-9378-6687893a90c1","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 94977  - 10/11/2026, 1:30:57 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"85c7f92a-4c77-427f-8eaf-b20d04335d3e","phase":"guide","reason":"invalid_json","modelId":null}
# [Nest] 94977  - 10/11/2026, 1:30:57 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 94977  - 10/11/2026, 1:30:57 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"85c7f92a-4c77-427f-8eaf-b20d04335d3e","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success_text_fallback"}
# Subtest: 辅导后首次生成五题仍保留已识别但尚未映射教材的知识点和提示
ok 500 - 辅导后首次生成五题仍保留已识别但尚未映射教材的知识点和提示
  ---
  duration_ms: 3.0335
  type: 'test'
  ...
# Subtest: 未开始辅导可读取题目和第一问，但不泄露正确答案与完整解析
ok 501 - 未开始辅导可读取题目和第一问，但不泄露正确答案与完整解析
  ---
  duration_ms: 0.236042
  type: 'test'
  ...
# Subtest: 越权与直接跳到练习在调用 AI 前失败
ok 502 - 越权与直接跳到练习在调用 AI 前失败
  ---
  duration_ms: 0.445083
  type: 'test'
  ...
# Subtest: 引导到讲解再到练习，重读恢复同一对话，请求重放不重复 AI 或消息
ok 503 - 引导到讲解再到练习，重读恢复同一对话，请求重放不重复 AI 或消息
  ---
  duration_ms: 1.087
  type: 'test'
  ...
# Subtest: 旧版本和并发写入不覆盖已经保存的对话
ok 504 - 旧版本和并发写入不覆盖已经保存的对话
  ---
  duration_ms: 0.203709
  type: 'test'
  ...
# Subtest: 学生思路不足时保持引导阶段，未完成练习不能保存完成反思
ok 505 - 学生思路不足时保持引导阶段，未完成练习不能保存完成反思
  ---
  duration_ms: 0.480208
  type: 'test'
  ...
# Subtest: 五道变式提交后即使有错题也进入反思回顾，并保留待巩固状态
ok 506 - 五道变式提交后即使有错题也进入反思回顾，并保留待巩固状态
  ---
  duration_ms: 0.893334
  type: 'test'
  ...
# Subtest: 未配置指令库时互动辅导使用固定指令和现有模型，对话正文不改变系统指令
ok 507 - 未配置指令库时互动辅导使用固定指令和现有模型，对话正文不改变系统指令
  ---
  duration_ms: 0.551625
  type: 'test'
  ...
# Subtest: 非 JSON 的辅导草稿会先修复为可持久化的阶段回复
ok 508 - 非 JSON 的辅导草稿会先修复为可持久化的阶段回复
  ---
  duration_ms: 0.549041
  type: 'test'
  ...
# Subtest: 格式修复仍失败时不展示“已进入练习”的假进度
ok 509 - 格式修复仍失败时不展示“已进入练习”的假进度
  ---
  duration_ms: 0.735375
  type: 'test'
  ...
# Subtest: collected photo conversations use only their crop and official routes in every stage and collection
ok 510 - collected photo conversations use only their crop and official routes in every stage and collection
  ---
  duration_ms: 21.922708
  type: 'test'
  ...
# Subtest: photo collector forwards official-only policy to its existing validated model boundary
ok 511 - photo collector forwards official-only policy to its existing validated model boundary
  ---
  duration_ms: 0.316041
  type: 'test'
  ...
# Subtest: photo session authority and uncollected candidates reject natural commands without writes
ok 512 - photo session authority and uncollected candidates reject natural commands without writes
  ---
  duration_ms: 0.466166
  type: 'test'
  ...
# Subtest: natural practice streams and saves plain speech despite legacy pending JSON
ok 513 - natural practice streams and saves plain speech despite legacy pending JSON
  ---
  duration_ms: 0.673542
  type: 'test'
  ...
# Subtest: source image is kept for the first learning map and omitted after its complete guide reply
ok 514 - source image is kept for the first learning map and omitted after its complete guide reply
  ---
  duration_ms: 0.854042
  type: 'test'
  ...
# Subtest: after a learning map, drawing the original parallelogram reattaches the source image
ok 515 - after a learning map, drawing the original parallelogram reattaches the source image
  ---
  duration_ms: 0.694542
  type: 'test'
  ...
# Subtest: an initial free guide reply does not remove the source image before a learning map exists
ok 516 - an initial free guide reply does not remove the source image before a learning map exists
  ---
  duration_ms: 0.546375
  type: 'test'
  ...
# Subtest: long history keeps the latest learning map but sends a bounded coach context
ok 517 - long history keeps the latest learning map but sends a bounded coach context
  ---
  duration_ms: 1.649791
  type: 'test'
  ...
# Subtest: switching stage keeps partial reply and draft; late completion cannot change stage
ok 518 - switching stage keeps partial reply and draft; late completion cannot change stage
  ---
  duration_ms: 0.671875
  type: 'test'
  ...
# Subtest: broken stream preserves text; retry reuses student message and retains interrupted reply
ok 519 - broken stream preserves text; retry reuses student message and retains interrupted reply
  ---
  duration_ms: 1.763292
  type: 'test'
  ...
# Subtest: client cancellation exits even if model stalls indefinitely
ok 520 - client cancellation exits even if model stalls indefinitely
  ---
  duration_ms: 0.528916
  type: 'test'
  ...
# Subtest: control idempotency binds action, destination and draft
ok 521 - control idempotency binds action, destination and draft
  ---
  duration_ms: 0.599958
  type: 'test'
  ...
# Subtest: collection failure cannot block chat; retries preserve source/image coverage and identity
ok 522 - collection failure cannot block chat; retries preserve source/image coverage and identity
  ---
  duration_ms: 1.391625
  type: 'test'
  ...
# Subtest: background validates exact coverage and source quotes, rejects fabricated/partial matches
ok 523 - background validates exact coverage and source quotes, rejects fabricated/partial matches
  ---
  duration_ms: 0.959333
  type: 'test'
  ...
# Subtest: background collection repairs one invalid model payload without changing its evidence
ok 524 - background collection repairs one invalid model payload without changing its evidence
  ---
  duration_ms: 0.993417
  type: 'test'
  ...
# Subtest: successful image transcription checkpoints survive later summary failure
ok 525 - successful image transcription checkpoints survive later summary failure
  ---
  duration_ms: 1.118291
  type: 'test'
  ...
# Subtest: vision conversation routes images and forwards cancellation to the existing stream port
ok 526 - vision conversation routes images and forwards cancellation to the existing stream port
  ---
  duration_ms: 0.917125
  type: 'test'
  ...
# Subtest: small model chunks coalesce durable writes while preserving all displayed text
ok 527 - small model chunks coalesce durable writes while preserving all displayed text
  ---
  duration_ms: 1.631125
  type: 'test'
  ...
# Subtest: malformed, empty and stale-stage commands cannot alter saved state
ok 528 - malformed, empty and stale-stage commands cannot alter saved state
  ---
  duration_ms: 0.821666
  type: 'test'
  ...
# Subtest: simultaneous duplicate send runs one model; a different active send is rejected
ok 529 - simultaneous duplicate send runs one model; a different active send is rejected
  ---
  duration_ms: 0.843
  type: 'test'
  ...
# Subtest: CAS collision retries without duplicate messages; exhausted writes do not call AI
ok 530 - CAS collision retries without duplicate messages; exhausted writes do not call AI
  ---
  duration_ms: 0.654375
  type: 'test'
  ...
# Subtest: empty model reply remains failed and can recover under the same request identity
ok 531 - empty model reply remains failed and can recover under the same request identity
  ---
  duration_ms: 0.356917
  type: 'test'
  ...
# Subtest: expired streaming lock recovers after restart without manual JSON repair
ok 532 - expired streaming lock recovers after restart without manual JSON repair
  ---
  duration_ms: 1.003916
  type: 'test'
  ...
# Subtest: collector lease prevents duplicate work; new messages remain pending for a following batch
ok 533 - collector lease prevents duplicate work; new messages remain pending for a following batch
  ---
  duration_ms: 0.900917
  type: 'test'
  ...
# Subtest: three collection failures stop automatic retries; explicit retry preserves all evidence
ok 534 - three collection failures stop automatic retries; explicit retry preserves all evidence
  ---
  duration_ms: 1.000584
  type: 'test'
  ...
# Subtest: history includes natural messages and image references without exposing internal receipts
ok 535 - history includes natural messages and image references without exposing internal receipts
  ---
  duration_ms: 0.431583
  type: 'test'
  ...
# Subtest: long sessions collect in bounded batches and resume an expired worker lease
ok 536 - long sessions collect in bounded batches and resume an expired worker lease
  ---
  duration_ms: 13.163583
  type: 'test'
  ...
# Subtest: hint-only turn selects narrow guidance without restricting answer grading
ok 537 - hint-only turn selects narrow guidance without restricting answer grading
  ---
  duration_ms: 0.478041
  type: 'test'
  ...
# Subtest: accepted current input reaches the final model boundary intact, including retries and images
ok 538 - accepted current input reaches the final model boundary intact, including retries and images
  ---
  duration_ms: 53709.866792
  type: 'test'
  ...
# [Nest] 95021  - 10/11/2026, 1:31:00 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# Subtest: 错题评估要求分别核验最终答案与等价步骤，不把最终错答归因给每一步
ok 539 - 错题评估要求分别核验最终答案与等价步骤，不把最终错答归因给每一步
  ---
  duration_ms: 3.351375
  type: 'test'
  ...
# Subtest: 提交答案最后一条数据绑定当前题号题干与原话，不从相似历史题猜测当前题
ok 540 - 提交答案最后一条数据绑定当前题号题干与原话，不从相似历史题猜测当前题
  ---
  duration_ms: 0.256875
  type: 'test'
  ...
# Subtest: 生产评估 explain 附带旧题不应让有效评估整体失败，也不能覆盖当前题
ok 541 - 生产评估 explain 附带旧题不应让有效评估整体失败，也不能覆盖当前题
  ---
  duration_ms: 0.149916
  type: 'test'
  ...
# Subtest: 开放题评估从题干独立判断，不把生成时可能错误的答案当作判分依据
ok 542 - 开放题评估从题干独立判断，不把生成时可能错误的答案当作判分依据
  ---
  duration_ms: 0.172292
  type: 'test'
  ...
# Subtest: 生产首题含 options 数组时保留完整协议对象（fenced=false）
ok 543 - 生产首题含 options 数组时保留完整协议对象（fenced=false）
  ---
  duration_ms: 0.434667
  type: 'test'
  ...
# Subtest: 生产首题含 options 数组时保留完整协议对象（fenced=true）
ok 544 - 生产首题含 options 数组时保留完整协议对象（fenced=true）
  ---
  duration_ms: 0.167042
  type: 'test'
  ...
# Subtest: 几何图校验失败时修复请求指出图形问题，而不是重复要求 JSON 字段
ok 545 - 几何图校验失败时修复请求指出图形问题，而不是重复要求 JSON 字段
  ---
  duration_ms: 0.382541
  type: 'test'
  ...
# Subtest: 开始动作收到合法 JSON 但只有解释时必须修复出题
ok 546 - 开始动作收到合法 JSON 但只有解释时必须修复出题
  ---
  duration_ms: 0.362417
  type: 'test'
  ...
# Subtest: 换题重复历史题干时给模型明确反馈并修复成新题，保留历史
ok 547 - 换题重复历史题干时给模型明确反馈并修复成新题，保留历史
  ---
  duration_ms: 0.6525
  type: 'test'
  ...
# Subtest: 已有一次独立正确时换题返回选择题必须修复为开放题
ok 548 - 已有一次独立正确时换题返回选择题必须修复为开放题
  ---
  duration_ms: 0.376
  type: 'test'
  ...
# Subtest: 换题连续重复时有界失败，不返回重复题或改变历史
ok 549 - 换题连续重复时有界失败，不返回重复题或改变历史
  ---
  duration_ms: 0.311709
  type: 'test'
  ...
# Subtest: 对话变式保存有效几何图，拒绝缺图和引用不存在的点
ok 550 - 对话变式保存有效几何图，拒绝缺图和引用不存在的点
  ---
  duration_ms: 0.28225
  type: 'test'
  ...
# Subtest: 进入变式时合法 JSON 漏题目会按当前练习协议修复一次
ok 551 - 进入变式时合法 JSON 漏题目会按当前练习协议修复一次
  ---
  duration_ms: 0.156792
  type: 'test'
  ...
# Subtest: 练习协议连续两次不完整时只修复一次且不写入题目
ok 552 - 练习协议连续两次不完整时只修复一次且不写入题目
  ---
  duration_ms: 0.207
  type: 'test'
  ...
# Subtest: 字段校验原因进入一次有界修复，正确修复稿保持完整约束
ok 553 - 字段校验原因进入一次有界修复，正确修复稿保持完整约束
  ---
  duration_ms: 0.190375
  type: 'test'
  ...
# Subtest: 两稿不同字段失败保留安全原因码、503与待处理请求，不增加进度或再换模型
ok 554 - 两稿不同字段失败保留安全原因码、503与待处理请求，不增加进度或再换模型
  ---
  duration_ms: 1.203417
  type: 'test'
  ...
# Subtest: 两稿评估引文不匹配时保留原题和学生待处理作答，不累计评估
ok 555 - 两稿评估引文不匹配时保留原题和学生待处理作答，不累计评估
  ---
  duration_ms: 0.404833
  type: 'test'
  ...
# Subtest: 选项答案与选项编号约束提供固定原因码且继续拒绝无效值
ok 556 - 选项答案与选项编号约束提供固定原因码且继续拒绝无效值
  ---
  duration_ms: 0.104083
  type: 'test'
  ...
# Subtest: 截断 JSON 修复原因区分语法失败，修复后仍需完整练习校验
ok 557 - 截断 JSON 修复原因区分语法失败，修复后仍需完整练习校验
  ---
  duration_ms: 0.285166
  type: 'test'
  ...
# Subtest: 严格练习整包：初稿嵌套截断且修复稿同坏保留待处理原答案和阶段进度
ok 558 - 严格练习整包：初稿嵌套截断且修复稿同坏保留待处理原答案和阶段进度
  ---
  duration_ms: 0.45125
  type: 'test'
  ...
# Subtest: 严格练习整包：修复稿嵌套截断不能抽取内部评估保留待处理原答案和阶段进度
ok 559 - 严格练习整包：修复稿嵌套截断不能抽取内部评估保留待处理原答案和阶段进度
  ---
  duration_ms: 0.294542
  type: 'test'
  ...
# Subtest: 严格练习整包：完整外层包装不能替代练习整包协议保留待处理原答案和阶段进度
ok 560 - 严格练习整包：完整外层包装不能替代练习整包协议保留待处理原答案和阶段进度
  ---
  duration_ms: 0.37625
  type: 'test'
  ...
# Subtest: 严格练习整包：JSON围栏内部嵌套截断保留待处理原答案和阶段进度
ok 561 - 严格练习整包：JSON围栏内部嵌套截断保留待处理原答案和阶段进度
  ---
  duration_ms: 0.225708
  type: 'test'
  ...
# Subtest: 严格练习整包：完整JSON围栏外仍有额外解释保留待处理原答案和阶段进度
ok 562 - 严格练习整包：完整JSON围栏外仍有额外解释保留待处理原答案和阶段进度
  ---
  duration_ms: 0.18625
  type: 'test'
  ...
# Subtest: 严格练习整包：初稿嵌套截断只经一次完整合法修复后才写评估
ok 563 - 严格练习整包：初稿嵌套截断只经一次完整合法修复后才写评估
  ---
  duration_ms: 0.94125
  type: 'test'
  ...
# Subtest: 变式判分及费曼实际请求复用反馈核验规则，纯图片转录不混入教学规则
ok 564 - 变式判分及费曼实际请求复用反馈核验规则，纯图片转录不混入教学规则
  ---
  duration_ms: 0.732833
  type: 'test'
  ...
# Subtest: 流式教学请求只附加一次反馈核验规则（mode=guide）
ok 565 - 流式教学请求只附加一次反馈核验规则（mode=guide）
  ---
  duration_ms: 0.327333
  type: 'test'
  ...
# Subtest: 流式教学请求只附加一次反馈核验规则（mode=explain）
ok 566 - 流式教学请求只附加一次反馈核验规则（mode=explain）
  ---
  duration_ms: 0.107375
  type: 'test'
  ...
# Subtest: 本题作答完整性：绑定原题和本轮原话，缺步骤及检验使用 unclear 保留同题
ok 567 - 本题作答完整性：绑定原题和本轮原话，缺步骤及检验使用 unclear 保留同题
  ---
  duration_ms: 0.666
  type: 'test'
  ...
# Subtest: 本题作答完整性：unclear ask 必须有界修复为 explain，不能换题或结束
ok 568 - 本题作答完整性：unclear ask 必须有界修复为 explain，不能换题或结束
  ---
  duration_ms: 0.309417
  type: 'test'
  ...
# Subtest: 本题作答完整性：unclear finish 必须有界修复为 explain，不能换题或结束
ok 569 - 本题作答完整性：unclear finish 必须有界修复为 explain，不能换题或结束
  ---
  duration_ms: 0.217125
  type: 'test'
  ...
# Subtest: 本题作答完整性：unclear 连续违规只修复一次并保留 pending 原话与原题
ok 570 - 本题作答完整性：unclear 连续违规只修复一次并保留 pending 原话与原题
  ---
  duration_ms: 0.230167
  type: 'test'
  ...
# Subtest: 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=false）
ok 571 - 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=false）
  ---
  duration_ms: 3.363167
  type: 'test'
  ...
# Subtest: 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=true）
ok 572 - 本题作答完整性：unclear 同键幂等，暂停追问后补齐不追溯首答独立正确（hint=true）
  ---
  duration_ms: 1.311708
  type: 'test'
  ...
# Subtest: 本题作答完整性：unclear 后显式调题保留原反馈且不增加已评估不同题数
ok 573 - 本题作答完整性：unclear 后显式调题保留原反馈且不增加已评估不同题数
  ---
  duration_ms: 0.519333
  type: 'test'
  ...
# Subtest: 本题作答完整性：只要求数值的 correct 仍关闭原题并保持既有计数
ok 574 - 本题作答完整性：只要求数值的 correct 仍关闭原题并保持既有计数
  ---
  duration_ms: 0.313958
  type: 'test'
  ...
# Subtest: 本题作答完整性：只要求数值的 incorrect 仍关闭原题并保持既有计数
ok 575 - 本题作答完整性：只要求数值的 incorrect 仍关闭原题并保持既有计数
  ---
  duration_ms: 0.292583
  type: 'test'
  ...
# Subtest: 暂停未提交的答案会保存草稿，恢复不调用模型也不增加评估
ok 576 - 暂停未提交的答案会保存草稿，恢复不调用模型也不增加评估
  ---
  duration_ms: 0.557833
  type: 'test'
  ...
# Subtest: 用此前原话出题，答案私有，刷新暂停继续不改变变式
ok 577 - 用此前原话出题，答案私有，刷新暂停继续不改变变式
  ---
  duration_ms: 0.463416
  type: 'test'
  ...
# Subtest: 失败保留回答且可重试，同键幂等，旧版本和改写请求拒绝
ok 578 - 失败保留回答且可重试，同键幂等，旧版本和改写请求拒绝
  ---
  duration_ms: 0.624958
  type: 'test'
  ...
# Subtest: 一次答对不能提前结束，连续两题独立答对由后端结束并丢弃下一题
ok 579 - 一次答对不能提前结束，连续两题独立答对由后端结束并丢弃下一题
  ---
  duration_ms: 0.942
  type: 'test'
  ...
# Subtest: 错误引用及无当前题评估拒绝
ok 580 - 错误引用及无当前题评估拒绝
  ---
  duration_ms: 0.069041
  type: 'test'
  ...
# Subtest: 取消不提交题目，保留可恢复请求
ok 581 - 取消不提交题目，保留可恢复请求
  ---
  duration_ms: 0.108458
  type: 'test'
  ...
# Subtest: 评估失败后可暂停，保留未评估回答，恢复后能重新提交
ok 582 - 评估失败后可暂停，保留未评估回答，恢复后能重新提交
  ---
  duration_ms: 0.441458
  type: 'test'
  ...
# Subtest: 停止规则按不同题计数：三错、五题上限、提示/追问及重试
ok 583 - 停止规则按不同题计数：三错、五题上限、提示/追问及重试
  ---
  duration_ms: 0.086667
  type: 'test'
  ...
# Subtest: 第五题满足两连对优先记通过
ok 584 - 第五题满足两连对优先记通过
  ---
  duration_ms: 0.032708
  type: 'test'
  ...
# Subtest: 模型提前建议结束不能代替后端标准，暂停恢复保留一次正确
ok 585 - 模型提前建议结束不能代替后端标准，暂停恢复保留一次正确
  ---
  duration_ms: 0.543208
  type: 'test'
  ...
# Subtest: 三错或五题后丢弃模型的新题，再开一轮重置计数并保留历史
ok 586 - 三错或五题后丢弃模型的新题，再开一轮重置计数并保留历史
  ---
  duration_ms: 2.949291
  type: 'test'
  ...
# Subtest: 正确作答后的讲解不反向算提示，第一题正确后禁止继续猜选项
ok 587 - 正确作答后的讲解不反向算提示，第一题正确后禁止继续猜选项
  ---
  duration_ms: 0.383875
  type: 'test'
  ...
# Subtest: 同次关键提示后给出的新题答对不算独立正确
ok 588 - 同次关键提示后给出的新题答对不算独立正确
  ---
  duration_ms: 0.263708
  type: 'test'
  ...
# Subtest: 模型漏报首题方法提示时服务端仍不把答对算独立正确
ok 589 - 模型漏报首题方法提示时服务端仍不把答对算独立正确
  ---
  duration_ms: 0.245625
  type: 'test'
  ...
# Subtest: 进入反思调用阶段提示词，保存对话且不修改掌握事实，重试不重复提问
ok 590 - 进入反思调用阶段提示词，保存对话且不修改掌握事实，重试不重复提问
  ---
  duration_ms: 0.230833
  type: 'test'
  ...
# Subtest: 进入变式自动出题，离开暂停，返回恢复同题
ok 591 - 进入变式自动出题，离开暂停，返回恢复同题
  ---
  duration_ms: 0.361458
  type: 'test'
  ...
# Subtest: 费曼切入变式生成失败后可留在当前阶段，不创建空练习
ok 592 - 费曼切入变式生成失败后可留在当前阶段，不创建空练习
  ---
  duration_ms: 0.342
  type: 'test'
  ...
# Subtest: 调题保留旧题但不评估，失败重试保留原题
ok 593 - 调题保留旧题但不评估，失败重试保留原题
  ---
  duration_ms: 0.323208
  type: 'test'
  ...
# Subtest: 选择题提供结构化选项，答案不泄露，拒绝过期题目提交
ok 594 - 选择题提供结构化选项，答案不泄露，拒绝过期题目提交
  ---
  duration_ms: 0.230375
  type: 'test'
  ...
# Subtest: 新选择题不能缺选项或重复编号，多选可超过四项
ok 595 - 新选择题不能缺选项或重复编号，多选可超过四项
  ---
  duration_ms: 0.079042
  type: 'test'
  ...
# Subtest: 客观题按已保存答案核验，重复提交不重复计数
ok 596 - 客观题按已保存答案核验，重复提交不重复计数
  ---
  duration_ms: 0.596458
  type: 'test'
  ...
# Subtest: 解题图片保存后能恢复且不作为独立作答，重复请求幂等
ok 597 - 解题图片保存后能恢复且不作为独立作答，重复请求幂等
  ---
  duration_ms: 14.411583
  type: 'test'
  ...
# Subtest: 新版普通对话不作为提交，即使模型给评估也不累计作答
ok 598 - 新版普通对话不作为提交，即使模型给评估也不累计作答
  ---
  duration_ms: 0.426083
  type: 'test'
  ...
# [Nest] 95089  - 10/11/2026, 1:31:02 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95089  - 10/11/2026, 1:31:02 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95089  - 10/11/2026, 1:31:02 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95089  - 10/11/2026, 1:31:02 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95089  - 10/11/2026, 1:31:02 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# Subtest: deepseek alone supports image coaching and retains image payload
ok 599 - deepseek alone supports image coaching and retains image payload
  ---
  duration_ms: 29.524917
  type: 'test'
  ...
# Subtest: deepseek image coaching uses its configured gateway alias only
ok 600 - deepseek image coaching uses its configured gateway alias only
  ---
  duration_ms: 0.495416
  type: 'test'
  ...
# Subtest: zhipu alone supports image coaching and retains image payload
ok 601 - zhipu alone supports image coaching and retains image payload
  ---
  duration_ms: 1.129625
  type: 'test'
  ...
# Subtest: zhipu image coaching uses its configured gateway alias only
ok 602 - zhipu image coaching uses its configured gateway alias only
  ---
  duration_ms: 0.265834
  type: 'test'
  ...
# Subtest: Zhipu alone supports subsequent text coaching
ok 603 - Zhipu alone supports subsequent text coaching
  ---
  duration_ms: 0.609542
  type: 'test'
  ...
# Subtest: missing image model produces actionable configuration error
ok 604 - missing image model produces actionable configuration error
  ---
  duration_ms: 0.368417
  type: 'test'
  ...
# Subtest: enabled gateway with no matching alias never falls back to direct provider
ok 605 - enabled gateway with no matching alias never falls back to direct provider
  ---
  duration_ms: 1.979041
  type: 'test'
  ...
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"feynman-002","phase":"explain","reason":"assessment_missing","modelId":null}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95132  - 10/11/2026, 1:31:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"feynman-002","attempt":1,"modelId":null,"elapsedMs":1,"outcome":"teach_back_assessment_missing"}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [StudentUploadedWrongQuestionService] {"event":"wrong_question_coaching_evaluation_failed","wrongQuestionId":7,"requestId":"feynman-002","version":1,"phase":"explain","protocolVersion":"wrong-question-teachback.v2"}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95132  - 10/11/2026, 1:31:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"feynman-003","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95132  - 10/11/2026, 1:31:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"feynman-004","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_guidance_repair","traceId":"feynman-005","phase":"explain","reason":"assessment_quote_source","modelId":null}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95132  - 10/11/2026, 1:31:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"feynman-005","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"teach_back_assessment_quote_source"}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [StudentUploadedWrongQuestionService] {"event":"wrong_question_coaching_evaluation_failed","wrongQuestionId":7,"requestId":"feynman-005","version":1,"phase":"explain","protocolVersion":"wrong-question-teachback.v2"}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95132  - 10/11/2026, 1:31:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"feynman-006","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 95132  - 10/11/2026, 1:31:05 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95132  - 10/11/2026, 1:31:05 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"guidance","traceId":"feynman-007","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# Subtest: 费曼复述只说懂了时，即使模型建议通过也不进入练习
ok 606 - 费曼复述只说懂了时，即使模型建议通过也不进入练习
  ---
  duration_ms: 2.705708
  type: 'test'
  ...
# Subtest: 费曼复述缺少可核对的理由证据时，模型的练习建议不能放行
ok 607 - 费曼复述缺少可核对的理由证据时，模型的练习建议不能放行
  ---
  duration_ms: 1.751542
  type: 'test'
  ...
# Subtest: 费曼复述有错误时返回补讲，并指出本次的具体错误
ok 608 - 费曼复述有错误时返回补讲，并指出本次的具体错误
  ---
  duration_ms: 0.7625
  type: 'test'
  ...
# Subtest: 正确的口语做法、理由和自检说明可通过，并在重新读取时保持进度
ok 609 - 正确的口语做法、理由和自检说明可通过，并在重新读取时保持进度
  ---
  duration_ms: 0.920416
  type: 'test'
  ...
# Subtest: 模型引用学生未说过的理由时不能通过
ok 610 - 模型引用学生未说过的理由时不能通过
  ---
  duration_ms: 0.735541
  type: 'test'
  ...
# Subtest: 同次费曼复述可分轮补充，不要求一次背完整段落
ok 611 - 同次费曼复述可分轮补充，不要求一次背完整段落
  ---
  duration_ms: 2.973917
  type: 'test'
  ...
# Subtest: 只报选项时不能用重复的答案充当三项解释证据
ok 612 - 只报选项时不能用重复的答案充当三项解释证据
  ---
  duration_ms: 0.399834
  type: 'test'
  ...
# [Nest] 95193  - 10/11/2026, 1:31:08 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95193  - 10/11/2026, 1:31:08 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"21e80804-8f9b-4ac1-a3fd-398ffb47b79e","attempt":1,"modelId":null,"elapsedMs":1,"outcome":"success"}
# [Nest] 95193  - 10/11/2026, 1:31:08 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95193  - 10/11/2026, 1:31:08 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"variants","traceId":"f0090709-37cd-4604-ac48-2237d60fea40","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# [Nest] 95193  - 10/11/2026, 1:31:08 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95193  - 10/11/2026, 1:31:08 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"recognition","traceId":"c8cf12f8-5e45-4c18-8411-f0e331a2c232","attempt":1,"modelId":null,"elapsedMs":0,"outcome":"success"}
# Subtest: 无指令库仍可识别并再生成五题，固定协议与学生数据分开传递
ok 613 - 无指令库仍可识别并再生成五题，固定协议与学生数据分开传递
  ---
  duration_ms: 2.359792
  type: 'test'
  ...
# Subtest: 几何示意图格式不安全时丢弃示意图，不阻断错题识别
ok 614 - 几何示意图格式不安全时丢弃示意图，不阻断错题识别
  ---
  duration_ms: 0.263042
  type: 'test'
  ...
# Subtest: 用户图片经过上传、学习地图、费曼、变式、反思的完整后端流程
ok 615 - 用户图片经过上传、学习地图、费曼、变式、反思的完整后端流程 # SKIP
  ---
  duration_ms: 0.658666
  type: 'test'
  ...
# [Nest] 95283  - 10/11/2026, 1:31:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"64a39a89-fd03-46c7-b006-f23252bcc029","attempt":1,"modelId":17,"modelCode":"deepseek-flash","elapsedMs":1}
# [Nest] 95283  - 10/11/2026, 1:31:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95283  - 10/11/2026, 1:31:12 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"64a39a89-fd03-46c7-b006-f23252bcc029","attempt":1,"modelId":17,"modelCode":"deepseek-flash","firstContentMs":1,"elapsedMs":7,"outcome":"success"}
# [Nest] 95283  - 10/11/2026, 1:31:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95283  - 10/11/2026, 1:31:12 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# (node:95283) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: single-practice explicitly injects the standard student chat service
ok 616 - single-practice explicitly injects the standard student chat service
  ---
  duration_ms: 0.338417
  type: 'test'
  ...
# Subtest: live DeepSeek Flash configuration reaches the real streamed explanation request
ok 617 - live DeepSeek Flash configuration reaches the real streamed explanation request
  ---
  duration_ms: 28.529291
  type: 'test'
  ...
# Subtest: wrong-question coaching never falls through from a failed gateway alias to direct Flash
ok 618 - wrong-question coaching never falls through from a failed gateway alias to direct Flash
  ---
  duration_ms: 0.729167
  type: 'test'
  ...
# Subtest: single-practice reuses the standard student chat completion path
ok 619 - single-practice reuses the standard student chat completion path
  ---
  duration_ms: 0.541375
  type: 'test'
  ...
# Subtest: wrong-question tasks stay on DeepSeek V4.1 Flash while image recognition stays on GLM
ok 620 - wrong-question tasks stay on DeepSeek V4.1 Flash while image recognition stays on GLM
  ---
  duration_ms: 0.461625
  type: 'test'
  ...
# Subtest: a stale V4 Pro connection record still calls V4.1 Flash for wrong-question text work
ok 621 - a stale V4 Pro connection record still calls V4.1 Flash for wrong-question text work
  ---
  duration_ms: 0.288625
  type: 'test'
  ...
# Subtest: Flash uses low reasoning for connection, chat and streaming while retaining image payload
ok 622 - Flash uses low reasoning for connection, chat and streaming while retaining image payload
  ---
  duration_ms: 0.135541
  type: 'test'
  ...
# Subtest: first-content deadline stops applying after first content and still rejects silent streams
ok 623 - first-content deadline stops applying after first content and still rejects silent streams
  ---
  duration_ms: 4.855583
  type: 'test'
  ...
# Subtest: current map, discussion, variant and assessment paths each record one model attempt
ok 624 - current map, discussion, variant and assessment paths each record one model attempt
  ---
  duration_ms: 0.86725
  type: 'test'
  ...
# [Nest] 95350  - 10/11/2026, 1:31:14 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# Subtest: monotonic checkpoints retain first content and accumulate saves without message body
ok 625 - monotonic checkpoints retain first content and accumulate saves without message body
  ---
  duration_ms: 0.687084
  type: 'test'
  ...
# Subtest: client metric validates timing and drops arbitrary content
ok 626 - client metric validates timing and drops arbitrary content
  ---
  duration_ms: 0.433459
  type: 'test'
  ...
# Subtest: owned question required; stalled metric insertion does not hold response
ok 627 - owned question required; stalled metric insertion does not hold response
  ---
  duration_ms: 0.237167
  type: 'test'
  ...
# Subtest: model stream completes even while metric insertion is stalled
ok 628 - model stream completes even while metric insertion is stalled
  ---
  duration_ms: 0.363541
  type: 'test'
  ...
# Subtest: photo recognition returns its validated card without waiting for model metrics
ok 629 - photo recognition returns its validated card without waiting for model metrics
  ---
  duration_ms: 0.598833
  type: 'test'
  ...
# Subtest: learning map iterator finishes without waiting for model metrics
ok 630 - learning map iterator finishes without waiting for model metrics
  ---
  duration_ms: 0.316209
  type: 'test'
  ...
# Subtest: recognition stream finishes without waiting for model metrics
ok 631 - recognition stream finishes without waiting for model metrics
  ---
  duration_ms: 0.358583
  type: 'test'
  ...
# Subtest: failed photo recognition propagates the original model error despite stalled metrics
ok 632 - failed photo recognition propagates the original model error despite stalled metrics
  ---
  duration_ms: 0.1585
  type: 'test'
  ...
# Subtest: rejected model metric insertion cannot replace a validated photo card
ok 633 - rejected model metric insertion cannot replace a validated photo card
  ---
  duration_ms: 2.55125
  type: 'test'
  ...
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"49baf5b9-22b9-4517-b11c-c997716bebff","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"49baf5b9-22b9-4517-b11c-c997716bebff","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"4a12e42d-c24a-4472-b583-ab97271344e1","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"4a12e42d-c24a-4472-b583-ab97271344e1","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"success"}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"5e9a4767-4e6f-4863-b2cc-73042261307f","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"5e9a4767-4e6f-4863-b2cc-73042261307f","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_first_content","operation":"learning_map","traceId":"1727804b-5dbb-4f5a-b98e-c85d60f3b4a0","attempt":1,"modelId":1,"modelCode":"fixture","elapsedMs":0}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95392  - 10/11/2026, 1:31:17 PM     LOG [StudentWrongQuestionAiAnalysisService] {"event":"wrong_question_ai_attempt","operation":"learning_map","traceId":"1727804b-5dbb-4f5a-b98e-c85d60f3b4a0","attempt":1,"modelId":1,"modelCode":"fixture","firstContentMs":0,"elapsedMs":0,"outcome":"invalid_response"}
# [Nest] 95392  - 10/11/2026, 1:31:17 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# Subtest: 没有学生过程的追问不猜具体错因，错误质疑要求重新核验而不迎合
ok 634 - 没有学生过程的追问不猜具体错因，错误质疑要求重新核验而不迎合
  ---
  duration_ms: 1.750292
  type: 'test'
  ...
# Subtest: 流式反思与JSON追问使用同一数学核验约束，不更改阶段或结束规则
ok 635 - 流式反思与JSON追问使用同一数学核验约束，不更改阶段或结束规则
  ---
  duration_ms: 0.509042
  type: 'test'
  ...
# Subtest: 地图字段结构必须完整，失败不降级为第一问
ok 636 - 地图字段结构必须完整，失败不降级为第一问
  ---
  duration_ms: 0.565167
  type: 'test'
  ...
# Subtest: 学生选择补绘时，几何学习地图生成并校验受限讲解图，不让模型返回 SVG
ok 637 - 学生选择补绘时，几何学习地图生成并校验受限讲解图，不让模型返回 SVG
  ---
  duration_ms: 0.682209
  type: 'test'
  ...
# Subtest: 非几何学习地图不额外请求讲解图
ok 638 - 非几何学习地图不额外请求讲解图
  ---
  duration_ms: 0.144792
  type: 'test'
  ...
# Subtest: 完整学习地图在生成中先推送可展示内容，完成后才确认完整结构
ok 639 - 完整学习地图在生成中先推送可展示内容，完成后才确认完整结构
  ---
  duration_ms: 0.60575
  type: 'test'
  ...
# Subtest: 变式必要图缺失或无效拒绝，有效图保留
ok 640 - 变式必要图缺失或无效拒绝，有效图保留
  ---
  duration_ms: 0.8555
  type: 'test'
  ...
# Subtest: 几何变式漏图时复用已验证的原题关系骨架
ok 641 - 几何变式漏图时复用已验证的原题关系骨架
  ---
  duration_ms: 0.230625
  type: 'test'
  ...
# Subtest: 几何变式提示提供完整的受限图形协议
ok 642 - 几何变式提示提供完整的受限图形协议
  ---
  duration_ms: 0.21775
  type: 'test'
  ...
# Subtest: 几何图不能把错误坐标标成中点或把不平行线标成平行
ok 643 - 几何图不能把错误坐标标成中点或把不平行线标成平行
  ---
  duration_ms: 0.509917
  type: 'test'
  ...
# Subtest: 排版等价直接通过，语义等价使用完整题目评估
ok 644 - 排版等价直接通过，语义等价使用完整题目评估
  ---
  duration_ms: 0.2755
  type: 'test'
  ...
# Subtest: 指数括号不能错误消除，不确定不能记学生错
ok 645 - 指数括号不能错误消除，不确定不能记学生错
  ---
  duration_ms: 0.160375
  type: 'test'
  ...
# Subtest: 多选乱序一致，选择题不调用模型
ok 646 - 多选乱序一致，选择题不调用模型
  ---
  duration_ms: 0.130708
  type: 'test'
  ...
# Subtest: 费曼使用已有原话，禁止重述三项
ok 647 - 费曼使用已有原话，禁止重述三项
  ---
  duration_ms: 0.1335
  type: 'test'
  ...
# Subtest: 显示修复双转义换行，不损坏LaTeX命令
ok 648 - 显示修复双转义换行，不损坏LaTeX命令
  ---
  duration_ms: 0.047167
  type: 'test'
  ...
# Subtest: 原题追问采用自由对话并保留上下文，学生原话不能进入系统指令
ok 649 - 原题追问采用自由对话并保留上下文，学生原话不能进入系统指令
  ---
  duration_ms: 0.146375
  type: 'test'
  ...
# Subtest: 原题高效引导不污染费曼阶段，地图仍一次完整呈现
ok 650 - 原题高效引导不污染费曼阶段，地图仍一次完整呈现
  ---
  duration_ms: 0.232958
  type: 'test'
  ...
# Subtest: 追问逐段返回正文，完整回复不要求JSON包装
ok 651 - 追问逐段返回正文，完整回复不要求JSON包装
  ---
  duration_ms: 0.278292
  type: 'test'
  ...
# Subtest: 错题聊天在学生明确要求画图时开放受控图示代码块
ok 652 - 错题聊天在学生明确要求画图时开放受控图示代码块
  ---
  duration_ms: 0.168458
  type: 'test'
  ...
# Subtest: 完整学习地图保留原预算，练习和自由追问使用较小输出预算
ok 653 - 完整学习地图保留原预算，练习和自由追问使用较小输出预算
  ---
  duration_ms: 0.33
  type: 'test'
  ...
# Subtest: 已结束但公式未闭合的追问仍不算完整回复
ok 654 - 已结束但公式未闭合的追问仍不算完整回复
  ---
  duration_ms: 0.185375
  type: 'test'
  ...
# Subtest: 简单讲解允许省略重复栏目，必要步骤与易错点仍必填
ok 655 - 简单讲解允许省略重复栏目，必要步骤与易错点仍必填
  ---
  duration_ms: 0.323917
  type: 'test'
  ...
# Subtest: 流式简单讲解不要求内层标题，但仍拒绝缺失或空白的必要章节
ok 656 - 流式简单讲解不要求内层标题，但仍拒绝缺失或空白的必要章节
  ---
  duration_ms: 0.447166
  type: 'test'
  ...
# Subtest: 原题转录协议要求完整题干，不能被学生步骤字段覆盖
ok 657 - 原题转录协议要求完整题干，不能被学生步骤字段覆盖
  ---
  duration_ms: 0.184833
  type: 'test'
  ...
# Subtest: 正文完成不等待统计数据库写入
ok 658 - 正文完成不等待统计数据库写入
  ---
  duration_ms: 0.234875
  type: 'test'
  ...
# Subtest: 确认、提问和作答都走正常模型对话，不返回固定话术
ok 659 - 确认、提问和作答都走正常模型对话，不返回固定话术
  ---
  duration_ms: 0.34975
  type: 'test'
  ...
# Subtest: 错题本对话在网关开启时复用学生 AI 教练的已映射模型，图片也走同一路由
ok 660 - 错题本对话在网关开启时复用学生 AI 教练的已映射模型，图片也走同一路由
  ---
  duration_ms: 0.29825
  type: 'test'
  ...
# Subtest: 地图保存后重读不重复调用，历史读取不触发AI，越权拒绝
ok 661 - 地图保存后重读不重复调用，历史读取不触发AI，越权拒绝
  ---
  duration_ms: 1.828083
  type: 'test'
  ...
# Subtest: 流式地图只在完整内容到达后保存
ok 662 - 流式地图只在完整内容到达后保存
  ---
  duration_ms: 0.576125
  type: 'test'
  ...
# Subtest: 学习地图不自动绘图，学生选择补绘时才追加经过校验的讲解图
ok 663 - 学习地图不自动绘图，学生选择补绘时才追加经过校验的讲解图
  ---
  duration_ms: 0.504167
  type: 'test'
  ...
# Subtest: 一道正确结束本轮，重放不重复提交，不写长期掌握
ok 664 - 一道正确结束本轮，重放不重复提交，不写长期掌握
  ---
  duration_ms: 1.872917
  type: 'test'
  ...
# Subtest: 答错保留反馈，再生成新题，错误历史不覆盖
ok 665 - 答错保留反馈，再生成新题，错误历史不覆盖
  ---
  duration_ms: 0.601291
  type: 'test'
  ...
# Subtest: 过期版本和非当前题拒绝提交
ok 666 - 过期版本和非当前题拒绝提交
  ---
  duration_ms: 0.34325
  type: 'test'
  ...
# Subtest: 地图和追问读取本人档案年级，只投影年级名称且不泄漏档案
ok 667 - 地图和追问读取本人档案年级，只投影年级名称且不泄漏档案
  ---
  duration_ms: 0.461625
  type: 'test'
  ...
# Subtest: wrong-question coordination advances only after facts bind the actual row
ok 668 - wrong-question coordination advances only after facts bind the actual row
  ---
  duration_ms: 2.1875
  type: 'test'
  ...
# Subtest: wrong-question coordination replays the same business input and rejects a different one
ok 669 - wrong-question coordination replays the same business input and rejects a different one
  ---
  duration_ms: 0.312542
  type: 'test'
  ...
# Subtest: wrong-question coordination rejects a forged pre-facts row ref and skipped phase
ok 670 - wrong-question coordination rejects a forged pre-facts row ref and skipped phase
  ---
  duration_ms: 0.08725
  type: 'test'
  ...
# Subtest: wrong-question coordination rejects un-fingerprinted answer and raw receipt fields
ok 671 - wrong-question coordination rejects un-fingerprinted answer and raw receipt fields
  ---
  duration_ms: 0.084292
  type: 'test'
  ...
# Subtest: canonical correction validates the source fence then delegates grading to LearningUnit
ok 672 - canonical correction validates the source fence then delegates grading to LearningUnit
  ---
  duration_ms: 1.47425
  type: 'test'
  ...
# Subtest: canonical correction rejects a retired history projection before invoking the sole LearningUnit writer
ok 673 - canonical correction rejects a retired history projection before invoking the sole LearningUnit writer
  ---
  duration_ms: 0.297625
  type: 'test'
  ...
# Subtest: Stage A refuses an uninitialized legacy wrong-question instead of inventing pending/count=1
ok 674 - Stage A refuses an uninitialized legacy wrong-question instead of inventing pending/count=1
  ---
  duration_ms: 0.556334
  type: 'test'
  ...
# Subtest: Related to \#78: lifecycle source fence follows the approved question and formal knowledge-point links
ok 675 - Related to \#78: lifecycle source fence follows the approved question and formal knowledge-point links
  ---
  duration_ms: 2.109167
  type: 'test'
  ...
# Subtest: a retired question remains readable from historical wrong-question state but cannot accept another correction
ok 676 - a retired question remains readable from historical wrong-question state but cannot accept another correction
  ---
  duration_ms: 0.200916
  type: 'test'
  ...
# Subtest: lifecycle receipt rejects a reused idempotency key when its source or state fence differs
ok 677 - lifecycle receipt rejects a reused idempotency key when its source or state fence differs
  ---
  duration_ms: 0.332875
  type: 'test'
  ...
# Subtest: the Prisma correction-book Adapter hides joins and derives canonical resolved status
ok 678 - the Prisma correction-book Adapter hides joins and derives canonical resolved status
  ---
  duration_ms: 1.873333
  type: 'test'
  ...
# Subtest: the Prisma correction-book summary keeps the legacy list precedence in one ranked started read
ok 679 - the Prisma correction-book summary keeps the legacy list precedence in one ranked started read
  ---
  duration_ms: 0.287292
  type: 'test'
  ...
# Subtest: the Prisma correction-book summary falls back to the newest pending row when nothing started
ok 680 - the Prisma correction-book summary falls back to the newest pending row when nothing started
  ---
  duration_ms: 0.128625
  type: 'test'
  ...
# Subtest: 手动 guide → explain 保存输入而不伪造 AI 通过或掌握
ok 681 - 手动 guide → explain 保存输入而不伪造 AI 通过或掌握
  ---
  duration_ms: 2.567292
  type: 'test'
  ...
# Subtest: 手动 explain → practice 保存输入而不伪造 AI 通过或掌握
ok 682 - 手动 explain → practice 保存输入而不伪造 AI 通过或掌握
  ---
  duration_ms: 0.438167
  type: 'test'
  ...
# Subtest: 无须先发送内容，相同请求重放不再次推进
ok 683 - 无须先发送内容，相同请求重放不再次推进
  ---
  duration_ms: 0.698
  type: 'test'
  ...
# Subtest: 后续阶段推进后重放旧请求返回当前状态，不回退或跳步
ok 684 - 后续阶段推进后重放旧请求返回当前状态，不回退或跳步
  ---
  duration_ms: 0.633083
  type: 'test'
  ...
# Subtest: 版本或阶段过期、跨学生和并发冲突不能覆盖进度
ok 685 - 版本或阶段过期、跨学生和并发冲突不能覆盖进度
  ---
  duration_ms: 0.588291
  type: 'test'
  ...
# Subtest: 不能手动从 practice 跳过五题或写完成反思
ok 686 - 不能手动从 practice 跳过五题或写完成反思
  ---
  duration_ms: 0.16925
  type: 'test'
  ...
# Subtest: 不能手动从 review 跳过五题或写完成反思
ok 687 - 不能手动从 review 跳过五题或写完成反思
  ---
  duration_ms: 0.072667
  type: 'test'
  ...
# Subtest: 格式错误与和聊天共用请求号不能写入
ok 688 - 格式错误与和聊天共用请求号不能写入
  ---
  duration_ms: 0.337708
  type: 'test'
  ...
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bc100ce3-2208-497c-bdef-6f27acf16373 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=bc100ce3-2208-497c-bdef-6f27acf16373 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=400
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a30062fe-a278-4328-846a-4ef35c2ce4d6 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a30062fe-a278-4328-846a-4ef35c2ce4d6 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=401
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=7a26f709-02df-45c9-869f-a135fe0ca8ce mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=7a26f709-02df-45c9-869f-a135fe0ca8ce mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=429
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=41d5c22f-4aa0-473e-acae-139538f6df42 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=41d5c22f-4aa0-473e-acae-139538f6df42 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=502
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a25070fd-984d-4af8-b8b6-b1ed5efb1430 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=a25070fd-984d-4af8-b8b6-b1ed5efb1430 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=200
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=dd590671-e7be-4fce-8360-b6dfa00ebc08 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=dd590671-e7be-4fce-8360-b6dfa00ebc08 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=1 status=200
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e0a9fcce-09ba-4633-892f-8dd65212920c mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=e0a9fcce-09ba-4633-892f-8dd65212920c mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=913f3d7a-f541-4e84-8be7-9ade30847680 mode=chat provider=ollama modelCode=test stage=request_sent elapsedMs=0
# [Nest] 95635  - 10/11/2026, 1:31:29 PM     LOG [LlmService] [LLM_PROVIDER_LATENCY] requestId=913f3d7a-f541-4e84-8be7-9ade30847680 mode=chat provider=ollama modelCode=test stage=response_headers elapsedMs=0 status=200
# [Nest] 95635  - 10/11/2026, 1:31:29 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# Subtest: single variant preserves safe failure category: HTTP 400 
ok 689 - single variant preserves safe failure category: HTTP 400 
  ---
  duration_ms: 3.740417
  type: 'test'
  ...
# Subtest: single variant preserves safe failure category: HTTP 401 
ok 690 - single variant preserves safe failure category: HTTP 401 
  ---
  duration_ms: 0.586208
  type: 'test'
  ...
# Subtest: single variant preserves safe failure category: HTTP 429 
ok 691 - single variant preserves safe failure category: HTTP 429 
  ---
  duration_ms: 0.645625
  type: 'test'
  ...
# Subtest: single variant preserves safe failure category: HTTP 502 
ok 692 - single variant preserves safe failure category: HTTP 502 
  ---
  duration_ms: 0.449833
  type: 'test'
  ...
# Subtest: single variant preserves safe failure category: HTTP 200 html
ok 693 - single variant preserves safe failure category: HTTP 200 html
  ---
  duration_ms: 1.202083
  type: 'test'
  ...
# Subtest: single variant preserves safe failure category: HTTP 200 sse
ok 694 - single variant preserves safe failure category: HTTP 200 sse
  ---
  duration_ms: 0.4485
  type: 'test'
  ...
# Subtest: single variant preserves safe failure category: HTTP 200 json
ok 695 - single variant preserves safe failure category: HTTP 200 json
  ---
  duration_ms: 0.268833
  type: 'test'
  ...
# Subtest: single variant preserves safe failure category: HTTP 200 empty
ok 696 - single variant preserves safe failure category: HTTP 200 empty
  ---
  duration_ms: 0.316833
  type: 'test'
  ...
# Subtest: unfinished title is visible before the rest of the JSON arrives
ok 697 - unfinished title is visible before the rest of the JSON arrives
  ---
  duration_ms: 0.791125
  type: 'test'
  ...
# Subtest: all chunk boundaries preserve JSON escapes and do not expose nested or unknown fields
ok 698 - all chunk boundaries preserve JSON escapes and do not expose nested or unknown fields
  ---
  duration_ms: 0.425166
  type: 'test'
  ...
# Subtest: split unicode escapes, surrogate pairs and fenced JSON stay display-safe
ok 699 - split unicode escapes, surrogate pairs and fenced JSON stay display-safe
  ---
  duration_ms: 0.166208
  type: 'test'
  ...
# Subtest: 核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL
ok 700 - 核对卡编辑、补齐、保存和失败恢复经过真实 PostgreSQL # SKIP
  ---
  duration_ms: 0.320833
  type: 'test'
  ...
# Subtest: the common learning Interface delegates legacy commands without rewriting request identity
ok 701 - the common learning Interface delegates legacy commands without rewriting request identity
  ---
  duration_ms: 2.310959
  type: 'test'
  ...
# Subtest: a resolved photo target rejects legacy conversation writes before touching its Adapter
ok 702 - a resolved photo target rejects legacy conversation writes before touching its Adapter
  ---
  duration_ms: 0.422208
  type: 'test'
  ...
# Subtest: PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认
ok 703 - PostgreSQL: 上传到辅导跨连接恢复原图、隔离权限、旧题补图、过期与并发确认 # SKIP
  ---
  duration_ms: 0.535916
  type: 'test'
  ...
# Subtest: 原图在普通识别清理临时文件后仍可恢复，且只允许题目本人读取
ok 704 - 原图在普通识别清理临时文件后仍可恢复，且只允许题目本人读取
  ---
  duration_ms: 12.494
  type: 'test'
  ...
# Subtest: 原图在流式识别清理临时文件后仍可恢复，且只允许题目本人读取
ok 705 - 原图在流式识别清理临时文件后仍可恢复，且只允许题目本人读取
  ---
  duration_ms: 2.202417
  type: 'test'
  ...
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 95929  - 10/11/2026, 1:31:44 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# Subtest: 阶段提问的非法 JSON 有一次格式修复机会，仍保留上下文
ok 706 - 阶段提问的非法 JSON 有一次格式修复机会，仍保留上下文
  ---
  duration_ms: 1.643083
  type: 'test'
  ...
# Subtest: 连续非法 JSON 有界失败，阶段对话不再误报重新上传错题卡
ok 707 - 连续非法 JSON 有界失败，阶段对话不再误报重新上传错题卡
  ---
  duration_ms: 0.48725
  type: 'test'
  ...
# Subtest: 合法 JSON 缺少 reply 不伪造回复
ok 708 - 合法 JSON 缺少 reply 不伪造回复
  ---
  duration_ms: 0.156542
  type: 'test'
  ...
# Subtest: 有效阶段回复不额外调用模型
ok 709 - 有效阶段回复不额外调用模型
  ---
  duration_ms: 0.338417
  type: 'test'
  ...
# Subtest: HTML 上游错误保持接口分类，不进行格式修复
ok 710 - HTML 上游错误保持接口分类，不进行格式修复
  ---
  duration_ms: 1.284541
  type: 'test'
  ...
# Subtest: 格式修复失败后停止，不再换模型叠加请求
ok 711 - 格式修复失败后停止，不再换模型叠加请求
  ---
  duration_ms: 3.632042
  type: 'test'
  ...
# Subtest: 真实阶段入口经过 JSON 解析：修复成功只保存一次
ok 712 - 真实阶段入口经过 JSON 解析：修复成功只保存一次
  ---
  duration_ms: 5.224042
  type: 'test'
  ...
# Subtest: 真实阶段入口经过 JSON 解析：修复失败不改变状态
ok 713 - 真实阶段入口经过 JSON 解析：修复失败不改变状态
  ---
  duration_ms: 1.747542
  type: 'test'
  ...
# Subtest: \#538: 上传错题五题训练的判分忽略 LaTeX 包裹与大小写，且不删小数点、不压上标
ok 714 - \#538: 上传错题五题训练的判分忽略 LaTeX 包裹与大小写，且不删小数点、不压上标
  ---
  duration_ms: 1.08
  type: 'test'
  ...
# Subtest: \#538: 上传错题五题训练将全角小数和半角小数判为同一答案
ok 715 - \#538: 上传错题五题训练将全角小数和半角小数判为同一答案
  ---
  duration_ms: 0.249167
  type: 'test'
  ...
# Subtest: wrongbook eval rejects transport, persistence and unsupported scoring evidence
ok 716 - wrongbook eval rejects transport, persistence and unsupported scoring evidence
  ---
  duration_ms: 202.605125
  type: 'test'
  ...
# [Nest] 96038  - 10/11/2026, 1:31:50 PM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: student edits private knowledge tags and refreshes without changing another owner of the same question
ok 717 - student edits private knowledge tags and refreshes without changing another owner of the same question
  ---
  duration_ms: 627.889333
  type: 'test'
  ...
1..717
# tests 717
# suites 0
# pass 700
# fail 0
# cancelled 0
# skipped 17
# todo 0
# duration_ms 143708.366709
