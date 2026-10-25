# 七上数学生产展示与引用修复记录（2026-10-25）

关联 #1074；Spec AC-06 / AC-08。失败生产版本为44c018da6e9bdf7a0e4ea9cba2f313cb0233b21a。

真实管理员路径：知识库管理→KB63→教材浏览显示0结构；文档管理→document522预览可读8章38单元四栏目。正式内容API返回2195 contents、184blocks、39chunks及V18固定清单；版本概要实际outlines=0、sections=0。管理浏览旧表为空不代表manifest无目录。真实学生会话1012的图1-23问答表示无确切页码且过程未完成，未将其视作通过；另一次正式SSE定义提问成功完成，但同时返回新版PDF和旧Markdown引用，证明存在混读。未据单次过程异常更改流式协议。

后续正式SSE的脱敏来源证据（不保存凭据、票据或教材正文到Git）：

```json
{
  "sessionId": 1013,
  "done": true,
  "errors": [],
  "sources": [
    {
      "documentId": 522,
      "documentVersionId": 19,
      "documentVersionRef": "document-version:522:1",
      "fileType": "pdf",
      "sectionCode": "1-2",
      "pageStart": 23,
      "pageEnd": 24
    },
    {
      "documentId": 404,
      "fileType": "md"
    },
    {
      "documentId": 404,
      "fileType": "md"
    }
  ]
}
```

修复仅对KB63同源document522/v3建立当前PDF读快照，首问/续问排除旧Markdown；图表编号不识别成章节码。管理目录从同一ready manifest和source-block页关系作只读投影，经JWT当前角色及grant核验，不修改ready artifacts。新按钮复用现有四栏目，PDF按需加载。其他教材、历史来源和题库/评分状态保持。

## 最小失败与修复证据

### 当前PDF首问/续问红例

日志SHA256：`949f6f2c9ed020ef9d5238fb59600bf88932b6e0a2db545f84f6157b2b3a945c`。

```text
TAP version 13
# [Nest] 28746  - 10/25/2026, 11:27:20 AM    WARN [RetrievalService] [conversation-background] library read unavailable
# [Nest] 28746  - 10/25/2026, 11:27:20 AM    WARN [RetrievalService] [conversation-background] related retrieval unavailable
# Subtest: 七上数学首问与续问只读取已发布的V18当前PDF，保留版本引用和原页
not ok 1 - 七上数学首问与续问只读取已发布的V18当前PDF，保留版本引用和原页
  ---
  duration_ms: 13.255416
  type: 'test'
  location: '<WORKTREE>/backend/test/retrieval-document-scoped-version-read.spec.ts:17:22'
  failureType: 'testCodeFailure'
  error: |-
    The input did not match the regular expression /全等图形的定义/. Input:

    '知识库 63：本轮背景读取失败。请说明资料暂不可用，不要假装读过；可继续一般交流。\n' +
      '本轮相关片段检索失败，只有上述背景可参考；不要将检索失败说成教材没有内容。'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  actual: |-
    知识库 63：本轮背景读取失败。请说明资料暂不可用，不要假装读过；可继续一般交流。
    本轮相关片段检索失败，只有上述背景可参考；不要将检索失败说成教材没有内容。
  operator: 'match'
  stack: |-
    TestContext.<anonymous> (<WORKTREE>/backend/test/retrieval-document-scoped-version-read.spec.ts:37:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
not ok 2 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 2.024042
  type: 'test'
  location: '<WORKTREE>/backend/test/retrieval-document-scoped-version-read.spec.ts:45:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    undefined !== 27

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 27
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (<WORKTREE>/backend/test/retrieval-document-scoped-version-read.spec.ts:48:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 3 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 3.272667
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 4 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 2.965042
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 5 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.483292
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 6 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.463292
  type: 'test'
  ...
1..6
# tests 6
# suites 0
# pass 4
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 9423.322542

```

### 管理目录及授权红例

日志SHA256：`59bbd7bffaa0f9f5460718ab187c550fed5dc03f271143d04c94ca8d30ded2ba`。

