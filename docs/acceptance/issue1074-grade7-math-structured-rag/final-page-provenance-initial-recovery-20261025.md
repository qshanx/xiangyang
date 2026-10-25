# 图页来源与首次读取恢复补正

关联 #1074，AC-09。23a318e4的Standards通过、Spec失败，两项实际缺陷保留：不连续chunk页域中的空缺页被当作图页正文；首次新版元数据失败会自动显示旧课程、重试仍留旧课程。原审查不算通过，本次CI例外不豁免实际缺陷。

图页定位现在优先核对编译器保存的精确sourcePages；明确空集合拒绝，不连续页集中的空缺页拒绝。缺少集合时只接受起止均为目标页的单页来源，多页范围不猜中间页。现有实际RetrievalService用例保留空缺页目标红例，并覆盖空集合、缺集合多页范围、补回实际页后的恢复、同图号歧义以及全部ready输入不变。

首次无旧课程深链且元数据尚未知时保持新版错误，不自动选旧课程或读取其知识点；403/500及带筛选进入逐宽验证。重读成功保留新版；若服务器元数据确认其不符合用户筛选，则按已选筛选选择教材。旧课程深链仍恢复旧记录；教师可手动选择旧课程继续只读和原书核对。旧教师回归原先假设新版403后自动回旧课程，首轮完整14/15因此失败；依据AC-09默认新版及不回退要求，改为先断言新版403错误，再实际选择旧课程，原只读/原书/无审批写入断言全部保留，没有删减保护。

图页红例10/11，空缺页被错误定位；页面第一次红例因等待新版错误而超时，保留但不用作精确目标失败。改为加载结束后直接断言选择值，得到course:62≠document:522的目标红例。最终检索/背景99/99、完整页面15/15、真实Nest HTTP/隔离PostgreSQL1/1全部0失败/跳过/取消，后端构建19.123秒、前端类型/构建26.730秒退出0。这里只是AC-09局部实现验证，生产入口、实际模型、PDF和截图仍须发布后验证；剩余整组CI未运行，不签发通过。

最终源码/测试指纹（由23a318e4工作树补正，HTTP报告明确标为working-tree，不冒称23a提交通过）：

```json
{
  "backend/src/rag/retrieval.service.ts": "79ba64db564bfa698526d955c9aef2fd88e8dd30ade6ffa4465bef8124ddbf5d",
  "backend/test/retrieval-document-scoped-version-read.spec.ts": "6a5656c86a22a0beaa751fe6fa6dd8ddbfe86a5e154475f6d60a61b953158f4a",
  "frontend/src/views/admin/TextbookKnowledgeReview.vue": "7fa4c4b04d974e3b0f01976bd8778a44b3e7cd5146f1715831db6bdfb3e5b970",
  "frontend/test/textbook-knowledge-review.spec.mjs": "335c5a29496b00bcb8c7119b76f5d6aa0fa0d5ce9d13f95af5fc54494ed52d86"
}
```

## figure-source-page-gap-red.log

```text
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
not ok 8 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 3.680375
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:219:22'
  failureType: 'testCodeFailure'
  error: '范围中的空缺页不是chunk实际正文页'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:251:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 9 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 1.343417
  type: 'test'
  ...
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
ok 10 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 1.450125
  type: 'test'
  ...
# Subtest: 历史选中教材不能放行本轮未选PDF的图号续问
ok 11 - 历史选中教材不能放行本轮未选PDF的图号续问
  ---
  duration_ms: 1.23275
  type: 'test'
  ...
1..11
# tests 11
# suites 0
# pass 10
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2851.21875
```

## review-first-metadata-failure-target-red.log

```text
TAP version 13
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
not ok 1 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 11758.64725
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:631:1'
  failureType: 'testCodeFailure'
  error: |-
    首次新版读取失败不能选择旧教材
    + actual - expected

    + 'course:62'
    - 'document:522'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 'document:522'
  actual: 'course:62'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:748:16)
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
# duration_ms 11937.897375
```

## review-first-metadata-failure-green.log

