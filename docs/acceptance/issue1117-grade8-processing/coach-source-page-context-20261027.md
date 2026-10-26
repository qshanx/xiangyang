# AC-20 AI 教练模型来源页上下文

关联 Issue #1117、Spec AC-20。本记录只证明模型消费来源定位字段的代码边界；生产修复版发布后的真实回答和页面操作仍须另验。

## 生产失败证据

- 八上当前 ready：`document-version:392:10`，25/25 个 1024 维向量，generation ready。
- 真实学生会话：1046。
- 持久来源：Doc392、`document-version:392:10`、section `1-1`、PDF 物理第 5 页。
- 模型正文错误声称“没有携带物理页码信息”。公开来源卡本身保留了页码，缺陷位于交给模型的初始来源与工具回执投影。

## 同例旧红

命令：

```text
cd backend
node --test --require ts-node/register test/coach-agent-owner.spec.ts
```

在基线 `5b55054c0f6fe87166002eb39b76ea5f0105995a` 只加入相同目标断言，结果为 8/9 通过；来源工具回执实际仅含 `citationLabel/documentName/snippet`，断言缺少 `documentVersionRef`、`sectionCode`、`pdfPhysicalPageStart=94`、`pdfPhysicalPageEnd=94`。完整原始结果见 [`coach-source-page-unit.red.tap.md`](coach-source-page-unit.red.tap.md)。

## 修复后最小验证

- 实现提交 `1620b89758cdb9b6f6bc695742abdf528669c18e` 的相同单元命令：9/9 通过，完整原始结果见 [`coach-source-page-unit.green.tap.md`](coach-source-page-unit.green.tap.md)。
- 同一实现提交的隔离真实 PostgreSQL：`bash .runtime/grade8-vector/run-coach-figure-chain-pg.sh`，2/2 通过，完整原始结果见 [`coach-source-page-postgres.green.tap.md`](coach-source-page-postgres.green.tap.md)。
- PostgreSQL 用例从实际 StudentService 首轮 system message 核对 `pdfPhysicalPageStart/pdfPhysicalPageEnd=1`，并从实际工具 message 核对搜索命中的物理页 2；原 figureContext 私有边界、公开来源裁剪、回执恢复和权限撤销保护继续通过。
- 相同实现提交的正式 `bash scripts/local-ci.sh` 自动选择 backend，全部阶段通过；原始计划、摘要与日志哈希见 [`coach-source-page-final-ci.md`](coach-source-page-final-ci.md)。

AC-20 合并前证据已齐；AC-21 待发布后验证真实模型首/中/末、公式、图 4-2、追问、跨书、无依据拒答，正文页码与来源卡一致，并在真实页面打开对应原页。
