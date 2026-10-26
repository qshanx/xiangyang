# AC-20 修复后单元原始 TAP

- 实现提交：`1620b89758cdb9b6f6bc695742abdf528669c18e`
- 命令：`node --test --require ts-node/register test/coach-agent-owner.spec.ts`
- 预期：同一目标断言通过，并保留回执重放、版本与页码身份保护。

```text
TAP version 13
# Subtest: UI 内容、调用凭证同事务保存；同一工具调用重放不新增卡片
ok 1 - UI 内容、调用凭证同事务保存；同一工具调用重放不新增卡片
  ---
  duration_ms: 1.883042
  type: 'test'
  ...
# Subtest: saved search receipts replay and conflicting identities reject before another search
ok 2 - saved search receipts replay and conflicting identities reject before another search
  ---
  duration_ms: 0.220459
  type: 'test'
  ...
# Subtest: repeated searches reuse immutable source labels but preserve distinct versions and pages
ok 3 - repeated searches reuse immutable source labels but preserve distinct versions and pages
  ---
  duration_ms: 0.332875
  type: 'test'
  ...
# Subtest: figure tool context is bounded and replayed privately, and requires a resolved source
ok 4 - figure tool context is bounded and replayed privately, and requires a resolved source
  ---
  duration_ms: 0.296875
  type: 'test'
  ...
# Subtest: 提交事务失败或运行失效时，不留下卡片或执行凭证
ok 5 - 提交事务失败或运行失效时，不留下卡片或执行凭证
  ---
  duration_ms: 0.193625
  type: 'test'
  ...
# Subtest: 同一 run 不能再次替换已被替代的卡片，也不新增凭证
ok 6 - 同一 run 不能再次替换已被替代的卡片，也不新增凭证
  ---
  duration_ms: 0.469667
  type: 'test'
  ...
# Subtest: 提交从持久卡片还原原话，同键重放且异输入/失效版本/跨会话拒绝
ok 7 - 提交从持久卡片还原原话，同键重放且异输入/失效版本/跨会话拒绝
  ---
  duration_ms: 0.611167
  type: 'test'
  ...
# Subtest: 错题自然对话支持零正文卡片、原始提交接续、刷新与重复提交，不泄露内部账本
ok 8 - 错题自然对话支持零正文卡片、原始提交接续、刷新与重复提交，不泄露内部账本
  ---
  duration_ms: 3.177041
  type: 'test'
  ...
# Subtest: 错题停止和过期恢复同步私有运行状态，保留已提交工具凭证
ok 9 - 错题停止和过期恢复同步私有运行状态，保留已提交工具凭证
  ---
  duration_ms: 0.808125
  type: 'test'
  ...
1..9
# tests 9
# suites 0
# pass 9
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 1594.500125
```
