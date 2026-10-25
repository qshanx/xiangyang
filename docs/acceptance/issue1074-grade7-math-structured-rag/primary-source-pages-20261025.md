# #1074 本节原栏目与前置知识的页域区分

线上1b4b7dea实际验收发现1-4目录起页24、3-3起页85。原书目录、物理40页（印刷33）/物理92页（印刷85）图像已只读核对：这两节主栏目起页分别为40/92；早页是知识点复用前置依据，原文并未损坏。原书和生产截图保留私有目录，不上传Git。

原生v3编译器明确允许应用知识点引用早节定义；此类解释source-block有ragEligible:true，本节活动/例题/练习等原栏目为sourceOnly:true。共享OutlineService只读优先原栏目页域，无原栏目才沿用全部来源页。目录和章节定位同步纠正；知识点依据仍回到24/85，不能删除、移挂、伪造原始引用或修改ready内容。

合并前验证保持AC-09；AC-06阅读组件和全部前端源码相对1b未变，复用主干正式五宽证据。AC-08最终新版本页面/教练/截图仍在本轮发布后继续，不宣称已完成。正式CI默认入口随后按实际影响选backend，不运行full；本页的定向结果不是发布证明。

## 干净执行与同例对照

```json
{
  "head": "5aa857a2db0de64449b6e67175c09fcfb5dc7b7d",
  "startedAt": "2026-10-25T07:40:08.755549+00:00",
  "clean": true,
  "files": {
    "backend/src/outline/outline.service.ts": "33990c5dbb69e60633babd0e6b42aa3ec12acc13ce861df42b1145af84422d3d",
    "backend/test/retrieval-document-scoped-version-read.spec.ts": "dac7e7f00ac0ff6a97fc8a18928c4a3214ddcd2ae884cfff4bfcae58c0c7a6e2",
    "backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts": "a533e01d41df54f5a89966d55278e425765bd0e88787bc22b53a61fb43b1d7f1"
  },
  "completedAt": "2026-10-25T07:45:38.374036+00:00",
  "sourceInputsUnchanged": true,
  "unit": {
    "pass": 23,
    "fail": 0,
    "skip": 0
  },
  "realHttpPostgres": {
    "pass": 1,
    "fail": 0,
    "skip": 0
  },
  "counterfactual": {
    "deployedHead": "1b4b7deaf07babd6b11467ba5e7ea934355be31c",
    "originalOutlineSha256": "7dafeb2d69189f726df7c0015b715fbd96335472ef8afd373de5b5aae3b74073",
    "failure": "same natural HTTP fixture: second lesson actual1 vs expected2; target assertions unchanged",
    "restoredOutlineSha256": "33990c5dbb69e60633babd0e6b42aa3ec12acc13ce861df42b1145af84422d3d"
  }
}
```

## 真实V18的38个目录项与原书目录比对

以下只读实际OutlineService对同版2195项缓存投影，未替换其页域逻辑；Prisma读取适配为同版缓存，章节chunk范围不在此比对范围，原内容保持。原书目录物理6/7页的38个印刷页号按已核对的7页偏移逐项比较，全部吻合；只记录结构代码/页码，不提交原书正文。