```text
TAP version 13
# Subtest: textbook review route and menu admit read-authorized teachers but exclude regular administrators
ok 1 - textbook review route and menu admit read-authorized teachers but exclude regular administrators
  ---
  duration_ms: 1.72525
  type: 'test'
  ...
# Subtest: teachers can read the review page without legacy approval controls
ok 2 - teachers can read the review page without legacy approval controls
  ---
  duration_ms: 0.778292
  type: 'test'
  ...
# Subtest: page renders the exact description safely and explains missing content and source
ok 3 - page renders the exact description safely and explains missing content and source
  ---
  duration_ms: 0.287792
  type: 'test'
  ...
# Subtest: all textbook pages and recursive chapter points are available
ok 4 - all textbook pages and recursive chapter points are available
  ---
  duration_ms: 0.175792
  type: 'test'
  ...
# Subtest: structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
ok 5 - structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
  ---
  duration_ms: 0.333584
  type: 'test'
  ...
# Subtest: structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
ok 6 - structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
  ---
  duration_ms: 0.242584
  type: 'test'
  ...
# Subtest: narrow structure review keeps the source preview beside the active OCR review and opens its current page
ok 7 - narrow structure review keeps the source preview beside the active OCR review and opens its current page
  ---
  duration_ms: 0.265292
  type: 'test'
  ...
# Subtest: intermediate review width follows the actual content area before narrowing OCR and source panels
ok 8 - intermediate review width follows the actual content area before narrowing OCR and source panels
  ---
  duration_ms: 0.471791
  type: 'test'
  ...
# Subtest: paper clips rounded content without becoming the source sidebar scroll container
ok 9 - paper clips rounded content without becoming the source sidebar scroll container
  ---
  duration_ms: 0.382417
  type: 'test'
  ...
# Subtest: structure candidate panels inherit the teacher and administrator semantic color tokens
ok 10 - structure candidate panels inherit the teacher and administrator semantic color tokens
  ---
  duration_ms: 0.478917
  type: 'test'
  ...
# Subtest: review selection is canonicalized in the route and source actions use formal controls
ok 11 - review selection is canonicalized in the route and source actions use formal controls
  ---
  duration_ms: 0.315625
  type: 'test'
  ...
# Subtest: source confirmation, review revision, and stale request guards are explicit
ok 12 - source confirmation, review revision, and stale request guards are explicit
  ---
  duration_ms: 0.300458
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: browser reads every book page and full body, then confirms the current source before saving
not ok 13 - browser reads every book page and full body, then confirms the current source before saving
  ---
  duration_ms: 16875.235917
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:180:1'
  failureType: 'testCodeFailure'
  error: |-
    教师只读页面未加载：教材识别复核年级全部年级七年级学科全部学科数学教材结构化新版教材（暂不可读取）数学上册（数学上册） · 原课程记录结构化新版教材结构化新版 · 待人工复核 · 不评分重新读取新版这是结构化教材文档，独立于原课程知识点复核记录；本页阅读不会提交人工核准或评分。结构化新版教材读取未授权（HTTP 403），未改为显示原课程内容。

    false !== true

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:529:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: registered V18 review document stays separate from similarly named legacy course and version changes fail closed
ok 14 - registered V18 review document stays separate from similarly named legacy course and version changes fail closed
  ---
  duration_ms: 1.222833
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
ok 15 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 16933.070958
  type: 'test'
  ...
1..15
# tests 15
# suites 0
# pass 14
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 33991.824333
```

## figure-source-page-gap-green.log

