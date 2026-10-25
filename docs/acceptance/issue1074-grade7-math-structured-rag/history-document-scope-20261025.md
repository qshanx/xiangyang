# 历史书名不能放行本轮缺书（2026-10-25）

关联 #1074，AC-09；独立审查d81cc033的Standards通过，Spec实际P1未通过，原记录保留。实际readConversationContext先拼历史，缺书保护原来任一书名匹配即放行，图号定位随后从唯一七上清单返回p24，虽本轮点名九上。

现在本轮明确PDF优先；本轮无明确PDF时保留已有历史范围。多个明确PDF任一缺失即给出对应缺书，不用已选教材替代。实际服务回归包含带书名号、普通文件名、隐式续问拒绝、明确切回已选教材、同轮两册缺一和已选图页正例；保护前置知识/当前版本/同页及其他教材。没有改ready教材内容、导入、评分或授权规则。

来源指纹（最终工作树，随后提交）：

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
