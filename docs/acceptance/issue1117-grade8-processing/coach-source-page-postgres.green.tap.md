# AC-20 修复后隔离 PostgreSQL 原始 TAP

- 实现提交：`1620b89758cdb9b6f6bc695742abdf528669c18e`
- 命令：`bash .runtime/grade8-vector/run-coach-figure-chain-pg.sh`
- 范围：实际 StudentService → SourceCitationService → owner → Runner；首轮 system context 和工具 message 分别断言 PDF 物理页，同时保留恢复、权限撤销、私有上下文及公开来源保护。

```text
TAP version 13
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=9 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=9 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=9 mode=stream stage=model_complete elapsedMs=0 chars=32 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=10 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=10 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=10 mode=stream stage=model_complete elapsedMs=1 chars=56 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=11 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=11 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=11 mode=stream stage=model_complete elapsedMs=0 chars=311 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=12 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=12 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=12 mode=stream stage=model_complete elapsedMs=0 chars=311 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:00 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=13 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=13 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=13 mode=stream stage=model_complete elapsedMs=1 chars=311 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_complete elapsedMs=5 chars=32 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_complete elapsedMs=7 chars=56 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_complete elapsedMs=2 chars=332 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_complete elapsedMs=2 chars=332 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_complete elapsedMs=0 chars=32 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_complete elapsedMs=0 chars=56 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_complete elapsedMs=1 chars=412 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_complete elapsedMs=1 chars=412 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_complete elapsedMs=1 chars=412 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=24 messageCount=3 totalChars=657
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=25 messageCount=3 totalChars=657
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=26 messageCount=3 totalChars=658
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=27 messageCount=3 totalChars=658
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=28 messageCount=3 totalChars=658
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=29 messageCount=3 totalChars=772
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=30 messageCount=3 totalChars=772
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=31 messageCount=3 totalChars=772
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=32 messageCount=3 totalChars=772
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=33 messageCount=3 totalChars=772
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=34 messageCount=3 totalChars=861
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=35 messageCount=3 totalChars=860
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=36 messageCount=3 totalChars=861
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=37 messageCount=3 totalChars=861
# [Nest] 61746  - 10/27/2026, 5:18:01 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=38 messageCount=3 totalChars=861
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=42 messageCount=4 totalChars=1115
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=42 messageCount=4 totalChars=1115
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=43 messageCount=4 totalChars=1122
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=43 messageCount=4 totalChars=1122
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=44 messageCount=4 totalChars=977
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=44 messageCount=4 totalChars=977
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=0 totalChars=0
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=2 totalChars=1505
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=4 totalChars=1517
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=6 totalChars=1529
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=8 totalChars=1541
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=10 totalChars=1553
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=12 totalChars=1565
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=12 totalChars=72
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=12 totalChars=72
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=12 totalChars=72
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=13 totalChars=14015
# [Nest] 61746  - 10/27/2026, 5:18:02 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=13 totalChars=14015
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=48 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=48 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=48 mode=stream stage=model_complete elapsedMs=2 chars=7 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=0 totalChars=0
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=2 totalChars=1505
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=4 totalChars=1519
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=6 totalChars=1533
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=8 totalChars=1547
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=10 totalChars=1561
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=12 totalChars=1575
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=12 totalChars=84
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=12 totalChars=84
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=12 totalChars=84
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=49 messageCount=13 totalChars=15784
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=0 totalChars=0
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=2 totalChars=746
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=2 totalChars=746
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=2 totalChars=746
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=2 totalChars=746
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=2 totalChars=746
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=2 totalChars=746
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=55 messageCount=2 totalChars=746
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=56 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=56 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=56 mode=stream stage=model_complete elapsedMs=2 chars=12 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:03 AM     LOG [StudentService] [sendMessageStream] 完成: 12 字符
# [Nest] 61746  - 10/27/2026, 5:18:12 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:12 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 61746  - 10/27/2026, 5:18:12 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:12 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=model_complete elapsedMs=2 chars=7 route=gateway
# [Nest] 61746  - 10/27/2026, 5:18:12 AM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
# Subtest: Agent owners: real PostgreSQL receipts, Controller compatibility, recovery, replacement, capability revoke, replay and cancellation
ok 1 - Agent owners: real PostgreSQL receipts, Controller compatibility, recovery, replacement, capability revoke, replay and cancellation
  ---
  duration_ms: 11733.158292
  type: 'test'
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
# [Nest] 61746  - 10/27/2026, 5:18:12 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: A0 model owner atomically verifies independent primary/backup and rejects concurrent config edits
ok 2 - A0 model owner atomically verifies independent primary/backup and rejects concurrent config edits
  ---
  duration_ms: 79.859458
  type: 'test'
  ...
# A0 verified: independent main/backup failures, atomic pair persistence, provenance, backup revoke/reprobe and concurrent config/relationship invalidation in isolated PG
1..2
# tests 2
# suites 0
# pass 2
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 15240.0195
```
