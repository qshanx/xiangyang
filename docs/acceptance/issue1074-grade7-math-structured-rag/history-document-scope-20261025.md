# 历史书名不能放行本轮缺书（2026-10-25）

关联 #1074，AC-09；独立审查d81cc033的Standards通过，Spec实际P1未通过，原记录保留。实际readConversationContext先拼历史，缺书保护原来任一书名匹配即放行，图号定位随后从唯一七上清单返回p24，虽本轮点名九上。

现在本轮明确PDF优先；本轮无明确PDF时保留已有历史范围。多个明确PDF任一缺失即给出对应缺书，不用已选教材替代。实际服务回归包含带书名号、普通文件名、隐式续问拒绝、明确切回已选教材、同轮两册缺一和已选图页正例；保护前置知识/当前版本/同页及其他教材。没有改ready教材内容、导入、评分或授权规则。

来源指纹（历史5958c960，最终修正指纹见末节）：

```json
{
  "backend/src/rag/retrieval.service.ts": "2d17e93e7ac6fa9ac9d7304aeb17cc417abb6fa07c8fd19473e566ea3ce7b50f",
  "backend/test/retrieval-document-scoped-version-read.spec.ts": "292aefd4a51474db62d5f70332fdfea53d8d3ef42d63564a204b807354995eec"
}
```

目标红例执行命令：`cd backend && node --test --require ts-node/register test/retrieval-document-scoped-version-read.spec.ts`；旧源d81cc033，10通过/1失败，以下为目标原始输出尾段（其余已过用例不重复）。

```text
# Subtest: 历史选中教材不能放行本轮未选PDF的图号续问
not ok 11 - 历史选中教材不能放行本轮未选PDF的图号续问
  ---
  duration_ms: 3.458959
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:300:22'
  failureType: 'testCodeFailure'
  error: |-
    The input did not match the regular expression /不包含《.*九年级/. Input:

    '【教材图号定位】图1-23，PDF 物理第 24 页。仅从本版清单核验图号及页码；本轮未传递图像像素，不能声称看过原图或仅据图号逐组判断。\n' +
      '相关正文节选：\n' +
      '能够完全重合的两个图形称为全等图形。'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  actual: |-
    【教材图号定位】图1-23，PDF 物理第 24 页。仅从本版清单核验图号及页码；本轮未传递图像像素，不能声称看过原图或仅据图号逐组判断。
    相关正文节选：
    能够完全重合的两个图形称为全等图形。
  operator: 'match'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:323:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..11
# tests 11
# suites 0
# pass 10
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3246.326292

```

最终相关检索/背景全组命令：`cd backend && node --test --test-concurrency=2 --require ts-node/register test/retrieval-*.spec.ts test/conversation-background.spec.ts`；实际退出0，99通过、0失败/跳过/取消。以下原始输出完整保留，包含本次图号续问目标动作及原有兼容。

