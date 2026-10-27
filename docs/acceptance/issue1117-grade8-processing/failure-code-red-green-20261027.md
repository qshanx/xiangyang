# 失败分类同例旧红新绿

同一个回归文件：`backend/test/document-import-failure-code-regression.spec.ts`。旧版在临时detached worktree `490c1eef9bdfbf2b74e5036839264cff2715141b` 执行；修复版在当前工作树执行。两边复用同一依赖目录，没有访问网络、生产或凭据。

## 旧版目标失败

命令：`node --test --require ts-node/register test/document-import-failure-code-regression.spec.ts`

```text
TAP version 13
# Subtest: versioned import failure classification hides provider detail and preserves safe categories
not ok 1 - versioned import failure classification hides provider detail and preserves safe categories
  failureType: 'testCodeFailure'
  error: |-
    Expected values to be strictly equal:
    + actual - expected

    + 'VERSIONED_PIPELINE_FAILED'
    - 'VECTOR_GATEWAY_UPSTREAM_REJECTED'
  expected: 'VECTOR_GATEWAY_UPSTREAM_REJECTED'
  actual: 'VERSIONED_PIPELINE_FAILED'
1..1
# tests 1
# pass 0
# fail 1
# duration_ms 2132.651833
```

这是目标断言失败，不是编译、环境或无关异常。

## 修复版通过

相同命令、相同回归文件：

```text
TAP version 13
# Subtest: versioned import failure classification hides provider detail and preserves safe categories
ok 1 - versioned import failure classification hides provider detail and preserves safe categories
1..1
# tests 1
# pass 1
# fail 0
# duration_ms 2107.833083
```

同例同时验证受控`EmbeddingError`映射为`VECTOR_GATEWAY_UPSTREAM_REJECTED`、伪装`VECTOR_/private/provider-detail`归一为`VERSIONED_PIPELINE_FAILED`、已知内部`VECTOR_INTEGRITY_MISMATCH`保持可诊断。
