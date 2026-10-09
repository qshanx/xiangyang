```text
TAP version 13
# Subtest: 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
ok 1 - 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
  ---
  duration_ms: 1.041958
  type: 'test'
  ...
# Subtest: outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
ok 2 - outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
  ---
  duration_ms: 0.243666
  type: 'test'
  ...
# Subtest: 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
ok 3 - 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
  ---
  duration_ms: 0.297875
  type: 'test'
  ...
# Subtest: 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
ok 4 - 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
  ---
  duration_ms: 0.099208
  type: 'test'
  ...
# Subtest: 章节背景的区间与正文都读取 snapshot 固定版本
ok 5 - 章节背景的区间与正文都读取 snapshot 固定版本
  ---
  duration_ms: 0.177042
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 6 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.956125
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 7 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 3.957916
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 8 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.410375
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 9 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.29025
  type: 'test'
  ...
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80149  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 80149  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 10 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 0.937666
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 11 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 0.84425
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 12 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.373834
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 13 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 10.227125
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 14 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 0.9525
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 15 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 0.384
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 16 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 0.452333
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 17 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.143625
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 18 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 0.453208
  type: 'test'
  ...
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=12
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=23
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=24
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=6 total_sections=38 outline_chars=835
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=7 outline_chars=320
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=158
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=72
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-2 page=12 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=26
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=5 outline_chars=286
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=46
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=479 section=1-3 page=14 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=110
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=457 section=2-1 page=31 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=393 section=2-E1 page=70 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=93
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=408 section=1-1 page=7 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=85
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=434 section=4-1 page=77 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=0 questionChars=94
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=437 section=4-3 page=129 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=88
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=458 section=8-3 page=69 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=439 section=1-1 page=7 bodyChunks=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=63
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=4 matched=3
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="梅岭三章" scopedResults=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=48202 documentId=479 score=12.0000
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=48201 documentId=479 score=8.0000
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=7 total_sections=6 outline_chars=465
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=32
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=2 outline_chars=348
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=74
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=258
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=42
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=12 total_sections=8 outline_chars=555
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=190
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=26
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=145
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=8
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=203
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=4 total_sections=6 outline_chars=279
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=9
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=6 outline_chars=241
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=7 outline_chars=251
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=8 total_sections=13 outline_chars=409
# [Nest] 80150  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# Subtest: 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
ok 19 - 九下语文：“输出完整的/一共多少节课/具体的章节是什么”均延续下册目录且不进入 embedding
  ---
  duration_ms: 4.755666
  type: 'test'
  ...
# Subtest: 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
ok 20 - 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
  ---
  duration_ms: 0.484875
  type: 'test'
  ...
# Subtest: 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
ok 21 - 只有两个根章节的已验收教材仍完整输出小节，不降级为只有章名的 fallback
  ---
  duration_ms: 0.252458
  type: 'test'
  ...
# Subtest: 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
ok 22 - 新会话完整目录题按《完整PDF文件名》锁定单一教材，不与同知识库其他化学书串库
  ---
  duration_ms: 0.304667
  type: 'test'
  ...
# Subtest: 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
ok 23 - 章节归属和 PDF 物理起始页从金标准树精确定位，不进入 embedding
  ---
  duration_ms: 1.467208
  type: 'test'
  ...
# Subtest: 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
ok 24 - 历史回归：九下语文1-3断档追问按 sectionCode 定位《短诗五首》和 PDF 第14页
  ---
  duration_ms: 0.60875
  type: 'test'
  ...
# Subtest: 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
ok 25 - 重复小节标题必须用问题中的父章节锁定，不能在多个 Section A 之间猜测
  ---
  duration_ms: 0.24
  type: 'test'
  ...
# Subtest: 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
ok 26 - 完整活动标题优先于被其包含的普通小节标题，不能因“物质的量”误产生双候选
  ---
  duration_ms: 0.306292
  type: 'test'
  ...
# Subtest: 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
ok 27 - 正文切片晚于目录起始页时仍按 sectionCode 定位，并返回目录核验的物理起始页
  ---
  duration_ms: 0.587292
  type: 'test'
  ...
# Subtest: 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
ok 28 - 同页连续活动栏目只定位当前物理页，不错误扩展到整个单元末尾
  ---
  duration_ms: 0.43125
  type: 'test'
  ...
# Subtest: 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
ok 29 - 新会话以“定位《文件》”开头时仍锁定单一教材，不被同库同名小节干扰
  ---
  duration_ms: 0.230917
  type: 'test'
  ...
# Subtest: 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
ok 30 - 验收问法“定位小节+父节点+sectionCode+物理页范围”直接返回金标准整段页码
  ---
  duration_ms: 0.167291
  type: 'test'
  ...
# Subtest: OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
ok 31 - OCR 正文完全缺失时仍从已验收目录返回可溯源的合成章节定位
  ---
  duration_ms: 0.17325
  type: 'test'
  ...
# Subtest: 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
ok 32 - 历史追问：点名《梅岭三章》后 TopK 只保留 1-2，不混入目录和《词四首》
  ---
  duration_ms: 0.652084
  type: 'test'
  ...
# Subtest: 章节目录问题不依赖语义索引，正文问题仍需要索引
ok 33 - 章节目录问题不依赖语义索引，正文问题仍需要索引
  ---
  duration_ms: 0.062792
  type: 'test'
  ...
# Subtest: 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
ok 34 - 客户原话“罗列八年级上册章节内容”返回完整教材结构且不进入 embedding
  ---
  duration_ms: 0.170916
  type: 'test'
  ...
# Subtest: 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
ok 35 - 跨单元重复章号按完整层级计为 4 章、单元去重为 2 个
  ---
  duration_ms: 0.291584
  type: 'test'
  ...
# Subtest: 小学数学裸序号根节点计为正式单元，补充栏目不误计
ok 36 - 小学数学裸序号根节点计为正式单元，补充栏目不误计
  ---
  duration_ms: 0.181583
  type: 'test'
  ...
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
ok 37 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 0.185959
  type: 'test'
  ...
# Subtest: 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
ok 38 - 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
  ---
  duration_ms: 1.771333
  type: 'test'
  ...
# Subtest: 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
ok 39 - 四年级语文：单元追问返回指定单元全部目录且不进入 embedding
  ---
  duration_ms: 1.326375
  type: 'test'
  ...
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=65
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=477 score=80.0000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=69
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=BRIDGING-1 scopedResults=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=1 documentId=453 score=616.0000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=44
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_UNIT_FOCUS] unit=1 scopedResults=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=395 score=80.0000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=221
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=237
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=3
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=382 score=7.0000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=31
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=5 total_sections=0 outline_chars=201
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=235
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=56
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=2 total_sections=0 outline_chars=203
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=17
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=3 total_sections=0 outline_chars=166
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=13
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=188
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=191
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=54
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=48
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=21
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=228
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=450 section=8-2 page=115 bodyChunks=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=57
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CONTENT_DOC_FOCUS] requested=2 scoped=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=5-2 scopedResults=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=49484 documentId=441 score=1096.0000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=78
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_DOCUMENT_SCOPE] requested PDF is outside selected knowledge base: 四年级下册数学青岛版
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=111
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=3 matched=3
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第十章 青藏地区 / 第二节 “中华水塔" scopedResults=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=458 score=592.0000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=101
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_SECTION_FOCUS] namedSection="第四单元 / 第一章 生物与环境 / 生态系统" scopedResults=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=45413 documentId=460 score=442.0000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=3
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=2 outline_chars=248
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=16
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] exact_outline_match=false; fallback=refusal
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=2 questionChars=19
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 2 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=8 totalHits=1
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=2 score=0.5000
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=21
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 80151  - 10/09/2026, 11:34:59 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2 documentId=1 score=100000.5000
# Subtest: 列出某章目录时，编号示例不能误路由为单节定位
ok 40 - 列出某章目录时，编号示例不能误路由为单节定位
  ---
  duration_ms: 1.129167
  type: 'test'
  ...
# Subtest: 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
ok 41 - 按教材顺序列出某章的十节内容属于目录请求，不走正文分块
  ---
  duration_ms: 0.07675
  type: 'test'
  ...
# Subtest: 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
ok 42 - 英文教材 UNIT 范围目录请求必须走确定性大纲，不进入正文检索
  ---
  duration_ms: 0.076
  type: 'test'
  ...
# Subtest: 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
ok 43 - 英文教材指定 UNIT 的直属目录项必须走确定性大纲，不能漏掉 Self Check
  ---
  duration_ms: 0.059458
  type: 'test'
  ...
# Subtest: 英文教材不存在的 UNIT 必须返回确定性拒答
ok 44 - 英文教材不存在的 UNIT 必须返回确定性拒答
  ---
  duration_ms: 0.173292
  type: 'test'
  ...
# Subtest: ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
ok 45 - ContentSupply 归一特殊 chunkId 后，教材不存在章节仍必须识别为拒答
  ---
  duration_ms: 0.046959
  type: 'test'
  ...
# Subtest: 含 PDF 物理起始页的父子节点定位走确定性章节定位
ok 46 - 含 PDF 物理起始页的父子节点定位走确定性章节定位
  ---
  duration_ms: 0.083042
  type: 'test'
  ...
# Subtest: 教材文件名中的中点变体必须命中同一本教材，不能误拒答
ok 47 - 教材文件名中的中点变体必须命中同一本教材，不能误拒答
  ---
  duration_ms: 0.224167
  type: 'test'
  ...
# Subtest: 语义检索移除文件名和溯源格式要求，但保留中文知识问题
ok 48 - 语义检索移除文件名和溯源格式要求，但保留中文知识问题
  ---
  duration_ms: 0.277833
  type: 'test'
  ...
# Subtest: 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
ok 49 - 英文检索改写附带的错误 UNIT 不能覆盖用户未指定的正文召回
  ---
  duration_ms: 1.875125
  type: 'test'
  ...
# Subtest: BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
ok 50 - BRIDGING UNIT 正文提问必须锁定 B 编号小节，不能误落入正式 UNIT
  ---
  duration_ms: 5.0535
  type: 'test'
  ...
# Subtest: 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
ok 51 - 英语 UNIT 1 正文提问不能把导读或词汇附录中的裸 sectionCode=1 当作 Unit 1
  ---
  duration_ms: 0.811833
  type: 'test'
  ...
# Subtest: 目录展示同时保留统一章节码与活动单元原始任务层级
ok 52 - 目录展示同时保留统一章节码与活动单元原始任务层级
  ---
  duration_ms: 0.653666
  type: 'test'
  ...
# Subtest: 完整目录会分别统计普通小节、主题学习项和附录
ok 53 - 完整目录会分别统计普通小节、主题学习项和附录
  ---
  duration_ms: 0.226458
  type: 'test'
  ...
# Subtest: an internal chapter scope filters candidates before semantic ranking
ok 54 - an internal chapter scope filters candidates before semantic ranking
  ---
  duration_ms: 0.23625
  type: 'test'
  ...
# Subtest: 章节范围问题直接返回正式教材目录，不进入普通语义检索
ok 55 - 章节范围问题直接返回正式教材目录，不进入普通语义检索
  ---
  duration_ms: 0.431292
  type: 'test'
  ...
# Subtest: 同一教材的多个附录按标题分别展示，不被相同 label 去重
ok 56 - 同一教材的多个附录按标题分别展示，不被相同 label 去重
  ---
  duration_ms: 1.458875
  type: 'test'
  ...
# Subtest: 询问末章之后的附录名称和页码时走确定性目录检索
ok 57 - 询问末章之后的附录名称和页码时走确定性目录检索
  ---
  duration_ms: 0.944
  type: 'test'
  ...
# Subtest: 下册目录问题只读取下册教材，不混入上册
ok 58 - 下册目录问题只读取下册教材，不混入上册
  ---
  duration_ms: 0.217791
  type: 'test'
  ...
# Subtest: 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
ok 59 - 上下册合并知识库的本册目录分别返回两册结果，保证两份原文均可溯源
  ---
  duration_ms: 0.314667
  type: 'test'
  ...
# Subtest: 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
ok 60 - 不存在章节即使带“全部内容”也必须先拒答，不能回退整本目录
  ---
  duration_ms: 0.314208
  type: 'test'
  ...
# Subtest: 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
ok 61 - 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
  ---
  duration_ms: 0.196083
  type: 'test'
  ...
# Subtest: 点名小节并询问 8-几时使用目录精确定位，不调用向量
ok 62 - 点名小节并询问 8-几时使用目录精确定位，不调用向量
  ---
  duration_ms: 0.38725
  type: 'test'
  ...
# Subtest: 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
ok 63 - 带 sectionCode 的教材内容问题不得误判为章节定位或目录请求
  ---
  duration_ms: 0.070375
  type: 'test'
  ...
# Subtest: 章节正文中的“多少”不得误判为询问小节数量
ok 64 - 章节正文中的“多少”不得误判为询问小节数量
  ---
  duration_ms: 0.029083
  type: 'test'
  ...
# Subtest: 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
ok 65 - 教材内容问题按书名和 sectionCode 锁定正文，不被 OCR 噪声或其他分册干扰
  ---
  duration_ms: 0.314875
  type: 'test'
  ...
# Subtest: 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
ok 66 - 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
  ---
  duration_ms: 0.123583
  type: 'test'
  ...
# Subtest: 点名章内小节的正文问题不得被按章兜底覆盖
ok 67 - 点名章内小节的正文问题不得被按章兜底覆盖
  ---
  duration_ms: 0.571416
  type: 'test'
  ...
# Subtest: 单元与章组合层级中的正文问题不得误判为章节不存在
ok 68 - 单元与章组合层级中的正文问题不得误判为章节不存在
  ---
  duration_ms: 0.292208
  type: 'test'
  ...
# Subtest: 组合层级中的单章目录请求返回对应目录，不回退正文检索
ok 69 - 组合层级中的单章目录请求返回对应目录，不回退正文检索
  ---
  duration_ms: 0.166833
  type: 'test'
  ...
# Subtest: 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
ok 70 - 层级章节匹配统一章号写法且不把第一章误匹配为第十一章
  ---
  duration_ms: 0.03525
  type: 'test'
  ...
# Subtest: 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
ok 71 - 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
  ---
  duration_ms: 0.16475
  type: 'test'
  ...
# Subtest: 明确询问教材原文时优先从正式教材 PDF 检索
ok 72 - 明确询问教材原文时优先从正式教材 PDF 检索
  ---
  duration_ms: 0.177042
  type: 'test'
  ...
# Subtest: 多个关键概念共同命中优先于通用词重复出现
ok 73 - 多个关键概念共同命中优先于通用词重复出现
  ---
  duration_ms: 0.101333
  type: 'test'
  ...
1..73
# tests 73
# suites 0
# pass 73
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3484.670583
```
