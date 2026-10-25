# #1074 共页、图号、自然定义及按需原书的原始回归证据

围栏日志仅去除行末空格以符合仓库格式；SHA256 对应原始运行文件字节。
关联 #1074，Spec AC-09。全部夹具为合成内容，不含真实教材、学生或票据。首轮独立审查因证据不全未通过，本页补齐原始输出而非仅列成功摘要。共页和自然定义红例分别命中25≠26与89≠9；独立图号红例保留共页及定义修复，仅移除当前图号提前定位，实际 RetrievalService 回退语义结果23而非24，恢复后绿。该隔离反事实不是整份历史基线运行，夹具及期待值未改；临时源码经finally恢复，前后哈希见原始JSON。

来源打开单测红例来自旧整册file调用，新期望fileUrl；绿例27/27。浏览器五宽及真实HTTP读回另附，不以这些单测替代。

## figure-overlap-red.log

SHA256：`c30ee235c70ae3e0cefd763bf5b103eeb562083e225150db7f48edef808a4605`。

```text
TAP version 13
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92287  - 10/25/2026, 4:20:22 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 1 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 11.449
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 2 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.854625
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 3 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.38225
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 4 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 1.125833
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 5 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.271291
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 6 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.097667
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 7 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 0.769917
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
not ok 8 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 4.239083
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:219:22'
  failureType: 'testCodeFailure'
  error: |-
    本节原练习延伸到与下节共用的26页

    25 !== 26

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 26
  actual: 25
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:236:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..8
# tests 8
# suites 0
# pass 7
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 709.596833
```

## natural-definition-red.log

SHA256：`e3508609a72ddbec82edffc387478746e96b556d2a04f8c01a0f3fcc9fb37ea5`。

```text
TAP version 13
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=24.0000
# [Nest] 89420  - 10/25/2026, 4:35:00 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=4.0000
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 1 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 24.584166
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 2 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 1.412291
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 3 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.955708
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 4 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 0.520334
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 5 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.301375
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 6 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.27675
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 7 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 1.03775
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 8 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 4.919958
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
not ok 9 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 10.125458
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:250:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    89 !== 9

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 9
  actual: 89
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:260:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..9
# tests 9
# suites 0
# pass 8
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10020.734291
```

## primary-pages-targeted-green.log

SHA256：`89a95ff99164931e455670b0d9d690e5263482a7d8a880680f671ffeb0986d5a`。

```text
TAP version 13
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=4.0000
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=24.0000
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=28
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 65580  - 10/25/2026, 5:22:09 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=6.0000
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 1 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 18.607375
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 2 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 2.002041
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
# duration_ms 9377.812541
```

## figure-counterfactual.safe.json

SHA256：`c5a445fad08b5e2a93fd019c0b0aa1bf5f63cac40e9bba5e8984fb00e1cd18fa`。

```json
{
  "commit": "4ae6ba20c9eefa880f82aa40f7d644bf0bc76cfd",
  "method": "same tracked native fixture; only figure-lookup early return reverted to prior semantic fallback, other fixes retained; optional chaining changes missing-result crash to explicit expected-page assertion; no expected values or fixture changed",
  "fixedSourceSha256": "1099d746b124021ac505fd088867ac0449f1f7cb148266697b99f68999ed2d1f",
  "harnessSha256": "499a5a6a5196126e0915983ea11ca07785c780f8a2deb1570d2bfb1622240604",
  "counterfactualSourceSha256": "fc3b6df1b1bbb90314d4400f6b5ee0be663e1ff782089dd499a5f29f427d3d06",
  "redExitCode": 1,
  "restoredSourceSha256": "1099d746b124021ac505fd088867ac0449f1f7cb148266697b99f68999ed2d1f",
  "greenExitCode": 0
}
```

## figure-counterfactual.spec.ts

SHA256：`499a5a6a5196126e0915983ea11ca07785c780f8a2deb1570d2bfb1622240604`。