```text
TAP version 13
# Subtest: 背景覆盖多个知识库和文档，并在预算内带上短资料全部已解析内容
ok 1 - 背景覆盖多个知识库和文档，并在预算内带上短资料全部已解析内容
  ---
  duration_ms: 0.881209
  type: 'test'
  ...
# Subtest: 无索引也保留必读背景，不把不可检索当作拒答
ok 2 - 无索引也保留必读背景，不把不可检索当作拒答
  ---
  duration_ms: 0.636542
  type: 'test'
  ...
# Subtest: 连续追问使用前文帮助检索，每轮仍重新读取背景
ok 3 - 连续追问使用前文帮助检索，每轮仍重新读取背景
  ---
  duration_ms: 0.407375
  type: 'test'
  ...
# Subtest: 读取失败明确标记不可用，不泄露异常详情或伪造教材内容
ok 4 - 读取失败明确标记不可用，不泄露异常详情或伪造教材内容
  ---
  duration_ms: 0.1005
  type: 'test'
  ...
# Subtest: 长资料有总预算且明确节选，不能冒充完整阅读
ok 5 - 长资料有总预算且明确节选，不能冒充完整阅读
  ---
  duration_ms: 0.301291
  type: 'test'
  ...
# Subtest: 空授权范围不读取任何知识库
ok 6 - 空授权范围不读取任何知识库
  ---
  duration_ms: 0.051708
  type: 'test'
  ...
# Subtest: 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
ok 7 - 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
  ---
  duration_ms: 1.312
  type: 'test'
  ...
# Subtest: outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
ok 8 - outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
  ---
  duration_ms: 0.334333
  type: 'test'
  ...
# Subtest: 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
ok 9 - 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
  ---
  duration_ms: 0.476334
  type: 'test'
  ...
# Subtest: 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
ok 10 - 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
  ---
  duration_ms: 0.177625
  type: 'test'
  ...
# Subtest: 章节背景的区间与正文都读取 snapshot 固定版本
ok 11 - 章节背景的区间与正文都读取 snapshot 固定版本
  ---
  duration_ms: 0.178
  type: 'test'
  ...
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=4.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=24.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=28
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=6.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=14.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=25
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=64.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=66.0000
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=9
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63,64]
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=51
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=50
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 为什么九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=38
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=52
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=35
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=31
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 和九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=31
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 比较九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=33
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 和九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=33
# [Nest] 8757  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 8757  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=51
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 12 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 10.899334
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 13 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.579
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 14 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.532583
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 15 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 0.425208
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 16 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.136
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 17 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.118958
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 18 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 1.595166
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 19 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 4.016833
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 20 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 0.797875
  type: 'test'
  ...
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
ok 21 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 1.386584
  type: 'test'
  ...
# Subtest: 历史选中教材不能放行本轮未选PDF的图号续问
ok 22 - 历史选中教材不能放行本轮未选PDF的图号续问
  ---
  duration_ms: 1.960084
  type: 'test'
  ...
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=8
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=420000.5000
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=34.0000
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8758  - 10/25/2026, 8:46:07 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 8758  - 10/25/2026, 8:46:07 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=10.0000
# Subtest: semantic retrieval boosts formulas even when PDF extraction inserts spaces
ok 23 - semantic retrieval boosts formulas even when PDF extraction inserts spaces
  ---
  duration_ms: 3.736167
  type: 'test'
  ...
# Subtest: lexical retrieval ranks textbook chunks without calling an embedding service
ok 24 - lexical retrieval ranks textbook chunks without calling an embedding service
  ---
  duration_ms: 2.635333
  type: 'test'
  ...
# Subtest: semantic retrieval falls back to lexical chunks when query embedding is unavailable
ok 25 - semantic retrieval falls back to lexical chunks when query embedding is unavailable
  ---
  duration_ms: 1.572292
  type: 'test'
  ...
# Subtest: lexical retrieval ignores generic textbook wording while retaining the subject term
ok 26 - lexical retrieval ignores generic textbook wording while retaining the subject term
  ---
  duration_ms: 1.132416
  type: 'test'
  ...
# Subtest: section_location 命中返回节正文 chunk 列表且逐条保留定位元数据
ok 27 - section_location 命中返回节正文 chunk 列表且逐条保留定位元数据
  ---
  duration_ms: 1.502833
  type: 'test'
  ...
# Subtest: 节正文总字符量不超过 4000，超限的尾块被截断
ok 28 - 节正文总字符量不超过 4000，超限的尾块被截断
  ---
  duration_ms: 0.391625
  type: 'test'
  ...
# Subtest: chunk 无页码元数据时用正文页标记界定节范围
ok 29 - chunk 无页码元数据时用正文页标记界定节范围
  ---
  duration_ms: 0.267875
  type: 'test'
  ...
# Subtest: 页码与页标记都缺时按节标题邻近匹配兜底
ok 30 - 页码与页标记都缺时按节标题邻近匹配兜底
  ---
  duration_ms: 0.136417
  type: 'test'
  ...
# Subtest: 正文 chunk 完全不可界定时回退确定性定位标记（单条，无正文）
ok 31 - 正文 chunk 完全不可界定时回退确定性定位标记（单条，无正文）
  ---
  duration_ms: 0.363
  type: 'test'
  ...
# Subtest: 同页相邻小节的明确 sectionCode 不会因页码重叠串入正文
ok 32 - 同页相邻小节的明确 sectionCode 不会因页码重叠串入正文
  ---
  duration_ms: 0.111542
  type: 'test'
  ...
# Subtest: 小节定位的目录和正文都读取同一固定版本，不混用 legacy 块
ok 33 - 小节定位的目录和正文都读取同一固定版本，不混用 legacy 块
  ---
  duration_ms: 0.216875
  type: 'test'
  ...
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8808  - 10/25/2026, 8:46:14 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 8808  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 34 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 2.971542
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 35 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 0.459333
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 36 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.18175
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 37 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 0.198792
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 38 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 10.096292
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 39 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 2.442542
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 40 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 0.725833
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 41 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 0.55575
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 42 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.366542
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 43 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 0.779542
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 44 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 1.1325
  type: 'test'
  ...
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=12
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=23
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=24
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=7 outline_chars=320
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=158
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=72
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-2 page=12 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=26
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=5 outline_chars=286
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-3 page=14 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=110
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=457 section=2-1 page=31 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=393 section=2-E1 page=70 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=93
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=408 section=1-1 page=7 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=85
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=434 section=4-1 page=77 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=0 questionChars=94
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=437 section=4-3 page=129 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=88
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=458 section=8-3 page=69 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=439 section=1-1 page=7 bodyChunks=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=63
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=4 matched=3
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="梅岭三章" scopedResults=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=48202 documentId=479 score=12.0000
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=48201 documentId=479 score=8.0000
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=7 total_sections=6 outline_chars=465
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=2 outline_chars=348
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=258
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=42
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=12 total_sections=8 outline_chars=555
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=190
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=26
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=145
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=9
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=7 outline_chars=251
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 8809  - 10/25/2026, 8:46:14 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# Subtest: 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
ok 45 - 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
  ---
  duration_ms: 6.153333
  type: 'test'
  ...
# Subtest: 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
ok 46 - 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
  ---
  duration_ms: 0.813542
  type: 'test'
  ...
# Subtest: 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
ok 47 - 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
  ---
  duration_ms: 0.338042
  type: 'test'
  ...
# Subtest: 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
ok 48 - 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
  ---
  duration_ms: 0.873709
  type: 'test'
  ...
# Subtest: 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
ok 49 - 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
  ---
  duration_ms: 1.390125
  type: 'test'
  ...
# Subtest: 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
ok 50 - 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
  ---
  duration_ms: 1.119667
  type: 'test'
  ...
# Subtest: 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
ok 51 - 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
  ---
  duration_ms: 0.321542
  type: 'test'
  ...
# Subtest: 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
ok 52 - 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
  ---
  duration_ms: 0.422042
  type: 'test'
  ...
# Subtest: 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
ok 53 - 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
  ---
  duration_ms: 0.7345
  type: 'test'
  ...
# Subtest: 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
ok 54 - 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
  ---
  duration_ms: 0.691
  type: 'test'
  ...
# Subtest: 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
ok 55 - 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
  ---
  duration_ms: 0.997833
  type: 'test'
  ...
# Subtest: 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
ok 56 - 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
  ---
  duration_ms: 1.118042
  type: 'test'
  ...
# Subtest: OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
ok 57 - OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
  ---
  duration_ms: 0.700875
  type: 'test'
  ...
# Subtest: 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
ok 58 - 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
  ---
  duration_ms: 2.649334
  type: 'test'
  ...
# Subtest: 章节目录问题不依赖语义索引，正文问题仍需要索引
ok 59 - 章节目录问题不依赖语义索引，正文问题仍需要索引
  ---
  duration_ms: 0.107792
  type: 'test'
  ...
# Subtest: 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
ok 60 - 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
  ---
  duration_ms: 0.476125
  type: 'test'
  ...
# Subtest: 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
ok 61 - 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
  ---
  duration_ms: 0.770416
  type: 'test'
  ...
# Subtest: 小学数学裸序号根节点计为正式单元，补充栏目不误计
ok 62 - 小学数学裸序号根节点计为正式单元，补充栏目不误计
  ---
  duration_ms: 0.411541
  type: 'test'
  ...
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
ok 63 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 0.673375
  type: 'test'
  ...
# Subtest: 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
ok 64 - 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
  ---
  duration_ms: 1.302292
  type: 'test'
  ...
# Subtest: 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
ok 65 - 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
  ---
  duration_ms: 0.888167
  type: 'test'
  ...
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=65
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=477 score=80.0000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=69
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=BRIDGING-1 scopedResults=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=453 score=616.0000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=44
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=1 scopedResults=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=395 score=80.0000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=221
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=237
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=3
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=382 score=7.0000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=31
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=201
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=235
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=56
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=0 outline_chars=203
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=17
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=166
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=188
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=191
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=54
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=48
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=228
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=450 section=8-2 page=115 bodyChunks=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=57
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=5-2 scopedResults=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=49484 documentId=441 score=1096.0000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=78
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 四年级下册数学青岛版
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=111
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第十章 青藏地区 / 第二节 “中华水塔" scopedResults=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=458 score=592.0000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第四单元 / 第一章 生物与环境 / 生态系统" scopedResults=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=45413 documentId=460 score=442.0000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=248
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=16
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] exact_outline_match=false; fallback=refusal
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=19
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=2 score=0.5000
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 8842  - 10/25/2026, 8:46:16 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=100000.5000
# Subtest: 列出某章目录时，编号示例不能误路由为单节定位
ok 66 - 列出某章目录时，编号示例不能误路由为单节定位
  ---
  duration_ms: 1.600834
  type: 'test'
  ...
# Subtest: 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
ok 67 - 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
  ---
  duration_ms: 0.124625
  type: 'test'
  ...
# Subtest: 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
ok 68 - 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
  ---
  duration_ms: 0.099125
  type: 'test'
  ...
# Subtest: 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
ok 69 - 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
  ---
  duration_ms: 0.066916
  type: 'test'
  ...
# Subtest: 英文教材不存在的 UNIT 必须返回确定性拒答
ok 70 - 英文教材不存在的 UNIT 必须返回确定性拒答
  ---
  duration_ms: 0.255416
  type: 'test'
  ...
# Subtest: ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
ok 71 - ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
  ---
  duration_ms: 0.06475
  type: 'test'
  ...
# Subtest: 含 PDF 物理起始页的父子节点定位走确定性章节定位
ok 72 - 含 PDF 物理起始页的父子节点定位走确定性章节定位
  ---
  duration_ms: 0.113
  type: 'test'
  ...
# Subtest: 教材文件名中的中点变体必须命中同一本教材，不能误拒答
ok 73 - 教材文件名中的中点变体必须命中同一本教材，不能误拒答
  ---
  duration_ms: 0.305083
  type: 'test'
  ...
# Subtest: 语义检索移除文件名和溯源格式要求，但保留中文知识问题
ok 74 - 语义检索移除文件名和溯源格式要求，但保留中文知识问题
  ---
  duration_ms: 0.305834
  type: 'test'
  ...
# Subtest: 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
ok 75 - 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
  ---
  duration_ms: 3.059333
  type: 'test'
  ...
# Subtest: BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
ok 76 - BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
  ---
  duration_ms: 1.089125
  type: 'test'
  ...
# Subtest: 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
ok 77 - 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
  ---
  duration_ms: 0.662875
  type: 'test'
  ...
# Subtest: 目录展示同时保留统一章节码与活动单元原始任务层级
ok 78 - 目录展示同时保留统一章节码与活动单元原始任务层级
  ---
  duration_ms: 0.681834
  type: 'test'
  ...
# Subtest: 完整目录会分别统计普通小节、主题学习项和附录
ok 79 - 完整目录会分别统计普通小节、主题学习项和附录
  ---
  duration_ms: 0.239875
  type: 'test'
  ...
# Subtest: an internal chapter scope filters candidates before semantic ranking
ok 80 - an internal chapter scope filters candidates before semantic ranking
  ---
  duration_ms: 0.287833
  type: 'test'
  ...
# Subtest: 章节范围问题直接返回正式教材目录，不进入普通语义检索
ok 81 - 章节范围问题直接返回正式教材目录，不进入普通语义检索
  ---
  duration_ms: 0.46
  type: 'test'
  ...
# Subtest: 同一教材的多个附录按标题分别展示，不被相同 label 去重
ok 82 - 同一教材的多个附录按标题分别展示，不被相同 label 去重
  ---
  duration_ms: 0.464541
  type: 'test'
  ...
# Subtest: 询问末章之后的附录名称和页码时走确定性目录检索
ok 83 - 询问末章之后的附录名称和页码时走确定性目录检索
  ---
  duration_ms: 0.265458
  type: 'test'
  ...
# Subtest: 下册目录问题只读取下册教材，不混入上册
ok 84 - 下册目录问题只读取下册教材，不混入上册
  ---
  duration_ms: 0.140834
  type: 'test'
  ...
# Subtest: 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
ok 85 - 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
  ---
  duration_ms: 0.231
  type: 'test'
  ...
# Subtest: 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
ok 86 - 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
  ---
  duration_ms: 0.289958
  type: 'test'
  ...
# Subtest: 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
ok 87 - 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
  ---
  duration_ms: 0.326625
  type: 'test'
  ...
# Subtest: 点名小节并询问 8-几时使用目录精确定位，不调用向量
ok 88 - 点名小节并询问 8-几时使用目录精确定位，不调用向量
  ---
  duration_ms: 0.478875
  type: 'test'
  ...
# Subtest: 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
ok 89 - 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
  ---
  duration_ms: 0.103708
  type: 'test'
  ...
# Subtest: 章节正文中的“多少”不得误判为询问小节数量
ok 90 - 章节正文中的“多少”不得误判为询问小节数量
  ---
  duration_ms: 0.037125
  type: 'test'
  ...
# Subtest: 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
ok 91 - 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
  ---
  duration_ms: 0.452917
  type: 'test'
  ...
# Subtest: 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
ok 92 - 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
  ---
  duration_ms: 0.562375
  type: 'test'
  ...
# Subtest: 点名章内小节的正文问题不得被按章兜底覆盖
ok 93 - 点名章内小节的正文问题不得被按章兜底覆盖
  ---
  duration_ms: 1.2365
  type: 'test'
  ...
# Subtest: 单元与章组合层级中的正文问题不得误判为章节不存在
ok 94 - 单元与章组合层级中的正文问题不得误判为章节不存在
  ---
  duration_ms: 0.528625
  type: 'test'
  ...
# Subtest: 组合层级中的单章目录请求返回对应目录，不回退正文检索
ok 95 - 组合层级中的单章目录请求返回对应目录，不回退正文检索
  ---
  duration_ms: 0.3265
  type: 'test'
  ...
# Subtest: 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
ok 96 - 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
  ---
  duration_ms: 0.071708
  type: 'test'
  ...
# Subtest: 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
ok 97 - 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
  ---
  duration_ms: 0.285167
  type: 'test'
  ...
# Subtest: 明确询问教材原文时优先从正式教材 PDF 检索
ok 98 - 明确询问教材原文时优先从正式教材 PDF 检索
  ---
  duration_ms: 0.460708
  type: 'test'
  ...
# Subtest: 多个关键概念共同命中优先于通用词重复出现
ok 99 - 多个关键概念共同命中优先于通用词重复出现
  ---
  duration_ms: 0.15725
  type: 'test'
  ...
1..99
# tests 99
# suites 0
# pass 99
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 14691.410042
```