```text
TAP version 13
# Subtest: 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
not ok 1 - 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
  ---
  duration_ms: 5.8995
  type: 'test'
  location: '<WORKTREE>/backend/test/knowledge-admin-versioned-content.spec.ts:18:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected

    + []
    - [
    -   [
    -     63,
    -     'user:7',
    -     'admin_super'
    -   ]
    - ]

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    0:
      0: 63
      1: 'user:7'
      2: 'admin_super'
  actual:
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (<WORKTREE>/backend/test/knowledge-admin-versioned-content.spec.ts:33:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
not ok 2 - 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
  ---
  duration_ms: 0.53675
  type: 'test'
  location: '<WORKTREE>/backend/test/knowledge-admin-versioned-content.spec.ts:37:22'
  failureType: 'testCodeFailure'
  error: 'Missing expected rejection.'
  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  operator: 'rejects'
  stack: |-
    async TestContext.<anonymous> (<WORKTREE>/backend/test/knowledge-admin-versioned-content.spec.ts:47:3)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: document preview reads current ready version blocks and never falls back to legacy blocks
ok 3 - document preview reads current ready version blocks and never falls back to legacy blocks
  ---
  duration_ms: 0.693584
  type: 'test'
  ...
# Subtest: versioned document content cannot be saved through the legacy editor
ok 4 - versioned document content cannot be saved through the legacy editor
  ---
  duration_ms: 0.405042
  type: 'test'
  ...
# Subtest: document preview rejects a broken current version instead of exposing legacy content
ok 5 - document preview rejects a broken current version instead of exposing legacy content
  ---
  duration_ms: 0.167417
  type: 'test'
  ...
1..5
# tests 5
# suites 0
# pass 3
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 8383.55325

```

### 图表编号红例

日志SHA256：`d693bf9dd8d7f706e2794ed5768c1735b9da55b40ed0b6c5a7734cbf9a9a21e4`。

```text
TAP version 13
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 33145  - 10/25/2026, 11:30:48 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 33145  - 10/25/2026, 11:30:48 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 1 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 1.665625
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 2 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 0.482334
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 3 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.185458
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
not ok 4 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 2.247083
  type: 'test'
  location: '<WORKTREE>/backend/test/retrieval-section-code-dot.spec.ts:65:22'
  failureType: 'testCodeFailure'
  error: |-
    图1-23是什么

    true !== false

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: false
  actual: true
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (<WORKTREE>/backend/test/retrieval-section-code-dot.spec.ts:96:12)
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
  duration_ms: 6.492958
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 6 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 2.18675
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 7 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 1.256042
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 8 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 1.024916
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 9 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.530584
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 10 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 1.438333
  type: 'test'
  ...
1..10
# tests 10
# suites 0
# pass 9
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 3499.477041

```

### 同一针对性检查修复后

日志SHA256：`f4bc7e279f09f7f325b5e86f932bd53445a786267d296f72abedde6d1d6fef2b`。

```text
TAP version 13
# Subtest: 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
ok 1 - 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
  ---
  duration_ms: 1.8875
  type: 'test'
  ...
# Subtest: 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
ok 2 - 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
  ---
  duration_ms: 0.516458
  type: 'test'
  ...
# Subtest: document preview reads current ready version blocks and never falls back to legacy blocks
ok 3 - document preview reads current ready version blocks and never falls back to legacy blocks
  ---
  duration_ms: 0.459916
  type: 'test'
  ...
# Subtest: versioned document content cannot be saved through the legacy editor
ok 4 - versioned document content cannot be saved through the legacy editor
  ---
  duration_ms: 0.151667
  type: 'test'
  ...
# Subtest: document preview rejects a broken current version instead of exposing legacy content
ok 5 - document preview rejects a broken current version instead of exposing legacy content
  ---
  duration_ms: 0.093125
  type: 'test'
  ...
# Subtest: 七上数学首问与续问只读取已发布的V18当前PDF，保留版本引用和原页
ok 6 - 七上数学首问与续问只读取已发布的V18当前PDF，保留版本引用和原页
  ---
  duration_ms: 2.481417
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 7 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.532459
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 8 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.334959
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 9 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 0.420375
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 10 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.114
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 11 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.188667
  type: 'test'
  ...
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 36785  - 10/25/2026, 11:31:08 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 36785  - 10/25/2026, 11:31:08 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 12 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 3.125334
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 13 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 1.078958
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 14 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.490833
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 15 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 0.293917
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 16 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 8.387375
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 17 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 3.329584
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 18 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 2.317375
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 19 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 1.483917
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 20 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 1.346959
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 21 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 0.817833
  type: 'test'
  ...
1..21
# tests 21
# suites 0
# pass 21
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5892.383292

```

### 五宽浏览器回归

日志SHA256：`296e557c8a8d18e0b0ad218a6814afd73a7752c5b1f86de9fd643503fb1d03b1`。

```text
TAP version 13
# Port 5173 is in use, trying another one...
# Subtest: V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
ok 1 - V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
  ---
  duration_ms: 12712.5975
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
ok 2 - knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
  ---
  duration_ms: 14214.916209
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
# duration_ms 27158.016833

```

五宽浏览器使用合成教材与正式Vue页面，不是生产登录界面或实际AI语义验收。首轮因沙箱回环监听EPERM未能运行；允许回环后2/2通过、0跳过，实际覆盖320/390/430/1024/1440宽度。既有首轮失败留在本机，不伪装成内容失败。生产修正发布后的登录页面、实际AI教练首中末/图形问题和同版原页证据仍待完成，继续记录Issue；本文件不构成人工核准。