```typescript
require(process.cwd()+'/node_modules/reflect-metadata');
const {test}=require('node:test');const assert=require('node:assert/strict');const {RetrievalService}=require(process.cwd()+'/src/rag/retrieval.service');const {OutlineService}=require(process.cwd()+'/src/outline/outline.service');
function grade7Pdf() {
  const fileHash = '6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea'
  return { id: 522, knowledgeBaseId: 63, fileName: '七上数学.pdf', fileType: 'pdf', fileHash, currentReadyVersionId: 27, _count: { chunks: 0 },
    currentReadyVersion: { id: 27, status: 'ready', parserVersion: 'codex-structured-textbook-rag/v3', sourceFileHash: fileHash, sourceFileNameSnapshot: '七上数学.pdf', sourceFileType: 'pdf', _count: { chunks: 39 }, retrievalPointer: { embeddingGenerationId: 31 } } }
}

test('native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片', async () => {
  const pdf = grade7Pdf()
  const chapters = [{ title: '第一章 三角形', lessons: [{ lessonRef: 'lesson:1-2', sectionCode: '1-2', title: '图形的全等' }, { lessonRef: 'lesson:1-3', sectionCode: '1-3', title: '全等的条件' }] }]
  const structured = { schemaVersion: 'xiangyang.structured-textbook-rag/v3', chapters, figures: [{ caption: '图1-23', figureRef: 'fixture:f1', physicalPageNumber: 24, description: '不得把题卡或描述加入普通RAG', dataUrl: 'data:image/webp;base64,PRIVATE' }] }
  const sources = [{ pageNumber: 23, metadata: { lessonRef: 'lesson:1-2', sourcePages: [23,24,25,26], sourceOnly: true } }, { pageNumber: 26, metadata: { lessonRef: 'lesson:1-3', sourcePages: [26,27], sourceOnly: true } }]
  const chunks = [{ id: 71, chunkIndex: 0, documentVersionId: 27, documentVersion: { documentId: 522 }, content: '能够完全重合的两个图形称为全等图形。', metadata: { sectionCode: '1-2', sectionPath: '图形的全等', pageStart: 23, pageEnd: 25 } }]
  const prisma: any = {
    knowledgeDocument: { findMany: async () => [pdf] }, documentOutlineVersion: { findMany: async () => [] },
    knowledgeDocumentVersion: { findFirst: async () => ({ artifactManifest: { structuredTextbook: structured } }) },
    documentVersionContent: { findMany: async () => sources }, documentVersionChunk: { findMany: async () => chunks },
    knowledgeChunk: { findMany: async () => [] }, knowledgeEmbedding: { findMany: async () => [] },
  }
  const before = structuredClone({ structured, sources, chunks })
  const outline = new OutlineService(prisma)
  const service = new RetrievalService(prisma, { areKnowledgeBasesReady: async () => true, isLexicalMode: () => true } as any, outline)
  const located = await service.retrieve('请定位本册1-2图形的全等，告诉我原文的PDF物理页范围和来源。', [63])
  assert.equal(located[0].pageEnd, 26, '本节原练习延伸到与下节共用的26页')
  const figure = await service.retrieve('七上数学图1-23如何判断？请说明是否看到原图，并给出本册PDF物理页。', [63])
  assert.equal(figure[0]?.pageStart, 24)
  assert.equal(figure[0].pageEnd, 24)
  assert.equal(figure[0].documentVersionId, 27)
  assert.equal(figure[0].chunkId, 71)
  assert.match(figure[0].content, /图1-23.*PDF.*24/)
  assert.match(figure[0].content, /未传.*图像.*不能.*看过/)
  assert.doesNotMatch(figure[0].content, /PRIVATE|不得把题卡|data:image/)
  structured.figures.push({ ...structured.figures[0], figureRef: 'fixture:ambiguous', physicalPageNumber: 30 })
  const ambiguous = await service.retrieve('图1-23在第几页？', [63])
  assert.ok(ambiguous.every(row => row.retrievalKind !== 'figure_location'), '同图号不唯一不能假报准确定位')
  structured.figures.pop()
  assert.deepEqual({ structured, sources, chunks }, before)
})
```

## figure-counterfactual-red.log

SHA256：`0fe5d469b24e51871744cb570597de5722c11d26a8ccd24b41c8b0d8de47b229`。

```text
TAP version 13
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 41393  - 10/25/2026, 5:20:18 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
not ok 1 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 17.059791
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/figure-counterfactual.spec.ts:11:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    23 !== 24

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 24
  actual: 23
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/figure-counterfactual.spec.ts:27:10)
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
# duration_ms 1439.738
```

## figure-counterfactual-green.log

SHA256：`2773500e743956b62f0d5fed0ea2c108977b1232242179ce7a441f57a463a626`。

```text
TAP version 13
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 41467  - 10/25/2026, 5:20:19 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 1 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 12.143875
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
# duration_ms 982.314166
```

## source-range-red.log

SHA256：`e7fa68ed2753c3cbc2ee11f99e6e824415ea8fe9adee99684bbfd03cffb2cd7d`。

```text
TAP version 13
# Subtest: PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
not ok 1 - PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
  ---
  duration_ms: 3.071708
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/coach-preview.spec.mjs:50:1'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    'file' !== 'fileUrl'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 'fileUrl'
  actual: 'file'
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (file:///Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/frontend/test/coach-preview.spec.mjs:55:10)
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
# duration_ms 152.700667
```

## source-range-green.log

SHA256：`ac0349eba5326feb861e4910b1ab754b5752f08737ffcd564b2e71c2dd203ec3`。

