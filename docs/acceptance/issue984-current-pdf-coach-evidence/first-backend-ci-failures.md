完整失败条目及总计原始输出；无成功条目正文。

```text
# Subtest: 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
not ok 1707 - 问句指向第三章且 outline 有 chunk 区间时，背景取章区间而非书头前 8 块
  ---
  duration_ms: 0.697
  type: 'test'
  location: '<workspace>/backend/test/retrieval-background-chapter.spec.ts:35:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.readConversationBackground (<workspace>/backend/src/rag/retrieval.service.ts:225:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-background-chapter.spec.ts:55:22)
    async Test.run (node:internal/test_runner/test:1054:7)
    async startSubtestAfterBootstrap (node:internal/test_runner/harness:296:3)
  ...

# Subtest: outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
not ok 1708 - outline 区间缺失时按章标题定位：目录页被点线规则排除，从正文章 chunk 向后取
  ---
  duration_ms: 0.277417
  type: 'test'
  location: '<workspace>/backend/test/retrieval-background-chapter.spec.ts:48:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.readConversationBackground (<workspace>/backend/src/rag/retrieval.service.ts:225:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-background-chapter.spec.ts:80:22)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
not ok 1709 - 无问句或章不匹配时维持旧行为：书头前 8 块、不做章内区间定位
  ---
  duration_ms: 0.268334
  type: 'test'
  location: '<workspace>/backend/test/retrieval-background-chapter.spec.ts:70:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.readConversationBackground (<workspace>/backend/src/rag/retrieval.service.ts:225:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-background-chapter.spec.ts:116:22)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
not ok 1710 - 区间缺失且章标题无法定位时保留书头回退，但明确未定位目标章
  ---
  duration_ms: 0.100917
  type: 'test'
  location: '<workspace>/backend/test/retrieval-background-chapter.spec.ts:106:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.readConversationBackground (<workspace>/backend/src/rag/retrieval.service.ts:225:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-background-chapter.spec.ts:136:22)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 目录确有同号小节时，数量和算术问题仍走普通检索
not ok 1730 - 目录确有同号小节时，数量和算术问题仍走普通检索
  ---
  duration_ms: 0.608666
  type: 'test'
  location: '<workspace>/backend/test/retrieval-section-code-dot.spec.ts:64:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-section-code-dot.spec.ts:103:21)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 明确第3.1节的讲解请求经目录确认后聚焦节正文
not ok 1731 - 明确第3.1节的讲解请求经目录确认后聚焦节正文
  ---
  duration_ms: 0.0945
  type: 'test'
  location: '<workspace>/backend/test/retrieval-section-code-dot.spec.ts:84:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-section-code-dot.spec.ts:117:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 小数问题经 outline 对照未确认后回退语义检索，不再拒答
not ok 1732 - 小数问题经 outline 对照未确认后回退语义检索，不再拒答
  ---
  duration_ms: 0.070625
  type: 'test'
  location: '<workspace>/backend/test/retrieval-section-code-dot.spec.ts:94:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-section-code-dot.spec.ts:131:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
not ok 1733 - 点分隔 3.1 经 outline sectionNo 对照后命中定位，sectionCode 归一为连字符
  ---
  duration_ms: 0.058917
  type: 'test'
  location: '<workspace>/backend/test/retrieval-section-code-dot.spec.ts:107:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-section-code-dot.spec.ts:142:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 点分隔 3.1.2 多级形态同样支持归一对照
not ok 1734 - 点分隔 3.1.2 多级形态同样支持归一对照
  ---
  duration_ms: 0.061
  type: 'test'
  location: '<workspace>/backend/test/retrieval-section-code-dot.spec.ts:116:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-section-code-dot.spec.ts:166:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
not ok 1735 - 不存在对应小节的点分隔码（3.9）对照失败时回退语义检索
  ---
  duration_ms: 0.237084
  type: 'test'
  location: '<workspace>/backend/test/retrieval-section-code-dot.spec.ts:135:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-section-code-dot.spec.ts:176:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
not ok 1737 - 不存在的第99章由已验收章节树确定性拒答，不进入 embedding
  ---
  duration_ms: 0.222708
  type: 'test'
  location: '<workspace>/backend/test/retrieval-textbook-history.spec.ts:154:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-textbook-history.spec.ts:240:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
not ok 1755 - 六年级数学：“具体的章节/第八章小章节”返回第八章完整结构且不进入 embedding
  ---
  duration_ms: 0.3985
  type: 'test'
  location: '<workspace>/backend/test/retrieval-textbook-history.spec.ts:844:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-textbook-history.spec.ts:1096:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
not ok 1778 - 阿拉伯数字章号能匹配中文数字目录，只返回所在分册
  ---
  duration_ms: 0.1695
  type: 'test'
  location: '<workspace>/backend/test/retrieval-textbook-intent.spec.ts:408:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-textbook-intent.spec.ts:559:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 点名小节并询问 8-几时使用目录精确定位，不调用向量
not ok 1779 - 点名小节并询问 8-几时使用目录精确定位，不调用向量
  ---
  duration_ms: 0.069542
  type: 'test'
  location: '<workspace>/backend/test/retrieval-textbook-intent.spec.ts:444:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-textbook-intent.spec.ts:593:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
not ok 1783 - 点名当前知识库不存在的教材 PDF 时必须明确拒答，不能回退命中已选其他教材
  ---
  duration_ms: 0.080792
  type: 'test'
  location: '<workspace>/backend/test/retrieval-textbook-intent.spec.ts:561:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-textbook-intent.spec.ts:725:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

# Subtest: 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
not ok 1788 - 章节定位无唯一目录匹配时确定性拒答，不回退语义检索
  ---
  duration_ms: 0.085125
  type: 'test'
  location: '<workspace>/backend/test/retrieval-textbook-intent.spec.ts:712:22'
  failureType: 'testCodeFailure'
  error: '九上数学当前 PDF 来源暂不可用'
  code: 'ERR_TEST_FAILURE'
  name: 'ServiceUnavailableException'
  stack: |-
    RetrievalService.captureSnapshot (<workspace>/backend/src/rag/retrieval.service.ts:947:125)
    async RetrievalService.retrieve (<workspace>/backend/src/rag/retrieval.service.ts:418:18)
    async TestContext.<anonymous> (<workspace>/backend/test/retrieval-textbook-intent.spec.ts:923:19)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...

1..2872
# tests 2900
# suites 13
# pass 2818
# fail 16
# cancelled 0
# skipped 66
# todo 0
# duration_ms 402797.865708

本地 CI 严格模式：任何失败均阻断推送，不使用历史失败豁免。
```