## 独立审查后追加修复（合并前，非线上通过）

8004dcbe的Standards为not_verified、Spec为fail：图号仍影响排序、教练章节定位未消费管理投影；原21/21含替换retrieve及空历史，不能证明实际续问。实际retrieve/OutlineService与非空历史用例首次15/17通过、2项失败；共享目录与统一章节评分修复后，夹具又因拒绝一次合法的空legacy候选查询导致21/22，改为断言该查询候选ID必须为空（不放宽生产行为），最终22/22、0跳过。

当前原始输出：

```text
TAP version 13
# Subtest: 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
ok 1 - 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
  ---
  duration_ms: 2.048042
  type: 'test'
  ...
# Subtest: 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
ok 2 - 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
  ---
  duration_ms: 1.751084
  type: 'test'
  ...
# Subtest: document preview reads current ready version blocks and never falls back to legacy blocks
ok 3 - document preview reads current ready version blocks and never falls back to legacy blocks
  ---
  duration_ms: 1.52075
  type: 'test'
  ...
# Subtest: versioned document content cannot be saved through the legacy editor
ok 4 - versioned document content cannot be saved through the legacy editor
  ---
  duration_ms: 1.329083
  type: 'test'
  ...
# Subtest: document preview rejects a broken current version instead of exposing legacy content
ok 5 - document preview rejects a broken current version instead of exposing legacy content
  ---
  duration_ms: 0.457625
  type: 'test'
  ...
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 69902  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 6 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 21.692208
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 7 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 1.946583
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 8 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.719416
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 9 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 1.005792
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 10 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.572
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 11 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.206625
  type: 'test'
  ...
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 69903  - 10/25/2026, 11:47:38 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 69903  - 10/25/2026, 11:47:38 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=24.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 12 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 2.0005
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 13 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 8.342958
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 14 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.303083
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 15 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 0.287625
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 16 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 23.142666
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 17 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 3.5865
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 18 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 0.889292
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 19 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 1.031708
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 20 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 8.383458
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 21 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 3.523958
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 22 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 2.36325
  type: 'test'
  ...
1..22
# tests 22
# suites 0
# pass 22
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 7514.882375
```

源码及证据SHA256（提交后可用Git树复核，原始失败保留于本机.runtime）：

```text
495af0d5d2b43dfd9166dbc5d016743dd4245550d388cf1e9262e3279b0cd05a  backend/src/rag/retrieval.service.ts
ba6781f3700ab05f880f9f1f7a9c60f7af284af4ea709819bb2eb064e9ea2b67  backend/src/outline/outline.service.ts
320acb11bda326ccc7d21b32c247059ae6e9737a8db01aa695bdcfcee009aeb4  backend/src/knowledge-admin/knowledge-admin.service.ts
ca77eb071dc41b1a5b402a5c79ec07f5581870d94799eea6b95089114aaff68f  backend/test/retrieval-document-scoped-version-read.spec.ts
d81447f0db63a8592e16df00b3e93fbabda1ee6bf8515a1d9c871f8c22aedb75  backend/test/retrieval-section-code-dot.spec.ts
062694ba85d7f3d3408070b89925d726005cd88316eaffb28ec2a46f2bb9bb3a  backend/test/knowledge-admin-versioned-content.spec.ts
b9672660b3cb07507b99c7f67f445d8d5c5bb324819cc60ccb0a04817c8571d6  .runtime/v18-production-acceptance/review-p1-red.log
a99a42b1572e7a979878781068a17d7b1bf00a3c97d2ff716eca20a299114cac  .runtime/v18-production-acceptance/review-p1-green-final.log
```

AC-09只承载合并前的修复证据，AC-08生产要求保持且本轮继续实施，当前没有修复后线上通过声明。首次正式CI仅排队，已主动取消自身队列，退出130，不能计为通过。

## 固定旧源码重放与真实SSE完成错误

旧源码固定8004dcbee5439fd9bcd2735169baa2fd5d2393d3，使用当前实际检索测试（空legacy候选由断言保护，不替换retrieve），只在私有临时快照运行，未改动在制源码：22项中20通过、2失败，分别是合法小节无版本/页码与图号无关小节排序。修复后同测试22/22见上。原始旧源输出如下：