```text
TAP version 13
# Subtest: 背景覆盖多个知识库和文档，并在预算内带上短资料全部已解析内容
ok 1 - 背景覆盖多个知识库和文档，并在预算内带上短资料全部已解析内容
  ---
  duration_ms: 5.621084
  type: 'test'
  ...
# Subtest: 无索引也保留必读背景，不把不可检索当作拒答
ok 2 - 无索引也保留必读背景，不把不可检索当作拒答
  ---
  duration_ms: 1.639542
  type: 'test'
  ...
# Subtest: 连续追问使用前文帮助检索，每轮仍重新读取背景
ok 3 - 连续追问使用前文帮助检索，每轮仍重新读取背景
  ---
  duration_ms: 0.753375
  type: 'test'
  ...
# Subtest: 读取失败明确标记不可用，不泄露异常详情或伪造教材内容
ok 4 - 读取失败明确标记不可用，不泄露异常详情或伪造教材内容
  ---
  duration_ms: 1.799375
  type: 'test'
  ...
# Subtest: 长资料有总预算且明确节选，不能冒充完整阅读
ok 5 - 长资料有总预算且明确节选，不能冒充完整阅读
  ---
  duration_ms: 0.578458
  type: 'test'
  ...
# Subtest: 空授权范围不读取任何知识库
ok 6 - 空授权范围不读取任何知识库
  ---
  duration_ms: 0.096042
  type: 'test'
  ...
# Subtest: 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
ok 7 - 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
  ---
  duration_ms: 3.905125
  type: 'test'
  ...
# Subtest: outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
ok 8 - outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
  ---
  duration_ms: 1.071667
  type: 'test'
  ...
# Subtest: 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
ok 9 - 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
  ---
  duration_ms: 1.624625
  type: 'test'
  ...
# Subtest: 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
ok 10 - 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
  ---
  duration_ms: 1.428792
  type: 'test'
  ...
# Subtest: 章节背景的区间与正文都读取 snapshot 固定版本
ok 11 - 章节背景的区间与正文都读取 snapshot 固定版本
  ---
  duration_ms: 0.4705
  type: 'test'
  ...
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=4.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=24.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=28
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=6.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=14.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=25
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=64.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=66.0000
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=9
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63,64]
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=51
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=50
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 为什么九年级上册数学
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=38
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=52
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=35
# [Nest] 45825  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 45825  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=51
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 12 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 16.325541
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 13 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 26.848917
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 14 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 35.398875
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 15 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 9.843583
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 16 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 2.0225
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 17 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.276209
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 18 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 3.96175
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 19 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 1.211125
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 20 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 3.442417
  type: 'test'
  ...
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
ok 21 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 44.410083
  type: 'test'
  ...
# Subtest: 历史选中教材不能放行本轮未选PDF的图号续问
ok 22 - 历史选中教材不能放行本轮未选PDF的图号续问
  ---
  duration_ms: 5.202084
  type: 'test'
  ...
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=8
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=420000.5000
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=34.0000
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 46056  - 10/25/2026, 8:19:55 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 46056  - 10/25/2026, 8:19:55 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=10.0000
# Subtest: semantic retrieval boosts formulas even when PDF extraction inserts spaces
ok 23 - semantic retrieval boosts formulas even when PDF extraction inserts spaces
  ---
  duration_ms: 11.500541
  type: 'test'
  ...
# Subtest: lexical retrieval ranks textbook chunks without calling an embedding service
ok 24 - lexical retrieval ranks textbook chunks without calling an embedding service
  ---
  duration_ms: 4.360875
  type: 'test'
  ...
# Subtest: semantic retrieval falls back to lexical chunks when query embedding is unavailable
ok 25 - semantic retrieval falls back to lexical chunks when query embedding is unavailable
  ---
  duration_ms: 1.424959
  type: 'test'
  ...
# Subtest: lexical retrieval ignores generic textbook wording while retaining the subject term
ok 26 - lexical retrieval ignores generic textbook wording while retaining the subject term
  ---
  duration_ms: 1.126708
  type: 'test'
  ...
# Subtest: section_location 命中返回节正文 chunk 列表且逐条保留定位元数据
ok 27 - section_location 命中返回节正文 chunk 列表且逐条保留定位元数据
  ---
  duration_ms: 3.600875
  type: 'test'
  ...
# Subtest: 节正文总字符量不超过 4000，超限的尾块被截断
ok 28 - 节正文总字符量不超过 4000，超限的尾块被截断
  ---
  duration_ms: 0.927916
  type: 'test'
  ...
# Subtest: chunk 无页码元数据时用正文页标记界定节范围
ok 29 - chunk 无页码元数据时用正文页标记界定节范围
  ---
  duration_ms: 1.258917
  type: 'test'
  ...
# Subtest: 页码与页标记都缺时按节标题邻近匹配兜底
ok 30 - 页码与页标记都缺时按节标题邻近匹配兜底
  ---
  duration_ms: 0.433959
  type: 'test'
  ...
# Subtest: 正文 chunk 完全不可界定时回退确定性定位标记（单条，无正文）
ok 31 - 正文 chunk 完全不可界定时回退确定性定位标记（单条，无正文）
  ---
  duration_ms: 0.899667
  type: 'test'
  ...
# Subtest: 同页相邻小节的明确 sectionCode 不会因页码重叠串入正文
ok 32 - 同页相邻小节的明确 sectionCode 不会因页码重叠串入正文
  ---
  duration_ms: 0.595791
  type: 'test'
  ...
# Subtest: 小节定位的目录和正文都读取同一固定版本，不混用 legacy 块
ok 33 - 小节定位的目录和正文都读取同一固定版本，不混用 legacy 块
  ---
  duration_ms: 0.929667
  type: 'test'
  ...
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51620  - 10/25/2026, 8:20:20 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 51620  - 10/25/2026, 8:20:20 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 34 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 3.295583
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 35 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 1.091042
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 36 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.522959
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 37 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 1.181291
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 38 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 23.473583
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 39 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 6.688208
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 40 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 0.770375
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 41 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 1.365334
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 42 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 1.450208
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 43 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 1.3185
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 44 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 4.245125
  type: 'test'
  ...
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=12
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=23
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=24
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=7 outline_chars=320
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=158
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=72
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-2 page=12 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=26
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=5 outline_chars=286
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-3 page=14 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=110
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=457 section=2-1 page=31 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=393 section=2-E1 page=70 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=93
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=408 section=1-1 page=7 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=85
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=434 section=4-1 page=77 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=0 questionChars=94
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=437 section=4-3 page=129 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=88
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=458 section=8-3 page=69 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=439 section=1-1 page=7 bodyChunks=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=63
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=4 matched=3
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="梅岭三章" scopedResults=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=48202 documentId=479 score=12.0000
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=48201 documentId=479 score=8.0000
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=7 total_sections=6 outline_chars=465
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=2 outline_chars=348
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=258
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=42
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=12 total_sections=8 outline_chars=555
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=190
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=26
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=145
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=9
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=7 outline_chars=251
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 51661  - 10/25/2026, 8:20:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# Subtest: 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
ok 45 - 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
  ---
  duration_ms: 17.91475
  type: 'test'
  ...
# Subtest: 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
ok 46 - 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
  ---
  duration_ms: 1.559959
  type: 'test'
  ...
# Subtest: 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
ok 47 - 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
  ---
  duration_ms: 1.012709
  type: 'test'
  ...
# Subtest: 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
ok 48 - 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
  ---
  duration_ms: 0.749083
  type: 'test'
  ...
# Subtest: 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
ok 49 - 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
  ---
  duration_ms: 1.431417
  type: 'test'
  ...
# Subtest: 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
ok 50 - 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
  ---
  duration_ms: 0.882
  type: 'test'
  ...
# Subtest: 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
ok 51 - 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
  ---
  duration_ms: 1.346917
  type: 'test'
  ...
# Subtest: 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
ok 52 - 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
  ---
  duration_ms: 2.239459
  type: 'test'
  ...
# Subtest: 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
ok 53 - 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
  ---
  duration_ms: 7.850875
  type: 'test'
  ...
# Subtest: 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
ok 54 - 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
  ---
  duration_ms: 2.46025
  type: 'test'
  ...
# Subtest: 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
ok 55 - 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
  ---
  duration_ms: 7.211375
  type: 'test'
  ...
# Subtest: 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
ok 56 - 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
  ---
  duration_ms: 0.961167
  type: 'test'
  ...
# Subtest: OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
ok 57 - OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
  ---
  duration_ms: 0.498917
  type: 'test'
  ...
# Subtest: 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
ok 58 - 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
  ---
  duration_ms: 2.147166
  type: 'test'
  ...
# Subtest: 章节目录问题不依赖语义索引，正文问题仍需要索引
ok 59 - 章节目录问题不依赖语义索引，正文问题仍需要索引
  ---
  duration_ms: 0.2785
  type: 'test'
  ...
# Subtest: 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
ok 60 - 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
  ---
  duration_ms: 2.472125
  type: 'test'
  ...
# Subtest: 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
ok 61 - 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
  ---
  duration_ms: 2.357875
  type: 'test'
  ...
# Subtest: 小学数学裸序号根节点计为正式单元，补充栏目不误计
ok 62 - 小学数学裸序号根节点计为正式单元，补充栏目不误计
  ---
  duration_ms: 1.090167
  type: 'test'
  ...
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
ok 63 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 0.656958
  type: 'test'
  ...
# Subtest: 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
ok 64 - 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
  ---
  duration_ms: 0.937959
  type: 'test'
  ...
# Subtest: 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
ok 65 - 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
  ---
  duration_ms: 3.428125
  type: 'test'
  ...
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=65
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=477 score=80.0000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=69
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=BRIDGING-1 scopedResults=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=453 score=616.0000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=44
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=1 scopedResults=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=395 score=80.0000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=221
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=237
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=3
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=382 score=7.0000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=31
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=201
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=235
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=56
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=0 outline_chars=203
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=17
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=166
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=188
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=191
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=54
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=48
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=228
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=450 section=8-2 page=115 bodyChunks=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=57
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=5-2 scopedResults=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=49484 documentId=441 score=1096.0000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=78
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 四年级下册数学青岛版
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=111
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第十章 青藏地区 / 第二节 “中华水塔" scopedResults=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=458 score=592.0000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第四单元 / 第一章 生物与环境 / 生态系统" scopedResults=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=45413 documentId=460 score=442.0000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=248
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=16
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] exact_outline_match=false; fallback=refusal
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=19
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=2 score=0.5000
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 53062  - 10/25/2026, 8:20:28 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=100000.5000
# Subtest: 列出某章目录时，编号示例不能误路由为单节定位
ok 66 - 列出某章目录时，编号示例不能误路由为单节定位
  ---
  duration_ms: 2.19725
  type: 'test'
  ...
# Subtest: 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
ok 67 - 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
  ---
  duration_ms: 0.539541
  type: 'test'
  ...
# Subtest: 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
ok 68 - 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
  ---
  duration_ms: 0.274625
  type: 'test'
  ...
# Subtest: 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
ok 69 - 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
  ---
  duration_ms: 0.099584
  type: 'test'
  ...
# Subtest: 英文教材不存在的 UNIT 必须返回确定性拒答
ok 70 - 英文教材不存在的 UNIT 必须返回确定性拒答
  ---
  duration_ms: 2.954208
  type: 'test'
  ...
# Subtest: ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
ok 71 - ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
  ---
  duration_ms: 0.136709
  type: 'test'
  ...
# Subtest: 含 PDF 物理起始页的父子节点定位走确定性章节定位
ok 72 - 含 PDF 物理起始页的父子节点定位走确定性章节定位
  ---
  duration_ms: 0.154833
  type: 'test'
  ...
# Subtest: 教材文件名中的中点变体必须命中同一本教材，不能误拒答
ok 73 - 教材文件名中的中点变体必须命中同一本教材，不能误拒答
  ---
  duration_ms: 0.492459
  type: 'test'
  ...
# Subtest: 语义检索移除文件名和溯源格式要求，但保留中文知识问题
ok 74 - 语义检索移除文件名和溯源格式要求，但保留中文知识问题
  ---
  duration_ms: 0.365958
  type: 'test'
  ...
# Subtest: 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
ok 75 - 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
  ---
  duration_ms: 10.204459
  type: 'test'
  ...
# Subtest: BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
ok 76 - BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
  ---
  duration_ms: 1.988041
  type: 'test'
  ...
# Subtest: 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
ok 77 - 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
  ---
  duration_ms: 1.541792
  type: 'test'
  ...
# Subtest: 目录展示同时保留统一章节码与活动单元原始任务层级
ok 78 - 目录展示同时保留统一章节码与活动单元原始任务层级
  ---
  duration_ms: 2.052833
  type: 'test'
  ...
# Subtest: 完整目录会分别统计普通小节、主题学习项和附录
ok 79 - 完整目录会分别统计普通小节、主题学习项和附录
  ---
  duration_ms: 1.778875
  type: 'test'
  ...
# Subtest: an internal chapter scope filters candidates before semantic ranking
ok 80 - an internal chapter scope filters candidates before semantic ranking
  ---
  duration_ms: 0.904709
  type: 'test'
  ...
# Subtest: 章节范围问题直接返回正式教材目录，不进入普通语义检索
ok 81 - 章节范围问题直接返回正式教材目录，不进入普通语义检索
  ---
  duration_ms: 3.214458
  type: 'test'
  ...
# Subtest: 同一教材的多个附录按标题分别展示，不被相同 label 去重
ok 82 - 同一教材的多个附录按标题分别展示，不被相同 label 去重
  ---
  duration_ms: 1.612
  type: 'test'
  ...
# Subtest: 询问末章之后的附录名称和页码时走确定性目录检索
ok 83 - 询问末章之后的附录名称和页码时走确定性目录检索
  ---
  duration_ms: 1.094834
  type: 'test'
  ...
# Subtest: 下册目录问题只读取下册教材，不混入上册
ok 84 - 下册目录问题只读取下册教材，不混入上册
  ---
  duration_ms: 0.8545
  type: 'test'
  ...
# Subtest: 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
ok 85 - 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
  ---
  duration_ms: 0.747958
  type: 'test'
  ...
# Subtest: 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
ok 86 - 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
  ---
  duration_ms: 3.719833
  type: 'test'
  ...
# Subtest: 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
ok 87 - 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
  ---
  duration_ms: 1.811291
  type: 'test'
  ...
# Subtest: 点名小节并询问 8-几时使用目录精确定位，不调用向量
ok 88 - 点名小节并询问 8-几时使用目录精确定位，不调用向量
  ---
  duration_ms: 2.317542
  type: 'test'
  ...
# Subtest: 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
ok 89 - 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
  ---
  duration_ms: 0.497583
  type: 'test'
  ...
# Subtest: 章节正文中的“多少”不得误判为询问小节数量
ok 90 - 章节正文中的“多少”不得误判为询问小节数量
  ---
  duration_ms: 0.180459
  type: 'test'
  ...
# Subtest: 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
ok 91 - 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
  ---
  duration_ms: 1.847792
  type: 'test'
  ...
# Subtest: 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
ok 92 - 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
  ---
  duration_ms: 0.716625
  type: 'test'
  ...
# Subtest: 点名章内小节的正文问题不得被按章兜底覆盖
ok 93 - 点名章内小节的正文问题不得被按章兜底覆盖
  ---
  duration_ms: 1.635708
  type: 'test'
  ...
# Subtest: 单元与章组合层级中的正文问题不得误判为章节不存在
ok 94 - 单元与章组合层级中的正文问题不得误判为章节不存在
  ---
  duration_ms: 0.8415
  type: 'test'
  ...
# Subtest: 组合层级中的单章目录请求返回对应目录，不回退正文检索
ok 95 - 组合层级中的单章目录请求返回对应目录，不回退正文检索
  ---
  duration_ms: 0.853292
  type: 'test'
  ...
# Subtest: 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
ok 96 - 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
  ---
  duration_ms: 0.140542
  type: 'test'
  ...
# Subtest: 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
ok 97 - 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
  ---
  duration_ms: 0.7405
  type: 'test'
  ...
# Subtest: 明确询问教材原文时优先从正式教材 PDF 检索
ok 98 - 明确询问教材原文时优先从正式教材 PDF 检索
  ---
  duration_ms: 0.939167
  type: 'test'
  ...
# Subtest: 多个关键概念共同命中优先于通用词重复出现
ok 99 - 多个关键概念共同命中优先于通用词重复出现
  ---
  duration_ms: 0.738375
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
# duration_ms 63072.280125

```