## review-initial-failure-filters-final-green.log

```text
TAP version 13
# Subtest: textbook review route and menu admit read-authorized teachers but exclude regular administrators
ok 1 - textbook review route and menu admit read-authorized teachers but exclude regular administrators
  ---
  duration_ms: 1.999375
  type: 'test'
  ...
# Subtest: teachers can read the review page without legacy approval controls
ok 2 - teachers can read the review page without legacy approval controls
  ---
  duration_ms: 0.895375
  type: 'test'
  ...
# Subtest: page renders the exact description safely and explains missing content and source
ok 3 - page renders the exact description safely and explains missing content and source
  ---
  duration_ms: 0.318833
  type: 'test'
  ...
# Subtest: all textbook pages and recursive chapter points are available
ok 4 - all textbook pages and recursive chapter points are available
  ---
  duration_ms: 0.185917
  type: 'test'
  ...
# Subtest: structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
ok 5 - structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
  ---
  duration_ms: 0.36625
  type: 'test'
  ...
# Subtest: structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
ok 6 - structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
  ---
  duration_ms: 0.251625
  type: 'test'
  ...
# Subtest: narrow structure review keeps the source preview beside the active OCR review and opens its current page
ok 7 - narrow structure review keeps the source preview beside the active OCR review and opens its current page
  ---
  duration_ms: 0.271917
  type: 'test'
  ...
# Subtest: intermediate review width follows the actual content area before narrowing OCR and source panels
ok 8 - intermediate review width follows the actual content area before narrowing OCR and source panels
  ---
  duration_ms: 0.598375
  type: 'test'
  ...
# Subtest: paper clips rounded content without becoming the source sidebar scroll container
ok 9 - paper clips rounded content without becoming the source sidebar scroll container
  ---
  duration_ms: 0.319958
  type: 'test'
  ...
# Subtest: structure candidate panels inherit the teacher and administrator semantic color tokens
ok 10 - structure candidate panels inherit the teacher and administrator semantic color tokens
  ---
  duration_ms: 0.36525
  type: 'test'
  ...
# Subtest: review selection is canonicalized in the route and source actions use formal controls
ok 11 - review selection is canonicalized in the route and source actions use formal controls
  ---
  duration_ms: 0.310375
  type: 'test'
  ...
# Subtest: source confirmation, review revision, and stale request guards are explicit
ok 12 - source confirmation, review revision, and stale request guards are explicit
  ---
  duration_ms: 0.446667
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: browser reads every book page and full body, then confirms the current source before saving
ok 13 - browser reads every book page and full body, then confirms the current source before saving
  ---
  duration_ms: 20487.368125
  type: 'test'
  ...
# Subtest: registered V18 review document stays separate from similarly named legacy course and version changes fail closed
ok 14 - registered V18 review document stays separate from similarly named legacy course and version changes fail closed
  ---
  duration_ms: 1.948833
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: native V18 review is visible separately from the old course and reads the same ready document at five widths
ok 15 - native V18 review is visible separately from the old course and reads the same ready document at five widths
  ---
  duration_ms: 17616.310292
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
# duration_ms 38278.269042
```

