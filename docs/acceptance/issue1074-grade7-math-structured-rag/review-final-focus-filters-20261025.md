# #1074 独立审查后的最终行为修正与五宽证据

关联 #1074，Spec AC-09。本页更新此前2c78026a阶段的局部证据；不得把早先五宽正常阅读、单宽异常恢复写成五宽完整保护。独立Standards/Spec原结果分别not_verified/fail；修复没有修改审查规则。尚待本次正式默认部分CI及独立重审，不当作上线通过。

点名教材的图号定位先使用既有文件名文档聚焦，再在该范围清单定位。最终同例：两册已解析ready快照、只第一册有图时，明确第二册仍只能返回第二册语义正文；第二册加入同号图后必须定位第二册88页；未点名且两册同号不假报唯一定位。夹具明确模拟两册都已启用版本读取，Prisma同时执行versionId和document谓词，不扩大生产切流。初次夹具未选择第二册版本/未执行document谓词，保留失败但不据此改业务；最终同夹具复放旧代码仍命中目标错误，恢复后10/10。

年级/学科筛选排除结构化新版时不能继续保留新版占位选中，读取前必须核对filteredStructuredBook；只有真实读取失败才保留新版错误占位。五宽均实测改到八年级/英语及七年级英语，返回数学后新版正常读取；旧选择/深链保持。旧深链、metadata/content403、版本变化、切书/身份/卸载迟到保护现在每种宽度都实际执行，results.recoveryChecks必须恰好覆盖320/390/430/1024/1440。完整页面15/15、零跳过。

所有图片和接口均为合成，不代真实网站、PDF或模型验收；未改变题卡评分和人工核准。原始日志围栏仅去掉行末空格。

## final source fingerprints

```json
{
  "backend/src/rag/retrieval.service.ts": "d4967edcc4b68f82de9d11888be80ebe38152044badfc283698fb24772228337",
  "backend/test/retrieval-document-scoped-version-read.spec.ts": "dc64dbb9e531ccbe0173d99b9758009b79a91207f440096a5ab1eb885be69289",
  "frontend/src/views/admin/TextbookKnowledgeReview.vue": "f314e4707474f1fe9088f70d5c1751a7ebee553fa4db53d7bf14b508e8a506cc",
  "frontend/src/views/admin/structured-textbook-review.ts": "b7f8a855d8aa9e111f3f504ac0c4b98dc85350e160724a9826f62de9bcb55657",
  "frontend/test/textbook-knowledge-review.spec.mjs": "e664838c688c6f1d67e4b7fcc7a6f3283bfd9868409eed6ad9dd906aeb1b98e6"
}
```

## figure-document-focus-final-red.log

```text
TAP version 13
# [Nest] 96724  - 10/25/2026, 5:58:01 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
not ok 1 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 13.508959
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:261:22'
  failureType: 'testCodeFailure'
  error: '点名八上时不能借用七上的唯一同号图'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:286:10)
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
# duration_ms 5616.222833
```

## figure-document-focus-counterfactual.safe.json

```json
{
  "baseline": "2c78026a0b26008e0b1ca74656c6cac122e42b25",
  "method": "same final multi-book test with scoped synthetic ready snapshot and document-aware Prisma fixture; only retrieval service restored to committed prior source; restored in finally",
  "oldSourceSha256": "1099d746b124021ac505fd088867ac0449f1f7cb148266697b99f68999ed2d1f",
  "fixedSourceSha256": "d4967edcc4b68f82de9d11888be80ebe38152044badfc283698fb24772228337",
  "restoredSourceSha256": "d4967edcc4b68f82de9d11888be80ebe38152044badfc283698fb24772228337",
  "redExitCode": 1
}
```

## figure-document-focus-green.log