```text
TAP version 13
# Subtest: 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
ok 1 - 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
  ---
  duration_ms: 3.683
  type: 'test'
  ...
# Subtest: 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
ok 2 - 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
  ---
  duration_ms: 1.560917
  type: 'test'
  ...
# Subtest: document preview reads current ready version blocks and never falls back to legacy blocks
ok 3 - document preview reads current ready version blocks and never falls back to legacy blocks
  ---
  duration_ms: 0.734209
  type: 'test'
  ...
# Subtest: versioned document content cannot be saved through the legacy editor
ok 4 - versioned document content cannot be saved through the legacy editor
  ---
  duration_ms: 0.26775
  type: 'test'
  ...
# Subtest: document preview rejects a broken current version instead of exposing legacy content
ok 5 - document preview rejects a broken current version instead of exposing legacy content
  ---
  duration_ms: 0.150709
  type: 'test'
  ...
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 73058  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 73058  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SECTION_LOCATION] exact_outline_match=false; fallback=refusal
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
not ok 6 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 19.38025
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/test/retrieval-document-scoped-version-read.spec.ts:18:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    undefined !== 27

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 27
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/test/retrieval-document-scoped-version-read.spec.ts:50:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 7 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 1.225542
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 8 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.608875
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 9 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 2.355958
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 10 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.3745
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 11 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.186625
  type: 'test'
  ...
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 73059  - 10/25/2026, 11:50:24 AM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 73059  - 10/25/2026, 11:50:24 AM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=556 documentId=901 score=1016.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 12 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 2.085458
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 13 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 3.089708
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 14 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.623541
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 15 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 5.012
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 16 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 20.061459
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 17 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 2.14925
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 18 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 11.009625
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 19 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 4.055709
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 20 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 4.446167
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 21 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 9.871084
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
not ok 22 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 17.143875
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/test/retrieval-section-code-dot.spec.ts:148:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    556 !== 555

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 555
  actual: 556
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/test/retrieval-section-code-dot.spec.ts:200:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
1..22
# tests 22
# suites 0
# pass 20
# fail 2
# cancelled 0
# skipped 0
# todo 0
# duration_ms 8793.348917
```

生产探针（代码仍44c018da、普通学生业务SSE，非模拟）：

```json
{
  "label": "before-figure-api",
  "sessionId": 1014,
  "elapsedSeconds": 3.26,
  "done": false,
  "errors": [
    {
      "errorCode": "invalid_command",
      "message": "learning evidence references must be canonical"
    }
  ],
  "chars": 331,
  "sources": [],
  "persistedAssistantSources": [
    []
  ]
}
```

定位为临时负数chunk写入contentRefs触发核心canonical校验，不能当作模型成功。补修只限制正式引用为正整数ID；未修改核心校验或对话来源。一次首次绿测仍2/3，原因是额外夹具document0被下游依赖正确拒绝；修正为实际定位已持有的合法document522后，在固定旧源重放仍因canonical错误2/3，修复后3/3。以下只给最终同夹具对照（初次日志私有留存）：

### temporary-citation-actual-red.log

```text
TAP version 13
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 77038  - 10/25/2026, 11:56:51 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] ========================
# [Nest] 77038  - 10/25/2026, 11:56:51 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=8 route=direct
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 77038  - 10/25/2026, 11:56:51 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] ========================
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 77038  - 10/25/2026, 11:56:51 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 77038  - 10/25/2026, 11:56:51 AM     LOG [StudentService] [sendMessage] ========================
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence
ok 1 - V1 LearningUnit Ask atomically writes and replays evidence
  ---
  duration_ms: 16.692417
  type: 'test'
  ...
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
not ok 2 - V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
  ---
  duration_ms: 0.494792
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/test/learning-evidence-ask.spec.ts:14:26'
  failureType: 'testCodeFailure'
  error: 'learning evidence references must be canonical'
  code: 'invalid_command'
  name: 'LearningCoreError'
  stack: |-
    validateLearningEvidenceFact (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/learning-core/evidence/implementation/validate-learning-evidence.ts:66:11)
    validateLearningEvidenceFacts (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/learning-core/evidence/implementation/validate-learning-evidence.ts:36:29)
    PrismaLearningEvidenceAdapter.record (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/learning-core/evidence/adapters/prisma-learning-evidence.ts:70:34)
    Object.record (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/learning-core/adapters/legacy/legacy-tutor-learning-unit.ts:375:66)
    /Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/student/student.service.ts:929:49
    async Object.$transaction (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/test/learning-evidence-ask.spec.ts:42:16)
    async StudentService.persistLearningUnitTurn (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/student/student.service.ts:871:20)
    async StudentService.sendMessage (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/student/student.service.ts:823:25)
    async LegacyTutorLearningUnit.executeCommand (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/learning-core/adapters/legacy/legacy-tutor-learning-unit.ts:137:22)
    async LegacyTutorLearningUnit.execute (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/src/learning-core/adapters/legacy/legacy-tutor-learning-unit.ts:125:14)
    async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/.runtime/v18-production-acceptance/old-source-repro/backend/test/learning-evidence-ask.spec.ts:142:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
ok 3 - concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
  ---
  duration_ms: 2.73
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 2
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5711.194333
```

### temporary-citation-green-final2.log

