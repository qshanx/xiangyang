```text
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=57
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=57
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2542 documentId=519 score=114.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=2539 documentId=519 score=112.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_3] chunkId=2540 documentId=519 score=112.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_4] chunkId=2541 documentId=519 score=110.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_5] chunkId=2537 documentId=519 score=92.0000
{"round":1,"documentId":519,"versionId":18,"backgroundChars":6776,"chunks":5,"sourceExclusive":true,"legacyRowsRead":0}
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=37
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=62
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=62
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=2542 documentId=519 score=120.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=2540 documentId=519 score=118.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_3] chunkId=2539 documentId=519 score=116.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_4] chunkId=2541 documentId=519 score=110.0000
[Nest] 76354  - 10/09/2026, 11:06:02 PM     LOG [RetrievalService] [RAG_CHUNK_5] chunkId=2537 documentId=519 score=106.0000
{"round":2,"documentId":519,"versionId":18,"backgroundChars":6776,"chunks":5,"sourceExclusive":true,"legacyRowsRead":0}
PASS actual isolated PostgreSQL retrieval, first and follow-up; read only; no model call
```