最终同源后端构建：`node scripts/local-ci-build.mjs backend`，实际退出0；仅隔离工作树构建，未运行或签发CI。

```text
构建 backend：输入变化、首次构建或缓存损坏
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
完成 backend 构建（77033 ms）

```

## 后续独立Spec：两个普通PDF连写

5958c960的Standards通过，Spec发现贪婪正则将两个普通PDF合为一条引用；普通文件名双书缺一仍误放行。保留实际retrieve红例71≠-97（10通过/1失败）。只将普通PDF匹配改为在首个合法.pdf处终止，逐个引用继续既有逐书缺失检查。增加无空格连写的正反书名顺序、书名号与普通文件名混合两种顺序；最终相关全组仍99/99、0跳过/取消，后端构建退出0。前文5958的最终结果现为历史，当前源码及输出以下为准；旧审查失败不计通过。

最终源码指纹：

```json
{
  "backend/src/rag/retrieval.service.ts": "4b8484f6af672188920abe922a44cf8324e73e56a10d376885393f5ffad7992b",
  "backend/test/retrieval-document-scoped-version-read.spec.ts": "2fb5615da9756fcd6f0071e1aa3cf57c75de6097b61fab279c23f5f202799c9a"
}
```

目标红例同一文件命令输出尾段：

```text
# Subtest: 历史选中教材不能放行本轮未选PDF的图号续问
not ok 11 - 历史选中教材不能放行本轮未选PDF的图号续问
  ---
  duration_ms: 3.141583
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:300:22'
  failureType: 'testCodeFailure'
  error: |-
    比较七年级上册数学.pdf和九年级上册数学.pdf的图1-23

    71 !== -97

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: -97
  actual: 71
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:336:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..11
# tests 11
# suites 0
# pass 10
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2411.409875

```