```text
TAP version 13
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=4.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=24.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=28
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=6.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=14.0000
# [Nest] 94307  - 10/25/2026, 5:55:39 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [64]
# [Nest] 94307  - 10/25/2026, 5:55:39 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 1 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 17.475833
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 2 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.505
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 3 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.277458
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 4 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 0.45375
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 5 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.144416
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 6 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.083208
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 7 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 2.467833
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 8 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 1.53875
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 9 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 2.446833
  type: 'test'
  ...
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
not ok 10 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 21.712
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:261:22'
  failureType: 'testCodeFailure'
  error: '点名八上时不能借用七上的唯一同号图'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:282:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..10
# tests 10
# suites 0
# pass 9
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7430.415333
```

## figure-document-focus-green2.log

```text
TAP version 13
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=4.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=24.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=28
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=6.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=14.0000
# [Nest] 95452  - 10/25/2026, 5:57:08 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=9
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 95452  - 10/25/2026, 5:57:08 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63,64]
# [Nest] 95452  - 10/25/2026, 5:57:08 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 1 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 11.016042
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 2 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.673375
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 3 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 2.688542
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 4 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 1.446709
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 5 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.519584
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 6 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.420959
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 7 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 1.830833
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 8 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 1.091584
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 9 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 1.77775
  type: 'test'
  ...
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
ok 10 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 2.545042
  type: 'test'
  ...
1..10
# tests 10
# suites 0
# pass 10
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4790.616583
```

## review-native-filters-red.log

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
  duration_ms: 5420.989125
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:631:1'
  failureType: 'testCodeFailure'
  error: |-
    切换年级必须移出不匹配的新版
    + actual - expected

    + 'document:522'
    - 'course:80'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 'course:80'
  actual: 'document:522'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/textbook-knowledge-review.spec.mjs:696:14)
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
# duration_ms 5649.253333
```

## review-native-filters-green.log

```text
TAP version 13
# Subtest: textbook review route and menu admit read-authorized teachers but exclude regular administrators
ok 1 - textbook review route and menu admit read-authorized teachers but exclude regular administrators
  ---
  duration_ms: 4.185708
  type: 'test'
  ...
# Subtest: teachers can read the review page without legacy approval controls
ok 2 - teachers can read the review page without legacy approval controls
  ---
  duration_ms: 2.491084
  type: 'test'
  ...
# Subtest: page renders the exact description safely and explains missing content and source
ok 3 - page renders the exact description safely and explains missing content and source
  ---
  duration_ms: 0.957459
  type: 'test'
  ...
# Subtest: all textbook pages and recursive chapter points are available
ok 4 - all textbook pages and recursive chapter points are available
  ---
  duration_ms: 0.503209
  type: 'test'
  ...
# Subtest: structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
ok 5 - structured lessons use pending teaching themes before knowledge points and keep textbook figures beside the source text
  ---
  duration_ms: 0.700584
  type: 'test'
  ...
# Subtest: structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
ok 6 - structure candidates retain OCR evidence, correction notes, and one PDF page panel for manual review
  ---
  duration_ms: 0.883958
  type: 'test'
  ...
# Subtest: narrow structure review keeps the source preview beside the active OCR review and opens its current page
ok 7 - narrow structure review keeps the source preview beside the active OCR review and opens its current page
  ---
  duration_ms: 0.9445
  type: 'test'
  ...
# Subtest: intermediate review width follows the actual content area before narrowing OCR and source panels
ok 8 - intermediate review width follows the actual content area before narrowing OCR and source panels
  ---
  duration_ms: 1.257583
  type: 'test'
  ...
# Subtest: paper clips rounded content without becoming the source sidebar scroll container
ok 9 - paper clips rounded content without becoming the source sidebar scroll container
  ---
  duration_ms: 0.970334
  type: 'test'
  ...
# Subtest: structure candidate panels inherit the teacher and administrator semantic color tokens
ok 10 - structure candidate panels inherit the teacher and administrator semantic color tokens
  ---
  duration_ms: 1.426375
  type: 'test'
  ...
# Subtest: review selection is canonicalized in the route and source actions use formal controls
ok 11 - review selection is canonicalized in the route and source actions use formal controls
  ---
  duration_ms: 0.625042
  type: 'test'
  ...
