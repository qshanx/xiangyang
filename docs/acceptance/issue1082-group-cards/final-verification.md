# 最终本地验证：组合卡片

对应提交 `02f30fd4c10bcd5e9a13f23625210b6f46244a82`，树 `5a1c5ef1a2498bf14102a3f714900c9b1f85245b`。入口 `CAPTURE_SCREENSHOTS=/tmp/coach-group-cards-screenshots bash scripts/local-ci.sh`；报告 `.runtime/local-ci/20261029-005956-54752/`，退出码0，签发当前干净提交的本地CI证明。

自动范围为 backend / config / frontend，任务基线 `c62bf8cd2fc9dd8937c8a0061209729cf51e2009` 未被当作整体可信基线；仅证明所选部分，未运行项目全量、OCR或gateway组件。后端3237项：3117通过、0失败、120按独立环境条件跳过；独立补充数据库组38/38通过。前端1250项：771通过、0失败、479需浏览器/独立环境的项在此阶段跳过；本期实际浏览器另跑468/468、0跳过，实际owner数据库浏览器2/2、0跳过。后端/前端构建按入口复用相同有效输入的已有产物；测试阶段实际运行。

本期关键PG用例已执行（下方保留原始TAP），没有将其混入上述跳过项。只使用合成用户与受控模型，未连接生产或52382。原变量重名、快照变动及截图目录失败留在[首轮记录](README.md)与raw目录，不抹去历史。

## AC证据边界

- AC-01：自主工具协议及双问题组合呈现已由现有Runner/工具定义、受控页面和真实owner验证；本期真实供应商自然调用VC-01仍待授权，整体不得标为全部验收完成。
- AC-02：两个真实owner/隔离PG完整组、错误零部分写、回滚、并发/同键重放、异值冲突、长历史完整上下文及实际DTO/Controller/LearningUnit兼容通过。
- AC-03：两真实页面的草稿/收据刷新、未知结果回读、原消息恢复、替换隔离通过；存储失败返回及提示保留。实际owner断流/准备失败后接续仍复用同一消息，原始回执完整。
- AC-04：v1及部分已答旧卡不改写，v2客户端可提交v1，缺省/v1得到包含已存原答的安全文字；GET/SSE/重试投影按协商版本过滤。共享契约、HTTP入口及真实PG回归通过。
- AC-05：两入口五宽/双主题20张合成API卡片截图及4张真实owner/地图截图已保存；键盘、自由聊天、原题型、公式/图、返回/滚动及确定性ASR录音上传/回填/手动发送/取消与阶段草稿保护通过。未调用真实识别服务，不声称真实ASR或线上验收通过。

## CI入口原始阶段结果

```text
PASS repository-safety (9s)
PASS install-backend (0s)
PASS install-frontend (0s)
PASS install-services-pi-report (0s)
PASS pi-report (1s)
PASS prisma (2s)
PASS photo-study-migration (89s)
PASS backend (476s)
PASS test-center-postgres (5s)
PASS rag-tests (2s)
PASS rag-cases (0s)
PASS backend-build (1s)
PASS install-backend (0s)
PASS configuration (176s)
PASS configuration-archive (1s)
PASS configuration-postgres (5s)
PASS install-frontend (0s)
PASS frontend (343s)
PASS frontend-build (0s)
PASS browser (559s)
PASS core-learning-browser-postgres (56s)
```

## 共享契约、两个owner及DTO入口原始结果