最终相同全组命令完整原始输出（仅去除Markdown文件行尾空白）：

```text
TAP version 13
# Subtest: 背景覆盖多个知识库和文档，并在预算内带上短资料全部已解析内容
ok 1 - 背景覆盖多个知识库和文档，并在预算内带上短资料全部已解析内容
  ---
  duration_ms: 0.910167
  type: 'test'
  ...
# Subtest: 无索引也保留必读背景，不把不可检索当作拒答
ok 2 - 无索引也保留必读背景，不把不可检索当作拒答
  ---
  duration_ms: 0.5615
  type: 'test'
  ...
# Subtest: 连续追问使用前文帮助检索，每轮仍重新读取背景
ok 3 - 连续追问使用前文帮助检索，每轮仍重新读取背景
  ---
  duration_ms: 0.393667
  type: 'test'
  ...
# Subtest: 读取失败明确标记不可用，不泄露异常详情或伪造教材内容
ok 4 - 读取失败明确标记不可用，不泄露异常详情或伪造教材内容
  ---
  duration_ms: 0.0895
  type: 'test'
  ...
# Subtest: 长资料有总预算且明确节选，不能冒充完整阅读
ok 5 - 长资料有总预算且明确节选，不能冒充完整阅读
  ---
  duration_ms: 0.35375
  type: 'test'
  ...
# Subtest: 空授权范围不读取任何知识库
ok 6 - 空授权范围不读取任何知识库
  ---
  duration_ms: 0.057708
  type: 'test'
  ...
# Subtest: 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
ok 7 - 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
  ---
  duration_ms: 1.2235
  type: 'test'
  ...
# Subtest: outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
ok 8 - outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
  ---
  duration_ms: 0.267375
  type: 'test'
  ...
# Subtest: 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
ok 9 - 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
  ---
  duration_ms: 0.397917
  type: 'test'
  ...
# Subtest: 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
ok 10 - 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
  ---
  duration_ms: 0.202666
  type: 'test'
  ...
# Subtest: 章节背景的区间与正文都读取 snapshot 固定版本
ok 11 - 章节背景的区间与正文都读取 snapshot 固定版本
  ---
  duration_ms: 0.197584
  type: 'test'
  ...
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-4 page=40 bodyChunks=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=88.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=36
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=19
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=4.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=24.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=28
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=6.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=14.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=25
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=64.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=28
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=523 score=66.0000
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63]
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=9
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_MULTI_KB_MISSING] KBs without results: [63,64]
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_MULTI_KB] 2 KBs selected, verifying coverage
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=2 documentCount=2 questionChars=22
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=51
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=50
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 为什么九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=38
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=52
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=35
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=31
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 和九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=31
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 比较九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=33
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 和九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=33
# [Nest] 92749  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 九年级上册数学
# [Nest] 92749  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=51
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 12 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 9.381875
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 13 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.99525
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 14 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.355708
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 15 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 0.421959
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 16 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.157167
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 17 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.0815
  type: 'test'
  ...
# Subtest: native目录起页使用本节原栏目，前置知识仍可引用原来的页码
ok 18 - native目录起页使用本节原栏目，前置知识仍可引用原来的页码
  ---
  duration_ms: 1.262
  type: 'test'
  ...
# Subtest: native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
ok 19 - native同页小节保留原栏目末页，图号从当前清单定位而不进入同号小节或传图片
  ---
  duration_ms: 1.276167
  type: 'test'
  ...
# Subtest: 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
ok 20 - 学生自然问三角形是什么时优先返回原定义，不能让较长的其他章节排到前面
  ---
  duration_ms: 1.063875
  type: 'test'
  ...
# Subtest: 图号定位遵循点名教材，不能用另一册的同号图替代
ok 21 - 图号定位遵循点名教材，不能用另一册的同号图替代
  ---
  duration_ms: 1.611792
  type: 'test'
  ...
# Subtest: 历史选中教材不能放行本轮未选PDF的图号续问
ok 22 - 历史选中教材不能放行本轮未选PDF的图号续问
  ---
  duration_ms: 3.623625
  type: 'test'
  ...
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=8
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=420000.5000
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=34.0000
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92750  - 10/25/2026, 8:29:58 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 92750  - 10/25/2026, 8:29:58 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=10.0000
# Subtest: semantic retrieval boosts formulas even when PDF extraction inserts spaces
ok 23 - semantic retrieval boosts formulas even when PDF extraction inserts spaces
  ---
  duration_ms: 4.466834
  type: 'test'
  ...
# Subtest: lexical retrieval ranks textbook chunks without calling an embedding service
ok 24 - lexical retrieval ranks textbook chunks without calling an embedding service
  ---
  duration_ms: 2.065667
  type: 'test'
  ...
# Subtest: semantic retrieval falls back to lexical chunks when query embedding is unavailable
ok 25 - semantic retrieval falls back to lexical chunks when query embedding is unavailable
  ---
  duration_ms: 0.959458
  type: 'test'
  ...
# Subtest: lexical retrieval ignores generic textbook wording while retaining the subject term
ok 26 - lexical retrieval ignores generic textbook wording while retaining the subject term
  ---
  duration_ms: 0.477875
  type: 'test'
  ...
# Subtest: section_location 命中返回节正文 chunk 列表且逐条保留定位元数据
ok 27 - section_location 命中返回节正文 chunk 列表且逐条保留定位元数据
  ---
  duration_ms: 2.40675
  type: 'test'
  ...
# Subtest: 节正文总字符量不超过 4000，超限的尾块被截断
ok 28 - 节正文总字符量不超过 4000，超限的尾块被截断
  ---
  duration_ms: 0.561667
  type: 'test'
  ...
# Subtest: chunk 无页码元数据时用正文页标记界定节范围
ok 29 - chunk 无页码元数据时用正文页标记界定节范围
  ---
  duration_ms: 0.203125
  type: 'test'
  ...
# Subtest: 页码与页标记都缺时按节标题邻近匹配兜底
ok 30 - 页码与页标记都缺时按节标题邻近匹配兜底
  ---
  duration_ms: 0.144
  type: 'test'
  ...
# Subtest: 正文 chunk 完全不可界定时回退确定性定位标记（单条，无正文）
ok 31 - 正文 chunk 完全不可界定时回退确定性定位标记（单条，无正文）
  ---
  duration_ms: 0.564209
  type: 'test'
  ...
# Subtest: 同页相邻小节的明确 sectionCode 不会因页码重叠串入正文
ok 32 - 同页相邻小节的明确 sectionCode 不会因页码重叠串入正文
  ---
  duration_ms: 0.161375
  type: 'test'
  ...
# Subtest: 小节定位的目录和正文都读取同一固定版本，不混用 legacy 块
ok 33 - 小节定位的目录和正文都读取同一固定版本，不混用 legacy 块
  ---
  duration_ms: 0.283667
  type: 'test'
  ...
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92875  - 10/25/2026, 8:30:04 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 92875  - 10/25/2026, 8:30:04 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 34 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 2.560458
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 35 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 1.489791
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 36 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.727042
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 37 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 0.557625
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 38 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 16.893791
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 39 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 5.753292
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 40 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 1.428666
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 41 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 6.284959
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 42 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 1.3525
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 43 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 3.014292
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 44 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 2.657
  type: 'test'
  ...
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=12
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=23
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=24
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=7 outline_chars=320
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=158
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=72
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-2 page=12 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=26
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=5 outline_chars=286
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-3 page=14 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=110
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=457 section=2-1 page=31 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=393 section=2-E1 page=70 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=93
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=408 section=1-1 page=7 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=85
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=434 section=4-1 page=77 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=0 questionChars=94
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=437 section=4-3 page=129 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=88
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=458 section=8-3 page=69 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=439 section=1-1 page=7 bodyChunks=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=63
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=4 matched=3
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="梅岭三章" scopedResults=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=48202 documentId=479 score=12.0000
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=48201 documentId=479 score=8.0000
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=7 total_sections=6 outline_chars=465
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=2 outline_chars=348
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=258
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=42
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=12 total_sections=8 outline_chars=555
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=190
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=26
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=145
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=9
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=7 outline_chars=251
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 92876  - 10/25/2026, 8:30:05 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# Subtest: 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
ok 45 - 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
  ---
  duration_ms: 23.084583
  type: 'test'
  ...
# Subtest: 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
ok 46 - 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
  ---
  duration_ms: 1.577875
  type: 'test'
  ...
# Subtest: 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
ok 47 - 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
  ---
  duration_ms: 1.272208
  type: 'test'
  ...
# Subtest: 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
ok 48 - 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
  ---
  duration_ms: 0.927042
  type: 'test'
  ...
# Subtest: 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
ok 49 - 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
  ---
  duration_ms: 2.357084
  type: 'test'
  ...
# Subtest: 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
ok 50 - 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
  ---
  duration_ms: 2.794417
  type: 'test'
  ...
# Subtest: 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
ok 51 - 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
  ---
  duration_ms: 0.848333
  type: 'test'
  ...
# Subtest: 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
ok 52 - 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
  ---
  duration_ms: 2.41025
  type: 'test'
  ...
# Subtest: 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
ok 53 - 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
  ---
  duration_ms: 3.284375
  type: 'test'
  ...
# Subtest: 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
ok 54 - 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
  ---
  duration_ms: 1.574541
  type: 'test'
  ...
# Subtest: 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
ok 55 - 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
  ---
  duration_ms: 0.765917
  type: 'test'
  ...
# Subtest: 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
ok 56 - 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
  ---
  duration_ms: 1.073584
  type: 'test'
  ...
# Subtest: OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
ok 57 - OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
  ---
  duration_ms: 1.451958
  type: 'test'
  ...
# Subtest: 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
ok 58 - 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
  ---
  duration_ms: 3.340958
  type: 'test'
  ...
# Subtest: 章节目录问题不依赖语义索引，正文问题仍需要索引
ok 59 - 章节目录问题不依赖语义索引，正文问题仍需要索引
  ---
  duration_ms: 0.26925
  type: 'test'
  ...
# Subtest: 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
ok 60 - 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
  ---
  duration_ms: 0.546917
  type: 'test'
  ...
# Subtest: 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
ok 61 - 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
  ---
  duration_ms: 1.037708
  type: 'test'
  ...
# Subtest: 小学数学裸序号根节点计为正式单元，补充栏目不误计
ok 62 - 小学数学裸序号根节点计为正式单元，补充栏目不误计
  ---
  duration_ms: 0.579959
  type: 'test'
  ...
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
ok 63 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 1.437459
  type: 'test'
  ...
# Subtest: 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
ok 64 - 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
  ---
  duration_ms: 3.696791
  type: 'test'
  ...
# Subtest: 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
ok 65 - 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
  ---
  duration_ms: 9.19875
  type: 'test'
  ...
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=65
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=477 score=80.0000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=69
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=BRIDGING-1 scopedResults=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=453 score=616.0000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=44
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=1 scopedResults=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=395 score=80.0000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=221
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=237
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=3
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=382 score=7.0000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=31
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=201
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=235
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=56
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=0 outline_chars=203
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=17
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=166
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=188
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=191
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=54
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=48
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=228
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=450 section=8-2 page=115 bodyChunks=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=57
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=5-2 scopedResults=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=49484 documentId=441 score=1096.0000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=78
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 四年级下册数学青岛版
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=111
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第十章 青藏地区 / 第二节 “中华水塔" scopedResults=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=458 score=592.0000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第四单元 / 第一章 生物与环境 / 生态系统" scopedResults=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=45413 documentId=460 score=442.0000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=248
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=16
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] exact_outline_match=false; fallback=refusal
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=19
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=2 score=0.5000
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 92915  - 10/25/2026, 8:30:08 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=100000.5000
# Subtest: 列出某章目录时，编号示例不能误路由为单节定位
ok 66 - 列出某章目录时，编号示例不能误路由为单节定位
  ---
  duration_ms: 1.280458
  type: 'test'
  ...
# Subtest: 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
ok 67 - 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
  ---
  duration_ms: 0.086125
  type: 'test'
  ...
# Subtest: 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
ok 68 - 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
  ---
  duration_ms: 0.085125
  type: 'test'
  ...
# Subtest: 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
ok 69 - 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
  ---
  duration_ms: 0.066166
  type: 'test'
  ...
# Subtest: 英文教材不存在的 UNIT 必须返回确定性拒答
ok 70 - 英文教材不存在的 UNIT 必须返回确定性拒答
  ---
  duration_ms: 0.316458
  type: 'test'
  ...
# Subtest: ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
ok 71 - ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
  ---
  duration_ms: 0.161458
  type: 'test'
  ...
# Subtest: 含 PDF 物理起始页的父子节点定位走确定性章节定位
ok 72 - 含 PDF 物理起始页的父子节点定位走确定性章节定位
  ---
  duration_ms: 0.104459
  type: 'test'
  ...
# Subtest: 教材文件名中的中点变体必须命中同一本教材，不能误拒答
ok 73 - 教材文件名中的中点变体必须命中同一本教材，不能误拒答
  ---
  duration_ms: 0.785083
  type: 'test'
  ...
# Subtest: 语义检索移除文件名和溯源格式要求，但保留中文知识问题
ok 74 - 语义检索移除文件名和溯源格式要求，但保留中文知识问题
  ---
  duration_ms: 0.602208
  type: 'test'
  ...
# Subtest: 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
ok 75 - 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
  ---
  duration_ms: 3.382125
  type: 'test'
  ...
# Subtest: BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
ok 76 - BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
  ---
  duration_ms: 1.260041
  type: 'test'
  ...
# Subtest: 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
ok 77 - 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
  ---
  duration_ms: 0.772792
  type: 'test'
  ...
# Subtest: 目录展示同时保留统一章节码与活动单元原始任务层级
ok 78 - 目录展示同时保留统一章节码与活动单元原始任务层级
  ---
  duration_ms: 0.655708
  type: 'test'
  ...
# Subtest: 完整目录会分别统计普通小节、主题学习项和附录
ok 79 - 完整目录会分别统计普通小节、主题学习项和附录
  ---
  duration_ms: 0.253375
  type: 'test'
  ...
# Subtest: an internal chapter scope filters candidates before semantic ranking
ok 80 - an internal chapter scope filters candidates before semantic ranking
  ---
  duration_ms: 0.210542
  type: 'test'
  ...
# Subtest: 章节范围问题直接返回正式教材目录，不进入普通语义检索
ok 81 - 章节范围问题直接返回正式教材目录，不进入普通语义检索
  ---
  duration_ms: 1.110083
  type: 'test'
  ...
# Subtest: 同一教材的多个附录按标题分别展示，不被相同 label 去重
ok 82 - 同一教材的多个附录按标题分别展示，不被相同 label 去重
  ---
  duration_ms: 0.651042
  type: 'test'
  ...
# Subtest: 询问末章之后的附录名称和页码时走确定性目录检索
ok 83 - 询问末章之后的附录名称和页码时走确定性目录检索
  ---
  duration_ms: 0.379958
  type: 'test'
  ...
# Subtest: 下册目录问题只读取下册教材，不混入上册
ok 84 - 下册目录问题只读取下册教材，不混入上册
  ---
  duration_ms: 0.166542
  type: 'test'
  ...
# Subtest: 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
ok 85 - 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
  ---
  duration_ms: 0.39
  type: 'test'
  ...
# Subtest: 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
ok 86 - 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
  ---
  duration_ms: 0.563958
  type: 'test'
  ...
# Subtest: 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
ok 87 - 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
  ---
  duration_ms: 0.254125
  type: 'test'
  ...
# Subtest: 点名小节并询问 8-几时使用目录精确定位，不调用向量
ok 88 - 点名小节并询问 8-几时使用目录精确定位，不调用向量
  ---
  duration_ms: 0.489334
  type: 'test'
  ...
# Subtest: 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
ok 89 - 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
  ---
  duration_ms: 1.973125
  type: 'test'
  ...
# Subtest: 章节正文中的“多少”不得误判为询问小节数量
ok 90 - 章节正文中的“多少”不得误判为询问小节数量
  ---
  duration_ms: 0.071542
  type: 'test'
  ...
# Subtest: 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
ok 91 - 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
  ---
  duration_ms: 0.913125
  type: 'test'
  ...
# Subtest: 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
ok 92 - 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
  ---
  duration_ms: 0.244959
  type: 'test'
  ...
# Subtest: 点名章内小节的正文问题不得被按章兜底覆盖
ok 93 - 点名章内小节的正文问题不得被按章兜底覆盖
  ---
  duration_ms: 0.771166
  type: 'test'
  ...
# Subtest: 单元与章组合层级中的正文问题不得误判为章节不存在
ok 94 - 单元与章组合层级中的正文问题不得误判为章节不存在
  ---
  duration_ms: 0.337041
  type: 'test'
  ...
# Subtest: 组合层级中的单章目录请求返回对应目录，不回退正文检索
ok 95 - 组合层级中的单章目录请求返回对应目录，不回退正文检索
  ---
  duration_ms: 0.808208
  type: 'test'
  ...
# Subtest: 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
ok 96 - 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
  ---
  duration_ms: 0.067333
  type: 'test'
  ...
# Subtest: 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
ok 97 - 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
  ---
  duration_ms: 0.228125
  type: 'test'
  ...
# Subtest: 明确询问教材原文时优先从正式教材 PDF 检索
ok 98 - 明确询问教材原文时优先从正式教材 PDF 检索
  ---
  duration_ms: 0.27525
  type: 'test'
  ...
# Subtest: 多个关键概念共同命中优先于通用词重复出现
ok 99 - 多个关键概念共同命中优先于通用词重复出现
  ---
  duration_ms: 0.121417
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
# duration_ms 16148.330583

```

