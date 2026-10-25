# #1074 普通 PDF 文件名引用的最终回归

关联 #1074，Spec AC-09。5a149f76的Spec审查发现文件名聚焦要求书名号，仍可能跨册定位；Standards无新增规则违规，但正式默认CI尚未验证。统一现有两个PDF引用入口的语法读取，带书名号和普通文件名均可定位已选教材；未选中的PDF直接拒绝，不借用同号图。生产切流、权限、RAG题卡边界未变。

最终夹具两本文件名都包含“上册”，避免仅按上下册过滤误算通过；同一最终测试重放5a149旧源，在未加书名号的八上请求发生目标错误，finally恢复新源。覆盖引用两种写法、有无图号清单、同号歧义及未选中PDF；实际RetrievalService与既有历史/意图回归共65/65、零跳过。初次夹具七上文件名是简称、不含“上册”，旧逻辑按上下册就能碰巧避错，初次红例只暴露未选PDF未拒绝；该阶段不作主要跨册复现，已补最终同例证据。

本页为合成服务测试，不代正式默认部分CI、生产模型和PDF验收。围栏仅去行末空格。

## source fingerprints

```json
{
  "backend/src/rag/retrieval.service.ts": "3245a049fb1cf75c06d93214e9aa1cabe686ea0fe8a7b2a0683883ef7704ff7f",
  "backend/test/retrieval-document-scoped-version-read.spec.ts": "c56f4f2250a3a192a1ba4d865d748b1e25587d0b67d450d221e1586217cd11ea"
}
```

## figure-bare-filename-final-red.log

```text
TAP version 13
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=14.0000
# [Nest] 38044  - 10/25/2026, 6:10:33 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=25
# [Nest] 38044  - 10/25/2026, 6:10:33 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=2
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
not ok 1 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 11.797292
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:261:22'
  failureType: 'testCodeFailure'
  error: '点名八上时不能借用七上的唯一同号图：八年级上册数学.pdf 的图1-23和全等图形定义'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: true
  actual: false
  operator: '=='
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:288:12)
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
# duration_ms 5123.6745
```

## figure-bare-filename-counterfactual.safe.json

```json
{
  "baseline": "5a149f7678978989a147ffa1802b635f8ab5dde2",
  "method": "same final test with both selected PDFs named \u4e0a\u518c; only RetrievalService restored to prior committed source and finally restored",
  "oldSourceSha256": "d4967edcc4b68f82de9d11888be80ebe38152044badfc283698fb24772228337",
  "fixedSourceSha256": "3245a049fb1cf75c06d93214e9aa1cabe686ea0fe8a7b2a0683883ef7704ff7f",
  "restoredSourceSha256": "3245a049fb1cf75c06d93214e9aa1cabe686ea0fe8a7b2a0683883ef7704ff7f",
  "redExitCode": 1
}
```

## figure-bare-filename-final-green.log