```text
# Subtest: v2 group owner saves one complete receipt, replays order independent answers, and rejects all partial/extra/stale/conflicting writes
ok 168 - v2 group owner saves one complete receipt, replays order independent answers, and rejects all partial/extra/stale/conflicting writes
  ---
  duration_ms: 3.666458
  type: 'test'
  ...
# Subtest: v2 wrong conversation validates complete group before CAS, saves one logical turn and restores all original answers
ok 169 - v2 wrong conversation validates complete group before CAS, saves one logical turn and restores all original answers
  ---
  duration_ms: 5.710583
  type: 'test'
  ...
# (node:79294) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: v2 groups serialize one complete answer set while v1 requests keep single-block semantics
ok 201 - v2 groups serialize one complete answer set while v1 requests keep single-block semantics
  ---
  duration_ms: 13.183625
  type: 'test'
  ...
# Subtest: v2 group rejects incomplete, duplicated, foreign and stale answers without mutating the card
ok 202 - v2 group rejects incomplete, duplicated, foreign and stale answers without mutating the card
  ---
  duration_ms: 0.470042
  type: 'test'
  ...
# Subtest: saved v2 group is one complete receipt and legacy partial receipts remain unchanged
ok 203 - saved v2 group is one complete receipt and legacy partial receipts remain unchanged
  ---
  duration_ms: 10.364917
  type: 'test'
  ...
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=12 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=12 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=12 mode=stream stage=model_complete elapsedMs=2 chars=32 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=13 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=13 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=13 mode=stream stage=model_complete elapsedMs=1 chars=56 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=14 mode=stream stage=model_complete elapsedMs=0 chars=311 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=15 mode=stream stage=model_complete elapsedMs=1 chars=311 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=16 mode=stream stage=model_complete elapsedMs=1 chars=311 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 311 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=17 mode=stream stage=model_complete elapsedMs=0 chars=32 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=18 mode=stream stage=model_complete elapsedMs=1 chars=56 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=19 mode=stream stage=model_complete elapsedMs=0 chars=332 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=20 mode=stream stage=model_complete elapsedMs=0 chars=332 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=21 mode=stream stage=model_complete elapsedMs=1 chars=332 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 332 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=22 mode=stream stage=model_complete elapsedMs=0 chars=32 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 32 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=23 mode=stream stage=model_complete elapsedMs=1 chars=56 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 56 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=24 mode=stream stage=model_complete elapsedMs=0 chars=412 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=25 mode=stream stage=model_complete elapsedMs=0 chars=412 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=26 mode=stream stage=model_complete elapsedMs=0 chars=412 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [sendMessageStream] 完成: 412 字符
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=27 messageCount=3 totalChars=658
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=28 messageCount=3 totalChars=658
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=29 messageCount=3 totalChars=658
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=30 messageCount=3 totalChars=658
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=31 messageCount=3 totalChars=658
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=32 messageCount=3 totalChars=772
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=33 messageCount=3 totalChars=772
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=34 messageCount=3 totalChars=772
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=35 messageCount=3 totalChars=772
# [Nest] 79303  - 10/29/2026, 1:02:10 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=36 messageCount=3 totalChars=772
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=37 messageCount=3 totalChars=861
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=38 messageCount=3 totalChars=860
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=39 messageCount=3 totalChars=861
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=40 messageCount=3 totalChars=861
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=41 messageCount=3 totalChars=861
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=45 messageCount=4 totalChars=1115
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=45 messageCount=4 totalChars=1115
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=46 messageCount=4 totalChars=1122
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=46 messageCount=4 totalChars=1122
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=4 totalChars=977
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=47 messageCount=4 totalChars=977
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=0 totalChars=0
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=2 totalChars=1505
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=4 totalChars=1517
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=6 totalChars=1529
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=8 totalChars=1541
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=10 totalChars=1553
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=12 totalChars=1565
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=12 totalChars=72
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=12 totalChars=72
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=12 totalChars=72
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=13 totalChars=14015
# [Nest] 79303  - 10/29/2026, 1:02:11 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=50 messageCount=13 totalChars=14015
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=51 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=51 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=51 mode=stream stage=model_complete elapsedMs=6 chars=7 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=0 totalChars=0
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=2 totalChars=1505
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=4 totalChars=1519
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=6 totalChars=1533
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=8 totalChars=1547
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=10 totalChars=1561
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=1575
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=84
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=84
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=12 totalChars=84
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=52 messageCount=13 totalChars=15784
# [Nest] 79303  - 10/29/2026, 1:02:12 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=0 totalChars=0
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=2 totalChars=746
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=2 totalChars=746
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=2 totalChars=746
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=2 totalChars=746
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=2 totalChars=746
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=2 totalChars=746
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [CONTEXT_HISTORY] sessionId=58 messageCount=2 totalChars=746
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=59 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=59 mode=stream stage=first_content elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=59 mode=stream stage=model_complete elapsedMs=6 chars=12 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:13 AM     LOG [StudentService] [sendMessageStream] 完成: 12 字符
# [Nest] 79303  - 10/29/2026, 1:02:24 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=4 mode=stream stage=model_request_started elapsedMs=0 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:24 AM     LOG [LlmService] [RAG_CONTEXT_DEBUG] chunks=0 chars=0 sourceFiles=[]
# [Nest] 79303  - 10/29/2026, 1:02:24 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=4 mode=stream stage=first_content elapsedMs=1 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:24 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=4 mode=stream stage=model_complete elapsedMs=2 chars=7 route=gateway
# [Nest] 79303  - 10/29/2026, 1:02:24 AM     LOG [StudentService] [sendMessageStream] 完成: 7 字符
# Subtest: Agent owners: real PostgreSQL receipts, Controller compatibility, recovery, replacement, capability revoke, replay and cancellation
ok 204 - Agent owners: real PostgreSQL receipts, Controller compatibility, recovery, replacement, capability revoke, replay and cancellation
  ---
  duration_ms: 14066.71125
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
# [Nest] 79303  - 10/29/2026, 1:02:24 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters
# Subtest: group UI HTTP ingress validates the actual DTO and preserves v2 through Controller, LearningUnit and legacy adapter
ok 1224 - group UI HTTP ingress validates the actual DTO and preserves v2 through Controller, LearningUnit and legacy adapter
  ---
  duration_ms: 3.043792
  type: 'test'
  ...
```