最终同一构建器完整输出：

```text
构建 backend：输入变化、首次构建或缓存损坏
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
完成 backend 构建（20467 ms）

```

## 合入最新主干6542c4a9后的验证

其他任务PR1084合并了AI教练Agent；本任务完整保留，未回退新功能。上游附带chat_messages.agent_state和ai_models.agent_capability两个可空JSONB列，纯增量、历史NULL，回滚保留列；不改教材表或ready内容，正式发布仍先备份再由原迁移入口执行。原“无新增迁移”只适用于此前7b9f基线，不用于此最终合并版本。

本任务node_modules独立生成Prisma客户端后，后端构建17.917秒及前端类型检查/构建21.206秒均退出0。最终相关检索/背景99/99、来源消费27/27、正式Vue来源导航五宽1/1，全部0失败/跳过/取消；source-window仍HTML夹具，不是生产PDF证据。下方保留来源消费与五宽原始输出、构建输出及检索汇总；检索完整输出保留私有latest-main-retrieval-green.log，前文相同检索源码/测试指纹的全量99项原始输出可交叉核对。误用未安装tsx的首次来源检查在加载前失败，改用项目既有experimental-strip-types入口后27/27，并未把工具失败当目标红例。

最终合并源码指纹：

```json
{
  "backend/src/rag/retrieval.service.ts": "4b8484f6af672188920abe922a44cf8324e73e56a10d376885393f5ffad7992b",
  "backend/test/retrieval-document-scoped-version-read.spec.ts": "2fb5615da9756fcd6f0071e1aa3cf57c75de6097b61fab279c23f5f202799c9a",
  "frontend/src/views/student/AiTeacher.vue": "903e21d2ba02ea37718057978fb5d8c9e307dc20ae7272641744a14cd9f0e478",
  "frontend/src/views/student/coach-preview.ts": "45654e87148fcc96a1ea750cb78d8c015365a6db1f9bdeb868f5ce36fbcc3b28",
  "frontend/src/modules/learning-materials.ts": "c9ac70233018d4aa8ed94396bf82f4366f399d1fb07c2458e11473c173f29080",
  "frontend/test/ai-teacher-interactions.browser.integration.spec.mjs": "774798691454c2f93516d822567100e489c5a6ca316b20d9bac19e0196ddf9bb"
}
```