```text
TAP version 13
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 76972  - 10/25/2026, 11:56:44 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] ========================
# [Nest] 76972  - 10/25/2026, 11:56:44 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=1 chars=8 route=direct
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 76972  - 10/25/2026, 11:56:44 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] ========================
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 76972  - 10/25/2026, 11:56:44 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] ========================
# [Nest] 76972  - 10/25/2026, 11:56:44 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=8 route=direct
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 76972  - 10/25/2026, 11:56:44 AM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 76972  - 10/25/2026, 11:56:44 AM     LOG [StudentService] [sendMessage] ========================
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence
ok 1 - V1 LearningUnit Ask atomically writes and replays evidence
  ---
  duration_ms: 15.10625
  type: 'test'
  ...
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
ok 2 - V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
  ---
  duration_ms: 5.840583
  type: 'test'
  ...
# Subtest: concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
ok 3 - concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
  ---
  duration_ms: 2.804917
  type: 'test'
  ...
1..3
# tests 3
# suites 0
# pass 3
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 5830.821333
```

本轮源码/证据SHA256：

```text
d46fb2bcdd014d703c7dc9459f2e4baa07304d2103f4eb0c4f3e43a136d47110  backend/src/student/student.service.ts
0ca3e53e6e7bd47843607d42024ceca83c36d227aa8eeaeab556b2eb5dc5cef3  backend/test/learning-evidence-ask.spec.ts
3e2ba171f480f316ec14844e3f1edb28539af4b69b48d869d2a57a1c358a5cec  .runtime/v18-production-acceptance/old-source-actual-red.log
e3c750193a8206e33a40e1008954155fc634a61901f57ac16eb723692474da23  .runtime/v18-production-acceptance/temporary-citation-actual-red.log
0168c6f6ddbcc550a972bc1e005ba0b7cb66b52bead5af220cf1033f0fdafda9  .runtime/v18-production-acceptance/temporary-citation-green-final2.log
```

baa751e6的正式部分CI尚在队列，因追加真实失败补修已取消自身排队，exit130；不能计通过。新稳定提交重新走同一backend/frontend范围。AC-08修复后线上验收仍待部署后执行。

日志展示规范化行末空白；原始私有文件及其SHA256保留，测试内容与结果未改写。

## 历史合成夹具身份修正

四年级目录用例使用了正式七上数学KB63，新增固定教材来源保护正确拒绝了该合成身份；目标失败为“七上数学当前 PDF 来源暂不可用”。仅将该用例改用文件已有的非生产fixtureKnowledgeBaseId，目录/精确筛选断言保持，未改变生产来源保护。定向同例1/1通过；该记录仅验证历史目录行为，不证明生产七上来源。1163fb22仍在排队的检查已取消自身（exit130），不作为通过。

```text
TAP version 13
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
not ok 1 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 2.931417
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-textbook-history.spec.ts:825:22'
  failureType: 'testCodeFailure'
  error: '七上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/src/rag/retrieval.service.ts:957:112)
    async RetrievalService.retrieve (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/src/rag/retrieval.service.ts:428:18)
    async TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-textbook-history.spec.ts:1046:34)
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
# duration_ms 6324.607083
```

```text
TAP version 13
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=1 outline_chars=190
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=26
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_detected=true intent_source=toc
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_source=DocumentOutline docs=1 total_chapters=1 total_sections=0 outline_chars=145
# [Nest] 5591  - 10/25/2026, 12:05:19 PM     LOG [RetrievalService] [RAG_OUTLINE_VERIFY] outline_query_returned=true
# Subtest: 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
ok 1 - 引号中的裸序号或补充栏目精确筛选父节点，不返回整本目录
  ---
  duration_ms: 17.613917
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
# duration_ms 6185.766417
```

源码SHA256：`7ee3b927732d8797d7e5ac78a39195f8708b82489804786de3163964bca619b5`（backend/test/retrieval-textbook-history.spec.ts）。

## 第二次提前独立审查：章标签消费者修复

197c26d4的Standards为not_verified（缺新增HTTP/数据库结果和当前前端指纹）；Spec发现chapterLabel包含完整题名，使“解释第一章”误拒绝。最小实际retrieve用例旧行为因“不存在第一章”的目标断言失败；投影将正式章标签与题名拆开后，同组四文件25/25、0跳过，另保留第九章确实不存在的拒答。目录HTTP增加标签/题名独立字段断言，仍待真实执行。早期CI排队已取消自身，不算通过；其他CI按阿磊“继续等它完成”保持运行。

### chapter-label-red.log