## 前端组草稿及原话保护原始结果

```text
# Subtest: v2 keeps two independent answers and one stable request in an isolated group draft
ok 145 - v2 keeps two independent answers and one stable request in an isolated group draft
  ---
  duration_ms: 0.465125
  type: 'test'
  ...
# Subtest: group drafts fail closed on corrupt storage and report unavailable writes
ok 146 - group drafts fail closed on corrupt storage and report unavailable writes
  ---
  duration_ms: 0.078
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
```

## 组合、公式及语音浏览器原始结果

```text
# Subtest: AI 教练无语音提示保留草稿并可重录 320
ok 46 - AI 教练无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1620.699
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 390
ok 47 - AI 教练无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1513.682208
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 430
ok 48 - AI 教练无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1531.331
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1024
ok 49 - AI 教练无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1683.500917
  type: 'test'
  ...
# Subtest: AI 教练无语音提示保留草稿并可重录 1440
ok 50 - AI 教练无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1651.665167
  type: 'test'
  ...
# Subtest: AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 51 - AI 教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3921.833292
  type: 'test'
  ...
# Subtest: 录音光晕 320x844px 保留松手转写与减少动态效果
ok 52 - 录音光晕 320x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1609.181583
  type: 'test'
  ...
# Subtest: 录音光晕 390x844px 保留松手转写与减少动态效果
ok 53 - 录音光晕 390x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1521.424167
  type: 'test'
  ...
# Subtest: 录音光晕 767x844px 保留松手转写与减少动态效果
ok 54 - 录音光晕 767x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1624.344583
  type: 'test'
  ...
# Subtest: 录音光晕 768x844px 保留松手转写与减少动态效果
ok 55 - 录音光晕 768x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1349.313833
  type: 'test'
  ...
# Subtest: 录音光晕 769x844px 保留松手转写与减少动态效果
ok 56 - 录音光晕 769x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1151.195625
  type: 'test'
  ...
# Subtest: 录音光晕 1440x844px 保留松手转写与减少动态效果
ok 57 - 录音光晕 1440x844px 保留松手转写与减少动态效果
  ---
  duration_ms: 1175.966875
  type: 'test'
  ...
# Subtest: 录音光晕 768x390px 保留松手转写与减少动态效果
ok 58 - 录音光晕 768x390px 保留松手转写与减少动态效果
  ---
  duration_ms: 1418.9825
  type: 'test'
  ...
# Subtest: AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
ok 59 - AI 教练公式排版 ordinary：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1766.732417
  type: 'test'
  ...
# Subtest: AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
ok 60 - AI 教练公式排版 wrong：独立公式、结论框和窄屏滚动
  ---
  duration_ms: 1738.495417
  type: 'test'
  ...
# Subtest: Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
ok 64 - Agent UI renders both real routes in five widths and preserves scoped drafts and ordinary chat
  ---
  duration_ms: 15253.487625
  type: 'test'
  ...
# Subtest: Cross-message replacement disables the old draft and keeps the new card submission independent
ok 65 - Cross-message replacement disables the old draft and keeps the new card submission independent
  ---
  duration_ms: 2754.7525
  type: 'test'
  ...
# Subtest: Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
ok 66 - Agent choice retries reuse identity, saved receipt wins, and free text never submits a card
  ---
  duration_ms: 3668.663833
  type: 'test'
  ...
# Subtest: v2 two independent questions use one form and request across five widths and both themes
ok 67 - v2 two independent questions use one form and request across five widths and both themes
  ---
  duration_ms: 19552.692958
  type: 'test'
  ...
# Subtest: group reply failure and unknown save result recover the same logical messages and request
ok 68 - group reply failure and unknown save result recover the same logical messages and request
  ---
  duration_ms: 2386.425333
  type: 'test'
  ...
# Subtest: unsaved group retry keeps its identity across refresh and replacement leaves groups isolated
ok 69 - unsaved group retry keeps its identity across refresh and replacement leaves groups isolated
  ---
  duration_ms: 1775.148292
  type: 'test'
  ...
# Subtest: 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
ok 212 - 拍题开放题语音仅回填讨论草稿，填入题卡后显式提交才获得完成资格
  ---
  duration_ms: 1375.461125
  type: 'test'
  ...
# Subtest: 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
ok 409 - 错题语音超限保留全文并禁止按钮和回车发送，缩短后恢复
  ---
  duration_ms: 1581.875375
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 320
ok 410 - 错题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 2078.324375
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 390
ok 411 - 错题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1596.753041
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 430
ok 412 - 错题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1819.976417
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1024
ok 413 - 错题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1700.791333
  type: 'test'
  ...
# Subtest: 错题辅导无语音提示保留草稿并可重录 1440
ok 414 - 错题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1786.488375
  type: 'test'
  ...
# Subtest: 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
ok 415 - 错题教练按住空格录音，松开经真实 multipart 上传回填草稿
  ---
  duration_ms: 3929.375792
  type: 'test'
  ...
# Subtest: 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
ok 416 - 错题辅导语音连接失败可重试，草稿保留并恢复录音与手动发送
  ---
  duration_ms: 1450.130167
  type: 'test'
  ...
# Subtest: 错题教练横屏手机触摸录音贴合输入区并回填草稿
ok 417 - 错题教练横屏手机触摸录音贴合输入区并回填草稿
  ---
  duration_ms: 1372.464958
  type: 'test'
  ...
# Subtest: 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
ok 438 - 防回归：错题与拍题辅导只保留输入框语音入口，不得重加按住说话按钮
  ---
  duration_ms: 1390.240625
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 320
ok 439 - 拍题辅导无语音提示保留草稿并可重录 320
  ---
  duration_ms: 1596.625167
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 390
ok 440 - 拍题辅导无语音提示保留草稿并可重录 390
  ---
  duration_ms: 1558.533
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 430
ok 441 - 拍题辅导无语音提示保留草稿并可重录 430
  ---
  duration_ms: 1508.971792
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1024
ok 442 - 拍题辅导无语音提示保留草稿并可重录 1024
  ---
  duration_ms: 1679.413666
  type: 'test'
  ...
# Subtest: 拍题辅导无语音提示保留草稿并可重录 1440
ok 443 - 拍题辅导无语音提示保留草稿并可重录 1440
  ---
  duration_ms: 1808.994125
  type: 'test'
  ...
# Subtest: 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
ok 444 - 拍题四步复用语音模块，连续空格录音回填草稿并仅手动发送
  ---
  duration_ms: 3984.17725
  type: 'test'
  ...
# Subtest: 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
ok 445 - 拍题输入框在双主题手机、电脑和横屏均可录音回填且不自动发送
  ---
  duration_ms: 6704.815584
  type: 'test'
  ...
# Subtest: 拍题空格录音结束后转写期间失焦仍保留回填
ok 446 - 拍题空格录音结束后转写期间失焦仍保留回填
  ---
  duration_ms: 1176.969833
  type: 'test'
  ...
# Subtest: 拍题手机输入框取消、切阶段和离页均不上传旧录音
ok 447 - 拍题手机输入框取消、切阶段和离页均不上传旧录音
  ---
  duration_ms: 2217.285291
  type: 'test'
  ...
# Subtest: 拍题输入框语音在加载、不可用、忙和历史状态不误录音
ok 448 - 拍题输入框语音在加载、不可用、忙和历史状态不误录音
  ---
  duration_ms: 8588.519917
  type: 'test'
  ...
# Subtest: 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
ok 449 - 拍题四步长按回填，录音中切换阶段取消并保留原阶段草稿
  ---
  duration_ms: 1966.202125
  type: 'test'
  ...
# Subtest: 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
ok 450 - 拍题语音超过4000字保留全文、阻止发送，缩短后恢复
  ---
  duration_ms: 1238.803542
  type: 'test'
  ...
# Subtest: 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
ok 452 - 拍题语音连接失败可直接重试恢复，原文字草稿不丢失
  ---
  duration_ms: 694.687916
  type: 'test'
  ...
```