```text
TAP version 13
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=4.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=24.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=28
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=6.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=14.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=25
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=64.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=66.0000
# [Nest] 38878  - 10/25/2026, 6:11:29 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=9
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 38878  - 10/25/2026, 6:11:29 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63,64]
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 38878  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 38878  - 10/25/2026, 6:11:29 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 1 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 24.289583
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 2 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.951458
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 3 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.98925
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 4 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 2.11275
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 5 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.696791
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 6 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.413167
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 7 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 2.202417
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 8 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 6.32275
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 9 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 2.020667
  type: 'test'
  ...
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
ok 10 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 9.69525
  type: 'test'
  ...
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=12
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=23
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=24
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=7 outline_chars=320
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=158
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=72
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-2 page=12 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=26
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=5 outline_chars=286
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-3 page=14 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=110
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=457 section=2-1 page=31 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=393 section=2-E1 page=70 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=93
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=408 section=1-1 page=7 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=85
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=434 section=4-1 page=77 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=0 questionChars=94
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=437 section=4-3 page=129 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=88
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=458 section=8-3 page=69 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=439 section=1-1 page=7 bodyChunks=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=63
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=4 matched=3
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="梅岭三章" scopedResults=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=48202 documentId=479 score=12.0000
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=48201 documentId=479 score=8.0000
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=7 total_sections=6 outline_chars=465
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=2 outline_chars=348
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=258
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=42
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=12 total_sections=8 outline_chars=555
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=190
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=26
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=145
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=9
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=7 outline_chars=251
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 38879  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# Subtest: 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
ok 11 - 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
  ---
  duration_ms: 25.762167
  type: 'test'
  ...
# Subtest: 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
ok 12 - 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
  ---
  duration_ms: 2.675583
  type: 'test'
  ...
# Subtest: 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
ok 13 - 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
  ---
  duration_ms: 5.675333
  type: 'test'
  ...
# Subtest: 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
ok 14 - 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
  ---
  duration_ms: 2.079416
  type: 'test'
  ...
# Subtest: 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
ok 15 - 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
  ---
  duration_ms: 4.260167
  type: 'test'
  ...
# Subtest: 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
ok 16 - 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
  ---
  duration_ms: 1.689875
  type: 'test'
  ...
# Subtest: 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
ok 17 - 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
  ---
  duration_ms: 1.036917
  type: 'test'
  ...
# Subtest: 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
ok 18 - 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
  ---
  duration_ms: 1.762292
  type: 'test'
  ...
# Subtest: 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
ok 19 - 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
  ---
  duration_ms: 2.265375
  type: 'test'
  ...
# Subtest: 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
ok 20 - 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
  ---
  duration_ms: 2.06
  type: 'test'
  ...
# Subtest: 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
ok 21 - 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
  ---
  duration_ms: 0.997459
  type: 'test'
  ...
# Subtest: 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
ok 22 - 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
  ---
  duration_ms: 0.733542
  type: 'test'
  ...
# Subtest: OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
ok 23 - OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
  ---
  duration_ms: 0.503291
  type: 'test'
  ...
# Subtest: 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
ok 24 - 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
  ---
  duration_ms: 4.528041
  type: 'test'
  ...
# Subtest: 章节目录问题不依赖语义索引，正文问题仍需要索引
ok 25 - 章节目录问题不依赖语义索引，正文问题仍需要索引
  ---
  duration_ms: 0.248917
  type: 'test'
  ...
# Subtest: 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
ok 26 - 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
  ---
  duration_ms: 1.175792
  type: 'test'
  ...
# Subtest: 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
ok 27 - 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
  ---
  duration_ms: 0.945667
  type: 'test'
  ...
# Subtest: 小学数学裸序号根节点计为正式单元，补充栏目不误计
ok 28 - 小学数学裸序号根节点计为正式单元，补充栏目不误计
  ---
  duration_ms: 0.465791
  type: 'test'
  ...
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
ok 29 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 9.081583
  type: 'test'
  ...
# Subtest: 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
ok 30 - 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
  ---
  duration_ms: 5.6405
  type: 'test'
  ...
# Subtest: 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
ok 31 - 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
  ---
  duration_ms: 8.202542
  type: 'test'
  ...
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=65
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=477 score=80.0000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=69
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=BRIDGING-1 scopedResults=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=453 score=616.0000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=44
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=1 scopedResults=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=395 score=80.0000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=221
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=237
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=3
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=382 score=7.0000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=31
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=201
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=235
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=56
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=0 outline_chars=203
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=17
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=166
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=188
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=191
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=54
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=48
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=228
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=450 section=8-2 page=115 bodyChunks=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=57
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=5-2 scopedResults=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=49484 documentId=441 score=1096.0000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=78
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 四年级下册数学青岛版
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=111
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第十章 青藏地区 / 第二节 “中华水塔" scopedResults=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=458 score=592.0000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第四单元 / 第一章 生物与环境 / 生态系统" scopedResults=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=45413 documentId=460 score=442.0000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=248
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=16
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] exact_outline_match=false; fallback=refusal
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=19
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=2 score=0.5000
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 38880  - 10/25/2026, 6:11:29 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 38880  - 10/25/2026, 6:11:30 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=100000.5000
# Subtest: 列出某章目录时，编号示例不能误路由为单节定位
ok 32 - 列出某章目录时，编号示例不能误路由为单节定位
  ---
  duration_ms: 5.821666
  type: 'test'
  ...
# Subtest: 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
ok 33 - 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
  ---
  duration_ms: 0.171333
  type: 'test'
  ...
# Subtest: 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
ok 34 - 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
  ---
  duration_ms: 0.221625
  type: 'test'
  ...
# Subtest: 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
ok 35 - 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
  ---
  duration_ms: 0.209125
  type: 'test'
  ...
# Subtest: 英文教材不存在的 UNIT 必须返回确定性拒答
ok 36 - 英文教材不存在的 UNIT 必须返回确定性拒答
  ---
  duration_ms: 0.517041
  type: 'test'
  ...
# Subtest: ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
ok 37 - ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
  ---
  duration_ms: 0.218792
  type: 'test'
  ...
# Subtest: 含 PDF 物理起始页的父子节点定位走确定性章节定位
ok 38 - 含 PDF 物理起始页的父子节点定位走确定性章节定位
  ---
  duration_ms: 0.431041
  type: 'test'
  ...
# Subtest: 教材文件名中的中点变体必须命中同一本教材，不能误拒答
ok 39 - 教材文件名中的中点变体必须命中同一本教材，不能误拒答
  ---
  duration_ms: 0.718083
  type: 'test'
  ...
# Subtest: 语义检索移除文件名和溯源格式要求，但保留中文知识问题
ok 40 - 语义检索移除文件名和溯源格式要求，但保留中文知识问题
  ---
  duration_ms: 0.460917
  type: 'test'
  ...
# Subtest: 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
ok 41 - 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
  ---
  duration_ms: 6.685625
  type: 'test'
  ...
# Subtest: BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
ok 42 - BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
  ---
  duration_ms: 3.801125
  type: 'test'
  ...
# Subtest: 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
ok 43 - 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
  ---
  duration_ms: 1.469834
  type: 'test'
  ...
# Subtest: 目录展示同时保留统一章节码与活动单元原始任务层级
ok 44 - 目录展示同时保留统一章节码与活动单元原始任务层级
  ---
  duration_ms: 0.906583
  type: 'test'
  ...
# Subtest: 完整目录会分别统计普通小节、主题学习项和附录
ok 45 - 完整目录会分别统计普通小节、主题学习项和附录
  ---
  duration_ms: 0.291792
  type: 'test'
  ...
# Subtest: an internal chapter scope filters candidates before semantic ranking
ok 46 - an internal chapter scope filters candidates before semantic ranking
  ---
  duration_ms: 0.254542
  type: 'test'
  ...
# Subtest: 章节范围问题直接返回正式教材目录，不进入普通语义检索
ok 47 - 章节范围问题直接返回正式教材目录，不进入普通语义检索
  ---
  duration_ms: 0.811041
  type: 'test'
  ...
# Subtest: 同一教材的多个附录按标题分别展示，不被相同 label 去重
ok 48 - 同一教材的多个附录按标题分别展示，不被相同 label 去重
  ---
  duration_ms: 0.72425
  type: 'test'
  ...
# Subtest: 询问末章之后的附录名称和页码时走确定性目录检索
ok 49 - 询问末章之后的附录名称和页码时走确定性目录检索
  ---
  duration_ms: 0.717917
  type: 'test'
  ...
# Subtest: 下册目录问题只读取下册教材，不混入上册
ok 50 - 下册目录问题只读取下册教材，不混入上册
  ---
  duration_ms: 0.472666
  type: 'test'
  ...
# Subtest: 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
ok 51 - 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
  ---
  duration_ms: 1.665416
  type: 'test'
  ...
# Subtest: 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
ok 52 - 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
  ---
  duration_ms: 2.788041
  type: 'test'
  ...
# Subtest: 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
ok 53 - 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
  ---
  duration_ms: 0.436625
  type: 'test'
  ...
# Subtest: 点名小节并询问 8-几时使用目录精确定位，不调用向量
ok 54 - 点名小节并询问 8-几时使用目录精确定位，不调用向量
  ---
  duration_ms: 0.703416
  type: 'test'
  ...
# Subtest: 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
ok 55 - 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
  ---
  duration_ms: 0.1565
  type: 'test'
  ...
# Subtest: 章节正文中的“多少”不得误判为询问小节数量
ok 56 - 章节正文中的“多少”不得误判为询问小节数量
  ---
  duration_ms: 0.149208
  type: 'test'
  ...
# Subtest: 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
ok 57 - 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
  ---
  duration_ms: 1.075459
  type: 'test'
  ...
# Subtest: 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
ok 58 - 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
  ---
  duration_ms: 0.439459
  type: 'test'
  ...
# Subtest: 点名章内小节的正文问题不得被按章兜底覆盖
ok 59 - 点名章内小节的正文问题不得被按章兜底覆盖
  ---
  duration_ms: 1.727083
  type: 'test'
  ...
# Subtest: 单元与章组合层级中的正文问题不得误判为章节不存在
ok 60 - 单元与章组合层级中的正文问题不得误判为章节不存在
  ---
  duration_ms: 1.907
  type: 'test'
  ...
# Subtest: 组合层级中的单章目录请求返回对应目录，不回退正文检索
ok 61 - 组合层级中的单章目录请求返回对应目录，不回退正文检索
  ---
  duration_ms: 0.880209
  type: 'test'
  ...
# Subtest: 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
ok 62 - 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
  ---
  duration_ms: 0.390375
  type: 'test'
  ...
# Subtest: 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
ok 63 - 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
  ---
  duration_ms: 0.748583
  type: 'test'
  ...
# Subtest: 明确询问教材原文时优先从正式教材 PDF 检索
ok 64 - 明确询问教材原文时优先从正式教材 PDF 检索
  ---
  duration_ms: 0.944333
  type: 'test'
  ...
# Subtest: 多个关键概念共同命中优先于通用词重复出现
ok 65 - 多个关键概念共同命中优先于通用词重复出现
  ---
  duration_ms: 5.528667
  type: 'test'
  ...
1..65
# tests 65
# suites 0
# pass 65
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7613.527166
```