## figure-source-page-gap-build.log

```text
构建 backend：输入变化、首次构建或缓存损坏
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
完成 backend 构建（19123 ms）
```

## review-initial-failure-filters-final-build.log

```text
dist/assets/KnowledgeBase-CfQC8rDn.js                    49.25 kB │ gzip:  16.32 kB
dist/assets/CourseLibrary-Vt4aolxt.js                    53.22 kB │ gzip:  15.24 kB
dist/assets/AiModelManage-COSkPp8q.js                    65.29 kB │ gzip:  23.28 kB
dist/assets/PhotoStudyEntry-7iX560xG.js                 100.52 kB │ gzip:  31.72 kB
dist/assets/AiTeacher-BBHI-FFj.js                       145.03 kB │ gzip:  50.70 kB
dist/assets/richMarkdown-BdHzhJRc.js                    153.41 kB │ gzip:  68.47 kB
dist/assets/katex-1DpKqLSe.js                           257.62 kB │ gzip:  77.53 kB
dist/assets/index-CsFIpfWf.js                         1,137.87 kB │ gzip: 377.35 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 9.75s
完成 frontend 构建（26730 ms）
```

## final-gap-http.log

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 1792.392417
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
# duration_ms 9881.854375
```

## 五宽动作完成后的检查与源码指纹

```json
{
  "generatedAt": "2026-10-25T12:51:32.507Z",
  "syntheticOnly": true,
  "checks": [
    {
      "width": 320,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 390,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 430,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 1024,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    },
    {
      "width": 1440,
      "selected": "document:522",
      "groups": 8,
      "lessons": 38,
      "knowledgePoints": 86,
      "fourModules": true,
      "originalDefinitionAndPageText": true,
      "imageOpenAndReturn": true,
      "jsonExport": true,
      "lastLessonAndReturn": true,
      "readonly": true,
      "deepLinkRestored": true,
      "noOverflow": true,
      "versionRef": "document-version:522:1"
    }
  ],
  "recoveryChecks": [
    {
      "width": 320,
      "initialMetadata403Recovery": true,
      "initialMetadata500Recovery": true,
      "filteredInitialRecovery": true,
      "metadataRecoveryHonorsFilters": true,
      "noLegacyFallbackOnInitialFailure": true,
      "legacyCourseDeepLinkPreserved": true,
      "metadata403FailsClosed": true,
      "content403FailsClosed": true,
      "versionMismatchFailsClosed": true,
      "lateBookResponseIsolated": true,
      "identityChangeIsolated": true,
      "unmountResponseIsolated": true
    },
    {
      "width": 390,
      "initialMetadata403Recovery": true,
      "initialMetadata500Recovery": true,
      "filteredInitialRecovery": true,
      "metadataRecoveryHonorsFilters": true,
      "noLegacyFallbackOnInitialFailure": true,
      "legacyCourseDeepLinkPreserved": true,
      "metadata403FailsClosed": true,
      "content403FailsClosed": true,
      "versionMismatchFailsClosed": true,
      "lateBookResponseIsolated": true,
      "identityChangeIsolated": true,
      "unmountResponseIsolated": true
    },
    {
      "width": 430,
      "initialMetadata403Recovery": true,
      "initialMetadata500Recovery": true,
      "filteredInitialRecovery": true,
      "metadataRecoveryHonorsFilters": true,
      "noLegacyFallbackOnInitialFailure": true,
      "legacyCourseDeepLinkPreserved": true,
      "metadata403FailsClosed": true,
      "content403FailsClosed": true,
      "versionMismatchFailsClosed": true,
      "lateBookResponseIsolated": true,
      "identityChangeIsolated": true,
      "unmountResponseIsolated": true
    },
    {
      "width": 1024,
      "initialMetadata403Recovery": true,
      "initialMetadata500Recovery": true,
      "filteredInitialRecovery": true,
      "metadataRecoveryHonorsFilters": true,
      "noLegacyFallbackOnInitialFailure": true,
      "legacyCourseDeepLinkPreserved": true,
      "metadata403FailsClosed": true,
      "content403FailsClosed": true,
      "versionMismatchFailsClosed": true,
      "lateBookResponseIsolated": true,
      "identityChangeIsolated": true,
      "unmountResponseIsolated": true
    },
    {
      "width": 1440,
      "initialMetadata403Recovery": true,
      "initialMetadata500Recovery": true,
      "filteredInitialRecovery": true,
      "metadataRecoveryHonorsFilters": true,
      "noLegacyFallbackOnInitialFailure": true,
      "legacyCourseDeepLinkPreserved": true,
      "metadata403FailsClosed": true,
      "content403FailsClosed": true,
      "versionMismatchFailsClosed": true,
      "lateBookResponseIsolated": true,
      "identityChangeIsolated": true,
      "unmountResponseIsolated": true
    }
  ],
  "sourceSha256": {
    "src/views/admin/TextbookKnowledgeReview.vue": "7fa4c4b04d974e3b0f01976bd8778a44b3e7cd5146f1715831db6bdfb3e5b970",
    "src/views/admin/structured-textbook-review.ts": "b7f8a855d8aa9e111f3f504ac0c4b98dc85350e160724a9826f62de9bcb55657",
    "src/components/textbook/StructuredTextbookReader.vue": "90f8214420ae128d0abfe1a9ebd0a1d5e73b971fc2c79d7616dc9f37ba8afd47",
    "src/components/textbook/TextbookQuestion.vue": "99be565b6ec1f455a90d37b89bfe81dba53583d0ea878268e5c3a974df00637d"
  },
  "requestContract": {
    "allGet": true,
    "noStudentEndpoint": true,
    "count": 335
  }
}
```

## 最终实际HTTP/隔离库读回

```json
{
  "evidenceSchema": "xiangyang.issue1074.isolated-http-readback/v1",
  "nativeV18": {
    "directoryProjection": {
      "documentId": 2,
      "documentKind": "generic",
      "status": 200,
      "versionRef": "document-version:2:1",
      "chapters": 1,
      "chapterLabel": "第一章",
      "chapterTitle": "图形初步",
      "sections": 2,
      "sourcePages": [
        1,
        2
      ],
      "sourcePageEnds": [
        2,
        2
      ],
      "versionOutlineRows": 0,
      "activeGrantStatus": 200,
      "inactiveGrantStatus": 403
    },
    "figureLocation": {
      "chunkId": 8,
      "documentId": 2,
      "documentVersionId": 8,
      "documentVersionRef": "document-version:2:1",
      "fileHash": "be4ddef522e13024ed7ff00ad54a1d16c59ab831b7e66ef7433cd2bafc4263f0",
      "pageStart": 1,
      "pageEnd": 1,
      "readyContentsUnchanged": true
    },
    "versionRef": "document-version:1:7",
    "counts": {
      "figures": 1,
      "lessons": 2,
      "sourcePages": 2,
      "sourceBlocks": 4,
      "lessonModules": 8,
      "questionCards": 2,
      "knowledgePoints": 1
    },
    "contents": 17,
    "chunks": 1,
    "exactReadback": true,
    "canonicalDefinitionAndSolutionSpaces": true,
    "crossLesson": {
      "questionLesson": "native:l2",
      "pointRef": "native:k1",
      "pointLesson": "native:l1"
    },
    "unauthorizedStatus": 403,
    "unauthorizedFileStatus": 403,
    "writeDisabledPublishedFileExact": true,
    "activeRole": {
      "inactiveRoleGrantDenied": true,
      "currentRoleGrantReadsSamePdf": true,
      "inactiveSuperDenied": true,
      "unownedRoleDenied": true,
      "currentSuperReadsSamePdf": true
    },
    "legacyFile": {
      "authorizedStatus": 200,
      "unauthorizedStatus": 403,
      "bytesEqual": true
    },
    "authorizedFileSha256": "be4ddef522e13024ed7ff00ad54a1d16c59ab831b7e66ef7433cd2bafc4263f0",
    "replayedSameVersion": true
  },
  "commit": "23a318e4+page-gap-and-initial-recovery-working-tree",
  "environment": {
    "database": "isolated local PostgreSQL only",
    "service": "Nest HTTP fixture with deterministic vector and quality gates",
    "sourcePdf": "synthetic two-page fixture"
  },
  "sourceBundle": {
    "status": 201,
    "bundleRef": "curriculum-source-bundle:d1268fcf-c369-4834-be06-ca2cee4bb8ba"
  },
  "verifiedImport": {
    "accepted": {
      "httpStatus": 201,
      "documentId": 1,
      "importStatus": "building"
    },
    "readyVersion": {
      "versionRef": "document-version:1:1",
      "generation": 1,
      "status": "ready"
    },
    "successfulReplay": {
      "httpStatus": 201,
      "status": "ready",
      "versionRef": "document-version:1:1",
      "reused": true
    },
    "historicalReplay": {
      "httpStatus": 201,
      "status": "ready",
      "versionRef": "document-version:1:1",
      "reused": true,
      "currentVersionRef": "document-version:1:2"
    },
    "reads": {
      "versions": {
        "status": 200,
        "count": 1,
        "versionRef": "document-version:1:1"
      },
      "outline": {
        "status": 200,
        "chapter": "图形初步",
        "section": "图形的全等"
      },
      "content": {
        "status": 200,
        "source": "version_blocks",
        "totalRows": 9,
        "totalChunks": 1,
        "contentTypes": [
          "PAGE",
          "TEXTBOOK_KNOWLEDGE_POINT",
          "TEXTBOOK_LESSON_MODULE",
          "TEXTBOOK_QUESTION_CARD",
          "TEXTBOOK_SOURCE_BLOCK"
        ],
        "questionAnswerKey": null,
        "immutableLegacySaveStatus": 409,
        "legacyRowsBeforeAndAfter": [
          0,
          0,
          0
        ]
      },
      "globallyPermittedOutsiderStatus": 403,
      "unauthenticatedVersionReadStatus": 403
    },
    "database": {
      "contents": 9,
      "ragEligibleBlocks": 2,
      "chunks": 1,
      "chunkHasQuestionCard": false,
      "stableEntities": {
        "contents": [
          {
            "contentRef": "document-content-version:document-version:1:1:0",
            "contentType": "PAGE",
            "pageNumber": 1,
            "structuredKind": null,
            "textbookBlockKey": null,
            "textbookRef": null,
            "chapterRef": null,
            "lessonRef": null,
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:1",
            "contentType": "PAGE",
            "pageNumber": 2,
            "structuredKind": null,
            "textbookBlockKey": null,
            "textbookRef": null,
            "chapterRef": null,
            "lessonRef": null,
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:2",
            "contentType": "TEXTBOOK_SOURCE_BLOCK",
            "pageNumber": 1,
            "structuredKind": "source_block",
            "textbookBlockKey": "source-block:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:3",
            "contentType": "TEXTBOOK_KNOWLEDGE_POINT",
            "pageNumber": 1,
            "structuredKind": "knowledge_point",
            "textbookBlockKey": "knowledge-point:knowledge-point:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:4",
            "contentType": "TEXTBOOK_QUESTION_CARD",
            "pageNumber": 1,
            "structuredKind": "question_card",
            "textbookBlockKey": "question-card:question:1",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": "question:1",
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:5",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:knowledge",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:6",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:thinking_exchange",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:7",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:worked_example",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          },
          {
            "contentRef": "document-content-version:document-version:1:1:8",
            "contentType": "TEXTBOOK_LESSON_MODULE",
            "pageNumber": 1,
            "structuredKind": "lesson_module",
            "textbookBlockKey": "lesson-module:lesson:1:module:practice",
            "textbookRef": "grade7-math-upper-http-fixture",
            "chapterRef": "chapter:1",
            "lessonRef": "lesson:1",
            "knowledgePointKeys": [],
            "sourceBlockRefs": [],
            "figureRefs": [],
            "questionRef": null,
            "answerKey": null
          }
        ],
        "blocks": [
          {
            "blockRef": "document-block-version:document-version:1:1:2",
            "blockIndex": 2,
            "ragEligible": true,
            "structuredKind": "source_block",
            "textbookBlockKey": "source-block:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null
          },
          {
            "blockRef": "document-block-version:document-version:1:1:3",
            "blockIndex": 3,
            "ragEligible": true,
            "structuredKind": "knowledge_point",
            "textbookBlockKey": "knowledge-point:knowledge-point:1",
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "questionRef": null
          }
        ],
        "chunks": [
          {
            "chunkRef": "document-chunk-version:document-version:1:1:0",
            "chunkIndex": 0,
            "textbookBlockKeys": [
              "source-block:1",
              "knowledge-point:knowledge-point:1"
            ],
            "knowledgePointKeys": [
              "knowledge-point:1"
            ],
            "sourceBlockRefs": [
              "source-block:1"
            ],
            "figureRefs": [
              "figure:1"
            ],
            "structuredKinds": [
              "source_block",
              "knowledge_point"
            ],
            "questionRefs": []
          }
        ]
      },
      "lessonModules": [
        {
          "contentRef": "document-content-version:document-version:1:1:5",
          "lessonModuleRole": "knowledge",
          "ragEligible": false,
          "nodes": [
            {
              "nodeRef": "lesson:1:module:knowledge:node:1",
              "order": 1,
              "kind": "knowledge_point",
              "entityRef": "knowledge-point:1",
              "sourceBlockRefs": [
                "source-block:1"
              ],
              "figureRefs": [
                "figure:1"
              ],
              "contentRole": null
            }
          ]
        },
        {
          "contentRef": "document-content-version:document-version:1:1:6",
          "lessonModuleRole": "thinking_exchange",
          "ragEligible": false,
          "nodes": []
        },
        {
          "contentRef": "document-content-version:document-version:1:1:7",
          "lessonModuleRole": "worked_example",
          "ragEligible": false,
          "nodes": []
        },
        {
          "contentRef": "document-content-version:document-version:1:1:8",
          "lessonModuleRole": "practice",
          "ragEligible": false,
          "nodes": [
            {
              "nodeRef": "lesson:1:module:practice:node:1",
              "order": 1,
              "kind": "question_card",
              "entityRef": "question:1",
              "sourceBlockRefs": [
                "source-block:1"
              ],
              "figureRefs": [
                "figure:1"
              ],
              "contentRole": null
            }
          ]
        }
      ]
    }
  },
  "recovery": {
    "figureRevision": {
      "versionRef": "document-version:1:2",
      "generation": 2,
      "status": "ready"
    },
    "failedRevision": {
      "versionRef": "document-version:1:3",
      "generation": 3,
      "status": "failed",
      "receiptId": 3
    },
    "retriedRevision": {
      "versionRef": "document-version:1:4",
      "generation": 4,
      "status": "ready",
      "receiptId": 3
    },
    "interruptedRevision": {
      "versionRef": "document-version:1:5",
      "generation": 5,
      "status": "failed",
      "failureCode": "receipt_lease_expired",
      "receiptId": 4
    },
    "resumedRevision": {
      "versionRef": "document-version:1:6",
      "generation": 6,
      "status": "ready",
      "receiptId": 4
    }
  }
}

