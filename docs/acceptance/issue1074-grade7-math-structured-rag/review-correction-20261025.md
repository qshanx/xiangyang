# 独立审查补正：图号、完整页面与真实事务

关联 #1074。此前e6f068ac独立审查未通过；本页替代旧8e47浏览器记录对本轮完整路径和截图可见性的证明，不删除历史失败。

干净1c5ceb95执行，运行前后源码指纹不变；后续仅登记文档和原样合成截图。30张PNG均已提交进固定审查快照，真实教材与生产截图未上传Git。这些是正式Vue管理页面＋合成HTTP/PDF，不是生产验收。

图/表前缀同时排除点号与连字符；实际retrieve测试还覆盖目录确有同号小节时仍召回图所在小节，合法3.1节保持。

完整页面按每种宽度从教材浏览进入四栏目，操作嵌套材料、教材原解、题卡JSON依赖闭包、放大关闭、课节导航、原页与关闭返回；按需PDF请求仍每宽仅一次。独立组件测试仅作为补充，不替代页面路径。

真实PostgreSQL用例使用正式StudentService、StudentChatSessionService、LegacyTutorLearningUnit和PrismaLearningEvidenceAdapter，数据库与事务无替身，模型生成和来源选择为合成值。直接从数据库重读ChatMessage.sources、LearningEvidenceRecord.contentRefs和LearningEventOutbox；流式/同键回放无重复事实，实际写入后抛错导致消息、事实和outbox同时回滚，同键重试恢复。此证据不代表生产模型效果或跨进程服务重启验收。

新增夹具最初编译缺name/maxTokensLimit/outbox筛选字段，随后缺模型connectionStatus、会话服务注入；均修正且保留.runtime原始失败，不作为业务红例。另从根目录误用backend ts-node未带tsconfig失败，也不当作产品缺陷。

固定六种截图名称×五宽，仅登记现有精确证据集合；不是通配目录或跳过业务CI，自动计划新增config，仍含backend/frontend。e6正式浏览器因占用4173取消，改57873重排后为修复点号又取消自身队列；均不是通过证明。正式默认部分CI仍须完成，AC-08正式网站/实际模型/实际截图未完成。

## 执行身份与全部可查看截图

