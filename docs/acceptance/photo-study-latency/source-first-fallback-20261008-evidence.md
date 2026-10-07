# 非 Flash fallback 空解析修复：2026-10-08 原始证据

关联 #1038；对应正式 Spec AC-21、AC-24。第二次独立审查原判保留于 [审查记录](source-first-independent-review-20261007.md)：审查版本 `f623bac63f3266dd5a81096d016b441459a7b242` / tree `f609318a19bfd664d4376b57bc6f9ba49dc2bd85` 的 Standards pass、Spec P1 fail。本文件追加修复证据，不改写该历史判定。

## 阶段 1：source 回落补全（已执行）

2026-10-08 00:26～00:27 的定向执行发生在上述提交后的**未提交工作树**。source 红测在原实现上真实失败；随后加入下述一条条件，source 绿测与真实 PG 专项通过。此处不将之后的 edited 第二条件或最终正式 CI 当作已在这些历史时间点验证；edited 的独立实际结果见下方阶段 2；最终正式 CI 待执行后追加。

| 原始记录 | tests / pass / fail / skip | 事实 |
|---|---|---|
| ai-red.log | 1 / 0 / 1 / 0 | 新增 crop 非 Flash 空 analysis 断言真实失败：requiresReference 为 false |
| ai-green.log | 7 / 7 / 0 / 0 | source 服务完整文件回归，包含 crop/page 两入口及原 GLM prompt 保持 |
| postgres-focused.log | 11 / 11 / 0 / 0 | 1 个父测试 + 10 个子测试；含非 Flash crop/page 持久参考、等待后学习与收录闭环 |

首次测试命令曾因路径错误没有匹配新增测试，实际执行 0 条；只有工具输出、无独立原日志。该尝试不计入上述任何通过或业务失败分母，不伪造归档，也不以它作为红测。表中 ai-red.log 是之后正确执行新增测试产生的真实断言失败。

### 最小改动及保证

source 统一出口 `photoStudySource()` 在现有模型分支判断之外，再要求答案与解析齐全：

```ts
requiresReference ||= !card.correctAnswer.trim() || !card.analysis.trim()
```

识题模型返回空答案/解析时，沿既有 source_ready → 持久参考任务处理；原始源题与模型身份进入原参考服务，等待成功后仍由现有学习/收录完整性检查决定能否保存。原 GLM 识题 prompt 不改，不能通过降低完整性门槛把空解析伪装成 ready。

此次归档时该生产文件相对 `f623bac63f3266dd5a81096d016b441459a7b242` 的完整最小 diff 如下；它描述 source 阶段，不代表后续 edited 修复的最终 diff：

```diff
diff --git a/backend/src/student/student-wrong-question-ai-analysis.service.ts b/backend/src/student/student-wrong-question-ai-analysis.service.ts
index 2cdd8878..d65dd6a0 100644
--- a/backend/src/student/student-wrong-question-ai-analysis.service.ts
+++ b/backend/src/student/student-wrong-question-ai-analysis.service.ts
@@ -206,0 +207 @@ export class StudentWrongQuestionAiAnalysisService {
+    requiresReference ||= !card.correctAnswer.trim() || !card.analysis.trim()
```

### 已验证的实际边界

- AI source 用例使用正式 `StudentWrongQuestionAiAnalysisService` 配合确定性请求响应；断言识题继续使用原“analysis 固定为空字符串”提示词，一次识题后返回需参考的 source，再以同一 GLM 模型身份提交源题题干/题型/选项/图形，获取非空答案与解析。
- PG 专项通过真实隔离 PostgreSQL、正式拍题/参考/收录服务验证：参考完成前无学习会话；完成后可建立学习与收录；`WrongQuestion.uploadCoachCard.analysis` 与参考一致，同任务未重复求解。PG 的模型 HTTP 响应受控，不是实际 GLM 供应商推理验收。
- 测试入口：`backend/test/photo-source-reference-ai.spec.ts`；PG 聚焦脚本 `.runtime/source-first-fallback-evidence/postgres-focused.sh` 最终执行 `node --test --require ts-node/register test/photo-source-first.postgres.integration.spec.ts`，使用本机临时隔离数据库。
- 本阶段未重跑前端浏览器或真实模型矩阵；历史前端与真实 DeepSeek 模型证据保持原版本、分母和限制，不称作本次非 Flash 真实模型验证。此阶段执行时尚未完成 edited 同步回落验证；其后结果见阶段 2。最终默认 CI 仍待实际完成后追加。