## 最终代码同提交真实 HTTP 复验

干净8f646861a8d5b0655b6f14e84f72723205da7c77，普通文件名语法修复后再次执行既有Nest/临时PG教材用例1/1，零跳过。同版图页、共页、授权拒绝及ready内容不变仍通过；不代正式默认CI。

### review-native-http-8f64.log

SHA256：`92646e20232cf3ccd21759b59b2cb067608a7ddcda5f0258e74e2e42d1ce6657`。

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 1252.600125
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
# duration_ms 14472.485208
```

### review-native-http-8f64.json

SHA256：`b118eceb864fdab325a46df586c59b31119d2124ebe724c71fca198e94821dc9`。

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
      "fileHash": "0096ecd70647d9bd8de6c209aaa9ff92a89312373d6d57fd1bb0e58bbd452882",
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
    "authorizedFileSha256": "0096ecd70647d9bd8de6c209aaa9ff92a89312373d6d57fd1bb0e58bbd452882",
    "replayedSameVersion": true
  },
  "commit": "8f646861a8d5b0655b6f14e84f72723205da7c77",
  "environment": {
    "database": "isolated local PostgreSQL only",
    "service": "Nest HTTP fixture with deterministic vector and quality gates",
    "sourcePdf": "synthetic two-page fixture"
  },
  "sourceBundle": {
    "status": 201,
    "bundleRef": "curriculum-source-bundle:e945ca73-1386-4739-8a1e-8112e3849515"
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

## 同一复核页面的九年级兼容检查

现有完整Grade9受控浏览器回归1/1、零跳过，覆盖其既有五宽只读/复核及来源入口，不因七上新版选择值改变旧教材行为。测试源码SHA256：`756d9414a7bd877884bf250cc5706ef4fa4d0de73d7a0c3f3d8f1c2bd3af8315`。未修改该回归的判据。

```text
TAP version 13
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: Grade 9 reviewable textbook entry and ordinary body warning stay usable at release widths
ok 1 - Grade 9 reviewable textbook entry and ordinary body warning stay usable at release widths
  ---
  duration_ms: 25555.730291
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
# duration_ms 25650.7115
```