```json
{
  "head": "1c5ceb95219c87c8cfc08f788502cb8728c17444",
  "startedAt": "2026-10-25T05:43:02.519011+00:00",
  "workingTreeClean": true,
  "sourceSha256": {
    "backend/src/rag/retrieval.service.ts": "06aff54a9cf46c5becb170a24927d6e170f5cbf6b56e9f436ea51bb9028ca9ee",
    "backend/src/student/student.service.ts": "d46fb2bcdd014d703c7dc9459f2e4baa07304d2103f4eb0c4f3e43a136d47110",
    "backend/test/learning-evidence-ask.spec.ts": "58812eae4b0e27b45efbff431de5325c7f12010c66b5ea865ae2450ee8a61eda",
    "backend/test/retrieval-section-code-dot.spec.ts": "51d49ea251a067d5ffa6c749b62382fbfe8e96642240f0604df2fe05e9e3f56a",
    "frontend/src/views/admin/KnowledgeBase.vue": "812e0b37446ff13d488f6fd75529679047d352cd32dfbd4b3718e0973b307cbf",
    "frontend/src/components/textbook/StructuredTextbookReader.vue": "90f8214420ae128d0abfe1a9ebd0a1d5e73b971fc2c79d7616dc9f37ba8afd47",
    "frontend/test/structured-textbook-v3-reader.spec.mjs": "d5323f6285c7636492ce0c73cb9e33673d3ff54c376c085b197daf4019a98f5e"
  },
  "completedAt": "2026-10-25T05:44:56.567565+00:00",
  "sourceInputsUnchanged": true,
  "finishedWorkingTreeClean": true,
  "screenshots": [
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-320.png",
      "width": 320,
      "height": 900,
      "sha256": "08ac5e24b77d2969403268ef13d524613823f3fe5ebd63f4e6091b1d9640c437"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-390.png",
      "width": 390,
      "height": 900,
      "sha256": "478aae6201f516a9c9009ee5607917f4bcaef83f9fafecc1ce73b386fb6dc544"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-430.png",
      "width": 430,
      "height": 900,
      "sha256": "172f4beaffcbf703b747445649951667f1a75330d3e6d52ea85da1c9c1d1bd6a"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-1024.png",
      "width": 1024,
      "height": 900,
      "sha256": "5607047f8d7057873a4fe9dcf215b2643bf051313cea962ab72047f68771c256"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-1440.png",
      "width": 1440,
      "height": 900,
      "sha256": "dcdf18b3a40ae1a501a06a862fec62525153e5047b0a7a4ff8047286792f2ed7"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-source-320.png",
      "width": 320,
      "height": 900,
      "sha256": "5e204122bd698b20dffe6c041ed62ce6ba317fcca80cc84a816b646582d372b0"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-source-390.png",
      "width": 390,
      "height": 900,
      "sha256": "7e0e97a7e0dd7106ee87cc08c0342faf0c31aaf380f51cdc15c11cc5ad9c0691"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-source-430.png",
      "width": 430,
      "height": 900,
      "sha256": "d9bd42009d314c4a67256b5cee485889c402218651879f9888ed3cbff5874757"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-source-1024.png",
      "width": 1024,
      "height": 900,
      "sha256": "e61291726275e510a7c6310dde3a4ede890b909344af172c449cfff8201583b2"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-source-1440.png",
      "width": 1440,
      "height": 900,
      "sha256": "260a7f55c3549c346b1b6ab2a56899241dc65fa3e047192f5d61ec439765a21c"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-activity-320.png",
      "width": 320,
      "height": 900,
      "sha256": "05971bdcc8839f4df55b6d4ce82e174797b2c1fc6d830422a0877f86946315f6"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-activity-390.png",
      "width": 390,
      "height": 900,
      "sha256": "161a14aa7de1cf932164be05c30eaf60148b0c9c8797af840f90bd982dc687c5"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-activity-430.png",
      "width": 430,
      "height": 900,
      "sha256": "c1f88bcd0ceffd0f73c57ca361bbfafd649bf63ab3375ef74dc64c4e1fbeecb8"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-activity-1024.png",
      "width": 1024,
      "height": 900,
      "sha256": "68761be14500756c4664571b0979d47344a9c8ab9be0f1a61606a3c6fd75cb53"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-activity-1440.png",
      "width": 1440,
      "height": 900,
      "sha256": "edcef3e5c0453a3c397e364750f1b1f4aa7658f4fd578b67fbc7881b806b3155"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-example-320.png",
      "width": 320,
      "height": 900,
      "sha256": "c8e7cfda1e1cfc16c121241abb6315b50ceb9c1dc719484c87c53a596ddcab9e"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-example-390.png",
      "width": 390,
      "height": 900,
      "sha256": "ce2b88eba3e0758e59f93ecc45f36521ba1e57a64246eb0029034403f0c087d8"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-example-430.png",
      "width": 430,
      "height": 900,
      "sha256": "ab007efe6a1811be189312476a0c85bd0ba14819f8c52671c159c2e7f75da671"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-example-1024.png",
      "width": 1024,
      "height": 900,
      "sha256": "c272a60c78d2846ad4fc5819d96f628c869ef8875c29f9dc9cb05b6b7dd6df4d"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-example-1440.png",
      "width": 1440,
      "height": 900,
      "sha256": "18ffb0b6b14e7dc3aeeea21b0c24834b55966d768afbc4e038ace808df812d46"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-practice-320.png",
      "width": 320,
      "height": 900,
      "sha256": "32e8fcf30555db65b2aa98e59f268b94f5afba6269f7003f07c36c1a64c48b2d"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-practice-390.png",
      "width": 390,
      "height": 900,
      "sha256": "80375a9dd4c1ebba8b1b2cea305c9770bf508f18ed64ac4a6369e2a17f0a6126"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-practice-430.png",
      "width": 430,
      "height": 900,
      "sha256": "786fe23101b51a51923df861ac570dbeb1a7c50ca3963a90bff441dad1e31dbe"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-practice-1024.png",
      "width": 1024,
      "height": 900,
      "sha256": "df1c85cd356d35447b119a908ac7a6e323a37d85f7e5b4459860c4dfba70b40d"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-practice-1440.png",
      "width": 1440,
      "height": 900,
      "sha256": "1969f07a87a414402b99856e2ee626e3e4b251c6f8dd9075c5b0a2fb0c18306e"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-image-zoom-320.png",
      "width": 320,
      "height": 900,
      "sha256": "567dfb802a997bef19f61588c7033341ac34a267c4fe1bddef8d96391ac394a3"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-image-zoom-390.png",
      "width": 390,
      "height": 900,
      "sha256": "e4f7aa0a62f7ca467c1078f846aab1f3a68ceb662a78eaa3f9238da4238253d2"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-image-zoom-430.png",
      "width": 430,
      "height": 900,
      "sha256": "0401294e87a834beed951d788da52c4947804fa01957efe46cdf0c02f9741c50"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-image-zoom-1024.png",
      "width": 1024,
      "height": 900,
      "sha256": "6851a87d1067a17b8ab152c702bb6b6ebf8b83e35ef92762878ccb805b59034f"
    },
    {
      "path": "docs/acceptance/issue1074-grade7-math-structured-rag/v18-ui-screenshots/knowledge-base-image-zoom-1440.png",
      "width": 1440,
      "height": 900,
      "sha256": "f35d54503394d0fe55fe6824ce3e02af73ade1d66236d6bf058f52e9dd2f8b22"
    }
  ],
  "logs": {
    "dotted-figure-red.log": "beddfa1e780209ea98e56e01e6e988087ba3f2bacba2bd4588d252be37c7eb00",
    "dotted-figure-green-clean.log": "5da822f20116c066087deb09d3d5627d4c150a6e244c35609d8ff0d265497f75",
    "browser-full-page-clean.log": "b3e152098e4774c66ccf88c7ac1d5217726465e0f11894fbe508d9a20ab75231",
    "evidence-real-pg-clean.log": "7aea32b2577d495eb9bacb336145337094ed53a4e0d4b4a5d760bf59c9aabac1",
    "evidence-image-routing.log": "d049e5c9f3edb7d15feeb6779ca225c55ac18f39ac0010091bf6cedd54621555"
  }
}
```

