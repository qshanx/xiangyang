实现与测试版本：`1f503963`（测试本身由 `d9f8a768` 引入）

命令：

```text
node --test --require ts-node/register --test-name-pattern='vector integrity hash is stable across JSONB subprecision decimal round trips' test/document-versioning.service.spec.ts
```

原始 TAP：

```tap
TAP version 13
# Subtest: vector integrity hash is stable across JSONB subprecision decimal round trips
ok 1 - vector integrity hash is stable across JSONB subprecision decimal round trips
  ---
  duration_ms: 0.514667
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
# duration_ms 1873.6995
```

同一用例先断言数据库级机器尾差会改变旧的原始 JSON 字符串及 SHA-256，再断言十二位有效数字规范哈希相同；随后只给第一个维度增加 `1e-8`，规范哈希必须改变。因此该结果同时覆盖“容忍 JSONB 尾差”和“拒绝有意义数值篡改”，不是只验证源码常量。