```text
TAP version 13
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 65916  - 10/25/2026, 12:42:50 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
not ok 1 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 7.146
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:18:22'
  failureType: 'testCodeFailure'
  error: |-
    The input was expected to not match the regular expression /不存在/. Input:

    '当前已验收的教材目录中不存在“第一章”。我不会编造章节标题或内容。你可以问“知识库有哪些章节”查看完整目录。'

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
  actual: '当前已验收的教材目录中不存在“第一章”。我不会编造章节标题或内容。你可以问“知识库有哪些章节”查看完整目录。'
  operator: 'doesNotMatch'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/retrieval-document-scoped-version-read.spec.ts:54:10)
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
# duration_ms 2122.9955
```

### chapter-label-green.log

```text
TAP version 13
# Subtest: 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
ok 1 - 教材浏览使用当前ready版本目录，保留旧文档目录并复核当前角色授权
  ---
  duration_ms: 0.985791
  type: 'test'
  ...
# Subtest: 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
ok 2 - 教材浏览缺grant或当前ready版本损坏时不能泄露私有目录或静默回退
  ---
  duration_ms: 0.324709
  type: 'test'
  ...
# Subtest: document preview reads current ready version blocks and never falls back to legacy blocks
ok 3 - document preview reads current ready version blocks and never falls back to legacy blocks
  ---
  duration_ms: 0.474958
  type: 'test'
  ...
# Subtest: versioned document content cannot be saved through the legacy editor
ok 4 - versioned document content cannot be saved through the legacy editor
  ---
  duration_ms: 0.679291
  type: 'test'
  ...
# Subtest: document preview rejects a broken current version instead of exposing legacy content
ok 5 - document preview rejects a broken current version instead of exposing legacy content
  ---
  duration_ms: 0.366292
  type: 'test'
  ...
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 74545  - 10/25/2026, 12:43:13 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 74545  - 10/25/2026, 12:43:13 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=1 route=direct
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=1 chars=8 route=direct
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 74545  - 10/25/2026, 12:43:13 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 74545  - 10/25/2026, 12:43:13 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] ========================
# [Nest] 74545  - 10/25/2026, 12:43:13 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_request_started elapsedMs=0 route=direct
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=first_content elapsedMs=0 route=direct
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_AI_LATENCY] sessionId=41 mode=stream stage=model_complete elapsedMs=0 chars=8 route=direct
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessageStream] 完成: 8 字符
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [STUDENT_RAG_TRACE] sessionId=41 raw_selectedKbIds=[] subject=数学 grade=七年级
# [Nest] 74545  - 10/25/2026, 12:43:13 PM    WARN [AiCallMetrics] AI_CALL_METRIC_WRITE_FAILED
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] sessionId=41 userId=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelId=7
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedModelName=测试老师
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] provider=test
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] modelCode=test-model
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] selectedKbIds=[]
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] === AI调用检测汇总 ===
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmCalled=true
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] fallbackUsed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] retrievedChunkCount=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] responseLength=8
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] totalLatencyMs=0
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] llmFailed=false
# [Nest] 74545  - 10/25/2026, 12:43:13 PM     LOG [StudentService] [sendMessage] ========================
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence
ok 6 - V1 LearningUnit Ask atomically writes and replays evidence
  ---
  duration_ms: 6.328292
  type: 'test'
  ...
# Subtest: V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
ok 7 - V1 LearningUnit Ask atomically writes and replays evidence with temporary RAG location citations
  ---
  duration_ms: 1.92625
  type: 'test'
  ...
# Subtest: concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
ok 8 - concurrent V2 LearningUnit Ask writes one traceable evidence and replays the winning response
  ---
  duration_ms: 1.357167
  type: 'test'
  ...
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=34.0000
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=30
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=72 documentId=522 score=46.0000
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=71 documentId=522 score=2.0000
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=11
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=522 section=1-2 page=23 bodyChunks=1
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=2
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=2
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=71 documentId=522 score=16.0000
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_2] chunkId=72 documentId=522 score=16.0000
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 74546  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# Subtest: 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
ok 9 - 七上数学真实检索与带历史续问只读V18，并从清单定位空目录表中的合法小节
  ---
  duration_ms: 6.324542
  type: 'test'
  ...
# Subtest: 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
ok 10 - 七上数学当前PDF来源或ready指针损坏时失败关闭，不能回退旧Markdown
  ---
  duration_ms: 0.452459
  type: 'test'
  ...
# Subtest: 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
ok 11 - 九上数学的新检索快照只保留current PDF，其他教材不扩大切流
  ---
  duration_ms: 0.267875
  type: 'test'
  ...
# Subtest: 九上数学首问与续问的每轮背景和检索不混入旧Markdown
ok 12 - 九上数学首问与续问的每轮背景和检索不混入旧Markdown
  ---
  duration_ms: 0.431166
  type: 'test'
  ...
# Subtest: 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
ok 13 - 逐文档开启版本检索时，仅切换指定教材，其余教材继续读旧 RAG
  ---
  duration_ms: 0.142041
  type: 'test'
  ...
# Subtest: 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
ok 14 - 已审核八上数学原 PDF 的 ready 版本自动切换，不依赖生产全局 .env
  ---
  duration_ms: 0.083542
  type: 'test'
  ...
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=12
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=56.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=13
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=18.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=12.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=20
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=16.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=7
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_SECTION_CODE_FOCUS] sectionCode=3-1 scopedResults=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=1004.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=9
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=1 matched=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=40.0000
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=14
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=901 section=3-1 page=100 bodyChunks=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=15
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_SECTION_LOCATION] doc=902 section=3-1-2 page=66 bodyChunks=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=17
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_INTENT_DETECT] intentCount=1
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SECTION_LOCATION] dotted candidate unconfirmed; fallback=semantic
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=0 matched=0
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=5 totalHits=0
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [STUDENT_RAG_TRACE_RETRIEVE] knowledgeBaseCount=1 documentCount=1 questionChars=10
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [Retrieval] Filtered to 1 documents by documentIds
# [Nest] 74547  - 10/25/2026, 12:43:12 PM    WARN [RetrievalService] [RAG_SEMANTIC_FALLBACK] query embedding unavailable; using lexical retrieval
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_LEXICAL] candidates=2 matched=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_RETRIEVE_DEBUG] topK=1 totalHits=2
# [Nest] 74547  - 10/25/2026, 12:43:12 PM     LOG [RetrievalService] [RAG_CHUNK_1] chunkId=555 documentId=901 score=24.0000
# Subtest: 点分隔章节码 3.1 触发确定性章节定位意图
ok 15 - 点分隔章节码 3.1 触发确定性章节定位意图
  ---
  duration_ms: 1.189375
  type: 'test'
  ...
# Subtest: 连字符章节码 3-1 的定位意图不受点分隔改造影响
ok 16 - 连字符章节码 3-1 的定位意图不受点分隔改造影响
  ---
  duration_ms: 0.399583
  type: 'test'
  ...
# Subtest: 普通小数不触发章节定位意图
ok 17 - 普通小数不触发章节定位意图
  ---
  duration_ms: 0.486541
  type: 'test'
  ...
# Subtest: 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
ok 18 - 图表编号不是章节码，不能把图1-23的问题路由到不存在的第1-23节
  ---
  duration_ms: 0.650792
  type: 'test'
  ...
# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
ok 19 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 4.590041
  type: 'test'
  ...
# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
ok 20 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 1.263417
  type: 'test'
  ...
# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
ok 21 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 1.105375
  type: 'test'
  ...
# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
ok 22 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 1.271042
  type: 'test'
  ...
# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
ok 23 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.741542
  type: 'test'
  ...
# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
ok 24 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 1.304
  type: 'test'
  ...
# Subtest: 图表编号不会给同号无关小节加章节分，实际召回图所在小节
ok 25 - 图表编号不会给同号无关小节加章节分，实际召回图所在小节
  ---
  duration_ms: 0.437167
  type: 'test'
  ...
1..25
# tests 25
# suites 0
# pass 25
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 4761.693708
```