## 点分隔图号最小红例：修复前11项中1失败

```text
TAP version 13
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 83886  - 10/25/2026, 1:38:27 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 83886  - 10/25/2026, 1:38:27 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=24.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 1 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 2.010833
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 2 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 0.821417
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 3 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.442417
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
not ok 4 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 3.699667
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-section-code-dot.spec.ts:65:22'
  failureType: 'testCodeFailure'
  error: |-
    图1.2的原文在哪页
    
    true !== false
    
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: false
  actual: true
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-section-code-dot.spec.ts:96:12)
    Test.runInAsyncScope (node:async_hooks:214:14)
    Test.run (node:internal/test_runner/test:1047:25)
    Test.processPendingSubtests (node:internal/test_runner/test:744:18)
    Test.postRun (node:internal/test_runner/test:1173:19)
    Test.run (node:internal/test_runner/test:1101:12)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 5 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 6.537458
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 6 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 1.6345
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 7 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 0.576333
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 8 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 0.90775
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 9 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.787625
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 10 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 1.299625
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 11 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 0.639917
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
# duration_ms 2756.997625

```

## 点分隔图号及实际召回：11/11，0跳过

```text
TAP version 13
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 23178  - 10/25/2026, 1:44:09 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=1
# [Nest] 23178  - 10/25/2026, 1:44:09 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=10.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 1 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 1.299208
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 2 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 0.384833
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 3 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.175042
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 4 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 0.189834
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 5 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 5.553625
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 6 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 1.062417
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 7 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 0.504125
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 8 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 0.4745
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 9 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.305042
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 10 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 0.539125
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 11 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 0.850333
  type: 'test'
  ...
1..11
# tests 11
# suites 0
# pass 11
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2224.82

```

## 完整管理页面与独立组件：2/2，五宽均操作四栏目

```text
TAP version 13
# Port 5173 is in use, trying another one...
# Port 5174 is in use, trying another one...
# Subtest: V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
ok 1 - V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
  ---
  duration_ms: 10610.525208
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# Port 5174 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
ok 2 - knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
  ---
  duration_ms: 19553.761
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
# duration_ms 56088.150333

```

## 正式Evidence适配器＋真实PostgreSQL：4/4，0跳过

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 23121  - 10/25/2026, 1:44:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] totalLatencyMs=1
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 23121  - 10/25/2026, 1:44:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=8 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 23121  - 10/25/2026, 1:44:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 23121  - 10/25/2026, 1:44:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 23121  - 10/25/2026, 1:44:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=8 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 23121  - 10/25/2026, 1:44:06 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] ========================
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence
ok 1 - V1 LearningUnit Ask atomically writes and replays evidence
  ---
  duration_ms: 7.230333
  type: 'test'
  ...
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
ok 2 - V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
  ---
  duration_ms: 2.536459
  type: 'test'
  ...