## 原件与可逆编码

以下三份原始 UTF-8 日志均以 JSON 行数组全文保存（splitlines(keepends=True)），拼接数组元素再 UTF-8 编码可逐字节恢复原件，包括行尾空格、空行与末尾换行。未删除失败、warning、notice 或过程行；没有内容脱敏。日志敏感模式检查未发现实际凭证或学生信息，全部业务输入/身份为测试合成数据。SHA-256 按原始文件全部字节计算。

| 原始路径 | 字节数 | 原始 mtime（Asia/Shanghai） | 原始 SHA-256 |
|---|---:|---|---|
| `.runtime/source-first-fallback-evidence/ai-red.log` | 1298 | `2026-10-08T00:26:35.871059+08:00` | `6e0df5efa96282af045069fe43545cc64b0acf0669b3e29b0e64ba3478d92cf9` |
| `.runtime/source-first-fallback-evidence/ai-green.log` | 8305 | `2026-10-08T00:27:29.970118+08:00` | `d11acfaefc1ac7b7b6367f5dcf9fcc36c900666a891446fd528acd08b8076bcf` |
| `.runtime/source-first-fallback-evidence/postgres-focused.log` | 15593 | `2026-10-08T00:27:58.991732+08:00` | `70a8fce570a51cd52b9a557608d7ca0416260d9554221d70fed72a3dbcab97f4` |

仅凭 Git 快照可复算：