```json
{
  "sourceSha256": "6eb27c9dcc379a0250ab0340853351b4cedd28d7fd5e45d5079f397e35043aea",
  "method": "real OutlineService over same immutable V18 readback; original TOC physical6/7; printed+7 independently checked at physical40/printed33 and92/85",
  "lessons": 38,
  "mismatches": 0,
  "rows": [
    {
      "sectionCode": "1-1",
      "pageNumber": 9,
      "tocPhysicalPage": 9,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "1-2",
      "pageNumber": 23,
      "tocPhysicalPage": 23,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "1-3",
      "pageNumber": 26,
      "tocPhysicalPage": 26,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "1-4",
      "pageNumber": 40,
      "tocPhysicalPage": 40,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "1-5",
      "pageNumber": 43,
      "tocPhysicalPage": 43,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "1-6",
      "pageNumber": 46,
      "tocPhysicalPage": 46,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "1-7",
      "pageNumber": 46,
      "tocPhysicalPage": 46,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "2-1",
      "pageNumber": 51,
      "tocPhysicalPage": 51,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "2-2",
      "pageNumber": 57,
      "tocPhysicalPage": 57,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "2-3",
      "pageNumber": 69,
      "tocPhysicalPage": 69,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "2-4",
      "pageNumber": 72,
      "tocPhysicalPage": 72,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "2-5",
      "pageNumber": 75,
      "tocPhysicalPage": 75,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "2-6",
      "pageNumber": 75,
      "tocPhysicalPage": 75,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "3-1",
      "pageNumber": 81,
      "tocPhysicalPage": 81,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "3-2",
      "pageNumber": 88,
      "tocPhysicalPage": 88,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "3-3",
      "pageNumber": 92,
      "tocPhysicalPage": 92,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "3-4",
      "pageNumber": 97,
      "tocPhysicalPage": 97,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "3-5",
      "pageNumber": 97,
      "tocPhysicalPage": 97,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "4-1",
      "pageNumber": 103,
      "tocPhysicalPage": 103,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "4-2",
      "pageNumber": 108,
      "tocPhysicalPage": 108,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "4-3",
      "pageNumber": 119,
      "tocPhysicalPage": 119,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "4-4",
      "pageNumber": 121,
      "tocPhysicalPage": 121,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "4-5",
      "pageNumber": 127,
      "tocPhysicalPage": 127,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "4-6",
      "pageNumber": 128,
      "tocPhysicalPage": 128,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "5-1",
      "pageNumber": 133,
      "tocPhysicalPage": 133,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "5-2",
      "pageNumber": 138,
      "tocPhysicalPage": 138,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "5-3",
      "pageNumber": 151,
      "tocPhysicalPage": 151,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "5-4",
      "pageNumber": 158,
      "tocPhysicalPage": 158,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "5-5",
      "pageNumber": 158,
      "tocPhysicalPage": 158,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "6-1",
      "pageNumber": 163,
      "tocPhysicalPage": 163,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "6-2",
      "pageNumber": 167,
      "tocPhysicalPage": 167,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "6-3",
      "pageNumber": 178,
      "tocPhysicalPage": 178,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "6-4",
      "pageNumber": 184,
      "tocPhysicalPage": 184,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "6-5",
      "pageNumber": 194,
      "tocPhysicalPage": 194,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "6-6",
      "pageNumber": 195,
      "tocPhysicalPage": 195,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "P1-1",
      "pageNumber": 201,
      "tocPhysicalPage": 201,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "P1-2",
      "pageNumber": 203,
      "tocPhysicalPage": 203,
      "matchesOriginalToc": true
    },
    {
      "sectionCode": "TOTAL-1",
      "pageNumber": 204,
      "tocPhysicalPage": 204,
      "matchesOriginalToc": true
    }
  ]
}
```

## 实际检索同例旧源目标失败

```text
TAP version 13
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 80025  - 10/25/2026, 3:33:27 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 1 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 11.530125
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 2 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 1.093208
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 3 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.579958
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 4 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 0.656917
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 5 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.333166
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 6 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.2185
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
not ok 7 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 4.246958
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:176:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected
    
      [
        [
    +     24,
    -     40,
          43
        ],
        [
    +     85
    -     92
        ],
        [
          103
        ]
      ]
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    0:
      0: 40
      1: 43
    1:
      0: 92
    2:
      0: 103
  actual:
    0:
      0: 24
      1: 43
    1:
      0: 85
    2:
      0: 103
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:206:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..7
# tests 7
# suites 0
# pass 6
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3527.810875

```

## 实际检索23/23