### latest-main-retrieval-green.log

```text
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
# duration_ms 19779.05575
```

### latest-main-source-consumer-green.log

```text
TAP version 13
# (node:97399) ExperimentalWarning: The MockTimers API is an experimental feature and might change at any time
# (Use `node --trace-warnings ...` to show where the warning was created)
# Subtest: close A then open B: stale result neither overwrites B nor ends its loading
ok 1 - close A then open B: stale result neither overwrites B nor ends its loading
  ---
  duration_ms: 1.960708
  type: 'test'
  ...
# Subtest: newest response wins across both readers even when older request fails last
ok 2 - newest response wins across both readers even when older request fails last
  ---
  duration_ms: 0.252583
  type: 'test'
  ...
# Subtest: close isolates late docx responses
ok 3 - close isolates late docx responses
  ---
  duration_ms: 0.533959
  type: 'test'
  ...
# Subtest: close isolates late pdf responses
ok 4 - close isolates late pdf responses
  ---
  duration_ms: 0.531
  type: 'test'
  ...
# Subtest: identity isolates late docx responses
ok 5 - identity isolates late docx responses
  ---
  duration_ms: 1.106
  type: 'test'
  ...
# Subtest: identity isolates late pdf responses
ok 6 - identity isolates late pdf responses
  ---
  duration_ms: 0.331959
  type: 'test'
  ...
# Subtest: dispose isolates late docx responses
ok 7 - dispose isolates late docx responses
  ---
  duration_ms: 0.16675
  type: 'test'
  ...
# Subtest: dispose isolates late pdf responses
ok 8 - dispose isolates late pdf responses
  ---
  duration_ms: 0.131083
  type: 'test'
  ...
# Subtest: historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
ok 9 - historical text and PDF preserve version; PDF window reserved before I/O and URL released on disposal
  ---
  duration_ms: 0.363667
  type: 'test'
  ...
# Subtest: HTTP 403 is visible as failed; reopening can recover
ok 10 - HTTP 403 is visible as failed; reopening can recover
  ---
  duration_ms: 0.229541
  type: 'test'
  ...
# Subtest: HTTP 500 is visible as failed; reopening can recover
ok 11 - HTTP 500 is visible as failed; reopening can recover
  ---
  duration_ms: 0.080375
  type: 'test'
  ...
# Subtest: malformed content is a failure instead of an empty successful preview
ok 12 - malformed content is a failure instead of an empty successful preview
  ---
  duration_ms: 0.066958
  type: 'test'
  ...
# Subtest: blocked popup reports failure without starting file request
ok 13 - blocked popup reports failure without starting file request
  ---
  duration_ms: 0.062
  type: 'test'
  ...
# Subtest: opening an image cancels text work; attachment PDF retains direct URL behavior
ok 14 - opening an image cancels text work; attachment PDF retains direct URL behavior
  ---
  duration_ms: 0.08175
  type: 'test'
  ...
# Subtest: PDF object URL expires once after ten minutes
ok 15 - PDF object URL expires once after ten minutes
  ---
  duration_ms: 0.853708
  type: 'test'
  ...
# Subtest: PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
ok 16 - PDF来源先预留弹窗再请求短期URL，直接导航同版页码而不下载整册Blob
  ---
  duration_ms: 0.602916
  type: 'test'
  ...
# Subtest: close isolates late PDF source URLs
ok 17 - close isolates late PDF source URLs
  ---
  duration_ms: 2.198292
  type: 'test'
  ...
# Subtest: identity isolates late PDF source URLs
ok 18 - identity isolates late PDF source URLs
  ---
  duration_ms: 2.05125
  type: 'test'
  ...
# Subtest: dispose isolates late PDF source URLs
ok 19 - dispose isolates late PDF source URLs
  ---
  duration_ms: 0.446916
  type: 'test'
  ...
# Subtest: URL授权失败不退回整册下载；关闭失败弹窗后重开取得新链接并恢复
ok 20 - URL授权失败不退回整册下载；关闭失败弹窗后重开取得新链接并恢复
  ---
  duration_ms: 0.524542
  type: 'test'
  ...
# Subtest: blocked source popup does not request a URL or download a Blob
ok 21 - blocked source popup does not request a URL or download a Blob
  ---
  duration_ms: 0.245041
  type: 'test'
  ...
# Subtest: 来源快照只把严格 canonical refs 或安全旧数字快照投影为读取参数
ok 22 - 来源快照只把严格 canonical refs 或安全旧数字快照投影为读取参数
  ---
  duration_ms: 1.4925
  type: 'test'
  ...
# Subtest: 来源显示卡片只保留完整、去重的安全快照
ok 23 - 来源显示卡片只保留完整、去重的安全快照
  ---
  duration_ms: 0.447084
  type: 'test'
  ...
# Subtest: V1/V2 source cards only consume shared decoded citations before canonical reads
ok 24 - V1/V2 source cards only consume shared decoded citations before canonical reads
  ---
  duration_ms: 0.375583
  type: 'test'
  ...
# Subtest: 短期来源URL复用同一canonical文档、哈希、历史版本与取消信号
ok 25 - 短期来源URL复用同一canonical文档、哈希、历史版本与取消信号
  ---
  duration_ms: 0.855833
  type: 'test'
  ...
# Subtest: 短期来源URL不接受非法引用或历史版本，且校验在I/O之前
ok 26 - 短期来源URL不接受非法引用或历史版本，且校验在I/O之前
  ---
  duration_ms: 0.512417
  type: 'test'
  ...
# Subtest: 短期来源URL必须是本次文档的唯一非空ticket路径，拒绝外链、错页目标和畸形到期字段
ok 27 - 短期来源URL必须是本次文档的唯一非空ticket路径，拒绝外链、错页目标和畸形到期字段
  ---
  duration_ms: 3.689333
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
# duration_ms 213.416625
```

