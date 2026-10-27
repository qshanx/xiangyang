# AC-20 同例旧行为原始 TAP

- 基线提交：`5b55054c0f6fe87166002eb39b76ea5f0105995a`
- 操作：只把 AC-20 的新增目标断言加入基线测试，不加入业务修复。
- 命令：`node --test --require ts-node/register test/coach-agent-owner.spec.ts`
- 预期：来源工具回执缺少版本、小节与 PDF 物理页字段，测试失败。

```text
TAP version 13
# Subtest: UI 内容、调用凭证同事务保存；同一工具调用重放不新增卡片
ok 1 - UI 内容、调用凭证同事务保存；同一工具调用重放不新增卡片
  ---
  duration_ms: 1.878667
  type: 'test'
  ...
# Subtest: saved search receipts replay and conflicting identities reject before another search
ok 2 - saved search receipts replay and conflicting identities reject before another search
  ---
  duration_ms: 0.217
  type: 'test'
  ...
# Subtest: repeated searches reuse immutable source labels but preserve distinct versions and pages
not ok 3 - repeated searches reuse immutable source labels but preserve distinct versions and pages
  ---
  duration_ms: 2.327
  type: 'test'
  location: '/private/tmp/xiangyang-grade8-coach-page-red/backend/test/coach-agent-owner.spec.ts:65:22'
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly deep-equal:
    + actual - expected

      {
        citationLabel: 'S1',
        documentName: '八上数学.pdf',
    -   documentVersionRef: 'document-version:392:3',
    -   pdfPhysicalPageEnd: 94,
    -   pdfPhysicalPageStart: 94,
    -   sectionCode: '4-1',
        snippet: '四边形ABCD平移到EFGH'
      }

  code: 'ERR_ASSERTION'
  name: 'AssertionError'
  expected:
    citationLabel: 'S1'
    documentName: '八上数学.pdf'
    documentVersionRef: 'document-version:392:3'
    sectionCode: '4-1'
    pdfPhysicalPageStart: 94
    pdfPhysicalPageEnd: 94
    snippet: '四边形ABCD平移到EFGH'
  actual:
    citationLabel: 'S1'
    documentName: '八上数学.pdf'
    snippet: '四边形ABCD平移到EFGH'
  operator: 'deepStrictEqual'
  stack: |-
    TestContext.<anonymous> (/private/tmp/xiangyang-grade8-coach-page-red/backend/test/coach-agent-owner.spec.ts:78:10)
    async Test.run (node:internal/test_runner/test:1054:7)
    async Test.processPendingSubtests (node:internal/test_runner/test:744:7)
  ...
# Subtest: figure tool context is bounded and replayed privately, and requires a resolved source
ok 4 - figure tool context is bounded and replayed privately, and requires a resolved source
  ---
  duration_ms: 0.367959
  type: 'test'
  ...
# Subtest: 提交事务失败或运行失效时，不留下卡片或执行凭证
ok 5 - 提交事务失败或运行失效时，不留下卡片或执行凭证
  ---
  duration_ms: 0.196417
  type: 'test'
  ...
# Subtest: 同一 run 不能再次替换已被替代的卡片，也不新增凭证
ok 6 - 同一 run 不能再次替换已被替代的卡片，也不新增凭证
  ---
  duration_ms: 0.468083
  type: 'test'
  ...
# Subtest: 提交从持久卡片还原原话，同键重放且异输入/失效版本/跨会话拒绝
ok 7 - 提交从持久卡片还原原话，同键重放且异输入/失效版本/跨会话拒绝
  ---
  duration_ms: 0.54575
  type: 'test'
  ...
# Subtest: 错题自然对话支持零正文卡片、原始提交接续、刷新与重复提交，不泄露内部账本
ok 8 - 错题自然对话支持零正文卡片、原始提交接续、刷新与重复提交，不泄露内部账本
  ---
  duration_ms: 3.012292
  type: 'test'
  ...
# Subtest: 错题停止和过期恢复同步私有运行状态，保留已提交工具凭证
ok 9 - 错题停止和过期恢复同步私有运行状态，保留已提交工具凭证
  ---
  duration_ms: 0.777
  type: 'test'
  ...
1..9
# tests 9
# suites 0
# pass 8
# fail 1
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1924.733041
```