# Subtest: concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
ok 3 - concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
  ---
  duration_ms: 1.666541
  type: 'test'
  ...
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=1 raw_selectedKbIds=[] subject=数学 grade=
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] sessionId=1 userId=1
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelId=1
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelName=null
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] modelCode=synthetic
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] responseLength=6
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=model_complete elapsedMs=0 chars=6 route=direct
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessageStream] 完成: 6 字符
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=1 raw_selectedKbIds=[] subject=数学 grade=
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] sessionId=1 userId=1
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelId=1
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelName=null
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] modelCode=synthetic
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] responseLength=6
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=1 raw_selectedKbIds=[] subject=数学 grade=
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] sessionId=1 userId=1
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelId=1
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedModelName=null
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] modelCode=synthetic
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] responseLength=6
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 23121  - 10/25/2026, 1:44:06 PM     LOG [StudentService] [sendMessage] ========================
# Subtest: temporary textbook citations complete, replay and recover atomically in real PostgreSQL
ok 4 - temporary textbook citations complete, replay and recover atomically in real PostgreSQL
  ---
  duration_ms: 116.446875
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4386.582292

```

## 固定截图路由：37/37，其他未知路径仍拒绝

```text
TAP version 13
# Subtest: only the registered textbook tab visual evidence is documentation
ok 1 - only the registered textbook tab visual evidence is documentation
  ---
  duration_ms: 2.762833
  type: 'test'
  ...
# Subtest: core learning runner and its regression tests belong to config CI
ok 2 - core learning runner and its regression tests belong to config CI
  ---
  duration_ms: 0.105375
  type: 'test'
  ...
# Subtest: quality tools stay in config while runtime and unknown changes retain their actual scope
ok 3 - quality tools stay in config while runtime and unknown changes retain their actual scope
  ---
  duration_ms: 0.089542
  type: 'test'
  ...
# Subtest: read-aloud exception allows only one version literal and retains every other byte
ok 4 - read-aloud exception allows only one version literal and retains every other byte
  ---
  duration_ms: 0.582708
  type: 'test'
  ...
# Subtest: planner verifies the complete working tree diff against the real baseline
ok 5 - planner verifies the complete working tree diff against the real baseline
  ---
  duration_ms: 432.223583
  type: 'test'
  ...
# Subtest: documentation and CI configuration avoid business regression
ok 6 - documentation and CI configuration avoid business regression
  ---
  duration_ms: 0.2915
  type: 'test'
  ...
# Subtest: \#1066 registers only exact synthetic review evidence without narrowing business gates
ok 7 - \#1066 registers only exact synthetic review evidence without narrowing business gates
  ---
  duration_ms: 0.170209
  type: 'test'
  ...
# Subtest: fixed English visual evidence is documentation without exempting unknown files or runtime edits
ok 8 - fixed English visual evidence is documentation without exempting unknown files or runtime edits
  ---
  duration_ms: 0.111917
  type: 'test'
  ...
# Subtest: \#1055 registers only inspected synthetic card evidence and preserves business scope
ok 9 - \#1055 registers only inspected synthetic card evidence and preserves business scope
  ---
  duration_ms: 0.242833
  type: 'test'
  ...
# Subtest: \#984 textbook review evidence allows only the committed redacted readback and screenshots
ok 10 - \#984 textbook review evidence allows only the committed redacted readback and screenshots
  ---
  duration_ms: 1.098792
  type: 'test'
  ...
# Subtest: \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
ok 11 - \#1074 versioned preview evidence keeps only its fixed screenshots outside business CI routing
  ---
  duration_ms: 0.925041
  type: 'test'
  ...
# Subtest: health compatibility and staging status tests use config checks without weakening deployment scope
ok 12 - health compatibility and staging status tests use config checks without weakening deployment scope
  ---
  duration_ms: 0.528375
  type: 'test'
  ...
# Subtest: report storage runtime config is critical; named database runners execute backend checks
ok 13 - report storage runtime config is critical; named database runners execute backend checks
  ---
  duration_ms: 0.655167
  type: 'test'
  ...