### latest-main-source-browser.log

```text
Port 5173 is in use, trying another one...
TAP version 13
DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.

More info: https://sass-lang.com/d/legacy-js-api

# Subtest: coach citation opens a short-lived same-version source URL and returns on five widths without a whole-file Blob request
ok 1 - coach citation opens a short-lived same-version source URL and returns on five widths without a whole-file Blob request
  ---
  duration_ms: 8093.169792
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
# duration_ms 8219.893
```

### latest-main-final-backend-build.log

```text
构建 backend：输入变化、首次构建或缓存损坏
npm notice run xiangyang-backend@1.0.0 build
npm notice run nest build
完成 backend 构建（17917 ms）
```

### latest-main-final-frontend-build.log

```text
dist/assets/CourseLibrary-HacI625A.js                    53.22 kB │ gzip:  15.24 kB
dist/assets/AiModelManage-Aj5nRP-Z.js                    65.29 kB │ gzip:  23.28 kB
dist/assets/PhotoStudyEntry-B0LLzS2C.js                 100.52 kB │ gzip:  31.72 kB
dist/assets/AiTeacher-Ba7Vy_iY.js                       145.03 kB │ gzip:  50.71 kB
dist/assets/richMarkdown-BdHzhJRc.js                    153.41 kB │ gzip:  68.47 kB
dist/assets/katex-1DpKqLSe.js                           257.62 kB │ gzip:  77.53 kB
dist/assets/index-CszspSP3.js                         1,137.87 kB │ gzip: 377.36 kB

(!) Some chunks are larger than 500 kB after minification. Consider:
- Using dynamic import() to code-split the application
- Use build.rollupOptions.output.manualChunks to improve chunking: https://rollupjs.org/configuration-options/#output-manualchunks
- Adjust chunk size limit for this warning via build.chunkSizeWarningLimit.
✓ built in 7.90s
完成 frontend 构建（21206 ms）
```