当前源码指纹（这些字节将由最终干净提交及正式CI绑定；此处不是HTTP/CI已通过声明）：

```text
7dafeb2d69189f726df7c0015b715fbd96335472ef8afd373de5b5aae3b74073  backend/src/outline/outline.service.ts
5519f88fc19dafcd21691c4ce3e2296025fca13cb69866fe3f64ca7ca1582b2e  backend/test/retrieval-document-scoped-version-read.spec.ts
2efe8b5cba4bb3cb2c3f18048ca5e719515df60c1993728f53e643ca5ce38406  backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts
812e0b37446ff13d488f6fd75529679047d352cd32dfbd4b3718e0973b307cbf  frontend/src/views/admin/KnowledgeBase.vue
e1cca3125c02e6cc624ce913ad97477889bf908b35eb21839dccc844685bd148  frontend/test/structured-textbook-v3-reader.spec.mjs
```

## 新目录HTTP的真实执行：两类版本及生产序列化

93f939fd正式部分CI在真实HTTP用例失败：夹具带textbookId，正常版本有1行目录，而本次误断言为0；已停止本任务确定失败的整轮（exit143），不算通过。只修夹具：保留textbook版本正常目录回归；另建无教材目录关联的合成目标，经正式文件导入HTTP合法发布generic ready版本，确实0行目录，再GET详情核对只读投影和当前角色授权。没有删除或改写ready artifacts制造空表。

新GET还暴露夹具启动未安装main.ts既有BigInt JSON行为，实际服务日志为Do not know how to serialize a BigInt；在Express测试启动层使用等价json replacer，不改生产业务或核心验证。下列是同一个失败用例的最小诊断，真实Nest＋隔离PostgreSQL，非发布证明。