```text
TAP version 13
# (node:97224) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: close A then open B: stale result neither overwrites B nor ends its loading
ok 1 - close A then open B: stale result neither overwrites B nor ends its loading
  ---
  duration_ms: 2.563542
  type: 'test'
  ...
# Subtest: newest response wins across both readers even when older request fails last
ok 2 - newest response wins across both readers even when older request fails last
  ---
  duration_ms: 0.541375
  type: 'test'
  ...
# Subtest: close isolates late docx responses
ok 3 - close isolates late docx responses
  ---
  duration_ms: 0.859667
  type: 'test'
  ...
# Subtest: close isolates late pdf responses
ok 4 - close isolates late pdf responses
  ---
  duration_ms: 3.561459
  type: 'test'
  ...
# Subtest: identity isolates late docx responses
ok 5 - identity isolates late docx responses
  ---
  duration_ms: 1.17975
  type: 'test'
  ...
# Subtest: identity isolates late pdf responses
ok 6 - identity isolates late pdf responses
  ---
  duration_ms: 0.655583
  type: 'test'
  ...
# Subtest: dispose isolates late docx responses
ok 7 - dispose isolates late docx responses
  ---
  duration_ms: 0.343375
  type: 'test'
  ...
# Subtest: dispose isolates late pdf responses
ok 8 - dispose isolates late pdf responses
  ---
  duration_ms: 0.406625
  type: 'test'
  ...
# Subtest: historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
ok 9 - historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
  ---
  duration_ms: 0.666834
  type: 'test'
  ...
# Subtest: HTTP 403 is visible as failed; reopening can recover
ok 10 - HTTP 403 is visible as failed; reopening can recover
  ---
  duration_ms: 0.471667
  type: 'test'
  ...
# Subtest: HTTP 500 is visible as failed; reopening can recover
ok 11 - HTTP 500 is visible as failed; reopening can recover
  ---
  duration_ms: 0.225084
  type: 'test'
  ...
# Subtest: malformed content is a failure instead of an empty successful preview
ok 12 - malformed content is a failure instead of an empty successful preview
  ---
  duration_ms: 0.121375
  type: 'test'
  ...
# Subtest: blocked popup reports failure without starting file request
ok 13 - blocked popup reports failure without starting file request
  ---
  duration_ms: 0.079959
  type: 'test'
  ...
# Subtest: opening an image cancels text work; attachment PDF retains direct URL behavior
ok 14 - opening an image cancels text work; attachment PDF retains direct URL behavior
  ---
  duration_ms: 0.105917
  type: 'test'
  ...
# Subtest: PDF object URL expires once after ten minutes
ok 15 - PDF object URL expires once after ten minutes
  ---
  duration_ms: 0.661292
  type: 'test'
  ...
# Subtest: PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
ok 16 - PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
  ---
  duration_ms: 0.3825
  type: 'test'
  ...
# Subtest: close isolates late PDF source URLs
ok 17 - close isolates late PDF source URLs
  ---
  duration_ms: 0.19725
  type: 'test'
  ...
# Subtest: identity isolates late PDF source URLs
ok 18 - identity isolates late PDF source URLs
  ---
  duration_ms: 1.416625
  type: 'test'
  ...
# Subtest: dispose isolates late PDF source URLs
ok 19 - dispose isolates late PDF source URLs
  ---
  duration_ms: 0.684875
  type: 'test'
  ...
# Subtest: URL授权失败不退回整册下载；关闭失败弹窗后重开取得新链接并恢复
ok 20 - URL授权失败不退回整册下载；关闭失败弹窗后重开取得新链接并恢复
  ---
  duration_ms: 0.391542
  type: 'test'
  ...
# Subtest: blocked source popup does not request a URL or download a Blob
ok 21 - blocked source popup does not request a URL or download a Blob
  ---
  duration_ms: 0.153333
  type: 'test'
  ...
# Subtest: 来源快照只把严格 canonical refs 或安全旧数字快照投影为读取参数
ok 22 - 来源快照只把严格 canonical refs 或安全旧数字快照投影为读取参数
  ---
  duration_ms: 2.367709
  type: 'test'
  ...
# Subtest: 来源显示卡片只保留完整、去重的安全快照
ok 23 - 来源显示卡片只保留完整、去重的安全快照
  ---
  duration_ms: 0.671208
  type: 'test'
  ...
# Subtest: V1/V2 source cards only consume shared decoded citations before canonical reads
ok 24 - V1/V2 source cards only consume shared decoded citations before canonical reads
  ---
  duration_ms: 0.687417
  type: 'test'
  ...
# Subtest: 短期来源URL复用同一canonical文档、哈希、历史版本与取消信号
ok 25 - 短期来源URL复用同一canonical文档、哈希、历史版本与取消信号
  ---
  duration_ms: 1.217584
  type: 'test'
  ...
# Subtest: 短期来源URL不接受非法引用或历史版本，且校验在I/O之前
ok 26 - 短期来源URL不接受非法引用或历史版本，且校验在I/O之前
  ---
  duration_ms: 0.447291
  type: 'test'
  ...
# Subtest: 短期来源URL必须是本次文档的唯一非空ticket路径，拒绝外链、错页目标和畸形到期字段
ok 27 - 短期来源URL必须是本次文档的唯一非空ticket路径，拒绝外链、错页目标和畸形到期字段
  ---
  duration_ms: 0.855333
  type: 'test'
  ...
1..27
# tests 27
# suites 0
# pass 27
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 208.84125
```