# Subtest: isolated component changes select the component gate
ok 14 - isolated component changes select the component gate
  ---
  duration_ms: 0.229875
  type: 'test'
  ...
# Subtest: photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
ok 15 - photo OCR implementation and packaging have explicit gates without accepting adjacent unknown files
  ---
  duration_ms: 0.071375
  type: 'test'
  ...
# Subtest: diagram prompt-only changes select the constrained prompt gate
ok 16 - diagram prompt-only changes select the constrained prompt gate
  ---
  duration_ms: 0.031333
  type: 'test'
  ...
# Subtest: vocabulary changes select the affected component gate
ok 17 - vocabulary changes select the affected component gate
  ---
  duration_ms: 0.450458
  type: 'test'
  ...
# Subtest: \#650 partial exception matches only reviewed contents and rejects widened scope
ok 18 - \#650 partial exception matches only reviewed contents and rejects widened scope
  ---
  duration_ms: 146.008666
  type: 'test'
  ...
# Subtest: textbook ingestion maps only textbook-owned changes to textbook plus config CI
ok 19 - textbook ingestion maps only textbook-owned changes to textbook plus config CI
  ---
  duration_ms: 0.263791
  type: 'test'
  ...
# Subtest: shared, schema and dependency changes select components; unknown paths block
ok 20 - shared, schema and dependency changes select components; unknown paths block
  ---
  duration_ms: 0.086125
  type: 'test'
  ...
# Subtest: frontend archive release and its regression test select config without exempting adjacent deployment files
ok 21 - frontend archive release and its regression test select config without exempting adjacent deployment files
  ---
  duration_ms: 0.032875
  type: 'test'
  ...
# Subtest: reviewed release probe scripts select configuration without widening unknown deployment files
ok 22 - reviewed release probe scripts select configuration without widening unknown deployment files
  ---
  duration_ms: 0.043209
  type: 'test'
  ...
# Subtest: fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
ok 23 - fixed Grade 7 math review rollback scripts retain textbook and release-config coverage
  ---
  duration_ms: 0.033041
  type: 'test'
  ...
# Subtest: diagram exception checks literal contents, never trusts the service path
ok 24 - diagram exception checks literal contents, never trusts the service path
  ---
  duration_ms: 0.228709
  type: 'test'
  ...
# Subtest: reviewed chat lifecycle module uses frontend gate without exempting shared contracts
ok 25 - reviewed chat lifecycle module uses frontend gate without exempting shared contracts
  ---
  duration_ms: 0.05475
  type: 'test'
  ...
# Subtest: actual diagram sources narrow only named literals and preserve surrounding instructions
ok 26 - actual diagram sources narrow only named literals and preserve surrounding instructions
  ---
  duration_ms: 1.600709
  type: 'test'
  ...
# Subtest: planner validates prompt changes against Git, including untracked and deleted services
ok 27 - planner validates prompt changes against Git, including untracked and deleted services
  ---
  duration_ms: 397.073709
  type: 'test'
  ...
# Subtest: ordinary student, API, router and backend feature changes stay component-scoped
ok 28 - ordinary student, API, router and backend feature changes stay component-scoped
  ---
  duration_ms: 0.137083
  type: 'test'
  ...
# Subtest: security and nested public contracts retain affected component gates
ok 29 - security and nested public contracts retain affected component gates
  ---
  duration_ms: 0.0385
  type: 'test'
  ...
# Subtest: RBAC services, controllers and DTOs require backend and frontend CI
ok 30 - RBAC services, controllers and DTOs require backend and frontend CI
  ---
  duration_ms: 0.043791
  type: 'test'
  ...
# Subtest: \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
ok 31 - \#911 exact reviewed before/after trees select partial and reject drift or extra critical files
  ---
  duration_ms: 1697.408458
  type: 'test'
  ...
# Subtest: Pi container and staging configuration require backend and config checks
ok 32 - Pi container and staging configuration require backend and config checks
  ---
  duration_ms: 0.126125
  type: 'test'
  ...
# Subtest: only versioned Unit 1 final media is registered as frontend impact
ok 33 - only versioned Unit 1 final media is registered as frontend impact
  ---
  duration_ms: 0.098916
  type: 'test'
  ...