# Subtest: source confirmation, review revision, and stale request guards are explicit
ok 12 - source confirmation, review revision, and stale request guards are explicit
  ---
  duration_ms: 0.464166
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
  duration_ms: 31601.527333
  type: 'test'
  ...
# Subtest: registered V18 review document stays separate from similarly named legacy course and version changes fail closed
ok 14 - registered V18 review document stays separate from similarly named legacy course and version changes fail closed
  ---
  duration_ms: 1.226459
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
  duration_ms: 20157.103083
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
# duration_ms 62123.655417
```

## five-width actual results

```json
{
  "generatedAt": "2026-10-25T09:56:27.386Z",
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
      "legacyCourseDeepLinkPreserved": true,
      "metadata403FailsClosed": true,
      "content403FailsClosed": true,
      "versionMismatchFailsClosed": true,
      "lateBookResponseIsolated": true,
      "identityChangeIsolated": true,
      "unmountResponseIsolated": true
    }
  ],
  "legacyCourseDeepLinkPreserved": true,
  "sourcePDFUnavailableExplicit": true,
  "content403FailsClosed": true,
  "metadata403FailsClosed": true,
  "versionMismatchFailsClosed": true,
  "lateBookResponseIsolated": true,
  "identityChangeIsolated": true,
  "unmountResponseIsolated": true,
  "requests": [
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/subjects",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/grades",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/prompt-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/textbooks",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/subjects",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/grades",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/prompt-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/textbooks",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/subjects",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/grades",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/prompt-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/textbooks",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/subjects",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/grades",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/prompt-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/textbooks",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews/points/6201",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/auth/me",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/courses-admin/textbook-reviews",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/63",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin/documents/522/content",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/knowledge-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/subjects",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/grades",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/prompt-admin",
      "authorized": true,
      "activeRole": "admin_authorized"
    },
    {
      "method": "GET",
      "path": "/api/textbooks",
      "authorized": true,
      "activeRole": "admin_authorized"
    }
  ],
  "screenshots": [
    {
      "name": "review-native-knowledge-320.png",
      "sha256": "15c39475c6eec5e9fec611634f3ad1d856a1784a6ccb1b4fc68f6236838b8685",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-320.png",
      "sha256": "a2e579473a267e610a6ba477abf51357b640e167ffebeb3de08dd14bb1ac2fa5",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-320.png",
      "sha256": "a57d2578889bcfcd97cf954aef7b54fae3f96bd03ccb653359a4e94d0de18b64",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-390.png",
      "sha256": "c83377270a00ba92ef45e62b7d18ada68d839281f004d708f7176a0196a3b27a",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-390.png",
      "sha256": "b15a93a4b00407ac82b623af3e2cb0ac659418c10a209021d998030c80bddd7d",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-390.png",
      "sha256": "34569a5c5164067c9e7eb56a64482590782212532e3c8cdeb401892f9658d5e5",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-430.png",
      "sha256": "f806379d1094f9e88beb2102eaae570c3213e1e113a345f4e26c09744a7f18ac",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-430.png",
      "sha256": "36521c5690bff36e1cacdadfa6d61b0733940997132847e9ea354304b3a52e61",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-430.png",
      "sha256": "e2485d5bfd00ac67d7b219ecd070189094c64e9cca743f3df691dd8de4670e44",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-1024.png",
      "sha256": "4c883796fd344c1182c853ad56531a37d61685530ced1b760971893abb4917c8",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-1024.png",
      "sha256": "8776b9673c5b3582463cd17ebd7bbcab4c72c0fdb28a4dd9a0e7420244c1fe54",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-1024.png",
      "sha256": "f050e145faf0823a5667be88badcf454b3cf959622d4e63206de21e09ab0a46b",
      "syntheticOnly": true
    },
    {
      "name": "review-native-knowledge-1440.png",
      "sha256": "69bdab286a56fe8518a57d91ec48bb8e3cd34ddbfcd28be796dc0121e855ccd4",
      "syntheticOnly": true
    },
    {
      "name": "review-native-thinking-1440.png",
      "sha256": "4948e633b4baf0406315167ef0f29e507f1a6c3e83f76bd68255e64f1fe6e949",
      "syntheticOnly": true
    },
    {
      "name": "review-native-practice-1440.png",
      "sha256": "80f271fa3f3cf06cb9a0b37aee9190555f39e0ef495e223aeef171a7e9c4bfed",
      "syntheticOnly": true
    }
  ],
  "sourceSha256": {
    "src/views/admin/TextbookKnowledgeReview.vue": "f314e4707474f1fe9088f70d5c1751a7ebee553fa4db53d7bf14b508e8a506cc",
    "src/views/admin/structured-textbook-review.ts": "b7f8a855d8aa9e111f3f504ac0c4b98dc85350e160724a9826f62de9bcb55657",
    "src/components/textbook/StructuredTextbookReader.vue": "90f8214420ae128d0abfe1a9ebd0a1d5e73b971fc2c79d7616dc9f37ba8afd47",
    "src/components/textbook/TextbookQuestion.vue": "99be565b6ec1f455a90d37b89bfe81dba53583d0ea878268e5c3a974df00637d"
  }
}
```

## current synthetic screenshots

```json
[
  {
    "name": "review-native-knowledge-1024.png",
    "sha256": "4c883796fd344c1182c853ad56531a37d61685530ced1b760971893abb4917c8"
  },
  {
    "name": "review-native-knowledge-1440.png",
    "sha256": "69bdab286a56fe8518a57d91ec48bb8e3cd34ddbfcd28be796dc0121e855ccd4"
  },
  {
    "name": "review-native-knowledge-320.png",
    "sha256": "15c39475c6eec5e9fec611634f3ad1d856a1784a6ccb1b4fc68f6236838b8685"
  },
  {
    "name": "review-native-knowledge-390.png",
    "sha256": "c83377270a00ba92ef45e62b7d18ada68d839281f004d708f7176a0196a3b27a"
  },
  {
    "name": "review-native-knowledge-430.png",
    "sha256": "f806379d1094f9e88beb2102eaae570c3213e1e113a345f4e26c09744a7f18ac"
  },
  {
    "name": "review-native-practice-1024.png",
    "sha256": "f050e145faf0823a5667be88badcf454b3cf959622d4e63206de21e09ab0a46b"
  },
  {
    "name": "review-native-practice-1440.png",
    "sha256": "80f271fa3f3cf06cb9a0b37aee9190555f39e0ef495e223aeef171a7e9c4bfed"
  },
  {
    "name": "review-native-practice-320.png",
    "sha256": "a57d2578889bcfcd97cf954aef7b54fae3f96bd03ccb653359a4e94d0de18b64"
  },
  {
    "name": "review-native-practice-390.png",
    "sha256": "34569a5c5164067c9e7eb56a64482590782212532e3c8cdeb401892f9658d5e5"
  },
  {
    "name": "review-native-practice-430.png",
    "sha256": "e2485d5bfd00ac67d7b219ecd070189094c64e9cca743f3df691dd8de4670e44"
  },
  {
    "name": "review-native-thinking-1024.png",
    "sha256": "8776b9673c5b3582463cd17ebd7bbcab4c72c0fdb28a4dd9a0e7420244c1fe54"
  },
  {
    "name": "review-native-thinking-1440.png",
    "sha256": "4948e633b4baf0406315167ef0f29e507f1a6c3e83f76bd68255e64f1fe6e949"
  },
  {
    "name": "review-native-thinking-320.png",
    "sha256": "a2e579473a267e610a6ba477abf51357b640e167ffebeb3de08dd14bb1ac2fa5"
  },
  {
    "name": "review-native-thinking-390.png",
    "sha256": "b15a93a4b00407ac82b623af3e2cb0ac659418c10a209021d998030c80bddd7d"
  },
  {
    "name": "review-native-thinking-430.png",
    "sha256": "36521c5690bff36e1cacdadfa6d61b0733940997132847e9ea354304b3a52e61"
  }
]
```