```

执行命令：

- 检索：`cd backend && node --test --test-concurrency=2 --require ts-node/register test/retrieval-*.spec.ts test/conversation-background.spec.ts`。
- 页面：`cd frontend && CHROME_EXECUTABLE_PATH=<本机正式Chrome> node --experimental-strip-types --test test/textbook-knowledge-review.spec.mjs`；两个页面夹具自管临时端口与缓存。fixture的HTML来源窗口不证明生产PDF解码。
- 真实HTTP：`LOCAL_CI_TEST_FILES='["test/grade7-math-structured-rag-http.postgres.integration.spec.ts"]' ISSUE1074_EVIDENCE_PATH=<本任务私有输出> ISSUE1074_EVIDENCE_COMMIT='23a318e4+page-gap-and-initial-recovery-working-tree' bash backend/scripts/test-with-isolated-postgres.sh --ci`，仅选择一个文件/一个用例；全新loopback数据库，Prisma当前schema，不读写生产数据。
- 构建：`node scripts/local-ci-build.mjs backend`、`node scripts/local-ci-build.mjs frontend`，仅隔离工作树构建，不等待共享CI、不签发CI证明。

原始私有日志保留；本文为日志的Markdown副本，仅去除行尾空白，前端构建只展示末15行并明确注明，不把编译警告或夹具失败删改成通过。