# Subtest: photo reference integration narrows only exact additions in shared entrypoints
ok 34 - photo reference integration narrows only exact additions in shared entrypoints
  ---
  duration_ms: 0.199959
  type: 'test'
  ...
# Subtest: \#984 Grade 9 code evidence registers only the inspected artifact paths
ok 35 - \#984 Grade 9 code evidence registers only the inspected artifact paths
  ---
  duration_ms: 0.094167
  type: 'test'
  ...
# Subtest: composer spacing screenshots are fixed evidence and do not narrow runtime gates
ok 36 - composer spacing screenshots are fixed evidence and do not narrow runtime gates
  ---
  duration_ms: 0.281708
  type: 'test'
  ...
# Subtest: photo compact composer screenshots are fixed evidence and preserve runtime gates
ok 37 - photo compact composer screenshots are fixed evidence and preserve runtime gates
  ---
  duration_ms: 0.170208
  type: 'test'
  ...
1..37
# tests 37
# suites 0
# pass 37
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 2742.944708

```

## 90301150：回滚必须证明到达唯一失败注入点

9f115070独立审查确认页面/截图通过，但指出裸assert.rejects无法排除提前发生的其他异常。现在匹配唯一LearningCoreError消息与代码，记录注入次数恰好1，并在真实事务内重新查询三类已写记录，再在事务外查回滚及同键恢复。仅增强测试，不改业务逻辑；页面与目录HTTP源码未变，不重复无变化的浏览器运行。正式CI仍待完成。

```json
{
  "head": "90301150d77b7b0a14b0c0a1980f45e959d90fc7",
  "workingTreeClean": true,
  "testSha256": "f941fdb1c6ae2b1a2fbe022a1a75a73ee155499b2201fc1b781d2cda2b6abeb1",
  "assertedInjectedException": {
    "code": "dependency_unavailable",
    "message": "issue1074-injected-after-real-evidence-and-outbox-writes"
  },
  "injectedFailures": 1,
  "insideTransactionBeforeThrow": {
    "messages": 6,
    "facts": 3,
    "outbox": 3
  },
  "outsideAfterRollback": {
    "messages": 4,
    "facts": 2,
    "outbox": 2
  },
  "afterSameKeyRecovery": {
    "messages": 6,
    "facts": 3,
    "outbox": 3
  },
  "results": {
    "pass": 4,
    "fail": 0,
    "skip": 0
  }
}
```

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 52654  - 10/25/2026, 1:52:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmLatencyMs=1
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] totalLatencyMs=1
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 52654  - 10/25/2026, 1:52:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=8 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 52654  - 10/25/2026, 1:52:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 52654  - 10/25/2026, 1:52:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 52654  - 10/25/2026, 1:52:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=8 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 52654  - 10/25/2026, 1:52:21 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] totalLatencyMs=1
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [sendMessage] ========================
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence
ok 1 - V1 LearningUnit Ask atomically writes and replays evidence
  ---
  duration_ms: 7.517208
  type: 'test'
  ...
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
ok 2 - V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
  ---
  duration_ms: 2.254416
  type: 'test'
  ...
# Subtest: concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
ok 3 - concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
  ---
  duration_ms: 4.298292
  type: 'test'
  ...
# [Nest] 52654  - 10/25/2026, 1:52:21 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=1 raw_selectedKbIds=[] subject=数学 grade=
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] sessionId=1 userId=1
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedModelId=1
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedModelName=null
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] modelCode=synthetic
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] responseLength=6
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] totalLatencyMs=1
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=1 mode=stream stage=model_complete elapsedMs=0 chars=6 route=direct
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessageStream] 完成: 6 字符
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=1 raw_selectedKbIds=[] subject=数学 grade=
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] sessionId=1 userId=1
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedModelId=1
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedModelName=null
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] modelCode=synthetic
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] responseLength=6
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=1 raw_selectedKbIds=[] subject=数学 grade=
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] sessionId=1 userId=1
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedModelId=1
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedModelName=null
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] modelCode=synthetic
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] responseLength=6
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 52654  - 10/25/2026, 1:52:22 PM     LOG [StudentService] [sendMessage] ========================
# Subtest: temporary textbook citations complete, replay and recover atomically in real PostgreSQL
ok 4 - temporary textbook citations complete, replay and recover atomically in real PostgreSQL
  ---
  duration_ms: 116.994667
  type: 'test'
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3836.899833

```