### directory-http-kind-red.log

```text
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
not ok 499 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 711.50625
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:207:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    1 !== 0

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 0
  actual: 1
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:618:12)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...
```

### http-targeted-debug.log

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# [Nest] 40800  - 10/25/2026, 12:59:42 PM   ERROR [KnowledgeAdminController] 教材 RAG 编译失败：已审核教材候选未通过: VERSIONED_PIPELINE_FAILED
# [Nest] 40800  - 10/25/2026, 12:59:42 PM   ERROR [KnowledgeAdminController] 教材 RAG 编译失败：issue1074_fixture_interrupted_after_artifacts
# [Nest] 40800  - 10/25/2026, 12:59:42 PM   ERROR [ExceptionsHandler] Do not know how to serialize a BigInt
# TypeError: Do not know how to serialize a BigInt
#     at JSON.stringify (<anonymous>)
#     at stringify (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/node_modules/express/lib/response.js:1160:12)
#     at ServerResponse.json (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/node_modules/express/lib/response.js:271:14)
#     at ExpressAdapter.reply (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/node_modules/@nestjs/platform-express/adapters/express-adapter.js:62:62)
#     at RouterResponseController.apply (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/node_modules/@nestjs/core/router/router-response-controller.js:15:36)
#     at /Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/node_modules/@nestjs/core/router/router-execution-context.js:176:48
#     at async /Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/node_modules/@nestjs/core/router/router-execution-context.js:47:13
#     at async /Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/node_modules/@nestjs/core/router/router-proxy.js:9:17
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
not ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 1119.69725
  type: 'test'
  location: '/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:207:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:

    500 !== 200

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected: 200
  actual: 500
  operator: 'strictEqual'
  stack: |-
    TestContext.<anonymous> (/Users/daoer/.codex/worktrees/textbook-v18-import/xiangyang/backend/test/grade7-math-structured-rag-http.postgres.integration.spec.ts:622:12)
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
# duration_ms 14486.476542

CI 被新增失败阻断（1 项）：
- isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
```

### http-targeted-green.log

```text
npm notice run xiangyang-backend@1.0.0 test:ci
npm notice run node scripts/run-ci-tests.js
CI 代码回归: 1 个文件；教材数据验收: 10 个文件转交发布后门禁
TAP version 13
# Subtest: isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
ok 1 - isolated PostgreSQL + Nest HTTP: source bundle import persists and reads a structured Grade 7 math RAG version
  ---
  duration_ms: 1297.240291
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
# duration_ms 9841.118458
```

实际回读：[production-reader-directory-http-20261025.md](production-reader-directory-http-20261025.md)。记录含本次修改前基线、明确的未提交夹具修改及逐文件SHA256；最后提交保持这些已测字节，正式CI仍需另跑并绑定干净HEAD。generic版本0目录表、1章2节、物理页1/2、当前角色grant200/无授权403已执行通过；正常textbook目录路径也保留。旧c70088f8回执不用于证明此次新增接口。

## 当前前端版本的五宽执行补证

干净提交8e47a1e21d3b55b290c6d7219ab98df640e919dd，记录运行前页面、阅读组件与测试SHA256，真实Chrome/Vue合成夹具执行后再次核对字节未变化。2/2通过、0跳过，320/390/430/1024/1440均从教材浏览进入四栏目、滚动、原页、图片缩放/关闭、返回及JSON导出；35张本轮截图逐张记录尺寸/SHA256（旧失败截图未混入）。已实际查看390和1440阅读截图，非生产截图。

指纹与截图索引：[production-reader-browser-20261025.md](production-reader-browser-20261025.md)。下列为本次原始TAP，不再依赖旧前端指纹或旧c70088f8回执：

```text
TAP version 13
# Port 5173 is in use, trying another one...
# Subtest: V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
ok 1 - V3 reader exercises all four modules, complete original text, nested context, exports and navigation at five widths
  ---
  duration_ms: 11027.272584
  type: 'test'
  ...
# Port 5173 is in use, trying another one...
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# DEPRECATION WARNING [legacy-js-api]: The legacy JS API is deprecated and will be removed in Dart Sass 2.0.0.
# More info: https://sass-lang.com/d/legacy-js-api
# Subtest: knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
ok 2 - knowledge-base V18 preview scrolls, opens source PDF, closes and returns at five widths
  ---
  duration_ms: 12356.968667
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
# duration_ms 23515.845125
```

正式发布CI和生产AC-08仍须继续；本记录不替代真实学生模型、正式网站或人工核准。

CI规划器拒绝两份纯验收证据JSON的未知范围（入口exit2、未执行测试）；确认仅有本页文档引用、无运行时消费者后，用Markdown承载原样JSON与字节SHA256，归入文档范围，不改CI分类或扩大full。