```text
TAP version 13
# Subtest: 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
ok 1 - 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
  ---
  duration_ms: 2.548708
  type: 'test'
  ...
# Subtest: 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
ok 2 - 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
  ---
  duration_ms: 0.98225
  type: 'test'
  ...
# Subtest: document preview reads current ready version blocks and never falls back to legacy blocks
ok 3 - document preview reads current ready version blocks and never falls back to legacy blocks
  ---
  duration_ms: 1.2475
  type: 'test'
  ...
# Subtest: versioned document content cannot be saved through the legacy editor
ok 4 - versioned document content cannot be saved through the legacy editor
  ---
  duration_ms: 0.514917
  type: 'test'
  ...
# Subtest: document preview rejects a broken current version instead of exposing legacy content
ok 5 - document preview rejects a broken current version instead of exposing legacy content
  ---
  duration_ms: 0.245833
  type: 'test'
  ...
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4954  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 6 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 18.306875
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 7 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.723875
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 8 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.394167
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 9 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 1.473541
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 10 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.577541
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 11 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.662042
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 12 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 2.701875
  type: 'test'
  ...
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 4955  - 10/25/2026, 3:40:17 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 4955  - 10/25/2026, 3:40:17 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 13 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 1.985084
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 14 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 1.63725
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 15 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.39025
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 16 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 0.364
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 17 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 16.194959
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 18 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 4.458583
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 19 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 1.749125
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 20 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 0.976792
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 21 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.772791
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 22 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 26.991542
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 23 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 13.567041
  type: 'test'
  ...
1..23
# tests 23
# suites 0
# pass 23
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 10784.959625

```

## 正常业务HTTP导入＋PostgreSQL同例旧源目标失败

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
not ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 1870.650375
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:207:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected
    ... Skipped lines
    
      [
        {
          chapterLabel: '第一章',
          chapterTitle: '图形初步',
          pageEnd: 2,
    ...
              '跨节回顾',
    +         1
    -         2
            ]
          ]
        }
      ]
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    0:
      chapterLabel: '第一章'
      chapterTitle: '图形初步'
      pageStart: 1
      pageEnd: 2
      sections:
        0:
          0: '1-1'
          1: '图形的全等'
          2: 1
        1:
          0: '1-2'
          1: '跨节回顾'
          2: 2
  actual:
    0:
      chapterLabel: '第一章'
      chapterTitle: '图形初步'
      pageStart: 1
      pageEnd: 2
      sections:
        0:
          0: '1-1'
          1: '图形的全等'
          2: 1
        1:
          0: '1-2'
          1: '跨节回顾'
          2: 1
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:663:12)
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
# duration_ms 18930.66225

CI 被新增失败阻断（1 项）：
- isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version

```

## 正常业务HTTP导入＋PostgreSQL修复后1/1

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 1586.99375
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
# duration_ms 15739.888417

```