## 实际Controller / owner / PG浏览器原始结果

```text
TAP version 13
# Subtest: Agent actual pages persist choices through real controllers and PostgreSQL in both entries
ok 1 - Agent actual pages persist choices through real controllers and PostgreSQL in both entries
  ---
  duration_ms: 8446.098458
  type: 'test'
  ...
# Agent real owner browser: ordinary
# Agent real owner browser: wrong
# verified: real PG guide Agent map keeps one composer step entry at 390/1440, focus and navigation, original card/drafts after return and reload, no reading commands, and one saved original receipt
# Subtest: real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
ok 2 - real HTTP + PostgreSQL: image-backed streamed guide, retry, practice and reload
  ---
  duration_ms: 4587.649542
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
# duration_ms 13234.762959
```

## 浏览器整组计数

```json
{
  "browser": {
    "name": "browser",
    "status": 0,
    "signal": null,
    "tests": 468,
    "passed": 468,
    "failed": 0,
    "skipped": 0,
    "cancelled": 0,
    "todo": 0,
    "success": true
  },
  "ownerBrowser": {
    "name": "browser-postgres",
    "status": 0,
    "signal": null,
    "tests": 2,
    "passed": 2,
    "failed": 0,
    "skipped": 0,
    "cancelled": 0,
    "todo": 0,
    "success": true
  }
}
```