```python
from pathlib import Path
import hashlib, json, re
text = Path('docs/acceptance/photo-study-latency/source-first-fallback-20261008-evidence.md').read_bytes().decode('utf-8')
pattern = r'<!-- BEGIN FALLBACK JSON LINES (.*?) -->\n````json\n(.*?)\n````\n<!-- END FALLBACK JSON LINES \1 -->'
items = re.findall(pattern, text, re.S)
assert len(items) == 7
for path, body in items:
    raw = ''.join(json.loads(body)).encode('utf-8')
    expected = re.search(r'\| `' + re.escape(path) + r'` \| (\d+) \| `[^`]+` \| `([0-9a-f]{64})`', text)
    assert expected and len(raw) == int(expected[1])
    assert hashlib.sha256(raw).hexdigest() == expected[2]
    print(path, len(raw), expected[2], 'PASS')
```

## 阶段 1 原始日志全文

<details>
<summary>.runtime/source-first-fallback-evidence/ai-red.log</summary>

<!-- BEGIN FALLBACK JSON LINES .runtime/source-first-fallback-evidence/ai-red.log -->
````json
[
  "TAP version 13\n",
  "# [Nest] 96263  - 10/08/2026, 12:26:35 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"7633f732-0583-497e-8abf-83ee7f3869bd\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths\n",
  "not ok 1 - non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths\n",
  "  ---\n",
  "  duration_ms: 6.319917\n",
  "  type: 'test'\n",
  "  location: '/private/tmp/xiangyang-source-first-pr/backend/test/photo-source-reference-ai.spec.ts:88:22'\n",
  "  failureType: 'testCodeFailure'\n",
  "  error: |-\n",
  "    crop: empty analysis must not become a ready card\n",
  "    \n",
  "    false !== true\n",
  "    \n",
  "  code: 'ERR_ASSERTION'\n",
  "  name: 'AssertionError'\n",
  "  expected: true\n",
  "  actual: false\n",
  "  operator: 'strictEqual'\n",
  "  stack: |-\n",
  "    TestContext.<anonymous> (/private/tmp/xiangyang-source-first-pr/backend/test/photo-source-reference-ai.spec.ts:106:12)\n",
  "    async Test.run (node:internal/test_runner/test:1054:7)\n",
  "    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)\n",
  "  ...\n",
  "1..1\n",
  "# tests 1\n",
  "# suites 0\n",
  "# pass 0\n",
  "# fail 1\n",
  "# cancelled 0\n",
  "# skipped 0\n",
  "# todo 0\n",
  "# duration_ms 2911.841458\n"
]
````
<!-- END FALLBACK JSON LINES .runtime/source-first-fallback-evidence/ai-red.log -->

</details>

<details>
<summary>.runtime/source-first-fallback-evidence/ai-green.log</summary>

<!-- BEGIN FALLBACK JSON LINES .runtime/source-first-fallback-evidence/ai-green.log -->
````json
[
  "TAP version 13\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"ae369828-438d-4c6a-b851-95b8ee9d605a\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"8d91c1a0-a2b9-4553-8c83-a95a6b1055c1\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: source returns after one call and persists raw cases separately from rendered cases\n",
  "ok 1 - source returns after one call and persists raw cases separately from rendered cases\n",
  "  ---\n",
  "  duration_ms: 2.822917\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"c2352f72-a227-4eac-978c-2837d64e6679\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"7c176cd5-37e3-4ff6-835c-69ced0290c79\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"afcdc4a0-a72a-45f5-b314-dcbd55312ed4\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"5bf666f9-f220-4882-9b5a-4a34152faaba\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"96e77e5b-7d88-4d4f-8ad3-e174a336be9d\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"ab2ec997-bf7f-459c-8639-39f43a8e4220\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"0b5c8eb0-1d34-4cb3-b432-ab97f5f61b00\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"b3bc95e0-8e6d-468d-841d-24555d4f72cf\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"70618405-0495-4f36-b46f-78f83755f995\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"28200976-878c-46f8-ac70-648a2bccafc5\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"e86e87d3-da8d-4805-a2d4-7f19ed195684\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"0615a07f-9e2d-4346-8fda-4a7c5421aba8\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"8b509b8c-48b6-42c9-81a3-fc2bcda49aec\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"ce0616d8-c960-437d-a892-70ab47121f75\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"e842d210-61db-4144-a72d-2103beb6d3f6\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"eabbce33-ed09-4385-bf20-1d5a7d1c0a7b\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"7cc249cd-367e-4733-baa3-b214f7f25e12\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"f7ea6923-1892-432e-a463-0eb53b3ed257\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: whole-page single returns source without reference; regions do not create source\n",
  "ok 2 - whole-page single returns source without reference; regions do not create source\n",
  "  ---\n",
  "  duration_ms: 8.541167\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: model version, endpoint, activity and model identity changes fail before dispatch\n",
  "ok 3 - model version, endpoint, activity and model identity changes fail before dispatch\n",
  "  ---\n",
  "  duration_ms: 1.036625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: source evidence and strict independent protocol retain separate failure meanings\n",
  "ok 4 - source evidence and strict independent protocol retain separate failure meanings\n",
  "  ---\n",
  "  duration_ms: 0.943834\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: absence of Flash preserves single-call complete-card fallback\n",
  "ok 5 - absence of Flash preserves single-call complete-card fallback\n",
  "  ---\n",
  "  duration_ms: 0.235833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: missing cropped title cannot be disguised by the readable recovery placeholder\n",
  "ok 6 - missing cropped title cannot be disguised by the readable recovery placeholder\n",
  "  ---\n",
  "  duration_ms: 0.09675\n",
  "  type: 'test'\n",
  "  ...\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"3d031c9c-5221-4f0c-8cef-13d5b4db14cd\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"1e6bc0cf-71d1-4b4b-8c5a-1d7c7cce32de\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"9df43fce-84c0-42e1-afea-7d1786a65a51\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 97579  - 10/08/2026, 12:27:29 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"a78287cd-a855-4c53-9b00-c9a0ad6c23ec\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# Subtest: non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths\n",
  "ok 7 - non-Flash protocol with empty analysis creates source for the same durable reference on crop and page paths\n",
  "  ---\n",
  "  duration_ms: 1.569375\n",
  "  type: 'test'\n",
  "  ...\n",
  "1..7\n",
  "# tests 7\n",
  "# suites 0\n",
  "# pass 7\n",
  "# fail 0\n",
  "# cancelled 0\n",
  "# skipped 0\n",
  "# todo 0\n",
  "# duration_ms 3291.403875\n"
]
````
<!-- END FALLBACK JSON LINES .runtime/source-first-fallback-evidence/ai-green.log -->

</details>

<details>
<summary>.runtime/source-first-fallback-evidence/postgres-focused.log</summary>

<!-- BEGIN FALLBACK JSON LINES .runtime/source-first-fallback-evidence/postgres-focused.log -->
````json
[
  "psql:prisma/migrations/20261002220000_lesson_animation_progress/migration.sql:22: NOTICE:  identifier \"lesson_animation_progress_learner_id_lesson_id_catalog_version_key\" will be truncated to \"lesson_animation_progress_learner_id_lesson_id_catalog_version_\"\n",
  "TAP version 13\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:55 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:55 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"20a88134-2a5e-4c09-9f7e-24ea316eead7\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":2,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:55 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"208dfbcd-6fc3-4107-965c-d663cab06ad1\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":16,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:55 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"29009da6-9590-4210-8cf4-531538b93155\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:55 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"2fe3f2b9-46fb-4927-85dc-777944e50927\",\"attempt\":1,\"modelId\":1,\"elapsedMs\":6,\"outcome\":\"success\"}\n",
  "# Subtest: durable source-first services preserve PostgreSQL state, ownership and concurrent commands\n",
  "    # Subtest: non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection\n",
  "    ok 1 - non-Flash empty-analysis crop and page sources wait for one durable reference before teaching and collection\n",
  "      ---\n",
  "      duration_ms: 460.129292\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"3f174403-5011-4d2f-be49-fed20c36bec9\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"04987a08-81f7-45bb-9223-576bf6827f1b\",\"attempt\":1,\"modelId\":2,\"elapsedMs\":19,\"outcome\":\"success\"}\n",
  "    # Subtest: crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection\n",
  "    ok 2 - crop source commits before reference; early verification and repeated teaching reuse the same result through solve and collection\n",
  "      ---\n",
  "      duration_ms: 254.837792\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"07623d3b-6251-43f8-9dbc-821da869263d\",\"attempt\":1,\"modelId\":3,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"740f9cbb-38a9-4fdb-9f4f-6418772a4d4b\",\"attempt\":1,\"modelId\":3,\"elapsedMs\":2,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_page_intake\",\"traceId\":\"a27db1f6-3e53-4f18-a03e-ffaf82eff449\",\"attempt\":1,\"modelId\":3,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"58f8ef8b-a2ef-49bb-baae-1cd721c9b1ff\",\"attempt\":1,\"modelId\":3,\"elapsedMs\":13,\"outcome\":\"success\"}\n",
  "    # Subtest: full-page source supports pending solve and pending collection without duplicate provider calls\n",
  "    ok 3 - full-page source supports pending solve and pending collection without duplicate provider calls\n",
  "      ---\n",
  "      duration_ms: 314.217958\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"8137e8f6-c2a6-435c-9788-70be7aacc66c\",\"attempt\":1,\"modelId\":4,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"4f3ed096-ec53-4022-a381-c7c8798764f7\",\"attempt\":1,\"modelId\":4,\"elapsedMs\":52,\"outcome\":\"success\"}\n",
  "    # Subtest: subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions\n",
  "    ok 4 - subject and student-answer edits keep the task and diagram but invalidate earlier verification and teaching revisions\n",
  "      ---\n",
  "      duration_ms: 203.418833\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"bdd9539e-9936-417e-a1b3-5f5e88563b07\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"c3ee5e4a-8b5a-42be-8ef2-e6a286c74e3f\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":28,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:56 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"24e245d2-f136-4504-be76-72af8e0f6c3b\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"8338cc8a-41d8-486e-b595-aa08d9d87d11\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":25,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"00345c4d-5951-4dfb-a7c9-e8e7970ba623\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"e81d0601-17c6-4750-a32e-02d636a33e44\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":13,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"0a5090cf-aa32-41f6-bd4e-e43c5787b68a\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"5764842f-96e2-45a8-a9cf-c8345dc32342\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":16,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"c3687339-156f-40ec-956a-27ed0e96d40f\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"f06abb8c-437a-4513-ac67-8c4b2120d10a\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":30,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"e2758515-e3bb-4a96-bcf5-92d78c5d74cf\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"ff59e427-e820-47f8-bbe0-dc7c000ffd72\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":32,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"47602b39-8fb8-463f-820d-732706a69e7d\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":1,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"fb76902a-a3d9-41e0-afa5-88fe58e952fe\",\"attempt\":1,\"modelId\":5,\"elapsedMs\":19,\"outcome\":\"success\"}\n",
  "    # Subtest: title, option content/order, regions, split, merge and abandonment reject late reference commits\n",
  "    ok 5 - title, option content/order, regions, split, merge and abandonment reject late reference commits\n",
  "      ---\n",
  "      duration_ms: 742.78575\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"98c23561-a354-4892-87cf-c0079fa8b44e\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"9f61a3ff-5c90-4877-8386-7001bd162c60\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":5,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"13daa5fc-2216-4deb-a361-4dade3668da9\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"cc3b3885-b4cd-4857-acd8-797dfcd32421\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":8,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"13442796-1571-4056-be96-aae5e3ac069a\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:57 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"93eeb132-3977-42fc-9bfe-9004ea7089e4\",\"attempt\":1,\"modelId\":6,\"elapsedMs\":9,\"outcome\":\"success\"}\n",
  "    # Subtest: candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit\n",
  "    ok 6 - candidate and batch lock ordering lets abandonment cancel teaching or solve and lets teaching fence a competing edit\n",
  "      ---\n",
  "      duration_ms: 529.469\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"ffd61482-ccea-469d-b9bf-5b31cc144333\",\"attempt\":1,\"modelId\":7,\"elapsedMs\":8,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"f5c7bd12-8dde-425b-8698-d93d2e7379d5\",\"attempt\":1,\"modelId\":7,\"elapsedMs\":18,\"outcome\":\"success\"}\n",
  "    # Subtest: source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders\n",
  "    ok 7 - source committed after worker shutdown is recovered by one of two PostgreSQL lease contenders\n",
  "      ---\n",
  "      duration_ms: 267.543625\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"9b4308d0-9c3f-45a0-a0f7-4d48defc5677\",\"attempt\":1,\"modelId\":8,\"elapsedMs\":10,\"outcome\":\"success\"}\n",
  "    # Subtest: expired operation recovery cannot gain another 45 seconds or release a later budget token\n",
  "    ok 8 - expired operation recovery cannot gain another 45 seconds or release a later budget token\n",
  "      ---\n",
  "      duration_ms: 144.938584\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"1437b66a-6531-46a7-a54b-314b10406847\",\"attempt\":1,\"modelId\":9,\"elapsedMs\":6,\"outcome\":\"success\"}\n",
  "    # Subtest: foreign and stale commands reject before waking a durable task\n",
  "    ok 9 - foreign and stale commands reject before waking a durable task\n",
  "      ---\n",
  "      duration_ms: 189.152834\n",
  "      type: 'test'\n",
  "      ...\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [AdapterRegistry] AdapterRegistry initialized: 16 adapters\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"d26231c1-0c12-4568-986f-5aa83f2221ac\",\"attempt\":1,\"modelId\":10,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"efb2c317-e7fd-48e7-a4c5-e67bcd60daac\",\"attempt\":1,\"modelId\":10,\"elapsedMs\":21,\"outcome\":\"invalid_response\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"photo_question_recognize\",\"traceId\":\"9da0c6d0-0829-4a0f-bd0d-ff224b319097\",\"attempt\":1,\"modelId\":10,\"elapsedMs\":0,\"outcome\":\"success\"}\n",
  "# [Nest] 98470  - 10/08/2026, 12:27:58 AM     LOG [StudentWrongQuestionAiAnalysisService] {\"event\":\"wrong_question_ai_attempt\",\"operation\":\"recognition_review\",\"traceId\":\"2a5609d8-d619-4fb4-8a15-121d9da0fc66\",\"attempt\":1,\"modelId\":10,\"elapsedMs\":12,\"outcome\":\"invalid_response\"}\n",
  "    # Subtest: strict reference failures preserve complete source and block teaching and enrollment without fallback\n",
  "    ok 10 - strict reference failures preserve complete source and block teaching and enrollment without fallback\n",
  "      ---\n",
  "      duration_ms: 257.017375\n",
  "      type: 'test'\n",
  "      ...\n",
  "    1..10\n",
  "ok 1 - durable source-first services preserve PostgreSQL state, ownership and concurrent commands\n",
  "  ---\n",
  "  duration_ms: 3366.654041\n",
  "  type: 'test'\n",
  "  ...\n",
  "1..1\n",
  "# tests 11\n",
  "# suites 0\n",
  "# pass 11\n",
  "# fail 0\n",
  "# cancelled 0\n",
  "# skipped 0\n",
  "# todo 0\n",
  "# duration_ms 7154.270708\n"
]
````
<!-- END FALLBACK JSON LINES .runtime/source-first-fallback-evidence/postgres-focused.log -->

</details>

## 阶段 2：edited 同步回落（已执行）

由独立实施 Agent 在同一未提交工作树完成；两次 metadata 均记录 base HEAD `f623bac63f3266dd5a81096d016b441459a7b242`，并分别保存真实执行前后的生产文件哈希和同一测试文件哈希。命令均为在 backend 下执行 `node --test --require ts-node/register test/photo-source-first-contract.spec.ts`。这里不以共同 base HEAD 声称红绿实际运行了相同生产内容；两个 metadata 的 source 哈希明确区分修复前后。

| 原始记录 | tests / pass / fail / skip | 退出码 | 事实 |
|---|---|---:|---|
| edited-red.log | 5 / 4 / 1 / 0 | 1 | V2 已编辑题面的题干/选项与图一致，仅学科/作答有改动且识图 analysis 为空时，参考复核调用实际为 0，预期为 1 |
| edited-green.log | 5 / 5 / 0 / 0 | 0 | V2 该路径补齐解析；V1 编辑题面与 V1 教学原答案兼容保持；V2 空解析教学拒绝保持 |

### 第二个最小条件

同步编辑重核验的 `needsReferenceReview()` 增加 V2 解析完整性判断，并仅在 contractVersion >= 2 时启用。完整题面仍是前提；已完成编辑参考复核不会再重复触发；V1 不强制新增解析复核。source 持久任务条件与此同步分支共同覆盖两个入口，不改 GLM 原 prompt，也不降低学习/收录的答案、解析完整性门槛。

```diff
diff --git a/backend/src/student/photo-study/photo-recognition.service.ts b/backend/src/student/photo-study/photo-recognition.service.ts
index 43ae4ef4..284be29f 100644
--- a/backend/src/student/photo-study/photo-recognition.service.ts
+++ b/backend/src/student/photo-study/photo-recognition.service.ts
@@ -32 +32 @@ const normalizeAnswerStatus = (card: UploadedWrongQuestionCard): UploadedWrongQu
-const needsReferenceReview = (card: UploadedWrongQuestionCard): boolean => {
+const needsReferenceReview = (card: UploadedWrongQuestionCard, requireAnalysis = false): boolean => {
@@ -34 +34 @@ const needsReferenceReview = (card: UploadedWrongQuestionCard): boolean => {
-  return evidence?.complete === true && Array.isArray(evidence.missing) && !evidence.missing.length && !readable(card.correctAnswer) && completeQuestionWithoutReference(card)
+  return evidence?.complete === true && Array.isArray(evidence.missing) && !evidence.missing.length && (!readable(card.correctAnswer) || requireAnalysis && !readable(card.analysis)) && completeQuestionWithoutReference(card)
@@ -153 +153 @@ export class PhotoRecognitionService {
-      if (!reviewedAfterEdit && needsReferenceReview(card)) {
+      if (!reviewedAfterEdit && needsReferenceReview(card, claimed.contractVersion >= 2)) {
```

该用例实际运行 `PhotoRecognitionService` 的识图选择、编辑合并与完整性分支，并捕获持久化边界；AI 与事务边界为确定性夹具，未发起真实供应商模型调用、未新增真实 PG 运行。它验证 V2 参考复核一次、保留编辑后的学科与学生作答、规范多选答案 `A,C`、保存非空解析，并保留 source rawCard 的原空解析。阶段 1 的 PG 11/11 仍明确属于之前的 source 修复阶段，最终两条件一起运行的默认模块 CI 将独立追加。

### 阶段 2 原始元数据

原文继续使用可逆 JSON 行数组，4/4 恢复后与原始 SHA-256 相同；metadata 中列明的绿色生产/测试哈希与归档时工作树逐一一致。加上阶段 1 共 7 份原始记录，文内复算代码已实际执行全部 7 份。

| 原始路径 | 字节数 | 原始 mtime（Asia/Shanghai） | 原始 SHA-256 |
|---|---:|---|---|
| `.runtime/source-first-fallback-recovery/edited-red.log` | 1865 | `2026-10-08T00:32:14.410693+08:00` | `ed08d56c055f90d939b9ccbcacb14bce7be307b4df90d050692e065a4c80aa14` |
| `.runtime/source-first-fallback-recovery/edited-red-metadata.json` | 567 | `2026-10-08T00:32:14.410898+08:00` | `e218adc79faeb83e64ba9f03e3a1b534698564bd15267f6cb06943d9f5cf5440` |
| `.runtime/source-first-fallback-recovery/edited-green.log` | 1271 | `2026-10-08T00:33:06.675482+08:00` | `cd2d6454b823e63a6f0b62b81faaed8931853b2b8c01fa46e66af599e7cd382c` |
| `.runtime/source-first-fallback-recovery/edited-green-metadata.json` | 568 | `2026-10-08T00:33:06.675693+08:00` | `02bcb473949d2f44ac2938197c38b823c59111f5efb605c00315bc471cbb61e5` |

### 阶段 2 原始日志与 metadata 全文

<details>
<summary>.runtime/source-first-fallback-recovery/edited-red.log</summary>

<!-- BEGIN FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-red.log -->
````json
[
  "TAP version 13\n",
  "# Subtest: V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "ok 1 - V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "  ---\n",
  "  duration_ms: 5.526625\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 edited subject and student answer still require reference analysis when source facts match\n",
  "not ok 2 - V2 edited subject and student answer still require reference analysis when source facts match\n",
  "  ---\n",
  "  duration_ms: 3.510417\n",
  "  type: 'test'\n",
  "  location: '/private/tmp/xiangyang-source-first-pr/backend/test/photo-source-first-contract.spec.ts:83:22'\n",
  "  failureType: 'testCodeFailure'\n",
  "  error: |-\n",
  "    Expected values to be strictly equal:\n",
  "    \n",
  "    0 !== 1\n",
  "    \n",
  "  code: 'ERR_ASSERTION'\n",
  "  name: 'AssertionError'\n",
  "  expected: 1\n",
  "  actual: 0\n",
  "  operator: 'strictEqual'\n",
  "  stack: |-\n",
  "    TestContext.<anonymous> (/private/tmp/xiangyang-source-first-pr/backend/test/photo-source-first-contract.spec.ts:89:10)\n",
  "    async Test.run (node:internal/test_runner/test:1054:7)\n",
  "    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)\n",
  "  ...\n",
  "# Subtest: V1 edited subject and student answer retain answer-only recognition compatibility\n",
  "ok 3 - V1 edited subject and student answer retain answer-only recognition compatibility\n",
  "  ---\n",
  "  duration_ms: 1.809292\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "ok 4 - V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "  ---\n",
  "  duration_ms: 0.614208\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V1 teaching retains its existing answer-only card compatibility\n",
  "ok 5 - V1 teaching retains its existing answer-only card compatibility\n",
  "  ---\n",
  "  duration_ms: 0.416166\n",
  "  type: 'test'\n",
  "  ...\n",
  "1..5\n",
  "# tests 5\n",
  "# suites 0\n",
  "# pass 4\n",
  "# fail 1\n",
  "# cancelled 0\n",
  "# skipped 0\n",
  "# todo 0\n",
  "# duration_ms 2623.275042\n"
]
````
<!-- END FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-red.log -->

</details>

<details>
<summary>.runtime/source-first-fallback-recovery/edited-red-metadata.json</summary>

<!-- BEGIN FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-red-metadata.json -->
````json
[
  "{\n",
  "  \"command\": \"node --test --require ts-node/register test/photo-source-first-contract.spec.ts\",\n",
  "  \"head\": \"f623bac63f3266dd5a81096d016b441459a7b242\",\n",
  "  \"files\": {\n",
  "    \"backend/src/student/photo-study/photo-recognition.service.ts\": \"45796b1a851ad588d7f8d543acde5af22ec80b81384353e33a4771b812e48c9b\",\n",
  "    \"backend/test/photo-source-first-contract.spec.ts\": \"af213b53debee74f17c8c972ada5ad408978a7c45eea976642c6e1e49b48769f\"\n",
  "  },\n",
  "  \"note\": \"Before V2 empty-analysis edited-path production fix; source API fix may already be in shared working tree.\",\n",
  "  \"exitCode\": 1\n",
  "}\n"
]
````
<!-- END FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-red-metadata.json -->

</details>

<details>
<summary>.runtime/source-first-fallback-recovery/edited-green.log</summary>

<!-- BEGIN FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-green.log -->
````json
[
  "TAP version 13\n",
  "# Subtest: V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "ok 1 - V2 cropped recognition without Flash retains compact multiple-choice answer normalization\n",
  "  ---\n",
  "  duration_ms: 6.544042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 edited subject and student answer still require reference analysis when source facts match\n",
  "ok 2 - V2 edited subject and student answer still require reference analysis when source facts match\n",
  "  ---\n",
  "  duration_ms: 1.973042\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V1 edited subject and student answer retain answer-only recognition compatibility\n",
  "ok 3 - V1 edited subject and student answer retain answer-only recognition compatibility\n",
  "  ---\n",
  "  duration_ms: 1.556583\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "ok 4 - V2 teaching rejects a verified ready card with an answer but no analysis\n",
  "  ---\n",
  "  duration_ms: 0.512833\n",
  "  type: 'test'\n",
  "  ...\n",
  "# Subtest: V1 teaching retains its existing answer-only card compatibility\n",
  "ok 5 - V1 teaching retains its existing answer-only card compatibility\n",
  "  ---\n",
  "  duration_ms: 0.202583\n",
  "  type: 'test'\n",
  "  ...\n",
  "1..5\n",
  "# tests 5\n",
  "# suites 0\n",
  "# pass 5\n",
  "# fail 0\n",
  "# cancelled 0\n",
  "# skipped 0\n",
  "# todo 0\n",
  "# duration_ms 2434.024042\n"
]
````
<!-- END FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-green.log -->

</details>

<details>
<summary>.runtime/source-first-fallback-recovery/edited-green-metadata.json</summary>

<!-- BEGIN FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-green-metadata.json -->
````json
[
  "{\n",
  "  \"command\": \"node --test --require ts-node/register test/photo-source-first-contract.spec.ts\",\n",
  "  \"head\": \"f623bac63f3266dd5a81096d016b441459a7b242\",\n",
  "  \"files\": {\n",
  "    \"backend/src/student/photo-study/photo-recognition.service.ts\": \"2b18ad25a978ade582f2954a584a752c91fa7997d2afe6ce8dfe5bffbbecff55\",\n",
  "    \"backend/test/photo-source-first-contract.spec.ts\": \"af213b53debee74f17c8c972ada5ad408978a7c45eea976642c6e1e49b48769f\"\n",
  "  },\n",
  "  \"note\": \"After V2 empty-analysis edited-path production fix; uncommitted shared working tree based on recorded HEAD.\",\n",
  "  \"exitCode\": 0\n",
  "}\n"
]
````
<!-- END FALLBACK JSON LINES .runtime/source-first-fallback-recovery/edited-green-metadata.json -->

</details>