## 同提交真实HTTP读回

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
      "versionOutlineRows": 0,
      "activeGrantStatus": 200,
      "inactiveGrantStatus": 403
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
    "authorizedFileSha256": "f2672b3802b42ad99e7b012050dce1613bde272b30449090e3d267bf0bc194f8",
    "replayedSameVersion": true
  },
  "commit": "5aa857a2db0de64449b6e67175c09fcfb5dc7b7d",
  "environment": {
    "database": "isolated local PostgreSQL only",
    "service": "Nest HTTP fixture with deterministic vector and quality gates",
    "sourcePdf": "synthetic two-page fixture"
  },
  "sourceBundle": {
    "status": 201,
    "bundleRef": "curriculum-source-bundle:315a4a34-a96f-41e6-b647-75b501aa1a80"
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

早期私有工具的相对路径/模块查找错误不计产品红例。真实业务红例均明确到达错误页码断言。旧源码HTTP运行只暂换本任务源文件，finally已逐字节恢复；未创建/修改ready元数据。


## 同页接续与图号定位补正

真实生产8组请求均收到done且保存完成，但语义核对仍有失败：1-2定位23–25截掉同页26的练习；图1-23未能报出清单已声明的24页；第一章复现早页目录问题。协议完成不代表AC-08通过。已取消本任务仍在排队的3673 CI，未中断其他任务，不将其计为成功。

同例实际OutlineService/RetrievalService红例7通过1失败，精确为25!==26；保留原栏目pageEnd后，不依赖下一节起页减一。v3图号只读当前manifest的唯一caption/physicalPageNumber，仅附定位与未传像素说明，使用同版覆盖该页的真实chunk；不复制图描述、题卡或图片。SourceCitation对图号定位保留准确页而不是合并chunk的全页范围。歧义图号不返回伪造定位，其他解析器不新增图定位行为。

本轮定向实际服务38/38，真实HTTP/隔离PostgreSQL1/1。HTTP夹具经正常导入构建native版本，sourceOnly原解与下节共用第2页；actual RetrievalService + SourceCitationService从落库清单取图1-1精确第1页（底层chunk跨两页），versionRef/sourceHash保持，全部ready contents深比较不变。初次HTTP尝试因沙箱EPERM未启动；随后测试类型可空错误修正为undefined，均不记通过。未运行全量；正式CI证明随后另补。

源码及原始证据摘要：

```json
{
  "sourceSha256": {
    "backend/src/outline/outline.service.ts": "18022a6839120791999be2572d2f1f7223478aa94bee82b985c10ff2175e6805",
    "backend/src/rag/retrieval.service.ts": "fa4a5346910901da6bf3f45f039cc621cc4548c1ea5021ffab807fc65f973be5",
    "backend/src/rag/source-citation.service.ts": "94ef6246bfef538916b11a0c63b5f0f1b0a1198cce188b70a2f9d0f785c11316",
    "backend/test/retrieval-document-scoped-version-read.spec.ts": "32d21ee20b0055a144544b5fe0a225fe7cb292ddfe8433c69c702e2de2fcdbc3",
    "backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts": "74985e8ca398a06b84a1137fd7a66408957adbfd29e5c6068a488bd401e562e2"
  },
  "privateLogSha256": {
    "figure-overlap-red.log": "c30ee235c70ae3e0cefd763bf5b103eeb562083e225150db7f48edef808a4605",
    "figure-overlap-green-typed.log": "c1494e8b19b030de4a2032ae8e0567cb77548ae447e0f0839628b57191e567e0",
    "figure-overlap-http-green.log": "63ec54dd06c2616589445330dd408833d6ebb61dcdc719cc1d6c54dc5afc20f9"
  },
  "unit": {
    "tests": 38,
    "pass": 38,
    "fail": 0,
    "skip": 0
  },
  "realHttpPostgres": {
    "tests": 1,
    "pass": 1,
    "fail": 0,
    "skip": 0
  },
  "worktreeState": "targeted diagnostics before clean commit; not a formal release proof"
}
```

## 学生自然问法的定义排序

正式网页会话1023实际选中当前七上数学，以“三角形是什么？我刚开始学，有点分不清”开始并自然追问。回复定义正确但原定义p9未排入其来源首项；最小实际服务同例旧排名89、新排名9。仅在当前v3既有候选中，将“X是什么/什么是X”对应“叫作/称为X”的精确定义优先；不新增来源、不改分块或向量、不改变其他解析器，最新追问不沿用历史定义。定向39/39，正式CI另附。真实模型自造等面积例子曾算错，学生指出后正确承认并用底4高2修正；此错误和恢复保留，不能宣称本轮生产语义零错。

```json
{
  "tests": 39,
  "pass": 39,
  "fail": 0,
  "skip": 0,
  "sourceSha256": "1099d746b124021ac505fd088867ac0449f1f7cb148266697b99f68999ed2d1f",
  "testSha256": "c8559088c4fe2ac8da8f7a9d726c8c2b501ab6217db484bab9eb7ca72dfd1267",
  "redLogSha256": "e3508609a72ddbec82edffc387478746e96b556d2a04f8c01a0f3fcc9fb37ea5",
  "greenLogSha256": "d50d756b0616e028d26de1473bcca78f1f05680404c3f462bf5932678030bbcb"
}
```
